import { type TSESTree } from '@typescript-eslint/utils';
import { decoratorPropertySelector, isComponentProperty } from '../../support/angular-imports.js';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'noInlineStyles';
type Options = [];

/** Forbids inline `styles` in `@Component` decorators imported from `@angular/core` */
export const noInlineStyles = createRule<Options, MessageIds>({
  name: 'no-inline-styles',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbids inline styles in Angular components and requires external CSS files referenced by styleUrl or styleUrls instead.',
    },
    messages: {
      noInlineStyles:
        'Do not use inline styles in a component. Move the styles to a CSS file referenced by styleUrl or styleUrls',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    return {
      [decoratorPropertySelector('styles')]: (node: TSESTree.Node) => {
        if (isComponentProperty(context.sourceCode.ast, node)) {
          context.report({ node, messageId: 'noInlineStyles' });
        }
      },
    };
  },
});
