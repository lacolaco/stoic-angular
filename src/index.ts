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
import { noChangeHooks } from './rules/angular/no-change-hooks.js';
import { noCustomPipe } from './rules/angular/no-custom-pipe.js';
import { noDeclarableAccessor } from './rules/angular/no-declarable-accessor.js';
import { noDeclarableHttpClient } from './rules/angular/no-declarable-http-client.js';
import { noDeclarablePrivateMethod } from './rules/angular/no-declarable-private-method.js';
import { noDeclarableSuffix } from './rules/angular/no-declarable-suffix.js';
import { noDetectChanges } from './rules/angular/no-detect-changes.js';
import { noEffectSignalWrite } from './rules/angular/no-effect-signal-write.js';
import { noExtraExports } from './rules/angular/no-extra-exports.js';
import { noInlineStyles } from './rules/angular/no-inline-styles.js';
import { noLegacyAnimations } from './rules/angular/no-legacy-animations.js';
import { noLegacyForms } from './rules/angular/no-legacy-forms.js';
import { noLegacyHttp } from './rules/angular/no-legacy-http.js';
import { noPipeInjection } from './rules/angular/no-pipe-injection.js';
import { noTemplateUrl } from './rules/angular/no-template-url.js';
import { noClassInheritance } from './rules/classes/no-class-inheritance.js';
import { callOrPass } from './rules/functions/call-or-pass.js';
import { ifOnlyAtStart } from './rules/functions/if-only-at-start.js';
import { maxFunctionLines } from './rules/functions/max-function-lines.js';
import { noElse } from './rules/functions/no-else.js';
import { noSwitch } from './rules/functions/no-switch.js';
import { noInlineUnion } from './rules/types/no-inline-union.js';
import {
  buildConfig,
  buildDefaultsConfig,
  buildExternalDefaultsConfig,
  type ConfigureSettings,
  type DefaultsOverrides,
  type ExternalPlugin,
  type TemplateDefaultsOverrides,
} from './support/configure.js';

// Resolves the root package.json from both dist/index.js and src/index.ts
const pkg = createRequire(import.meta.url)('../package.json') as { version: string };

export const rules = {
  'call-or-pass': callOrPass,
  'if-only-at-start': ifOnlyAtStart,
  'max-function-lines': maxFunctionLines,
  'no-change-hooks': noChangeHooks,
  'no-class-inheritance': noClassInheritance,
  'no-custom-pipe': noCustomPipe,
  'no-declarable-accessor': noDeclarableAccessor,
  'no-declarable-http-client': noDeclarableHttpClient,
  'no-declarable-private-method': noDeclarablePrivateMethod,
  'no-declarable-suffix': noDeclarableSuffix,
  'no-detect-changes': noDetectChanges,
  'no-effect-signal-write': noEffectSignalWrite,
  'no-else': noElse,
  'no-extra-exports': noExtraExports,
  'no-inline-styles': noInlineStyles,
  'no-inline-union': noInlineUnion,
  'no-legacy-animations': noLegacyAnimations,
  'no-legacy-forms': noLegacyForms,
  'no-legacy-http': noLegacyHttp,
  'no-pipe-injection': noPipeInjection,
  'no-switch': noSwitch,
  'no-template-url': noTemplateUrl,
};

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

/**
 * Returns a flat config object that registers the plugin and enables only the rules listed in `settings`.
 * A key is a plugin rule name, the name of a core rule listed in `coreRules`, or the full name of a rule listed in `angularEslintRules`.
 * The severity is always `error`. `true` enables a rule with its default options.
 */
export function configure(
  settings: ConfigureSettings<typeof rules, CoreRuleName, AngularEslintRuleName>,
): Linter.Config {
  return buildConfig(meta.namespace, plugin, settings, coreRules, externalPlugins);
}

/**
 * Returns a flat config object that registers the plugin and enables every plugin rule, every core rule in `coreRules`,
 * and every `@angular-eslint` rule in `angularEslintRules` with its default options and the `error` severity.
 * `overrides` changes a rule per name: the first option of the rule replaces the default options, `true` keeps them,
 * and `false` leaves the rule out. A rule that is not listed stays enabled.
 */
export function defaults(
  overrides: DefaultsOverrides<typeof rules, CoreRuleName, AngularEslintRuleName> = {},
): Linter.Config {
  return buildDefaultsConfig(
    meta.namespace,
    plugin,
    Object.keys(rules),
    overrides,
    coreRules,
    externalPlugins,
  );
}

/**
 * Returns a flat config object for Angular templates that registers `@angular-eslint/template` and enables every
 * `@angular-eslint/template` rule in `angularEslintTemplateRules` with its default options and the `error` severity.
 * `overrides` changes a rule per name: `true` keeps the defaults, the first option overrides them, and `false` leaves the rule out.
 */
export function templateDefaults(
  overrides: TemplateDefaultsOverrides<AngularEslintTemplateRuleName> = {},
): Linter.Config {
  return buildExternalDefaultsConfig(overrides, templateExternalPlugins);
}

// No preset config objects: `configure` enables the chosen rules and `defaults` enables all of them
const plugin = { meta, rules, configure, defaults, templateDefaults };

export type { AngularEslintRuleName } from './angular-eslint-rules.js';
export type { AngularEslintTemplateRuleName } from './angular-eslint-template-rules.js';
export type { CoreRuleName } from './core-rules.js';
export type {
  AngularEslintRuleSetting,
  ConfigureSettings,
  CoreRuleSetting,
  DefaultsOverrides,
  RuleSetting,
  TemplateDefaultsOverrides,
} from './support/configure.js';

export default plugin;
