import * as fs from 'node:fs';
import * as path from 'node:path';
import { type TSESLint } from '@typescript-eslint/utils';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'tooManyEntries' | 'tooManyEntriesInAncestor';
type Options = [{ maxEntries?: number }?];
type Context = TSESLint.RuleContext<MessageIds, Options>;

interface AngularWorkspace {
  projects?: Record<string, { sourceRoot?: unknown } | undefined>;
}

const ENTRY_LIMIT = 7;
const HEAD = { line: 1, column: 0 };

const sourceRootsCache = new Map<string, readonly string[]>();

function isFile(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function readSourceRoots(angularJsonPath: string): readonly string[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(angularJsonPath, 'utf-8')) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return [];
    }
    const { projects } = parsed as AngularWorkspace;
    if (typeof projects !== 'object' || projects === null || Array.isArray(projects)) {
      return [];
    }
    const workspaceDir = path.dirname(angularJsonPath);
    const roots: string[] = [];
    for (const project of Object.values(projects)) {
      if (typeof project === 'object' && project !== null && typeof project.sourceRoot === 'string') {
        if (project.sourceRoot.trim() !== '') {
          roots.push(path.resolve(workspaceDir, project.sourceRoot));
        }
      }
    }
    return roots;
  } catch {
    return [];
  }
}

function findSourceRoots(startDir: string): readonly string[] {
  const visited: string[] = [];
  let current = startDir;
  let resolved: readonly string[] | undefined;

  while (true) {
    const cached = sourceRootsCache.get(current);
    if (cached !== undefined) {
      resolved = cached;
      break;
    }
    visited.push(current);
    const candidate = path.join(current, 'angular.json');
    if (isFile(candidate)) {
      resolved = readSourceRoots(candidate);
      break;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      resolved = [];
      break;
    }
    current = parent;
  }

  for (const dir of visited) {
    sourceRootsCache.set(dir, resolved);
  }
  return resolved;
}

function isUnder(dir: string, root: string): boolean {
  const rel = path.relative(root, dir);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

function findContainingSourceRoot(dir: string): string | undefined {
  let match: string | undefined;
  for (const root of findSourceRoots(dir)) {
    if (isUnder(dir, root) && (match === undefined || root.length > match.length)) {
      match = root;
    }
  }
  return match;
}

function isCountedSourceFile(entry: fs.Dirent): boolean {
  return !entry.isDirectory() && entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts');
}

function inspectDirectory(dir: string): { count: number; hasSourceFile: boolean } {
  try {
    let count = 0;
    let hasSourceFile = false;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (isCountedSourceFile(entry)) {
        count += 1;
        hasSourceFile = true;
      } else if (entry.isDirectory()) {
        count += 1;
      }
    }
    return { count, hasSourceFile };
  } catch {
    return { count: 0, hasSourceFile: false };
  }
}

function formatAncestorPath(sourceRoot: string, ancestorDir: string): string {
  const rel = path.relative(sourceRoot, ancestorDir);
  return rel === '' ? '.' : rel.split(path.sep).join('/');
}

function auditAncestors(context: Context, dir: string, sourceRoot: string, limit: number): void {
  let current = dir;
  while (current !== sourceRoot) {
    const parent = path.dirname(current);
    if (parent === current || !isUnder(parent, sourceRoot)) {
      break;
    }
    current = parent;
    const { count, hasSourceFile } = inspectDirectory(current);
    if (!hasSourceFile && count > limit) {
      context.report({
        loc: HEAD,
        messageId: 'tooManyEntriesInAncestor',
        data: {
          directory: formatAncestorPath(sourceRoot, current),
          count: String(count),
          limit: String(limit),
        },
      });
    }
  }
}

function audit(context: Context, limit: number): void {
  const { filename } = context;
  if (!filename || filename === '<input>' || filename === '<text>') {
    return;
  }
  const dir = path.dirname(path.resolve(filename));
  const sourceRoot = findContainingSourceRoot(dir);
  if (sourceRoot === undefined) {
    return;
  }
  const { count } = inspectDirectory(dir);
  if (count > limit) {
    context.report({
      loc: HEAD,
      messageId: 'tooManyEntries',
      data: { count: String(count), limit: String(limit) },
    });
  }
  auditAncestors(context, dir, sourceRoot, limit);
}

/**
 * Limits how many TypeScript source files and subdirectories a directory under an Angular project sourceRoot may hold.
 */
export const maxDirectoryEntries = createRule<Options, MessageIds>({
  name: 'max-directory-entries',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Limits the number of TypeScript source files and subdirectories in a directory under an Angular project sourceRoot.',
    },
    messages: {
      tooManyEntries:
        'This directory has {{count}} entries (at most {{limit}} allowed). Group related files into subdirectories',
      tooManyEntriesInAncestor:
        'Ancestor directory "{{directory}}" under sourceRoot has {{count}} entries (at most {{limit}} allowed). Group related entries into subdirectories',
    },
    schema: [
      {
        type: 'object',
        properties: { maxEntries: { type: 'integer', minimum: 1 } },
        additionalProperties: false,
      },
    ],
  },
  defaultOptions: [{}],
  create(context) {
    const limit = context.options[0]?.maxEntries ?? ENTRY_LIMIT;
    return { Program: () => audit(context, limit) };
  },
});
