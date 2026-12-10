import { type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { isAngularCoreType } from '../../support/angular-imports.js';
import { createRule } from '../../support/create-rule.js';
import { declarableKindOf } from '../../support/declarables.js';

type MessageIds = 'hookMethod' | 'hookInterface';
type Options = [];
type Context = TSESLint.RuleContext<MessageIds, Options>;

const HOOK_METHODS = new Set<string>(['ngOnChanges', 'ngDoCheck']);
const HOOK_INTERFACES = ['OnChanges', 'DoCheck'] as const;
const TARGET_OPTIONS = { allowPipe: true } as const;

function hookMethodName(member: TSESTree.ClassElement): string | undefined {
  if (member.type !== 'MethodDefinition' || member.kind !== 'method' || member.computed) {
    return undefined;
  }
  const { key } = member;
  return key.type === 'Identifier' && HOOK_METHODS.has(key.name) ? key.name : undefined;
}

function hookInterfaceName(
  program: TSESTree.Program,
  clause: TSESTree.TSClassImplements,
): string | undefined {
  return HOOK_INTERFACES.find((name) => isAngularCoreType(program, clause.expression, name));
}

function checkMethods(
  context: Context,
  kind: string,
  members: readonly TSESTree.ClassElement[],
): void {
  for (const member of members) {
    const name = hookMethodName(member);
    if (name !== undefined) {
      context.report({ node: member, messageId: 'hookMethod', data: { name, kind } });
    }
  }
}

function checkImplements(
  context: Context,
  kind: string,
  clauses: readonly TSESTree.TSClassImplements[],
): void {
  const { ast } = context.sourceCode;
  for (const clause of clauses) {
    const name = hookInterfaceName(ast, clause);
    if (name !== undefined) {
      context.report({ node: clause, messageId: 'hookInterface', data: { name, kind } });
    }
  }
}

function audit(context: Context, cls: TSESTree.ClassDeclaration): void {
  const kind = declarableKindOf(context.sourceCode, TARGET_OPTIONS, cls);
  if (kind === undefined) {
    return;
  }
  checkImplements(context, kind, cls.implements);
  checkMethods(context, kind, cls.body.body);
}

/**
 * Forbids `ngOnChanges` and `ngDoCheck` hooks and `OnChanges` / `DoCheck` implements clauses
 * in classes decorated with `@Component` or `@Directive` from `@angular/core`.
 */
export const noChangeHooks = createRule<Options, MessageIds>({
  name: 'no-change-hooks',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbids ngOnChanges and ngDoCheck lifecycle hooks in Angular components and directives and requires computed, linkedSignal, or effect with signal inputs instead.',
    },
    messages: {
      hookMethod:
        'Do not define {{name}} in a {{kind}}. Derive state from signal inputs with computed or linkedSignal, and use effect only for side effects',
      hookInterface:
        'Do not implement {{name}} in a {{kind}}. Derive state from signal inputs with computed or linkedSignal, and use effect only for side effects',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    return { ClassDeclaration: (node) => audit(context, node) };
  },
});
