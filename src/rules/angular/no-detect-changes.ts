import { ESLintUtils, type TSESTree } from '@typescript-eslint/utils';
import { isComponentFixture } from '../../support/angular-types.js';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'noDetectChanges';
type Options = [];

function unwrapCallee(callee: TSESTree.Expression): TSESTree.Expression {
  switch (callee.type) {
    case 'ChainExpression':
    case 'TSAsExpression':
    case 'TSInstantiationExpression':
    case 'TSNonNullExpression':
    case 'TSSatisfiesExpression':
    case 'TSTypeAssertion':
      return unwrapCallee(callee.expression);
    default:
      return callee;
  }
}

export const noDetectChanges = createRule<Options, MessageIds>({
  name: 'no-detect-changes',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Requires await fixture.whenStable() instead of calling ComponentFixture.detectChanges().',
      requiresTypeChecking: true,
    },
    messages: {
      noDetectChanges: 'Use await fixture.whenStable() instead of fixture.detectChanges().',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    const services = ESLintUtils.getParserServices(context);
    const checker = services.program.getTypeChecker();

    return {
      CallExpression(node) {
        const callee = unwrapCallee(node.callee);
        if (callee.type !== 'MemberExpression') {
          return;
        }
        const { object, property, computed } = callee;
        if (computed) {
          const type = services.getTypeAtLocation(property);
          const key = checker.getBaseConstraintOfType(type) ?? type;
          if (!key.isStringLiteral() || key.value !== 'detectChanges') {
            return;
          }
        } else if (property.type !== 'Identifier' || property.name !== 'detectChanges') {
          return;
        }
        if (isComponentFixture(checker, services.getTypeAtLocation(object))) {
          context.report({ node, messageId: 'noDetectChanges' });
        }
      },
    };
  },
});
