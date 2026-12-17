import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import css from '@eslint/css';
import tsParser from '@typescript-eslint/parser';
import angular from 'angular-eslint';
import { ESLint, type Linter } from 'eslint';
import { defineConfig } from 'eslint/config';
import { afterAll, describe, expect, it } from 'vitest';
import plugin from '../../src/index';

const cwd = import.meta.dirname;

async function lintSample(settings: Parameters<typeof plugin.configure>[0]): Promise<Linter.LintMessage[]> {
  return lintWith(plugin.configure(settings), { parser: tsParser });
}

async function lintWith(
  config: Linter.Config,
  languageOptions: Linter.LanguageOptions = { parser: tsParser },
): Promise<Linter.LintMessage[]> {
  const eslint = new ESLint({
    cwd,
    overrideConfigFile: true,
    overrideConfig: defineConfig({
      files: ['**/*.ts'],
      languageOptions,
      extends: [config],
    }),
  });
  const [result] = await eslint.lintFiles(['sample.ts']);
  return result.messages;
}

const ruleId = 'stoic-angular/max-function-lines';

describe('smoke test: enabling a rule through configure in defineConfig extends', () => {
  it('reports max-function-lines only for the function over the limit', async () => {
    const messages = await lintSample({ 'max-function-lines': true });
    const reports = messages.filter((m) => m.ruleId === ruleId);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.line).toBe(1);
    expect(reports[0]?.severity).toBe(2);
    expect(messages.some((m) => m.fatal)).toBe(false);
  });

  it('applies the maxLines option', async () => {
    const strict = await lintSample({ 'max-function-lines': { maxLines: 1 } });
    expect(strict.filter((m) => m.ruleId === ruleId).map((m) => m.line)).toEqual([1, 11]);
    const loose = await lintSample({ 'max-function-lines': { maxLines: 10 } });
    expect(loose.filter((m) => m.ruleId === ruleId)).toHaveLength(0);
  });

  it('enables no rule that is not listed', async () => {
    const messages = await lintSample({});
    expect(messages.filter((m) => m.ruleId === ruleId)).toHaveLength(0);
  });

  it('reports a nested ternary only when no-nested-ternary is enabled', async () => {
    const messages = await lintSample({ 'no-nested-ternary': true });
    const reports = messages.filter((m) => m.ruleId === 'no-nested-ternary');
    expect(reports).toHaveLength(1);
    expect(reports[0]?.line).toBe(18);
    expect(reports[0]?.severity).toBe(2);
    const none = await lintSample({});
    expect(none.filter((m) => m.ruleId === 'no-nested-ternary')).toHaveLength(0);
  });

  it('applies the complexity limit when complexity is enabled', async () => {
    const messages = await lintSample({ complexity: 2 });
    const reports = messages.filter((m) => m.ruleId === 'complexity');
    expect(reports.map((m) => m.line)).toEqual([17]);
    expect(reports[0]?.severity).toBe(2);
  });

  it('reports the comma operator only when no-sequences is enabled', async () => {
    const messages = await lintSample({ 'no-sequences': true });
    const reports = messages.filter((m) => m.ruleId === 'no-sequences');
    expect(reports.map((m) => m.line)).toEqual([22]);
    const none = await lintSample({});
    expect(none.filter((m) => m.ruleId === 'no-sequences')).toHaveLength(0);
  });
});

