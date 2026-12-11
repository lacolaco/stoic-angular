import type { TSESTree } from '@typescript-eslint/utils';
import { referencesAngularCoreExport } from '../../support/angular-imports.js';
import { createRule } from '../../support/create-rule.js';

export const noCustomPipe = createRule<[], 'noCustomPipe'>({
  name: 'no-custom-pipe',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbids custom Angular pipes and requires deriving values with computed() in the component instead.',
    },
    messages: {
      noCustomPipe: 'do not declare custom pipes; derive the value with computed() in the component.',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    const checkClass = (node: TSESTree.ClassDeclaration | TSESTree.ClassExpression): void => {
      for (const decorator of node.decorators) {
        const { expression } = decorator;
        const reference = expression.type === 'CallExpression' ? expression.callee : expression;
        if (referencesAngularCoreExport(context.sourceCode, reference, 'Pipe')) {
          context.report({ node: decorator, messageId: 'noCustomPipe' });
        }
      }
    };

    return { ClassDeclaration: checkClass, ClassExpression: checkClass };
  },
});
