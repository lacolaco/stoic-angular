import type { TSESLint } from '@typescript-eslint/utils';
import type { ESLint, Linter } from 'eslint';
import type { ESLintRules } from 'eslint/rules';
import type { ANGULAR_ESLINT_NAMESPACE, AngularEslintPluginRules } from '../angular-eslint-rules.js';
import type {
  ANGULAR_ESLINT_TEMPLATE_NAMESPACE,
  AngularEslintTemplatePluginRules,
} from '../angular-eslint-template-rules.js';

/** The first option of a rule, read from the `Options` type argument of its `RuleModule` */
type FirstOption<Rule> =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Rule extends TSESLint.RuleModule<string, infer Options, any, any>
    ? Options extends readonly []
      ? never
      : NonNullable<Options[0]>
    : never;

/** The first option of a core rule, read from the `Options` of its `Linter.RuleEntry<Options>` in `ESLintRules` */
type FirstCoreOption<Entry> =
  Extract<Entry, readonly unknown[]> extends readonly [unknown, ...infer Options]
    ? Options extends readonly []
      ? never
      : NonNullable<Options[0]>
    : never;

/** `true` enables a rule with its default options; a rule that takes options also accepts its first option */
export type RuleSetting<Rule> = true | FirstOption<Rule>;

/** `true` enables an `@angular-eslint` rule with its default options; its first option accepts partial overrides because upstream types declare resolved options */
export type AngularEslintRuleSetting<Rule> = true | Partial<FirstOption<Rule>>;

/** The same as `RuleSetting`, for the ESLint core rule `Name` */
export type CoreRuleSetting<Name extends keyof ESLintRules> = true | FirstCoreOption<ESLintRules[Name]>;

/** Resolves to `never` when a plugin rule shares its name with a core rule or external rule, so that every `configure` call fails to compile */
type NoNameOverlap<Rules, OtherName> = [Extract<keyof Rules, OtherName>] extends [never] ? unknown : never;

type AngularEslintSettingKey<Name extends keyof AngularEslintPluginRules> =
  `${typeof ANGULAR_ESLINT_NAMESPACE}/${Name}`;

/**
 * Keys are plugin rule names, the names of the chosen core rules, and the full names of the chosen `@angular-eslint` rules;
 * only the rules listed are enabled, always with the `error` severity
 */
export type ConfigureSettings<
  Rules,
  CoreName extends keyof ESLintRules = never,
  AngularEslintName extends keyof AngularEslintPluginRules = never,
> = {
  [Name in keyof Rules]?: RuleSetting<Rules[Name]>;
} & {
  [Name in CoreName]?: CoreRuleSetting<Name>;
} & {
  [Name in AngularEslintName as AngularEslintSettingKey<Name>]?: AngularEslintRuleSetting<
    AngularEslintPluginRules[Name]
  >;
} & NoNameOverlap<Rules, CoreName | AngularEslintSettingKey<AngularEslintName>>;

/** External plugin whose chosen rules are offered under their full `<namespace>/<name>` keys */
export interface ExternalPlugin {
  namespace: string;
  plugin: object;
  ruleKeys: readonly string[];
}

/** Builds a flat config object from resolved settings, registering external plugins for enabled rules and optionally the primary plugin */
function buildFlatConfig(
  initialPlugins: Record<string, ESLint.Plugin>,
  settings: Readonly<Record<string, unknown>>,
  coreRuleNames: readonly string[],
  externalPlugins: readonly ExternalPlugin[],
  pluginName?: string,
): Linter.Config {
  const plugins: Record<string, ESLint.Plugin> = { ...initialPlugins };
  const rules: Linter.RulesRecord = {};
  for (const [name, setting] of Object.entries(settings)) {
    if (setting === undefined) continue;
    const external = externalPlugins.find((entry) => entry.ruleKeys.includes(name));
    if (external) {
      plugins[external.namespace] = external.plugin as ESLint.Plugin;
    }
    const key = coreRuleNames.includes(name) || external || !pluginName ? name : `${pluginName}/${name}`;
    rules[key] = setting === true ? 'error' : ['error', setting as Linter.RuleSeverityAndOptions[1]];
  }
  return { plugins, rules };
}

