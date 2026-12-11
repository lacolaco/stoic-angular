import { createRule } from '../../support/create-rule.js';
import { reportForbiddenModules } from '../../support/module-specifiers.js';

type MessageIds = 'noLegacyForms';
type Options = [];

const LEGACY_FORMS_MODULE = '@angular/forms';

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
    return reportForbiddenModules(
      context,
      'noLegacyForms',
      (specifier) => specifier === LEGACY_FORMS_MODULE,
    );
  },
});
