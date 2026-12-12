import { ASTUtils, type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { isAngularCoreDecorator } from '../../support/angular-imports.js';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'extraExport';
type Options = [];
type Statement = TSESTree.ProgramStatement;
type Context = TSESLint.RuleContext<MessageIds, Options>;

/**
 * One exported thing: where to report it, the decorated class it exports, if it is one,
 * and whether it exports only a type
 */
interface Entry {
  node: TSESTree.Node;
  decorated: string | undefined;
  typeOnly: boolean;
}

const DECORATORS = ['Component', 'Directive', 'Pipe', 'Injectable', 'NgModule', 'Service'];

function isDecorated(program: TSESTree.Program, cls: TSESTree.ClassDeclaration): boolean {
  return cls.decorators.some((decorator) =>
    DECORATORS.some((name) => isAngularCoreDecorator(program, decorator, name)),
  );
}

function classOf(statement: Statement): TSESTree.ClassDeclaration | undefined {
  const exported =
    statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration'
      ? statement.declaration
      : statement;
  return exported?.type === 'ClassDeclaration' ? exported : undefined;
}

/** Names of the top-level classes that carry an Angular decorator, whether exported or not */
function decoratedNames(program: TSESTree.Program): Set<string> {
  const names = program.body
    .map(classOf)
    .filter((cls): cls is TSESTree.ClassDeclaration => cls !== undefined)
    .filter((cls) => cls.id !== null && isDecorated(program, cls))
    .map((cls) => cls.id?.name ?? '');
  return new Set(names);
}

function isTypeDeclaration(node: TSESTree.Node | null): boolean {
  return node?.type === 'TSTypeAliasDeclaration' || node?.type === 'TSInterfaceDeclaration';
}

/** Whether every declaration of the local name is a type alias, an interface or a type-only import */
function namesOnlyType(context: Context, identifier: TSESTree.Identifier): boolean {
  const variable = ASTUtils.findVariable(context.sourceCode.getScope(identifier), identifier.name);
  return (
    variable !== null &&
    variable.defs.length > 0 &&
    variable.defs.every((def) => {
      if (def.type === 'Type') {
        return true;
      }
      if (def.type !== 'ImportBinding') {
        return false;
      }
      const { node } = def;
      const declaration = node.parent;
      return (
        (node.type === 'ImportSpecifier' && node.importKind === 'type') ||
        (declaration?.type === 'ImportDeclaration' && declaration.importKind === 'type')
      );
    })
  );
}

function specifierEntry(
  context: Context,
  specifier: TSESTree.ExportSpecifier,
  decorated: Set<string>,
  isLocal: boolean,
): Entry {
  const { local } = specifier;
  const identifier = local.type === 'Identifier' ? local : undefined;
  const typeOnly =
    specifier.exportKind === 'type' || (isLocal && identifier !== undefined && namesOnlyType(context, identifier));
  const isClass = isLocal && !typeOnly && identifier !== undefined && decorated.has(identifier.name);
  return { node: specifier, decorated: isClass ? identifier.name : undefined, typeOnly };
}

function namedEntries(context: Context, node: TSESTree.ExportNamedDeclaration, decorated: Set<string>): Entry[] {
  const { declaration, specifiers, source, exportKind } = node;
  if (declaration) {
    const name = declaration.type === 'ClassDeclaration' ? declaration.id?.name : undefined;
    return [
      {
        node,
        decorated: name !== undefined && decorated.has(name) ? name : undefined,
        typeOnly: isTypeDeclaration(declaration),
      },
    ];
  }
  if (exportKind === 'type') {
    return specifiers.map((specifier) => ({ node: specifier, decorated: undefined, typeOnly: true }));
  }
  return specifiers.map((specifier) => specifierEntry(context, specifier, decorated, source === null));
}

function defaultEntry(
  context: Context,
  program: TSESTree.Program,
  node: TSESTree.ExportDefaultDeclaration,
  decorated: Set<string>,
): Entry {
  const { declaration } = node;
  if (declaration.type === 'ClassDeclaration') {
    const name = isDecorated(program, declaration) ? (declaration.id?.name ?? 'default') : undefined;
    return { node, decorated: name, typeOnly: false };
  }
  if (declaration.type === 'Identifier') {
    const typeOnly = namesOnlyType(context, declaration);
    return { node, decorated: !typeOnly && decorated.has(declaration.name) ? declaration.name : undefined, typeOnly };
  }
  return { node, decorated: undefined, typeOnly: isTypeDeclaration(declaration) };
}

function entriesOf(context: Context, program: TSESTree.Program, statement: Statement, decorated: Set<string>): Entry[] {
  if (statement.type === 'ExportNamedDeclaration') {
    return namedEntries(context, statement, decorated);
  }
  if (statement.type === 'ExportDefaultDeclaration') {
    return [defaultEntry(context, program, statement, decorated)];
  }
  if (statement.type === 'TSExportAssignment') {
    const { expression } = statement;
    const typeOnly = expression.type === 'Identifier' && namesOnlyType(context, expression);
    return [{ node: statement, decorated: undefined, typeOnly }];
  }
  return statement.type === 'ExportAllDeclaration'
    ? [{ node: statement, decorated: undefined, typeOnly: statement.exportKind === 'type' }]
    : [];
}

/** Requires a file that exports an Angular class to export nothing else but types */
export const noExtraExports = createRule<Options, MessageIds>({
  name: 'no-extra-exports',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Requires a file that exports a class decorated with an Angular decorator to export nothing else but types.',
    },
    messages: {
      extraExport:
        'This file exports the Angular class {{name}}, so it must export nothing else but types. Move this export to its own file',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    return {
      'Program:exit'(program) {
        const decorated = decoratedNames(program);
        const entries = program.body
          .flatMap((statement) => entriesOf(context, program, statement, decorated))
          .filter((entry) => !entry.typeOnly);
        const sole = entries.find((entry) => entry.decorated !== undefined);
        entries
          .filter((entry) => sole !== undefined && entry !== sole)
          .forEach((entry) =>
            context.report({
              node: entry.node,
              messageId: 'extraExport',
              data: { name: sole?.decorated },
            }),
          );
      },
    };
  },
});