describe('smoke test: enabling every rule through defaults in defineConfig extends', () => {
  it('reports several rules of the plugin and the core rules', async () => {
    const messages = await lintWith(plugin.defaults());
    const ruleIds = new Set(messages.map((m) => m.ruleId));
    expect(ruleIds.has(ruleId)).toBe(true);
    expect(ruleIds.has('no-nested-ternary')).toBe(true);
    expect(ruleIds.has('stoic-angular/no-legacy-http')).toBe(true);
    expect(messages.some((m) => m.fatal)).toBe(false);
  });

  it('does not report a rule that is set to false', async () => {
    const messages = await lintWith(plugin.defaults({ 'max-function-lines': false }));
    expect(messages.filter((m) => m.ruleId === ruleId)).toHaveLength(0);
    expect(messages.some((m) => m.ruleId === 'no-nested-ternary')).toBe(true);
  });

  it('applies an overridden option', async () => {
    const messages = await lintWith(plugin.defaults({ 'max-function-lines': { maxLines: 1 } }));
    expect(messages.filter((m) => m.ruleId === ruleId).map((m) => m.line)).toEqual([1, 11]);
  });

  it('enables @angular-eslint rules alongside angular.configs.tsRecommended without redefining the plugin', async () => {
    const eslint = new ESLint({
      cwd,
      overrideConfigFile: true,
      overrideConfig: defineConfig({
        files: ['**/*.ts'],
        languageOptions: { parser: tsParser },
        extends: [...angular.configs.tsRecommended, plugin.defaults()],
      }),
    });
    const [result] = await eslint.lintFiles(['component.ts']);
    const preferSignals = result.messages.filter((m) => m.ruleId === '@angular-eslint/prefer-signals');
    expect(preferSignals).toHaveLength(1);
    expect(preferSignals[0]?.line).toBe(10);
    expect(preferSignals[0]?.severity).toBe(2);
    expect(
      result.messages.filter((m) => m.ruleId === '@angular-eslint/prefer-output-emitter-ref'),
    ).toHaveLength(1);
    expect(
      result.messages.filter((m) => m.ruleId === '@angular-eslint/prefer-host-metadata-property'),
    ).toHaveLength(2);
    expect(
      result.messages.filter((m) => m.ruleId === '@angular-eslint/prefer-service-decorator'),
    ).toHaveLength(1);
    expect(result.messages.filter((m) => m.ruleId === '@angular-eslint/no-pipe-impure')).toHaveLength(1);
    expect(result.messages.find((m) => m.ruleId === 'stoic-angular/no-declarable-http-client')?.line).toBe(14);
    expect(result.messages.some((m) => m.fatal)).toBe(false);
  });

  it('does not report @angular-eslint rules when set to false in defaults', async () => {
    const eslint = new ESLint({
      cwd,
      overrideConfigFile: true,
      overrideConfig: defineConfig({
        files: ['**/*.ts'],
        languageOptions: { parser: tsParser },
        extends: [
          ...angular.configs.tsRecommended,
          plugin.defaults({
            '@angular-eslint/prefer-signals': false,
            '@angular-eslint/prefer-output-emitter-ref': false,
            '@angular-eslint/prefer-host-metadata-property': false,
            '@angular-eslint/prefer-service-decorator': false,
            '@angular-eslint/no-pipe-impure': false,
          }),
        ],
      }),
    });
    const [result] = await eslint.lintFiles(['component.ts']);
    expect(result.messages.filter((m) => m.ruleId === '@angular-eslint/prefer-signals')).toHaveLength(0);
    expect(
      result.messages.filter((m) => m.ruleId === '@angular-eslint/prefer-output-emitter-ref'),
    ).toHaveLength(0);
    expect(
      result.messages.filter((m) => m.ruleId === '@angular-eslint/prefer-host-metadata-property'),
    ).toHaveLength(0);
    expect(
      result.messages.filter((m) => m.ruleId === '@angular-eslint/prefer-service-decorator'),
    ).toHaveLength(0);
    expect(result.messages.filter((m) => m.ruleId === '@angular-eslint/no-pipe-impure')).toHaveLength(0);
  });

  it('enables @angular-eslint rules through configure', async () => {
    const eslint = new ESLint({
      cwd,
      overrideConfigFile: true,
      overrideConfig: defineConfig({
        files: ['**/*.ts'],
        languageOptions: { parser: tsParser },
        extends: [
          plugin.configure({
            '@angular-eslint/prefer-signals': true,
            '@angular-eslint/prefer-output-emitter-ref': true,
            '@angular-eslint/prefer-host-metadata-property': true,
            '@angular-eslint/prefer-service-decorator': true,
            '@angular-eslint/no-pipe-impure': true,
          }),
        ],
      }),
    });
    const [result] = await eslint.lintFiles(['component.ts']);
    const preferSignals = result.messages.filter((m) => m.ruleId === '@angular-eslint/prefer-signals');
    expect(preferSignals).toHaveLength(1);
    expect(preferSignals[0]?.line).toBe(10);
    expect(preferSignals[0]?.severity).toBe(2);
    expect(
      result.messages.filter((m) => m.ruleId === '@angular-eslint/prefer-output-emitter-ref'),
    ).toHaveLength(1);
    expect(
      result.messages.filter((m) => m.ruleId === '@angular-eslint/prefer-host-metadata-property'),
    ).toHaveLength(2);
    expect(
      result.messages.filter((m) => m.ruleId === '@angular-eslint/prefer-service-decorator'),
    ).toHaveLength(1);
    expect(result.messages.filter((m) => m.ruleId === '@angular-eslint/no-pipe-impure')).toHaveLength(1);
  });
});

