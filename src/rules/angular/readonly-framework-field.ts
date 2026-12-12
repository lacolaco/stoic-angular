import { ASTUtils, type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'makeReadonly';
type Options = [];
type Context = TSESLint.RuleContext<MessageIds, Options>;

const ANGULAR_MODULE = /^@angular\/[^/]+(\/|$)/;

const WRAPPER_TYPES: ReadonlySet<string> = new Set([
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'TSTypeAssertion',
  'TSInstantiationExpression',
  'ChainExpression',
]);

/** Unwraps TypeScript wrappers (parentheses are not part of the AST) down to the expression they wrap */
function unwrap(node: TSESTree.Node): TSESTree.Node {
  return WRAPPER_TYPES.has(node.type) ? unwrap((node as TSESTree.TSAsExpression).expression) : node;
}

/** The root identifier and the written name of a callee such as `input`, `input.required` or `ng.input.required` */
function calleeChain(callee: TSESTree.Node): { root: TSESTree.Identifier; text: string } | undefined {
  const node = unwrap(callee);
  if (node.type === 'Identifier') {
    return { root: node, text: node.name };
  }
  if (node.type !== 'MemberExpression' || node.computed || node.property.type !== 'Identifier') {
    return undefined;
  }
  const object = calleeChain(node.object);
  return object && { root: object.root, text: `${object.text}.${node.property.name}` };
}

/** Whether the identifier is bound by a value import (named or namespace) of an `@angular/*` package */
function isAngularImport(context: Context, identifier: TSESTree.Identifier): boolean {
  const variable = ASTUtils.findVariable(context.sourceCode.getScope(identifier), identifier.name);
  const definition = variable?.defs[0];
  const specifier = definition?.node;
  if (definition?.type !== 'ImportBinding' || specifier === undefined) {
    return false;
  }
  const declaration = specifier.parent;
  if (declaration?.type !== 'ImportDeclaration' || declaration.importKind === 'type') {
    return false;
  }
  const valueSpecifier =
    specifier.type === 'ImportNamespaceSpecifier' ||
    (specifier.type === 'ImportSpecifier' && specifier.importKind !== 'type');
  return valueSpecifier && ANGULAR_MODULE.test(declaration.source.value);
}

function checkField(context: Context, field: TSESTree.PropertyDefinition): void {
  if (field.readonly || field.value === null) {
    return;
  }
  const call = unwrap(field.value);
  if (call.type !== 'CallExpression') {
    return;
  }
  const chain = calleeChain(call.callee);
  if (chain !== undefined && isAngularImport(context, chain.root)) {
    context.report({ node: field, messageId: 'makeReadonly', data: { name: `${chain.text}()` } });
  }
}

/** Requires class fields initialized by an Angular framework function to be `readonly` */
export const readonlyFrameworkField = createRule<Options, MessageIds>({
  name: 'readonly-framework-field',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Requires class fields initialized by an Angular framework function to be readonly.',
    },
    messages: {
      makeReadonly: 'Make the field initialized by {{name}} readonly.',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    return {
      PropertyDefinition: (node) => checkField(context, node),
    };
  },
});
