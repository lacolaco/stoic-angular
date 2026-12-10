import { type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'noLegacyForms';
type Options = [];
type Context = TSESLint.RuleContext<MessageIds, Options>;

const LEGACY_FORMS_MODULE = '@angular/forms';

function specifierValue(node: TSESTree.Node | null): string | undefined {
  if (node === null) {
    return undefined;
  }
  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0 && node.quasis.length === 1) {
    return node.quasis[0]?.value.cooked ?? undefined;
  }
  return undefined;
}

function checkSource(context: Context, source: TSESTree.Node | null): void {
  if (source !== null && specifierValue(source) === LEGACY_FORMS_MODULE) {
    context.report({ node: source, messageId: 'noLegacyForms' });
  }
}

/** Forbids importing from `@angular/forms` and requires Signal Forms from `@angular/forms/signals` instead */
export const noLegacyForms = createRule<Options, MessageIds>({
  name: 'no-legacy-forms',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbids importing from @angular/forms and requires Signal Forms from @angular/forms/signals instead.',
    },
    messages: {
      noLegacyForms:
        'Do not import from @angular/forms. Use Signal Forms from @angular/forms/signals instead (form(), the FormField directive, and FormValueControl / FormCheckboxControl for custom controls)',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    return {
      ImportDeclaration: (node) => checkSource(context, node.source),
      ExportNamedDeclaration: (node) => checkSource(context, node.source),
      ExportAllDeclaration: (node) => checkSource(context, node.source),
      ImportExpression: (node) => checkSource(context, node.source),
      TSImportType: (node) => checkSource(context, node.source),
    };
  },
});
