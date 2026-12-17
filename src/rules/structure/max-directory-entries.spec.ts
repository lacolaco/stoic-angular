import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';
import { maxDirectoryEntries } from './max-directory-entries';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function createTempDir(prefix = 'stoic-max-dir-entries-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function writeFiles(dir: string, files: readonly string[]): void {
  fs.mkdirSync(dir, { recursive: true });
  for (const name of files) {
    fs.writeFileSync(path.join(dir, name), 'export {};\n');
  }
}

function createDirs(dir: string, names: readonly string[]): void {
  fs.mkdirSync(dir, { recursive: true });
  for (const name of names) {
    fs.mkdirSync(path.join(dir, name), { recursive: true });
  }
}

function tsFiles(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `file-${i}.ts`);
}

function writeAngularJson(workspaceDir: string, projects: Record<string, unknown>): void {
  fs.mkdirSync(workspaceDir, { recursive: true });
  fs.writeFileSync(path.join(workspaceDir, 'angular.json'), JSON.stringify({ version: 1, projects }));
}

function createSingleProjectWorkspace(): {
  root: string;
  src: string;
  okApp: string;
  tooManyApp: string;
  mixedOk: string;
  subdirsOk: string;
  subdirsTooMany: string;
  outsideSrcSibling: string;
} {
  const root = createTempDir();
  writeAngularJson(root, { app: { sourceRoot: 'src' } });

  const src = path.join(root, 'src');
  writeFiles(src, tsFiles(7));

  const okApp = path.join(src, 'ok-app');
  writeFiles(okApp, tsFiles(7));

  const tooManyApp = path.join(src, 'too-many-app');
  writeFiles(tooManyApp, tsFiles(8));

  const mixedOk = path.join(src, 'mixed-ok');
  writeFiles(mixedOk, [
    ...tsFiles(7),
    'file-0.spec.ts',
    'file-1.spec.ts',
    'styles.css',
    'template.html',
    'config.json',
  ]);

  const subdirsOk = path.join(src, 'subdirs-ok');
  writeFiles(subdirsOk, tsFiles(4));
  createDirs(subdirsOk, ['sub-a', 'sub-b', 'sub-c']);

  const subdirsTooMany = path.join(src, 'subdirs-too-many');
  writeFiles(subdirsTooMany, tsFiles(5));
  createDirs(subdirsTooMany, ['sub-a', 'sub-b', 'sub-c']);

  const outsideSrcSibling = path.join(root, 'src-extra');
  writeFiles(outsideSrcSibling, tsFiles(10));

  writeFiles(root, ['eslint.config.ts', ...tsFiles(8)]);

  return {
    root,
    src,
    okApp,
    tooManyApp,
    mixedOk,
    subdirsOk,
    subdirsTooMany,
    outsideSrcSibling,
  };
}

function createSourceRootOkWorkspace(): { src: string } {
  const root = createTempDir();
  writeAngularJson(root, { app: { sourceRoot: 'src' } });
  const src = path.join(root, 'src');
  writeFiles(src, tsFiles(5));
  createDirs(src, ['app', 'shared']);
  return { src };
}

function createSourceRootOverLimitWorkspace(): { src: string } {
  const root = createTempDir();
  writeAngularJson(root, { app: { sourceRoot: 'src' } });
  const src = path.join(root, 'src');
  writeFiles(src, tsFiles(6));
  createDirs(src, ['app', 'shared']);
  return { src };
}

function createMultiProjectWorkspace(): {
  projectAFeature: string;
  projectAOutsideSrc: string;
  projectBFeature: string;
  e2eDir: string;
} {
  const root = createTempDir();
  writeAngularJson(root, {
    a: { sourceRoot: 'projects/a/src' },
    b: { sourceRoot: 'projects/b/src' },
    e2e: { root: 'projects/e2e' },
  });

  const projectAFeature = path.join(root, 'projects/a/src/feature');
  writeFiles(projectAFeature, tsFiles(7));

  const projectAOutsideSrc = path.join(root, 'projects/a/scripts');
  writeFiles(projectAOutsideSrc, tsFiles(9));

  const projectBFeature = path.join(root, 'projects/b/src/feature');
  writeFiles(projectBFeature, tsFiles(8));

  const e2eDir = path.join(root, 'projects/e2e/specs');
  writeFiles(e2eDir, tsFiles(10));

  return { projectAFeature, projectAOutsideSrc, projectBFeature, e2eDir };
}

function createNoAngularJsonDir(): string {
  const dir = createTempDir();
  writeFiles(dir, tsFiles(10));
  return dir;
}

function createMalformedAngularJsonDir(): string {
  const root = createTempDir();
  fs.writeFileSync(path.join(root, 'angular.json'), '{not valid json');
  const src = path.join(root, 'src');
  writeFiles(src, tsFiles(10));
  return src;
}

function createNestedAngularJsonWorkspace(): { innerOutside: string; innerSrc: string } {
  const outer = createTempDir();
  writeAngularJson(outer, { outer: { sourceRoot: '.' } });
  const inner = path.join(outer, 'packages/inner');
  writeAngularJson(inner, { inner: { sourceRoot: 'src' } });

  const innerOutside = path.join(inner, 'tools');
  writeFiles(innerOutside, tsFiles(9));

  const innerSrc = path.join(inner, 'src');
  writeFiles(innerSrc, tsFiles(8));

  return { innerOutside, innerSrc };
}

