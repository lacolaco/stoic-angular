import angularEslintTemplatePlugin from '@angular-eslint/eslint-plugin-template';

export const ANGULAR_ESLINT_TEMPLATE_NAMESPACE = '@angular-eslint/template';

export type AngularEslintTemplatePluginRules = typeof angularEslintTemplatePlugin.rules;

type KnownAngularEslintTemplateRuleName = keyof AngularEslintTemplatePluginRules;

/**
 * The `@angular-eslint/template` rules this project has chosen to enable through `templateDefaults`.
 * Add a rule name (without the `@angular-eslint/template/` prefix) here and `templateDefaults` enables it under `@angular-eslint/template/<name>`;
 * the setting type follows from `@angular-eslint/eslint-plugin-template`.
 */
export const angularEslintTemplateRules = [
  'prefer-self-closing-tags',
] as const satisfies readonly KnownAngularEslintTemplateRuleName[];

export type AngularEslintTemplateRuleName = (typeof angularEslintTemplateRules)[number];

export const angularEslintTemplateRuleKeys: readonly string[] = angularEslintTemplateRules.map(
  (name) => `${ANGULAR_ESLINT_TEMPLATE_NAMESPACE}/${name}`,
);

export { angularEslintTemplatePlugin };
