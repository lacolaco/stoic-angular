import { ASTUtils, type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'useFormatter' | 'extractPipeLogic';
type Options = [];
type Context = TSESLint.RuleContext<MessageIds, Options>;

const ANGULAR_CORE = '@angular/core';
const ANGULAR_COMMON = '@angular/common';

/** The pipe classes exported by `@angular/common`, with the formatter function that replaces each one, if any */
const BUILT_IN_PIPES = new Map<string, string | undefined>([
  ['AsyncPipe', undefined],
  ['CurrencyPipe', 'formatCurrency'],
  ['DatePipe', 'formatDate'],
  ['DecimalPipe', 'formatNumber'],
  ['I18nPluralPipe', undefined],
  ['I18nSelectPipe', undefined],
  ['JsonPipe', undefined],
  ['KeyValuePipe', undefined],
  ['LowerCasePipe', undefined],
  ['PercentPipe', 'formatPercent'],
  ['SlicePipe', undefined],
  ['TitleCasePipe', undefined],
  ['UpperCasePipe', undefined],
]);

const PROVIDER_ARRAY_KEYS = new Set(['providers', 'viewProviders']);
const PROVIDER_OBJECT_KEYS = new Set(['provide', 'useClass', 'useExisting']);

/** The import specifier that binds `identifier` in an import declaration of `moduleName` */
function importFrom(
  context: Context,
  identifier: TSESTree.Identifier,
  moduleName: string,
): TSESTree.ImportClause | undefined {
  const variable = ASTUtils.findVariable(context.sourceCode.getScope(identifier), identifier.name);
  const node = variable?.defs[0]?.node;
  const declaration = node?.parent;
  return declaration?.type === 'ImportDeclaration' && declaration.source.value === moduleName
    ? declaration.specifiers.find((specifier) => specifier === node)
    : undefined;
}

function importedName(specifier: TSESTree.ImportClause | undefined): string | undefined {
  if (specifier?.type !== 'ImportSpecifier') {
    return undefined;
  }
  const { imported } = specifier;
  return imported.type === 'Identifier' ? imported.name : imported.value;
}

function isNamespaceImport(context: Context, identifier: TSESTree.Identifier, moduleName: string): boolean {
  return importFrom(context, identifier, moduleName)?.type === 'ImportNamespaceSpecifier';
}

/** The name of the `moduleName` export that `node` refers to: `name`, `alias` or `ns.name` */
function moduleExport(context: Context, node: TSESTree.Node, moduleName: string): string | undefined {
  if (node.type === 'Identifier') {
    return importedName(importFrom(context, node, moduleName));
  }
  if (node.type === 'MemberExpression' && !node.computed && node.object.type === 'Identifier') {
    return isNamespaceImport(context, node.object, moduleName) && node.property.type === 'Identifier'
      ? node.property.name
      : undefined;
  }
  if (node.type === 'TSQualifiedName' && node.left.type === 'Identifier') {
    return isNamespaceImport(context, node.left, moduleName) ? node.right.name : undefined;
  }
  return undefined;
}

function reportPipe(context: Context, node: TSESTree.Node | undefined): void {
  if (node === undefined) {
    return;
  }
  const pipe = moduleExport(context, node, ANGULAR_COMMON);
  if (pipe === undefined || !BUILT_IN_PIPES.has(pipe)) {
    return;
  }
  const formatter = BUILT_IN_PIPES.get(pipe);
  if (formatter === undefined) {
    context.report({ node, messageId: 'extractPipeLogic', data: { pipe } });
    return;
  }
  context.report({ node, messageId: 'useFormatter', data: { pipe, formatter } });
}

function checkCoreCall(context: Context, call: TSESTree.CallExpression, name: string): void {
  if (moduleExport(context, call.callee, ANGULAR_CORE) === name) {
    reportPipe(context, call.arguments[0]);
  }
}

function annotatedType(parameter: TSESTree.Parameter): TSESTree.TypeNode | undefined {
  const target = parameter.type === 'TSParameterProperty' ? parameter.parameter : parameter;
  const binding = target.type === 'AssignmentPattern' ? target.left : target;
  return binding.typeAnnotation?.typeAnnotation;
}

function checkConstructor(context: Context, method: TSESTree.MethodDefinition): void {
  for (const parameter of method.value.params) {
    const type = annotatedType(parameter);
    if (type?.type === 'TSTypeReference') {
      reportPipe(context, type.typeName);
    }
  }
}

function keyName(property: TSESTree.Property): string | undefined {
  if (property.computed) {
    return undefined;
  }
  return property.key.type === 'Identifier' ? property.key.name : String(property.key.value);
}

function checkProviderObject(context: Context, provider: TSESTree.ObjectExpression): void {
  for (const property of provider.properties) {
    if (property.type === 'Property' && PROVIDER_OBJECT_KEYS.has(keyName(property) ?? '')) {
      reportPipe(context, property.value);
    }
  }
}

function checkProviders(context: Context, property: TSESTree.Property): void {
  if (property.value.type !== 'ArrayExpression' || !PROVIDER_ARRAY_KEYS.has(keyName(property) ?? '')) {
    return;
  }
  for (const element of property.value.elements) {
    if (element?.type === 'ObjectExpression') {
      checkProviderObject(context, element);
    } else {
      reportPipe(context, element ?? undefined);
    }
  }
}

/** Forbids injecting or providing the built-in pipe classes of `@angular/common` */
export const noPipeInjection = createRule<Options, MessageIds>({
  name: 'no-pipe-injection',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Forbids injecting or providing the built-in pipe classes of @angular/common.',
    },
    messages: {
      useFormatter: 'Do not inject or provide {{pipe}}. Use {{formatter}}() from @angular/common with LOCALE_ID instead.',
      extractPipeLogic: 'Do not inject or provide {{pipe}}. Extract the pipe logic into a plain function instead.',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    return {
      CallExpression: (node) => checkCoreCall(context, node, 'inject'),
      'Decorator > CallExpression': (node: TSESTree.CallExpression) => checkCoreCall(context, node, 'Inject'),
      'MethodDefinition[kind="constructor"]': (node: TSESTree.MethodDefinition) => checkConstructor(context, node),
      Property: (node) => checkProviders(context, node),
    };
  },
});
