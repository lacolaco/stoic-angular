import { createRule } from '../../support/create-rule.js';
import { reportForbiddenModules } from '../../support/module-specifiers.js';

type MessageIds = 'noLegacyAnimations';
type Options = [];

const LEGACY_ANIMATION_MODULES: ReadonlySet<string> = new Set([
  '@angular/animations',
  '@angular/platform-browser/animations',
  '@angular/platform-browser/animations/async',
]);

function isLegacyAnimationModule(specifier: string): boolean {
  return LEGACY_ANIMATION_MODULES.has(specifier) || specifier.startsWith('@angular/animations/');
}

/**
 * Forbids importing legacy Angular animation APIs (`@angular/animations`, its subpaths,
 * `@angular/platform-browser/animations`, and `@angular/platform-browser/animations/async`)
 * and requires native CSS with `animate.enter` / `animate.leave` instead.
 */
export const noLegacyAnimations = createRule<Options, MessageIds>({
  name: 'no-legacy-animations',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbids importing legacy Angular animation APIs and requires native CSS with animate.enter / animate.leave instead.',
    },
    messages: {
      noLegacyAnimations:
        'Do not import legacy Angular animation APIs. Use animate.enter / animate.leave with CSS instead of the @angular/animations DSL',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    return reportForbiddenModules(context, 'noLegacyAnimations', isLegacyAnimationModule);
  },
});
