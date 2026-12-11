import angularEslintPlugin from '@angular-eslint/eslint-plugin';

export const ANGULAR_ESLINT_NAMESPACE = '@angular-eslint';

export type AngularEslintPluginRules = typeof angularEslintPlugin.rules;

type KnownAngularEslintRuleName = keyof AngularEslintPluginRules;

/**
 * The `@angular-eslint` rules this project has chosen to offer through `configure` and `defaults`.
 * Add a rule name (without the `@angular-eslint/` prefix) here and `configure` and `defaults` accept it under `@angular-eslint/<name>`;
 * the setting type follows from `@angular-eslint/eslint-plugin`.
 */
export const angularEslintRules = [
  'prefer-signals',
  'prefer-output-emitter-ref',
  'prefer-host-metadata-property',
  'prefer-service-decorator',
  'no-pipe-impure',
] as const satisfies readonly KnownAngularEslintRuleName[];

export type AngularEslintRuleName = (typeof angularEslintRules)[number];

export const angularEslintRuleKeys: readonly string[] = angularEslintRules.map(
  (name) => `${ANGULAR_ESLINT_NAMESPACE}/${name}`,
);

export { angularEslintPlugin };
