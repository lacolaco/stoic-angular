import { type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { allScopes } from '../../support/ast-utils.js';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'noLegacyHttp';
type Options = [];
type Context = TSESLint.RuleContext<MessageIds, Options>;
type ReferenceIdentifier = TSESLint.Scope.Reference['identifier'];

const HTTP_MODULE = '@angular/common/http';

const LEGACY_HTTP_APIS = new Set<string>([
  'HttpClientModule',
  'HttpClientJsonpModule',
  'withJsonpSupport',
  'JsonpClientBackend',
  'JsonpInterceptor',
  'HttpClientXsrfModule',
  'HTTP_INTERCEPTORS',
  'withInterceptorsFromDi',
  'HttpInterceptor',
]);

function reportIfLegacy(context: Context, node: TSESTree.Node, name: string | undefined): void {
  if (name !== undefined && LEGACY_HTTP_APIS.has(name)) {
    context.report({ node, messageId: 'noLegacyHttp', data: { name } });
  }
}

function moduleExportName(node: TSESTree.Identifier | TSESTree.StringLiteral): string {
  return node.type === 'Identifier' ? node.name : node.value;
}

function checkImportDeclaration(context: Context, node: TSESTree.ImportDeclaration): void {
  if (node.source.value !== HTTP_MODULE) {
    return;
  }
  for (const specifier of node.specifiers) {
    if (specifier.type === 'ImportSpecifier') {
      reportIfLegacy(context, specifier, moduleExportName(specifier.imported));
    }
  }
}

function checkExportNamedDeclaration(context: Context, node: TSESTree.ExportNamedDeclaration): void {
  if (node.source?.value !== HTTP_MODULE) {
    return;
  }
  for (const specifier of node.specifiers) {
    reportIfLegacy(context, specifier, moduleExportName(specifier.local));
  }
}

function propertyName(key: TSESTree.Node, computed: boolean): string | undefined {
  if (!computed && key.type === 'Identifier') {
    return key.name;
  }
  return key.type === 'Literal' && typeof key.value === 'string' ? key.value : undefined;
}

function isHttpImport(node: TSESTree.Node): boolean {
  return (
    node.type === 'ImportExpression' &&
    node.source.type === 'Literal' &&
    node.source.value === HTTP_MODULE
  );
}

function isAwaitedHttpImport(node: TSESTree.Node | null): boolean {
  return node?.type === 'AwaitExpression' && isHttpImport(node.argument);
}

/** The first parameter of a callback passed directly to `import('@angular/common/http').then(...)`. */
function httpCallbackParameter(node: TSESTree.Node): TSESTree.Parameter | undefined {
  if (node.type !== 'ArrowFunctionExpression' && node.type !== 'FunctionExpression') {
    return undefined;
  }
  const call = node.parent;
  if (call.type !== 'CallExpression' || call.arguments[0] !== node) {
    return undefined;
  }
  const { callee } = call;
  if (
    callee.type === 'MemberExpression' &&
    isHttpImport(callee.object) &&
    propertyName(callee.property, callee.computed) === 'then'
  ) {
    const parameter = node.params[0];
    return parameter?.type === 'AssignmentPattern' ? parameter.left : parameter;
  }
  return undefined;
}

function isHttpImportBinding(node: TSESTree.Node, parent: TSESTree.Node | null): boolean {
  if (node.type === 'ImportNamespaceSpecifier') {
    return parent?.type === 'ImportDeclaration' && parent.source.value === HTTP_MODULE;
  }
  if (node.type !== 'TSImportEqualsDeclaration') {
    return false;
  }
  const reference = node.moduleReference;
  return (
    reference.type === 'TSExternalModuleReference' &&
    reference.expression.type === 'Literal' &&
    reference.expression.value === HTTP_MODULE
  );
}

function isNamespaceBinding(def: TSESLint.Scope.Definition): boolean {
  switch (def.type) {
    case 'ImportBinding':
      return isHttpImportBinding(def.node, def.parent);
    case 'Parameter':
      return def.name === httpCallbackParameter(def.node);
    default:
      return false;
  }
}

function isPlainVariable(def: TSESLint.Scope.Definition): boolean {
  return def.type === 'Variable' && def.node.id === def.name;
}

/** The write assigns the whole value of an expression to the variable itself, not through a pattern. */
function assignsHttpImport(reference: TSESLint.Scope.Reference): boolean {
  const { identifier, writeExpr } = reference;
  const parent = identifier.parent;
  const direct =
    (parent?.type === 'VariableDeclarator' && parent.id === identifier) ||
    (parent?.type === 'AssignmentExpression' &&
      parent.operator === '=' &&
      parent.left === identifier);
  return direct && isAwaitedHttpImport(writeExpr ?? null);
}

/**
 * A variable is the module namespace when it is a namespace import, an `import x = require(...)`
 * binding or a `.then` callback parameter of the module, or a `const`, `let` or `var` variable that is
 * assigned at least once where every assignment is `await import('@angular/common/http')`.
 */
function isNamespaceVariable(variable: TSESLint.Scope.Variable): boolean {
  if (variable.defs.some(isNamespaceBinding)) {
    return true;
  }
  const writes = variable.references.filter((reference) => reference.isWrite());
  return (
    variable.defs.length > 0 &&
    variable.defs.every(isPlainVariable) &&
    writes.length > 0 &&
    writes.every(assignsHttpImport)
  );
}

function namespaceReferences(sourceCode: TSESLint.SourceCode): Set<ReferenceIdentifier> {
  const references = new Set<ReferenceIdentifier>();
  for (const scope of allScopes(sourceCode)) {
    for (const variable of scope.variables) {
      if (isNamespaceVariable(variable)) {
        for (const reference of variable.references) {
          references.add(reference.identifier);
        }
      }
    }
  }
  return references;
}

function destructuringSource(parent: TSESTree.Node): TSESTree.Expression | null {
  if (parent.type === 'VariableDeclarator') {
    return parent.init;
  }
  return parent.type === 'AssignmentExpression' || parent.type === 'AssignmentPattern'
    ? parent.right
    : null;
}

function rootQualifier(qualifier: TSESTree.EntityName | null): TSESTree.Identifier | undefined {
  if (qualifier === null || qualifier.type === 'ThisExpression') {
    return undefined;
  }
  return qualifier.type === 'Identifier' ? qualifier : rootQualifier(qualifier.left);
}

function checkImportType(context: Context, node: TSESTree.TSImportType): void {
  const root = rootQualifier(node.qualifier);
  if (root !== undefined && node.source.type === 'Literal' && node.source.value === HTTP_MODULE) {
    reportIfLegacy(context, root, root.name);
  }
}

/**
 * Forbids legacy HTTP APIs imported from `@angular/common/http` and requires
 * `provideHttpClient(...)` and functional interceptors with `withInterceptors([...])` and `HttpInterceptorFn` instead.
 */
export const noLegacyHttp = createRule<Options, MessageIds>({
  name: 'no-legacy-http',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbids legacy HTTP APIs from @angular/common/http and requires provideHttpClient(...) and functional interceptors with withInterceptors([...]) and HttpInterceptorFn instead.',
    },
    messages: {
      noLegacyHttp:
        'Do not use {{name}} from @angular/common/http. Use provideHttpClient(...) / withInterceptors([...]) with an HttpInterceptorFn instead',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    let references: ReadonlySet<ReferenceIdentifier>;

    function isHttpNamespace(node: TSESTree.Node | null): boolean {
      return node?.type === 'Identifier' ? references.has(node) : isAwaitedHttpImport(node);
    }

    return {
      Program() {
        references = namespaceReferences(context.sourceCode);
      },
      ImportDeclaration: (node) => checkImportDeclaration(context, node),
      ExportNamedDeclaration: (node) => checkExportNamedDeclaration(context, node),
      MemberExpression(node) {
        if (isHttpNamespace(node.object)) {
          reportIfLegacy(context, node.property, propertyName(node.property, node.computed));
        }
      },
      ObjectPattern(node) {
        const parent = node.parent;
        const callback = parent.type === 'AssignmentPattern' ? parent.parent : parent;
        if (isHttpNamespace(destructuringSource(parent)) || httpCallbackParameter(callback) === node) {
          for (const property of node.properties) {
            if (property.type === 'Property') {
              reportIfLegacy(context, property.key, propertyName(property.key, property.computed));
            }
          }
        }
      },
      TSQualifiedName(node) {
        if (isHttpNamespace(node.left)) {
          reportIfLegacy(context, node.right, node.right.name);
        }
      },
      TSImportType: (node) => checkImportType(context, node),
    };
  },
});
