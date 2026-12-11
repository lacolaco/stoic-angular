import { ASTUtils, type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'noDeclarableSuffix';
type Options = [];
type Context = TSESLint.RuleContext<MessageIds, Options>;
type ClassNode = TSESTree.ClassDeclaration | TSESTree.ClassExpression;
type Kind = 'component' | 'directive';

const ANGULAR_CORE = '@angular/core';

const DECORATORS: Record<Kind, string> = {
  component: 'Component',
  directive: 'Directive',
};

const KINDS = Object.keys(DECORATORS) as Kind[];

/** The import specifier that declares `identifier` in its scope, if any */
function importSpecifierOf(
  context: Context,
  identifier: TSESTree.Identifier,
): TSESTree.Node | undefined {
  const scope = context.sourceCode.getScope(identifier);
  const variable = ASTUtils.findVariable(scope, identifier);
  const def = variable?.defs[0];
  if (def?.type !== 'ImportBinding') {
    return undefined;
  }
  const declaration = def.parent;
  const isValueImport =
    declaration.type === 'ImportDeclaration' &&
    declaration.source.value === ANGULAR_CORE &&
    declaration.importKind !== 'type' &&
    !(def.node.type === 'ImportSpecifier' && def.node.importKind === 'type');
  return isValueImport ? def.node : undefined;
}

function importedName(specifier: TSESTree.ImportSpecifier): string {
  const { imported } = specifier;
  return imported.type === 'Identifier' ? imported.name : imported.value;
}

function memberName(member: TSESTree.MemberExpression): string | undefined {
  const { property, computed } = member;
  if (!computed) {
    return property.type === 'Identifier' ? property.name : undefined;
  }
  return property.type === 'Literal' && typeof property.value === 'string'
    ? property.value
    : undefined;
}

/** The `@angular/core` export that the decorator expression names, if any */
function angularCoreExportOf(context: Context, decorator: TSESTree.Decorator): string | undefined {
  const { expression } = decorator;
  const target = expression.type === 'CallExpression' ? expression.callee : expression;
  if (target.type === 'Identifier') {
    const specifier = importSpecifierOf(context, target);
    return specifier?.type === 'ImportSpecifier' ? importedName(specifier) : undefined;
  }
  if (target.type === 'MemberExpression' && target.object.type === 'Identifier') {
    const specifier = importSpecifierOf(context, target.object);
    return specifier?.type === 'ImportNamespaceSpecifier' ? memberName(target) : undefined;
  }
  return undefined;
}

function kindOf(context: Context, cls: ClassNode): Kind | undefined {
  const names = cls.decorators.map((decorator) => angularCoreExportOf(context, decorator));
  return KINDS.find((kind) => names.includes(DECORATORS[kind]));
}

function hasForbiddenSuffix(name: string, suffix: string): boolean {
  return name.length > suffix.length && name.endsWith(suffix);
}

function audit(context: Context, cls: ClassNode): void {
  const { id } = cls;
  if (id === null) {
    return;
  }
  const kind = kindOf(context, cls);
  if (kind === undefined) {
    return;
  }
  const suffix = DECORATORS[kind];
  if (hasForbiddenSuffix(id.name, suffix)) {
    context.report({
      node: id,
      messageId: 'noDeclarableSuffix',
      data: { kind, suffix },
    });
  }
}

/**
 * Forbids `Component` and `Directive` suffixes on class names decorated with
 * `@Component` or `@Directive` from `@angular/core`.
 */
export const noDeclarableSuffix = createRule<Options, MessageIds>({
  name: 'no-declarable-suffix',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbids Component and Directive suffixes on Angular component and directive class names.',
    },
    messages: {
      noDeclarableSuffix:
        'Do not suffix a {{kind}} class name with {{suffix}}. Name the class after what it represents instead',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    const listener = (node: ClassNode): void => audit(context, node);
    return { ClassDeclaration: listener, ClassExpression: listener };
  },
});