describe('smoke test: templateDefaults in defineConfig extends', () => {
  const inlineTemplateBad = [
    "import { Component } from '@angular/core';",
    "@Component({ selector: 'app-sample', template: '<app-foo></app-foo>' })",
    'export class SampleComponent {}',
    '',
  ].join('\n');

  const inlineTemplateGood = [
    "import { Component } from '@angular/core';",
    "@Component({ selector: 'app-sample', template: '<app-foo />' })",
    'export class SampleComponent {}',
    '',
  ].join('\n');

  function createTemplateEslint(templateExtends: Linter.Config[]) {
    return new ESLint({
      cwd,
      overrideConfigFile: true,
      overrideConfig: defineConfig(
        {
          files: ['**/*.ts'],
          languageOptions: { parser: tsParser },
          extends: [...angular.configs.tsRecommended, plugin.defaults()],
          processor: angular.processInlineTemplates,
        },
        {
          files: ['**/*.html'],
          extends: templateExtends,
        },
      ),
    });
  }

  it('reports <app-foo></app-foo> and accepts <app-foo /> in inline templates', async () => {
    const eslint = createTemplateEslint([
      ...angular.configs.templateRecommended,
      plugin.templateDefaults(),
    ]);
    const [badResult] = await eslint.lintText(inlineTemplateBad, {
      filePath: path.join(cwd, 'component.ts'),
    });
    const badReports = badResult.messages.filter(
      (m) => m.ruleId === '@angular-eslint/template/prefer-self-closing-tags',
    );
    expect(badReports).toHaveLength(1);
    expect(badReports[0]?.severity).toBe(2);
    expect(badResult.messages.filter((m) => m.fatal)).toEqual([]);

    const [goodResult] = await eslint.lintText(inlineTemplateGood, {
      filePath: path.join(cwd, 'component.ts'),
    });
    expect(
      goodResult.messages.filter(
        (m) => m.ruleId === '@angular-eslint/template/prefer-self-closing-tags',
      ),
    ).toHaveLength(0);
    expect(goodResult.messages.some((m) => m.fatal)).toBe(false);
  });

  it('works in both orders with angular.configs.templateRecommended without redefining the plugin, and lints .html files', async () => {
    const eslintAfter = createTemplateEslint([
      ...angular.configs.templateRecommended,
      plugin.templateDefaults(),
    ]);
    const eslintBefore = createTemplateEslint([
      plugin.templateDefaults(),
      ...angular.configs.templateRecommended,
    ]);

    for (const eslint of [eslintAfter, eslintBefore]) {
      const [badHtml] = await eslint.lintText('<app-foo></app-foo>\n', {
        filePath: path.join(cwd, 'sample.html'),
      });
      expect(
        badHtml.messages.filter(
          (m) => m.ruleId === '@angular-eslint/template/prefer-self-closing-tags',
        ),
      ).toHaveLength(1);
      expect(badHtml.messages.some((m) => m.fatal)).toBe(false);

      const [goodHtml] = await eslint.lintText('<app-foo />\n', {
        filePath: path.join(cwd, 'sample.html'),
      });
      expect(
        goodHtml.messages.filter(
          (m) => m.ruleId === '@angular-eslint/template/prefer-self-closing-tags',
        ),
      ).toHaveLength(0);

      const [inlineBad] = await eslint.lintText(inlineTemplateBad, {
        filePath: path.join(cwd, 'component.ts'),
      });
      expect(
        inlineBad.messages.filter(
          (m) => m.ruleId === '@angular-eslint/template/prefer-self-closing-tags',
        ),
      ).toHaveLength(1);
    }
  });

  it('does not report when @angular-eslint/template/prefer-self-closing-tags is set to false', async () => {
    const eslint = createTemplateEslint([
      ...angular.configs.templateRecommended,
      plugin.templateDefaults({ '@angular-eslint/template/prefer-self-closing-tags': false }),
    ]);
    const [result] = await eslint.lintText(inlineTemplateBad, {
      filePath: path.join(cwd, 'component.ts'),
    });
    expect(
      result.messages.filter(
        (m) => m.ruleId === '@angular-eslint/template/prefer-self-closing-tags',
      ),
    ).toHaveLength(0);
  });

  describe('require-form-root', () => {
    const ruleId = 'stoic-angular/require-form-root';
    const inlineForm = (formTag: string) =>
      [
        "import { Component } from '@angular/core';",
        '@Component({',
        "  selector: 'app-profile',",
        `  template: \`${formTag}<input [formField]="f.name" /></form>\`,`,
        '})',
        'export class ProfileComponent {}',
        '',
      ].join('\n');

    it('reports a form without [formRoot] in .html files and inline templates while defaults() lints the .ts file', async () => {
      const eslint = createTemplateEslint([...angular.configs.templateRecommended, plugin.templateDefaults()]);

      const [badHtml] = await eslint.lintText('<form>\n  <input [formField]="f.name" />\n</form>\n', {
        filePath: path.join(cwd, 'sample.html'),
      });
      const htmlReports = badHtml.messages.filter((m) => m.ruleId === ruleId);
      expect(htmlReports).toHaveLength(1);
      expect(htmlReports[0]?.line).toBe(1);
      expect(htmlReports[0]?.severity).toBe(2);
      expect(badHtml.messages.some((m) => m.fatal)).toBe(false);

      const [goodHtml] = await eslint.lintText('<form [formRoot]="f"><input [formField]="f.name" /></form>\n', {
        filePath: path.join(cwd, 'sample.html'),
      });
      expect(goodHtml.messages.filter((m) => m.ruleId === ruleId)).toHaveLength(0);

      const [badInline] = await eslint.lintText(inlineForm('<form>'), {
        filePath: path.join(cwd, 'component.ts'),
      });
      const inlineReports = badInline.messages.filter((m) => m.ruleId === ruleId);
      expect(inlineReports).toHaveLength(1);
      expect(inlineReports[0]?.line).toBe(4);
      expect(badInline.messages.some((m) => m.ruleId === 'stoic-angular/no-declarable-suffix')).toBe(true);
      expect(badInline.messages.some((m) => m.fatal)).toBe(false);

      const [goodInline] = await eslint.lintText(inlineForm('<form [formRoot]="f">'), {
        filePath: path.join(cwd, 'component.ts'),
      });
      expect(goodInline.messages.filter((m) => m.ruleId === ruleId)).toHaveLength(0);
    });

    it('works with templateDefaults() before angular.configs.templateRecommended', async () => {
      const eslint = createTemplateEslint([plugin.templateDefaults(), ...angular.configs.templateRecommended]);
      const [result] = await eslint.lintText('<form><input [formField]="f.name" /></form>\n', {
        filePath: path.join(cwd, 'sample.html'),
      });
      expect(result.messages.filter((m) => m.ruleId === ruleId)).toHaveLength(1);
      expect(result.messages.some((m) => m.fatal)).toBe(false);
    });

    it('does not report when require-form-root is set to false', async () => {
      const eslint = createTemplateEslint([
        ...angular.configs.templateRecommended,
        plugin.templateDefaults({ 'require-form-root': false }),
      ]);
      const [html] = await eslint.lintText('<form><input [formField]="f.name" /></form>\n', {
        filePath: path.join(cwd, 'sample.html'),
      });
      expect(html.messages.filter((m) => m.ruleId === ruleId)).toHaveLength(0);
      const [inline] = await eslint.lintText(inlineForm('<form>'), { filePath: path.join(cwd, 'component.ts') });
      expect(inline.messages.filter((m) => m.ruleId === ruleId)).toHaveLength(0);
    });
  });
});

