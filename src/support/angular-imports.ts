import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

const ANGULAR_CORE = '@angular/core';

type Specifier = TSESTree.ImportClause;

function importedName(specifier: TSESTree.ImportSpecifier): string {
  const { imported } = specifier;
  return imported.type === 'Identifier' ? imported.name : String(imported.value);
}

function coreImports(program: TSESTree.Program, includeTypes: boolean): TSESTree.ImportDeclaration[] {
  return program.body.filter(
    (node): node is TSESTree.ImportDeclaration =>
      node.type === 'ImportDeclaration' &&
      node.source.value === ANGULAR_CORE &&
      (includeTypes || node.importKind !== 'type'),
  );
}

function importSpecifiers(program: TSESTree.Program, includeTypes: boolean): Specifier[] {
  return coreImports(program, includeTypes)
    .flatMap((declaration) => declaration.specifiers)
    .filter(
      (specifier) =>
        includeTypes || !('importKind' in specifier) || specifier.importKind !== 'type',
    );
}

function isNamedImport(specifier: Specifier, local: string, name: string): boolean {
  return (
    specifier.type === 'ImportSpecifier' &&
    specifier.local.name === local &&
    importedName(specifier) === name
  );
}

function isNamespaceImport(specifier: Specifier, local: string): boolean {
  return specifier.type === 'ImportNamespaceSpecifier' && specifier.local.name === local;
}

function isCoreMember(specifiers: Specifier[], callee: TSESTree.MemberExpression, name: string) {
  const { object, property, computed } = callee;
  const memberName = property.type === 'Identifier' && !computed ? property.name : undefined;
  return (
    object.type === 'Identifier' &&
    memberName === name &&
    specifiers.some((specifier) => isNamespaceImport(specifier, object.name))
  );
}

function isCoreIdentifier(specifiers: Specifier[], callee: TSESTree.Identifier, name: string) {
  return specifiers.some((specifier) => isNamedImport(specifier, callee.name, name));
}

function matchesAngularCore(
  program: TSESTree.Program,
  node: TSESTree.Node,
  name: string,
  includeTypes: boolean,
): boolean {
  const specifiers = importSpecifiers(program, includeTypes);
  if (node.type === 'Identifier') {
    return isCoreIdentifier(specifiers, node, name);
  }
  return node.type === 'MemberExpression' && isCoreMember(specifiers, node, name);
}

/**
 * Whether the callee refers to the `@angular/core` export `name`, judged only by the import
 * declarations of the file. Handles `import { name }`, `import { name as alias }` and
 * `import * as ns` with `ns.name`. A re-export through another module is not followed.
 */
export function isAngularCoreExport(
  program: TSESTree.Program,
  callee: TSESTree.Node,
  name: string,
): boolean {
  return matchesAngularCore(program, callee, name, false);
}

function resolveAngularCoreImport(
  sourceCode: TSESLint.SourceCode,
  identifier: TSESTree.Identifier,
): Specifier | undefined {
  let scope: TSESLint.Scope.Scope | null = sourceCode.getScope(identifier);
  for (; scope; scope = scope.upper) {
    const reference = scope.references.find((ref) => ref.identifier === identifier);
    if (reference === undefined) continue;

    const definition = reference.resolved?.defs[0];
    if (
      definition?.type === 'ImportBinding' &&
      definition.parent.type === 'ImportDeclaration' &&
      definition.parent.source.value === ANGULAR_CORE &&
      definition.parent.importKind !== 'type' &&
      definition.node.type !== 'TSImportEqualsDeclaration' &&
      (definition.node.type !== 'ImportSpecifier' || definition.node.importKind !== 'type')
    ) {
      return definition.node;
    }
    return undefined;
  }
  return undefined;
}

/** Resolves the value import used at the reference, accounting for lexical shadowing. */
export function referencesAngularCoreExport(
  sourceCode: TSESLint.SourceCode,
  node: TSESTree.Node,
  name: string,
): boolean {
  if (node.type === 'Identifier') {
    const specifier = resolveAngularCoreImport(sourceCode, node);
    return specifier?.type === 'ImportSpecifier' && importedName(specifier) === name;
  }
  if (node.type !== 'MemberExpression' || node.object.type !== 'Identifier') return false;

  const { object, property, computed } = node;
  const member = computed
    ? (property.type === 'Literal' && property.value === name) ||
      (property.type === 'TemplateLiteral' &&
        property.expressions.length === 0 &&
        property.quasis[0]?.value.cooked === name)
    : property.type === 'Identifier' && property.name === name;
  return member && resolveAngularCoreImport(sourceCode, object)?.type === 'ImportNamespaceSpecifier';
}

/**
 * Whether `node` refers to the `@angular/core` export `name` as a type or value import.
 * Handles value imports, `import type`, inline `type` specifiers, aliases, and `ns.name`.
 */
export function isAngularCoreType(
  program: TSESTree.Program,
  node: TSESTree.Node,
  name: string,
): boolean {
  return matchesAngularCore(program, node, name, true);
}

/**
 * Whether the decorator is a call `@name(...)` of the `@angular/core` export `name`
 * (see {@link isAngularCoreExport}). The bare form `@name` is not matched.
 */
export function isAngularCoreDecorator(
  program: TSESTree.Program,
  decorator: TSESTree.Decorator,
  name: string,
): boolean {
  const { expression } = decorator;
  return (
    expression.type === 'CallExpression' && isAngularCoreExport(program, expression.callee, name)
  );
}

/** Selector matching a property directly inside a decorator call's object argument. */
export function decoratorPropertySelector(propertyName: string): string {
  return `Decorator > CallExpression > ObjectExpression > Property[key.name="${propertyName}"]`;
}

/**
 * Whether `node` is a non-computed property in the object argument of a `@Component(...)`
 * decorator imported from `@angular/core`.
 */
export function isComponentProperty(
  program: TSESTree.Program,
  node: TSESTree.Node,
): node is TSESTree.Property {
  const decorator = node.parent?.parent?.parent;
  return (
    node.type === 'Property' &&
    !node.computed &&
    decorator?.type === 'Decorator' &&
    isAngularCoreDecorator(program, decorator, 'Component')
  );
}