/** Collects enabled rule settings from `names` and `overrides`, omitting rules set to `false` */
function collectDefaultSettings(
  names: readonly string[],
  overrides: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const settings: Record<string, unknown> = {};
  for (const name of names) {
    const override = overrides[name];
    if (override === false) continue;
    settings[name] = override === undefined ? true : override;
  }
  return settings;
}

/** Builds a flat config object that registers the plugin and enables the rules listed in `settings`; core rules and external rules keep their names, plugin rules get the prefix */
export function buildConfig(
  pluginName: string,
  plugin: object,
  settings: Readonly<Record<string, unknown>>,
  coreRuleNames: readonly string[],
  externalPlugins: readonly ExternalPlugin[] = [],
): Linter.Config {
  return buildFlatConfig(
    { [pluginName]: plugin as ESLint.Plugin },
    settings,
    coreRuleNames,
    externalPlugins,
    pluginName,
  );
}

/**
 * Keys are the same as in `ConfigureSettings`. A value is `true` (enabled with the default options), the first option of the rule,
 * or `false`, which leaves the rule out. A rule that is not listed stays enabled with its default options.
 */
export type DefaultsOverrides<
  Rules,
  CoreName extends keyof ESLintRules = never,
  AngularEslintName extends keyof AngularEslintPluginRules = never,
> = {
  [Name in keyof ConfigureSettings<Rules, CoreName, AngularEslintName>]?:
    | ConfigureSettings<Rules, CoreName, AngularEslintName>[Name]
    | false;
};

type AngularEslintTemplateSettingKey<Name extends keyof AngularEslintTemplatePluginRules> =
  `${typeof ANGULAR_ESLINT_TEMPLATE_NAMESPACE}/${Name}`;

/**
 * Keys are the full names of the chosen `@angular-eslint/template` rules. A value is `true` (enabled with the default options),
 * the first option of the rule, or `false`, which leaves the rule out. A rule that is not listed stays enabled with its default options.
 */
export type TemplateDefaultsOverrides<
  TemplateName extends keyof AngularEslintTemplatePluginRules = never,
> = {
  [Name in TemplateName as AngularEslintTemplateSettingKey<Name>]?:
    | AngularEslintRuleSetting<AngularEslintTemplatePluginRules[Name]>
    | false;
};

/**
 * Builds a flat config object that registers the plugin and enables every rule in `ruleNames`, `coreRuleNames`, and `externalPlugins`.
 * `overrides` replaces the options of a rule, and `false` leaves the rule out of `rules` (no `'off'` entry is written).
 */
export function buildDefaultsConfig(
  pluginName: string,
  plugin: object,
  ruleNames: readonly string[],
  overrides: Readonly<Record<string, unknown>>,
  coreRuleNames: readonly string[],
  externalPlugins: readonly ExternalPlugin[] = [],
): Linter.Config {
  const externalKeys = externalPlugins.flatMap((entry) => entry.ruleKeys);
  const settings = collectDefaultSettings([...ruleNames, ...coreRuleNames, ...externalKeys], overrides);
  return buildConfig(pluginName, plugin, settings, coreRuleNames, externalPlugins);
}

/**
 * Builds a flat config object for external plugin rules without registering a primary plugin.
 * Each enabled rule registers its external plugin and is set to `'error'` (or `['error', option]`); `false` leaves the rule out.
 */
export function buildExternalDefaultsConfig(
  overrides: Readonly<Record<string, unknown>>,
  externalPlugins: readonly ExternalPlugin[],
): Linter.Config {
  const externalKeys = externalPlugins.flatMap((entry) => entry.ruleKeys);
  const settings = collectDefaultSettings(externalKeys, overrides);
  return buildFlatConfig({}, settings, [], externalPlugins);
}
