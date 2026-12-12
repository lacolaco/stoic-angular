import { createRequire } from 'node:module';
import type { Linter } from 'eslint';
import {
  ANGULAR_ESLINT_NAMESPACE,
  angularEslintPlugin,
  angularEslintRuleKeys,
  type AngularEslintRuleName,
} from './angular-eslint-rules.js';
import {
  ANGULAR_ESLINT_TEMPLATE_NAMESPACE,
  angularEslintTemplatePlugin,
  angularEslintTemplateRuleKeys,
  type AngularEslintTemplateRuleName,
} from './angular-eslint-template-rules.js';
import { coreRules, type CoreRuleName } from './core-rules.js';
import { ESLINT_CSS_NAMESPACE, eslintCssRuleKeys, type EslintCssRuleName } from './eslint-css-rules.js';
import { cssRules, templateRules, tsRules } from './plugin-rules.js';
import {
  buildConfig,
  buildDefaultsConfig,
  type ConfigureSettings,
  type CssDefaultsOverrides,
  type DefaultsOverrides,
  type ExternalPlugin,
  type TemplateDefaultsOverrides,
} from './support/configure.js';

// Resolves the root package.json from both dist/index.js and src/index.ts
const pkg = createRequire(import.meta.url)('../package.json') as { version: string };

export const rules = { ...tsRules, ...templateRules, ...cssRules };

const meta = { name: 'eslint-plugin-stoic-angular', version: pkg.version, namespace: 'stoic-angular' };

const externalPlugins: readonly ExternalPlugin[] = [
  {
    namespace: ANGULAR_ESLINT_NAMESPACE,
    plugin: angularEslintPlugin,
    ruleKeys: angularEslintRuleKeys,
  },
];

const templateExternalPlugins: readonly ExternalPlugin[] = [
  {
    namespace: ANGULAR_ESLINT_TEMPLATE_NAMESPACE,
    plugin: angularEslintTemplatePlugin,
    ruleKeys: angularEslintTemplateRuleKeys,
  },
];

// No `plugin`: the user's `**/*.css` block registers `@eslint/css` as `css`, so that the plugin loads without it
const cssExternalPlugins: readonly ExternalPlugin[] = [
  {
    namespace: ESLINT_CSS_NAMESPACE,
    ruleKeys: eslintCssRuleKeys,
  },
];

/**
 * Returns a flat config object that registers the plugin and enables only the rules listed in `settings`.
 * A key is a TypeScript plugin rule name (not a template rule), the name of a core rule listed in `coreRules`, or the full name of a rule listed in `angularEslintRules`.
 * The severity is always `error`. `true` enables a rule with its default options.
 */
export function configure(
  settings: ConfigureSettings<typeof tsRules, CoreRuleName, AngularEslintRuleName>,
): Linter.Config {
  return buildConfig(meta.namespace, plugin, settings, coreRules, externalPlugins);
}

/**
 * Returns a flat config object that registers the plugin and enables every TypeScript plugin rule, every core rule in `coreRules`,
 * and every `@angular-eslint` rule in `angularEslintRules` with its default options and the `error` severity.
 * `overrides` changes a rule per name: the first option of the rule replaces the default options, `true` keeps them,
 * and `false` leaves the rule out. A rule that is not listed stays enabled.
 */
export function defaults(
  overrides: DefaultsOverrides<typeof tsRules, CoreRuleName, AngularEslintRuleName> = {},
): Linter.Config {
  return buildDefaultsConfig(
    meta.namespace,
    plugin,
    Object.keys(tsRules),
    overrides,
    coreRules,
    externalPlugins,
  );
}

/**
 * Returns a flat config object for Angular templates that registers the plugin and enables every plugin template rule
 * and every `@angular-eslint/template` rule in `angularEslintTemplateRules` with its default options and the `error` severity.
 * `overrides` changes a rule per name: `true` keeps the defaults, the first option overrides them, and `false` leaves the rule out.
 */
export function templateDefaults(
  overrides: TemplateDefaultsOverrides<AngularEslintTemplateRuleName, typeof templateRules> = {},
): Linter.Config {
  return buildDefaultsConfig(
    meta.namespace,
    plugin,
    Object.keys(templateRules),
    overrides,
    [],
    templateExternalPlugins,
  );
}

/**
 * Returns a flat config object for stylesheets that registers the plugin and enables every plugin CSS rule
 * and every `@eslint/css` rule in `eslintCssRules` with its default options and the `error` severity.
 * The config block must also register `@eslint/css` as `css` and set `language: 'css/css'`.
 * `overrides` changes a rule per name: `true` keeps the defaults, the first option overrides them, and `false` leaves the rule out.
 */
export function cssDefaults(
  overrides: CssDefaultsOverrides<typeof cssRules, EslintCssRuleName> = {},
): Linter.Config {
  return buildDefaultsConfig(meta.namespace, plugin, Object.keys(cssRules), overrides, [], cssExternalPlugins);
}

// No preset config objects: `configure` enables the chosen rules, and `defaults`, `templateDefaults` and `cssDefaults` enable all of them
const plugin = { meta, rules, configure, defaults, templateDefaults, cssDefaults };

export type { AngularEslintRuleName } from './angular-eslint-rules.js';
export type { AngularEslintTemplateRuleName } from './angular-eslint-template-rules.js';
export type { CoreRuleName } from './core-rules.js';
export type { EslintCssRuleName } from './eslint-css-rules.js';
export type {
  AngularEslintRuleSetting,
  ConfigureSettings,
  CoreRuleSetting,
  CssDefaultsOverrides,
  DefaultsOverrides,
  RuleSetting,
  TemplateDefaultsOverrides,
} from './support/configure.js';

export default plugin;
