import type css from '@eslint/css';

export const ESLINT_CSS_NAMESPACE = 'css';

type KnownEslintCssRuleName = keyof (typeof css)['rules'];

/**
 * The `@eslint/css` rules this project has chosen to enable through `cssDefaults`.
 * Add a rule name (without the `css/` prefix) here and its first option to `EslintCssRuleOptions`, and `cssDefaults` enables it under `css/<name>`.
 * `cssDefaults` does not register the `css` plugin, because `@eslint/css` is an optional peer dependency that the plugin never imports at runtime.
 */
export const eslintCssRules = ['use-layers', 'no-important'] as const satisfies readonly KnownEslintCssRuleName[];

export type EslintCssRuleName = (typeof eslintCssRules)[number];

/**
 * The first option of each chosen `@eslint/css` rule, or `never` for a rule without options.
 * Written by hand so that the published declarations do not reference `@eslint/css`; `src/configure.spec.ts` checks it against the rule schemas of `@eslint/css`.
 */
export interface EslintCssRuleOptions {
  'use-layers': {
    allowUnnamedLayers?: boolean;
    requireImportLayers?: boolean;
    layerNamePattern?: string;
  };
  'no-important': never;
}

export const eslintCssRuleKeys: readonly string[] = eslintCssRules.map((name) => `${ESLINT_CSS_NAMESPACE}/${name}`);
