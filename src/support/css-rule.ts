import type { ESLint } from 'eslint';

type PluginRule = NonNullable<ESLint.Plugin['rules']>[string];

/** ESLint's plugin rule type under a local name, so that the published declarations do not require `@eslint/css`, an optional peer dependency */
export interface CssRuleModule extends PluginRule {}
