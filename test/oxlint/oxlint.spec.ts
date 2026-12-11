import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const oxlintBin = path.join(root, 'node_modules/.bin/oxlint');
const distEntry = path.join(root, 'dist/index.js');
const angularEslintEntry = createRequire(import.meta.url).resolve('@angular-eslint/eslint-plugin');
const angularEslintTemplateEntry = createRequire(import.meta.url).resolve(
  '@angular-eslint/eslint-plugin-template',
);

interface Diagnostic {
  code?: string;
  filename: string;
  message: string;
}

function runOxlint(
  cwd: string,
  args: string[],
  config = '.oxlintrc.json',
): { status: number | null; diagnostics: Diagnostic[] } {
  const result = spawnSync(oxlintBin, ['-c', config, '--format', 'json', ...args], {
    cwd,
    encoding: 'utf-8',
  });
  const { diagnostics } = JSON.parse(result.stdout) as { diagnostics: Diagnostic[] };
  return { status: result.status, diagnostics };
}

describe('oxlint jsPlugins compatibility', () => {
  let diagnostics: Diagnostic[] = [];

  beforeAll(() => {
    // The fixtures load the built plugin from dist/, so build it first
    execFileSync('pnpm', ['build'], { cwd: root, stdio: 'pipe' });
    ({ diagnostics } = runOxlint(here, ['fixtures']));
  }, 120_000);

  it('loads every enabled rule without internal errors', () => {
    const internal = diagnostics.filter((d) => !d.code?.startsWith('stoic-angular('));
    expect(internal).toEqual([]);
  });

  it('reports call-or-pass', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(call-or-pass)' && d.filename.startsWith('fixtures/call-or-pass/'),
    );
    expect(reports).toHaveLength(1);
  });

  it('reports max-function-lines', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(max-function-lines)' &&
        d.filename.startsWith('fixtures/max-function-lines/'),
    );
    expect(reports).toHaveLength(1);
  });

  it('reports if-only-at-start', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(if-only-at-start)' &&
        d.filename.startsWith('fixtures/if-only-at-start/'),
    );
    expect(reports).toHaveLength(1);
  });

  it('reports no-change-hooks for a component and a directive, but not a pipe', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-change-hooks)' &&
        d.filename.startsWith('fixtures/no-change-hooks/'),
    );
    expect(reports).toHaveLength(4);
  });

  it('reports no-class-inheritance', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-class-inheritance)' &&
        d.filename.startsWith('fixtures/no-class-inheritance/'),
    );
    expect(reports).toHaveLength(1);
  });

  it('reports no-custom-pipe for a declaration and a class expression', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-custom-pipe)' &&
        d.filename.startsWith('fixtures/no-custom-pipe/'),
    );
    expect(reports).toHaveLength(2);
  });

  it('reports no-declarable-accessor for a component, a directive and a pipe', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-declarable-accessor)' &&
        d.filename.startsWith('fixtures/no-declarable-accessor/'),
    );
    expect(reports).toHaveLength(3);
  });

  it('reports no-declarable-http-client', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-declarable-http-client)' &&
        d.filename.startsWith('fixtures/no-declarable-http-client/'),
    );
    expect(reports).toHaveLength(1);
  });

  it('reports no-declarable-private-method for a component, a directive and a pipe', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-declarable-private-method)' &&
        d.filename.startsWith('fixtures/no-declarable-private-method/'),
    );
    expect(reports).toHaveLength(3);
  });

  it('reports only plugin errors when no-detect-changes is enabled alongside no-else', () => {
    const { diagnostics: reports } = runOxlint(
      here,
      ['fixtures/no-detect-changes', 'fixtures/no-else'],
      '.oxlintrc-no-detect-changes.json',
    );
    expect(reports).toHaveLength(2);
    for (const filename of ['fixtures/no-detect-changes/sample.ts', 'fixtures/no-else/sample.ts']) {
      expect(reports).toContainEqual(
        expect.objectContaining({
          filename,
          message: expect.stringMatching(/^Error running JS plugin\..*requires type information/s),
        }),
      );
    }
  });

  it('reports no-declarable-suffix for named, namespace and bare decorators on declarations and named class expressions', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-declarable-suffix)' &&
        d.filename.startsWith('fixtures/no-declarable-suffix/'),
    );
    expect(reports).toHaveLength(6);
  });

  it('reports no-else', () => {
    const reports = diagnostics.filter(
      (d) => d.code === 'stoic-angular(no-else)' && d.filename.startsWith('fixtures/no-else/'),
    );
    expect(reports).toHaveLength(1);
  });

  it('reports no-extra-exports for each export besides the first decorated class', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-extra-exports)' &&
        d.filename.startsWith('fixtures/no-extra-exports/'),
    );
    expect(reports).toHaveLength(2);
  });

  it('reports no-inline-styles', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-inline-styles)' &&
        d.filename.startsWith('fixtures/no-inline-styles/'),
    );
    expect(reports).toHaveLength(1);
  });

  it('reports no-inline-union in a signature and a type argument, but not in a type alias', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-inline-union)' &&
        d.filename.startsWith('fixtures/no-inline-union/'),
    );
    expect(reports).toHaveLength(2);
  });

  it('reports no-legacy-animations for legacy animation imports, re-exports, dynamic imports, and import types, but not @angular/platform-browser', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-legacy-animations)' &&
        d.filename.startsWith('fixtures/no-legacy-animations/'),
    );
    expect(reports).toHaveLength(11);
  });

  it('reports no-legacy-forms for @angular/forms imports, re-exports, dynamic imports, and import types, but not subpaths', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-legacy-forms)' &&
        d.filename.startsWith('fixtures/no-legacy-forms/'),
    );
    expect(reports).toHaveLength(8);
  });

  it('reports no-legacy-http for legacy @angular/common/http imports, re-exports, namespace and require members, destructuring, dynamic imports, and import types, while allowing modern APIs', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-legacy-http)' &&
        d.filename.startsWith('fixtures/no-legacy-http/'),
    );
    expect(reports).toHaveLength(17);
  });

  it('reports no-pipe-injection for inject(), constructor parameters, @Inject(), provider entries and provider objects, but not imports', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-pipe-injection)' &&
        d.filename.startsWith('fixtures/no-pipe-injection/'),
    );
    expect(reports).toHaveLength(5);
  });

  it('replaces stoic-angular diagnostics on every file when no-effect-signal-write is enabled', () => {
    const work = mkdtempSync(path.join(tmpdir(), 'stoic-oxlint-typed-'));
    try {
      function configure(rules: Record<string, 'error'>): void {
        writeFileSync(path.join(work, '.oxlintrc.json'), JSON.stringify({
          jsPlugins: [{ name: 'stoic-angular', specifier: distEntry }],
          rules,
        }));
      }

      const files = ['branch.ts', 'effect.ts'];
      cpSync(path.join(here, 'fixtures/no-else/sample.ts'), path.join(work, 'branch.ts'));
      cpSync(path.join(here, 'fixtures/no-effect-signal-write/sample.ts'), path.join(work, 'effect.ts'));
      configure({ 'stoic-angular/no-else': 'error' });
      const baseline = runOxlint(work, files);
      expect(baseline.diagnostics).toEqual([
        expect.objectContaining({ code: 'stoic-angular(no-else)', filename: 'branch.ts' }),
      ]);

      configure({ 'stoic-angular/no-else': 'error', 'stoic-angular/no-effect-signal-write': 'error' });
      const { status, diagnostics: reports } = runOxlint(work, files);
      expect(status).toBe(1);
      expect(reports.map((report) => report.filename).sort()).toEqual(files);
      for (const report of reports) {
        expect(report.code).toBeUndefined();
        expect(report.message).toMatch(/^Error running JS plugin\./);
        expect(report.message).toContain('requires type information');
      }
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  });

  it('reports no-switch', () => {
    const reports = diagnostics.filter(
      (d) => d.code === 'stoic-angular(no-switch)' && d.filename.startsWith('fixtures/no-switch/'),
    );
    expect(reports).toHaveLength(1);
  });

  it('reports no-template-url (context.filename and node:fs)', () => {
    const reports = diagnostics.filter(
      (d) =>
        d.code === 'stoic-angular(no-template-url)' &&
        d.filename.startsWith('fixtures/no-template-url/'),
    );
    expect(reports).toHaveLength(1);
  });

  describe('--fix', () => {
    let work = '';

    beforeAll(() => {
      work = mkdtempSync(path.join(tmpdir(), 'stoic-oxlint-'));
      cpSync(path.join(here, 'fixtures'), path.join(work, 'fixtures'), { recursive: true });
      const config = readFileSync(path.join(here, '.oxlintrc.json'), 'utf-8');
      writeFileSync(
        path.join(work, '.oxlintrc.json'),
        config.replace('../../dist/index.js', distEntry),
      );
    });

    afterAll(() => {
      rmSync(work, { recursive: true, force: true });
    });

    it('rewrites templateUrl to an inline template with no-template-url', () => {
      const target = 'fixtures/no-template-url';
      runOxlint(work, ['--fix', target]);
      const fixed = readFileSync(path.join(work, target, 'sample.component.ts'), 'utf-8');
      expect(fixed).toContain('template: `');
      expect(fixed).toContain('<p>Hello</p>');
      expect(fixed).not.toContain('templateUrl');
    });
  });

  describe('@angular-eslint/prefer-signals', () => {
    let work = '';
    const sampleSource = [
      "import { Component, Input, ViewChild, signal } from '@angular/core';",
      "@Component({ selector: 'app-sample', template: '' })",
      'export class SampleComponent {',
      "  @Input() value = '';",
      "  @ViewChild('el') el: unknown;",
      '  count = signal(0);',
      '}',
      '',
    ].join('\n');

    beforeAll(() => {
      work = mkdtempSync(path.join(tmpdir(), 'stoic-oxlint-ng-'));
      writeFileSync(path.join(work, 'sample.component.ts'), sampleSource);
    });

    afterAll(() => {
      rmSync(work, { recursive: true, force: true });
    });

    it('is not re-exported under stoic-angular rules', async () => {
      const built = (await import(distEntry)) as { default: { rules: Record<string, unknown> } };
      expect(built.default.rules).not.toHaveProperty('prefer-signals');
      expect(built.default.rules).not.toHaveProperty('@angular-eslint/prefer-signals');
    });

    it('reports @Input(), @ViewChild(), and non-readonly signals under default options', () => {
      writeFileSync(
        path.join(work, '.oxlintrc.json'),
        JSON.stringify({
          jsPlugins: [{ name: '@angular-eslint', specifier: angularEslintEntry }],
          rules: { '@angular-eslint/prefer-signals': 'error' },
        }),
      );
      const { diagnostics: reports } = runOxlint(work, ['sample.component.ts']);
      expect(reports.every((d) => d.code === '@angular-eslint(prefer-signals)')).toBe(true);
      expect(reports).toHaveLength(3);
      expect(reports.some((d) => d.message.includes('@Input()'))).toBe(true);
      expect(reports.some((d) => d.message.includes('ViewChild'))).toBe(true);
      expect(reports.some((d) => d.message.includes('readonly'))).toBe(true);
    });

    it('fails with a type-information error when useTypeChecking is true', () => {
      writeFileSync(
        path.join(work, '.oxlintrc.json'),
        JSON.stringify({
          jsPlugins: [{ name: '@angular-eslint', specifier: angularEslintEntry }],
          rules: { '@angular-eslint/prefer-signals': ['error', { useTypeChecking: true }] },
        }),
      );
      const { diagnostics: reports } = runOxlint(work, ['sample.component.ts']);
      expect(reports.some((d) => d.message.includes('requires type information'))).toBe(true);
    });
  });

  describe('@angular-eslint additional rules', () => {
    let work = '';
    const sampleSource = [
      "import { Component, EventEmitter, HostBinding, HostListener, Injectable, Output, Pipe, PipeTransform } from '@angular/core';",
      "@Component({ selector: 'app-sample', template: '' })",
      'export class SampleComponent {',
      '  @Output() changed = new EventEmitter<void>();',
      "  @HostBinding('class.active') active = false;",
      "  @HostListener('click') onClick(): void {}",
      '}',
      "@Injectable({ providedIn: 'root' })",
      'export class SampleService {}',
      "@Pipe({ name: 'sample', pure: false })",
      'export class SamplePipe implements PipeTransform {',
      '  transform(value: string): string {',
      '    return value;',
      '  }',
      '}',
      '',
    ].join('\n');

    beforeAll(() => {
      work = mkdtempSync(path.join(tmpdir(), 'stoic-oxlint-ng-more-'));
      writeFileSync(path.join(work, 'sample.ts'), sampleSource);
    });

    afterAll(() => {
      rmSync(work, { recursive: true, force: true });
    });

    it('is not re-exported under stoic-angular rules', async () => {
      const built = (await import(distEntry)) as { default: { rules: Record<string, unknown> } };
      for (const name of [
        'prefer-output-emitter-ref',
        'prefer-host-metadata-property',
        'prefer-service-decorator',
        'no-pipe-impure',
      ]) {
        expect(built.default.rules).not.toHaveProperty(name);
        expect(built.default.rules).not.toHaveProperty(`@angular-eslint/${name}`);
      }
    });

    it('reports prefer-output-emitter-ref, prefer-host-metadata-property, prefer-service-decorator, and no-pipe-impure', () => {
      writeFileSync(
        path.join(work, '.oxlintrc.json'),
        JSON.stringify({
          jsPlugins: [{ name: '@angular-eslint', specifier: angularEslintEntry }],
          rules: {
            '@angular-eslint/prefer-output-emitter-ref': 'error',
            '@angular-eslint/prefer-host-metadata-property': 'error',
            '@angular-eslint/prefer-service-decorator': 'error',
            '@angular-eslint/no-pipe-impure': 'error',
          },
        }),
      );
      const { diagnostics: reports } = runOxlint(work, ['sample.ts']);
      expect(reports.filter((d) => d.code === '@angular-eslint(prefer-output-emitter-ref)')).toHaveLength(1);
      expect(
        reports.filter((d) => d.code === '@angular-eslint(prefer-host-metadata-property)'),
      ).toHaveLength(2);
      expect(reports.filter((d) => d.code === '@angular-eslint(prefer-service-decorator)')).toHaveLength(1);
      expect(reports.filter((d) => d.code === '@angular-eslint(no-pipe-impure)')).toHaveLength(1);
      expect(reports).toHaveLength(5);
    });

    it('rewrites @Injectable({ providedIn: "root" }) to @Service() with --fix', () => {
      const fixFile = path.join(work, 'fix-service.ts');
      writeFileSync(
        fixFile,
        [
          "import { Injectable } from '@angular/core';",
          "@Injectable({ providedIn: 'root' })",
          'export class FixService {}',
          '',
        ].join('\n'),
      );
      writeFileSync(
        path.join(work, '.oxlintrc.json'),
        JSON.stringify({
          jsPlugins: [{ name: '@angular-eslint', specifier: angularEslintEntry }],
          rules: {
            '@angular-eslint/prefer-service-decorator': 'error',
          },
        }),
      );
      runOxlint(work, ['--fix', 'fix-service.ts']);
      const fixed = readFileSync(fixFile, 'utf-8');
      expect(fixed).toContain("import { Service } from '@angular/core';");
      expect(fixed).toContain('@Service()');
      expect(fixed).not.toContain('Injectable');
    });
  });

  describe('@angular-eslint/template/prefer-self-closing-tags', () => {
    let work = '';
    const sampleSource = [
      "import { Component } from '@angular/core';",
      "@Component({ selector: 'app-sample', template: '<app-foo></app-foo>' })",
      'export class SampleComponent {}',
      '',
    ].join('\n');

    beforeAll(() => {
      work = mkdtempSync(path.join(tmpdir(), 'stoic-oxlint-ng-tpl-'));
      writeFileSync(path.join(work, 'sample.component.ts'), sampleSource);
      writeFileSync(path.join(work, 'sample.html'), '<app-foo></app-foo>\n');
      writeFileSync(
        path.join(work, '.oxlintrc.json'),
        JSON.stringify({
          jsPlugins: [{ name: '@angular-eslint/template', specifier: angularEslintTemplateEntry }],
          rules: { '@angular-eslint/template/prefer-self-closing-tags': 'error' },
        }),
      );
    });

    afterAll(() => {
      rmSync(work, { recursive: true, force: true });
    });

    it('is not re-exported under stoic-angular rules', async () => {
      const built = (await import(distEntry)) as { default: { rules: Record<string, unknown> } };
      expect(built.default.rules).not.toHaveProperty('prefer-self-closing-tags');
      expect(built.default.rules).not.toHaveProperty('@angular-eslint/template/prefer-self-closing-tags');
    });

    it('skips .html files because oxlint does not lint HTML templates', () => {
      const result = spawnSync(
        oxlintBin,
        ['-c', '.oxlintrc.json', '--format', 'json', 'sample.html'],
        { cwd: work, encoding: 'utf-8' },
      );
      expect(result.stdout).toContain('No files found to lint');
      const jsonStart = result.stdout.indexOf('{');
      const parsed = JSON.parse(result.stdout.slice(jsonStart)) as {
        diagnostics: Diagnostic[];
        number_of_files: number;
      };
      expect(parsed.number_of_files).toBe(0);
      expect(parsed.diagnostics).toEqual([]);
    });

    it('fails on .ts files because oxlint cannot run @angular-eslint/template-parser or extract inline templates', () => {
      const { diagnostics: reports } = runOxlint(work, ['sample.component.ts']);
      expect(
        reports.some((d) => d.message.includes("requires '@angular-eslint/template-parser'")),
      ).toBe(true);
    });
  });
});
