import { type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { createRule } from '../../support/create-rule.js';
import {
  type AllowOptions,
  allowOptionsSchema,
  declarableKindOf,
  defaultAllowOptions,
} from '../../support/declarables.js';

type MessageIds = 'hiddenMember';
type Options = [AllowOptions?];
type Context = TSESLint.RuleContext<MessageIds, Options>;
type Modifier = 'private' | 'protected' | '#private';
type Hideable =
  | TSESTree.MethodDefinition
  | TSESTree.PropertyDefinition
  | TSESTree.AccessorProperty
  | TSESTree.TSAbstractMethodDefinition
  | TSESTree.TSAbstractPropertyDefinition
  | TSESTree.TSAbstractAccessorProperty;

const HIDEABLE = new Set<string>([
  'MethodDefinition',
  'PropertyDefinition',
  'AccessorProperty',
  'TSAbstractMethodDefinition',
  'TSAbstractPropertyDefinition',
  'TSAbstractAccessorProperty',
]);

function modifierOf(node: { accessibility?: string }, key?: TSESTree.Node): Modifier | undefined {
  const { accessibility } = node;
  if (accessibility === 'private' || accessibility === 'protected') {
    return accessibility;
  }
  return key?.type === 'PrivateIdentifier' ? '#private' : undefined;
}

function parameterProperties(member: TSESTree.ClassElement): TSESTree.TSParameterProperty[] {
  const isConstructor = member.type === 'MethodDefinition' && member.kind === 'constructor';
  const params = isConstructor ? member.value.params : [];
  return params.filter((param): param is TSESTree.TSParameterProperty => param.type === 'TSParameterProperty');
}

function hiddenNodes(member: TSESTree.ClassElement): { node: TSESTree.Node; modifier: Modifier }[] {
  const own = HIDEABLE.has(member.type) ? modifierOf(member as Hideable, (member as Hideable).key) : undefined;
  const nodes = own === undefined ? [] : [{ node: member as TSESTree.Node, modifier: own }];
  const params = parameterProperties(member).flatMap((node) => {
    const modifier = modifierOf(node);
    return modifier === undefined ? [] : [{ node: node as TSESTree.Node, modifier }];
  });
  return [...nodes, ...params];
}

function audit(context: Context, options: AllowOptions, cls: TSESTree.ClassDeclaration): void {
  const kind = declarableKindOf(context.sourceCode, options, cls);
  const members = kind === undefined ? [] : cls.body.body;
  members
    .flatMap(hiddenNodes)
    .forEach(({ node, modifier }) =>
      context.report({ node, messageId: 'hiddenMember', data: { kind, modifier } }),
    );
}

/** Forbids `private`, `protected` and `#private` members in classes decorated with `@Component`, `@Directive` or `@Pipe` */
export const noDeclarableHiddenMember = createRule<Options, MessageIds>({
  name: 'no-declarable-hidden-member',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbids private, protected and #private members in Angular components, directives and pipes and requires leaving every member public.',
    },
    messages: {
      hiddenMember: 'Do not hide members of a {{kind}} with {{modifier}}. Leave the member public.',
    },
    schema: [allowOptionsSchema],
  },
  defaultOptions: [defaultAllowOptions],
  create(context, [options]) {
    return { ClassDeclaration: (node) => audit(context, options ?? {}, node) };
  },
});