describe('smoke test: cssDefaults in defineConfig extends', () => {
  const ruleId = 'stoic-angular/no-hardcoded-color';

  function createEslint(cssExtends: Linter.Config[]) {
    return new ESLint({
      cwd,
      overrideConfigFile: true,
      overrideConfig: defineConfig(
        {
          files: ['**/*.ts'],
          languageOptions: { parser: tsParser },
          extends: [...angular.configs.tsRecommended, plugin.defaults()],
          processor: angular.processInlineTemplates,
        },
        {
          files: ['**/*.html'],
          extends: [...angular.configs.templateRecommended, plugin.templateDefaults()],
        },
        {
          files: ['**/*.css'],
          plugins: { css },
          language: 'css/css',
          extends: cssExtends,
        },
      ),
    });
  }

  it('reports hardcoded colors and lengths in .css files next to the TypeScript and template blocks', async () => {
    const eslint = createEslint([plugin.cssDefaults()]);
    const [result] = await eslint.lintText(
      '@layer base {\n  :root {\n    --accent: #e40046;\n    --space: 8px;\n  }\n  .title {\n    color: red;\n    border: 1px solid var(--accent);\n    background: rgb(0 0 0 / 10%);\n    margin: var(--space);\n  }\n}\n',
      { filePath: path.join(cwd, 'src/app/title.css') },
    );
    const colorReports = result.messages.filter((m) => m.ruleId === ruleId);
    expect(colorReports.map((m) => m.line)).toEqual([7, 9]);
    expect(colorReports[0]?.severity).toBe(2);
    const lengthReports = result.messages.filter((m) => m.ruleId === 'stoic-angular/no-hardcoded-length');
    expect(lengthReports.map((m) => m.line)).toEqual([8]);
    expect(lengthReports[0]?.severity).toBe(2);
    expect(result.messages.some((m) => m.fatal)).toBe(false);
    expect(
      result.messages.filter(
        (m) => m.ruleId !== ruleId && m.ruleId !== 'stoic-angular/no-hardcoded-length',
      ),
    ).toEqual([]);

    const [ts] = await eslint.lintFiles(['sample.ts']);
    expect(ts.messages.some((m) => m.ruleId === 'stoic-angular/max-function-lines')).toBe(true);
    expect(ts.messages.some((m) => m.ruleId === ruleId)).toBe(false);

    const [html] = await eslint.lintText('<form><input [formField]="f.name" /></form>\n', {
      filePath: path.join(cwd, 'sample.html'),
    });
    expect(html.messages.filter((m) => m.ruleId === 'stoic-angular/require-form-root')).toHaveLength(1);
  });

  it('reports style rules outside a layer, unnamed layers, imports without layer() and !important', async () => {
    const eslint = createEslint([plugin.cssDefaults()]);
    const [result] = await eslint.lintText(
      '@import url("theme.css");\n.title {\n  color: var(--text) !important;\n}\n@layer {\n  .card {\n    color: var(--text);\n  }\n}\n',
      { filePath: path.join(cwd, 'src/app/title.css') },
    );
    expect(result.messages.some((m) => m.fatal)).toBe(false);
    expect(result.messages.map((m) => [m.ruleId, m.line, m.severity])).toEqual([
      ['css/use-layers', 1, 2],
      ['css/use-layers', 2, 2],
      ['css/no-important', 3, 2],
      ['css/use-layers', 5, 2],
    ]);
  });

  it('does not report a stylesheet whose rules are all in named layers', async () => {
    const eslint = createEslint([plugin.cssDefaults()]);
    const [result] = await eslint.lintText(
      '@layer base, components;\n@import url("theme.css") layer(base);\n@layer base {\n  :root {\n    --text: #333;\n  }\n}\n@layer components {\n  :host {\n    display: block;\n  }\n  .title {\n    color: var(--text);\n  }\n}\n',
      { filePath: path.join(cwd, 'src/app/title.css') },
    );
    expect(result.messages).toEqual([]);
  });

  it('applies the options of css/use-layers', async () => {
    const eslint = createEslint([plugin.cssDefaults({ 'css/use-layers': { layerNamePattern: '^app-' } })]);
    const [result] = await eslint.lintText('@layer base {\n  a {\n    color: var(--text);\n  }\n}\n', {
      filePath: path.join(cwd, 'src/styles.css'),
    });
    expect(result.messages.map((m) => [m.ruleId, m.messageId])).toEqual([['css/use-layers', 'layerNameMismatch']]);
  });

  it('does not report css/use-layers or css/no-important when set to false', async () => {
    const eslint = createEslint([plugin.cssDefaults({ 'css/use-layers': false, 'css/no-important': false })]);
    const [result] = await eslint.lintText('a {\n  color: var(--text) !important;\n}\n', {
      filePath: path.join(cwd, 'src/styles.css'),
    });
    expect(result.messages).toEqual([]);
  });

  it('honors an eslint-disable-next-line comment with a reason', async () => {
    const eslint = createEslint([plugin.cssDefaults()]);
    const [result] = await eslint.lintText(
      '@layer components {\n  a {\n    /* eslint-disable-next-line stoic-angular/no-hardcoded-color -- brand color from the logo guidelines */\n    color: #e40046;\n    background: #fff;\n  }\n}\n',
      { filePath: path.join(cwd, 'src/app/logo.css'), warnIgnored: false },
    );
    const reports = result.messages.filter((m) => m.ruleId === ruleId);
    expect(reports.map((m) => m.line)).toEqual([5]);
    expect(result.messages.filter((m) => m.ruleId !== ruleId)).toEqual([]);
  });

  it('does not report when no-hardcoded-color is set to false', async () => {
    const eslint = createEslint([plugin.cssDefaults({ 'no-hardcoded-color': false })]);
    const [result] = await eslint.lintText('@layer base {\n  a {\n    color: red;\n  }\n}\n', {
      filePath: path.join(cwd, 'src/styles.css'),
    });
    expect(result.messages).toEqual([]);
  });

  it('reports hardcoded lengths and size keywords and respects setting no-hardcoded-length to false', async () => {
    const enabled = createEslint([plugin.cssDefaults()]);
    const [reported] = await enabled.lintText(
      '@layer base {\n  :root {\n    --space: 8px;\n    --bad-size: small;\n  }\n  a {\n    margin: 16px;\n    font-size: large;\n    padding: var(--space);\n  }\n}\n',
      { filePath: path.join(cwd, 'src/styles.css') },
    );
    expect(
      reported.messages.map((m) => [m.ruleId, m.messageId, m.line]),
    ).toEqual([
      ['stoic-angular/no-hardcoded-length', 'noNamedSize', 4],
      ['stoic-angular/no-hardcoded-length', 'noHardcodedLength', 7],
      ['stoic-angular/no-hardcoded-length', 'noHardcodedLength', 8],
    ]);

    const disabled = createEslint([plugin.cssDefaults({ 'no-hardcoded-length': false })]);
    const [ignored] = await disabled.lintText('@layer base {\n  a {\n    margin: 16px;\n    font-size: large;\n  }\n}\n', {
      filePath: path.join(cwd, 'src/styles.css'),
    });
    expect(ignored.messages).toEqual([]);
  });

  it('fails with the missing plugin name when the block does not register @eslint/css as css', async () => {
    const eslint = new ESLint({
      cwd,
      overrideConfigFile: true,
      overrideConfig: defineConfig({
        files: ['**/*.css'],
        plugins: { eslintCss: css },
        language: 'eslintCss/css',
        extends: [plugin.cssDefaults()],
      }),
    });
    await expect(eslint.lintText('a {}\n', { filePath: path.join(cwd, 'src/styles.css') })).rejects.toThrow(
      'Key "css/use-layers": Could not find plugin "css" in configuration.',
    );
  });

  it('fails when the rules are enabled for a file that is not CSS', async () => {
    const eslint = new ESLint({
      cwd,
      overrideConfigFile: true,
      overrideConfig: defineConfig({
        files: ['**/*.ts'],
        plugins: { css },
        languageOptions: { parser: tsParser },
        extends: [plugin.cssDefaults()],
      }),
    });
    await expect(eslint.lintFiles(['sample.ts'])).rejects.toThrow(
      /do not support the language "js\/js"[\s\S]*no-hardcoded-color[\s\S]*no-hardcoded-length[\s\S]*use-layers[\s\S]*no-important/,
    );
  });
});

