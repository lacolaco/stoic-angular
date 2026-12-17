import * as fs from 'node:fs';
import * as path from 'node:path';
import { type TSESLint } from '@typescript-eslint/utils';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'tooManyEntries';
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

function isInScope(dir: string): boolean {
  return findSourceRoots(dir).some((root) => isUnder(dir, root));
}

function isCounted(entry: fs.Dirent): boolean {
  const source = entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts');
  return entry.isDirectory() || source;
}

function tally(dir: string): number {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter(isCounted).length;
  } catch {
    return 0;
  }
}

function audit(context: Context, limit: number): void {
  const { filename } = context;
  if (!filename || filename === '<input>' || filename === '<text>') {
    return;
  }
  const dir = path.dirname(path.resolve(filename));
  if (!isInScope(dir)) {
    return;
  }
  const count = tally(dir);
  if (count > limit) {
    context.report({
      loc: HEAD,
      messageId: 'tooManyEntries',
      data: { count: String(count), limit: String(limit) },
    });
  }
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