const single = createSingleProjectWorkspace();
const sourceRootOk = createSourceRootOkWorkspace();
const sourceRootOver = createSourceRootOverLimitWorkspace();
const multi = createMultiProjectWorkspace();
const noAngularJsonDir = createNoAngularJsonDir();
const malformedDir = createMalformedAngularJsonDir();
const nested = createNestedAngularJsonWorkspace();

const tester = new RuleTester();

tester.run('max-directory-entries', maxDirectoryEntries, {
  valid: [
    {
      name: 'allows exactly 7 .ts files in a directory under sourceRoot',
      code: 'export {};',
      filename: path.join(single.okApp, 'file-0.ts'),
    },
    {
      name: 'allows sourceRoot itself when it has 7 entries',
      code: 'export {};',
      filename: path.join(sourceRootOk.src, 'file-0.ts'),
    },
    {
      name: 'does not count .spec.ts, .css, .html, or other non-.ts files',
      code: 'export {};',
      filename: path.join(single.mixedOk, 'file-0.ts'),
    },
    {
      name: 'counts subdirectories alongside .ts files up to 7',
      code: 'export {};',
      filename: path.join(single.subdirsOk, 'file-0.ts'),
    },
    {
      name: 'ignores files outside sourceRoot in the workspace root',
      code: 'export {};',
      filename: path.join(single.root, 'eslint.config.ts'),
    },
    {
      name: 'ignores directories whose path only shares a prefix with sourceRoot',
      code: 'export {};',
      filename: path.join(single.outsideSrcSibling, 'file-0.ts'),
    },
    {
      name: 'allows project A under multi-project workspace when count is within limit',
      code: 'export {};',
      filename: path.join(multi.projectAFeature, 'file-0.ts'),
    },
    {
      name: 'ignores files outside sourceRoot inside a multi-project workspace',
      code: 'export {};',
      filename: path.join(multi.projectAOutsideSrc, 'file-0.ts'),
    },
    {
      name: 'ignores projects that do not declare sourceRoot',
      code: 'export {};',
      filename: path.join(multi.e2eDir, 'file-0.ts'),
    },
    {
      name: 'ignores files with no angular.json above them',
      code: 'export {};',
      filename: path.join(noAngularJsonDir, 'file-0.ts'),
    },
    {
      name: 'ignores files when angular.json is malformed',
      code: 'export {};',
      filename: path.join(malformedDir, 'file-0.ts'),
    },
    {
      name: 'uses only the nearest angular.json when nested workspaces exist',
      code: 'export {};',
      filename: path.join(nested.innerOutside, 'file-0.ts'),
    },
    {
      name: 'allows 8 entries when maxEntries is raised to 8',
      code: 'export {};',
      filename: path.join(single.tooManyApp, 'file-0.ts'),
      options: [{ maxEntries: 8 }],
    },
  ],
  invalid: [
    {
      name: 'reports when a directory under sourceRoot has 8 .ts files',
      code: 'export {};',
      filename: path.join(single.tooManyApp, 'file-0.ts'),
      errors: [
        {
          messageId: 'tooManyEntries',
          data: { count: '8', limit: '7' },
          line: 1,
          column: 1,
        },
      ],
    },
    {
      name: 'reports when sourceRoot itself exceeds 7 entries',
      code: 'export {};',
      filename: path.join(sourceRootOver.src, 'file-0.ts'),
      errors: [
        {
          messageId: 'tooManyEntries',
          data: { count: '8', limit: '7' },
          line: 1,
          column: 1,
        },
      ],
    },
    {
      name: 'counts subdirectories when checking against the limit',
      code: 'export {};',
      filename: path.join(single.subdirsTooMany, 'file-0.ts'),
      errors: [
        {
          messageId: 'tooManyEntries',
          data: { count: '8', limit: '7' },
          line: 1,
          column: 1,
        },
      ],
    },
    {
      name: 'reports on project B in a multi-project workspace',
      code: 'export {};',
      filename: path.join(multi.projectBFeature, 'file-0.ts'),
      errors: [
        {
          messageId: 'tooManyEntries',
          data: { count: '8', limit: '7' },
          line: 1,
          column: 1,
        },
      ],
    },
    {
      name: 'reports inside the inner sourceRoot of a nested angular.json',
      code: 'export {};',
      filename: path.join(nested.innerSrc, 'file-0.ts'),
      errors: [
        {
          messageId: 'tooManyEntries',
          data: { count: '8', limit: '7' },
          line: 1,
          column: 1,
        },
      ],
    },
    {
      name: 'enforces a custom maxEntries limit',
      code: '\n\nexport const value = 1;\n',
      filename: path.join(single.okApp, 'file-0.ts'),
      options: [{ maxEntries: 3 }],
      errors: [
        {
          messageId: 'tooManyEntries',
          data: { count: '7', limit: '3' },
          line: 1,
          column: 1,
        },
      ],
    },
  ],
});
