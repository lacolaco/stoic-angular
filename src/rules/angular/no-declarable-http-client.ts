import { type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'noDeclarableHttpClient';
type Options = [];
type Context = Readonly<TSESLint.RuleContext<MessageIds, Options>>;
type Class = TSESTree.ClassDeclaration | TSESTree.ClassExpression;

const ANGULAR_CORE = '@angular/core';
const ANGULAR_HTTP = '@angular/common/http';

/** The import specifier that the identifier resolves to through the scope chain, if any */
function importSpecifierOf(context: Context, identifier: TSESTree.Identifier): TSESTree.ImportClause | undefined {
  for (let scope: TSESLint.Scope.Scope | null = context.sourceCode.getScope(identifier); scope; scope = scope.upper) {
    const reference = scope.references.find((candidate) => candidate.identifier === identifier);
    if (reference) {
      const node = reference.resolved?.defs[0]?.node;
      return node?.type === 'ImportSpecifier' || node?.type === 'ImportNamespaceSpecifier' ? node : undefined;
    }
  }
  return undefined;
}

function importsFrom(specifier: TSESTree.ImportClause, source: string): boolean {
  return specifier.parent.source?.value === source;
}

function isNamedImport(specifier: TSESTree.ImportClause, source: string, name: string): boolean {
  if (specifier.type !== 'ImportSpecifier' || !importsFrom(specifier, source)) {
    return false;
  }
  const { imported } = specifier;
  return (imported.type === 'Identifier' ? imported.name : imported.value) === name;
}

function isNamespaceImport(specifier: TSESTree.ImportClause | undefined, source: string): boolean {
  return specifier?.type === 'ImportNamespaceSpecifier' && importsFrom(specifier, source);
}

/** Whether the expression or type name refers to the export `name` of `source`: `name`, `alias`, or `ns.name` */
function refersTo(
  context: Context,
  node: TSESTree.Node,
  source: string,
  name: string,
): boolean {
  if (node.type === 'Identifier') {
    const specifier = importSpecifierOf(context, node);
    return specifier !== undefined && isNamedImport(specifier, source, name);
  }
  if (node.type === 'MemberExpression' && !node.computed) {
    return (
      node.object.type === 'Identifier' &&
      node.property.type === 'Identifier' &&
      node.property.name === name &&
      isNamespaceImport(importSpecifierOf(context, node.object), source)
    );
  }
  if (node.type === 'TSQualifiedName') {
    return (
      node.left.type === 'Identifier' &&
      node.right.name === name &&
      isNamespaceImport(importSpecifierOf(context, node.left), source)
    );
  }
  return false;
}

function isDecoratedWith(context: Context, cls: Class, names: readonly string[]): boolean {
  return cls.decorators.some(
    ({ expression }) =>
      expression.type === 'CallExpression' &&
      names.some((name) => refersTo(context, expression.callee, ANGULAR_CORE, name)),
  );
}

function isDeclarable(context: Context, cls: Class): boolean {
  return isDecoratedWith(context, cls, ['Component', 'Directive']);
}

/** The class whose injection context a node runs in: the nearest enclosing decorated class */
function injectingClass(node: TSESTree.Node): Class | undefined {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === 'ClassBody' && parent.parent.decorators.length > 0) {
      return parent.parent;
    }
  }
  return undefined;
}

function isHttpClient(context: Context, node: TSESTree.Node | undefined): boolean {
  return node !== undefined && refersTo(context, node, ANGULAR_HTTP, 'HttpClient');
}

/** Whether a type annotation contains a reference to `HttpClient`, such as `HttpClient | null` */
function referencesHttpClient(context: Context, node: TSESTree.Node): boolean {
  if (node.type === 'TSTypeReference' && isHttpClient(context, node.typeName)) {
    return true;
  }
  const keys = context.sourceCode.visitorKeys[node.type] ?? [];
  return keys.some((key) => {
    const child: unknown = (node as unknown as Record<string, unknown>)[key];
    const children = Array.isArray(child) ? child : [child];
    return children.some(
      (item) => typeof item === 'object' && item !== null && 'type' in item && referencesHttpClient(context, item as TSESTree.Node),
    );
  });
}

function injectsHttpClient(context: Context, parameter: TSESTree.Parameter): boolean {
  const binding = parameter.type === 'TSParameterProperty' ? parameter.parameter : parameter;
  const decorators = [...parameter.decorators, ...(binding === parameter ? [] : binding.decorators)];
  const injected = decorators.some(
    ({ expression }) =>
      expression.type === 'CallExpression' &&
      refersTo(context, expression.callee, ANGULAR_CORE, 'Inject') &&
      isHttpClient(context, expression.arguments[0]),
  );
  const annotation = 'typeAnnotation' in binding ? binding.typeAnnotation : undefined;
  return injected || (annotation !== undefined && referencesHttpClient(context, annotation));
}

export const noDeclarableHttpClient = createRule<Options, MessageIds>({
  name: 'no-declarable-http-client',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Forbids injecting HttpClient in Angular components and directives.',
    },
    messages: {
      noDeclarableHttpClient: 'Move HttpClient calls into a service, or use httpResource for reads.',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    return {
      CallExpression(node) {
        const cls = injectingClass(node);
        if (
          cls !== undefined &&
          isDeclarable(context, cls) &&
          refersTo(context, node.callee, ANGULAR_CORE, 'inject') &&
          isHttpClient(context, node.arguments[0])
        ) {
          context.report({ node, messageId: 'noDeclarableHttpClient' });
        }
      },
      'MethodDefinition[kind="constructor"]'(node: TSESTree.MethodDefinition) {
        const cls = node.parent.parent;
        if (!isDeclarable(context, cls)) {
          return;
        }
        for (const parameter of node.value.params) {
          if (injectsHttpClient(context, parameter)) {
            context.report({ node: parameter, messageId: 'noDeclarableHttpClient' });
          }
        }
      },
    };
  },
});