describe('smoke test: max-directory-entries in defineConfig extends', () => {
  const ruleId = 'stoic-angular/max-directory-entries';
  const work = mkdtempSync(path.join(tmpdir(), 'stoic-smoke-max-dir-'));
  const overDir = path.join(work, 'projects/a/src/over');
  const okDir = path.join(work, 'projects/b/src/ok');
  const outsideDir = path.join(work, 'scripts');

  mkdirSync(overDir, { recursive: true });
  mkdirSync(okDir, { recursive: true });
  mkdirSync(outsideDir, { recursive: true });
  writeFileSync(
    path.join(work, 'angular.json'),
    JSON.stringify({
      version: 1,
      projects: {
        a: { sourceRoot: 'projects/a/src' },
        b: { sourceRoot: 'projects/b/src' },
      },
    }),
  );
  for (let i = 0; i < 8; i++) {
    writeFileSync(path.join(overDir, `item-${i}.ts`), 'export {};\n');
  }
  for (let i = 0; i < 7; i++) {
    writeFileSync(path.join(okDir, `item-${i}.ts`), 'export {};\n');
  }
  for (let i = 0; i < 9; i++) {
    writeFileSync(path.join(outsideDir, `item-${i}.ts`), 'export {};\n');
  }

  afterAll(() => {
    rmSync(work, { recursive: true, force: true });
  });

  function createEslint(config: Linter.Config): ESLint {
    return new ESLint({
      cwd: work,
      overrideConfigFile: true,
      overrideConfig: defineConfig({
        files: ['**/*.ts'],
        languageOptions: { parser: tsParser },
        extends: [config],
      }),
    });
  }

  it('reports directories exceeding 7 entries under sourceRoot via configure and ignores others', async () => {
    const eslint = createEslint(plugin.configure({ 'max-directory-entries': true }));
    const [overResult, okResult, outsideResult] = await eslint.lintFiles([
      'projects/a/src/over/item-0.ts',
      'projects/b/src/ok/item-0.ts',
      'scripts/item-0.ts',
    ]);
    const reports = overResult.messages.filter((m) => m.ruleId === ruleId);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.line).toBe(1);
    expect(reports[0]?.column).toBe(1);
    expect(reports[0]?.severity).toBe(2);
    expect(okResult.messages.filter((m) => m.ruleId === ruleId)).toHaveLength(0);
    expect(outsideResult.messages.filter((m) => m.ruleId === ruleId)).toHaveLength(0);
  });

  it('respects maxEntries and opting out with false in defaults', async () => {
    const enabled = createEslint(plugin.defaults());
    const [defaultOver] = await enabled.lintFiles(['projects/a/src/over/item-0.ts']);
    expect(defaultOver.messages.filter((m) => m.ruleId === ruleId)).toHaveLength(1);

    const raised = createEslint(plugin.defaults({ 'max-directory-entries': { maxEntries: 8 } }));
    const [raisedResult] = await raised.lintFiles(['projects/a/src/over/item-0.ts']);
    expect(raisedResult.messages.filter((m) => m.ruleId === ruleId)).toHaveLength(0);

    const disabled = createEslint(plugin.defaults({ 'max-directory-entries': false }));
    const [disabledResult] = await disabled.lintFiles(['projects/a/src/over/item-0.ts']);
    expect(disabledResult.messages.filter((m) => m.ruleId === ruleId)).toHaveLength(0);
  });
});
