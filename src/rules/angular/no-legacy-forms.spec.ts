import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';
import { noLegacyForms } from './no-legacy-forms';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester();

tester.run('no-legacy-forms', noLegacyForms, {
  valid: [
    {
      name: 'Allows Signal Forms imports from @angular/forms/signals',
      code: `import { form, FormField } from '@angular/forms/signals';`,
    },
    {
      name: 'Allows Signal Forms custom control interfaces from @angular/forms/signals',
      code: `import type { FormValueControl, FormCheckboxControl } from '@angular/forms/signals';`,
    },
    {
      name: 'Allows Signal Forms compat imports from @angular/forms/signals/compat',
      code: `import { compatForm } from '@angular/forms/signals/compat';`,
    },
    {
      name: 'Allows re-exports from @angular/forms/signals',
      code: `
export { form, FormField } from '@angular/forms/signals';
export * from '@angular/forms/signals';
`,
    },
    {
      name: 'Allows dynamic imports of @angular/forms/signals',
      code: `
const signals = import('@angular/forms/signals');
const compat = import(\`@angular/forms/signals/compat\`);
`,
    },
    {
      name: 'Allows import() type queries on @angular/forms/signals',
      code: `type FormFn = typeof import('@angular/forms/signals').form;`,
    },
    {
      name: 'Allows similarly named packages that are not @angular/forms',
      code: `
import { something } from '@angular/forms-extra';
import { other } from 'my-@angular/forms';
import { Component } from '@angular/core';
`,
    },
    {
      name: 'Ignores local exports without a from clause',
      code: `
const value = 1;
export { value };
export const answer = 42;
`,
    },
    {
      name: 'Ignores dynamic imports with non-literal or interpolated specifiers',
      code: `
const pkg = '@angular/forms';
const a = import(pkg);
const b = import(\`@angular/\${'forms'}\`);
`,
    },
  ],
  invalid: [
    {
      name: 'Reports named value imports from @angular/forms',
      code: `import { FormControl, ReactiveFormsModule } from '@angular/forms';`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 50 }],
    },
    {
      name: 'Reports default imports from @angular/forms',
      code: `import forms from '@angular/forms';`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 19 }],
    },
    {
      name: 'Reports namespace imports from @angular/forms',
      code: `import * as forms from '@angular/forms';`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 24 }],
    },
    {
      name: 'Reports import type declarations from @angular/forms',
      code: `import type { ControlValueAccessor } from '@angular/forms';`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 43 }],
    },
    {
      name: 'Reports inline type-only import specifiers from @angular/forms',
      code: `import { type AbstractControl } from '@angular/forms';`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 38 }],
    },
    {
      name: 'Reports side-effect imports from @angular/forms',
      code: `import '@angular/forms';`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 8 }],
    },
    {
      name: 'Reports named re-exports from @angular/forms',
      code: `export { FormControl } from '@angular/forms';`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 29 }],
    },
    {
      name: 'Reports type re-exports from @angular/forms',
      code: `export type { FormGroup } from '@angular/forms';`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 32 }],
    },
    {
      name: 'Reports export-all declarations from @angular/forms',
      code: `export * from '@angular/forms';`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 15 }],
    },
    {
      name: 'Reports namespace export-all declarations from @angular/forms',
      code: `export * as legacyForms from '@angular/forms';`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 30 }],
    },
    {
      name: 'Reports dynamic import() with a string literal',
      code: `const forms = import('@angular/forms');`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 22 }],
    },
    {
      name: 'Reports dynamic import() with an expressionless template literal',
      code: 'const forms = import(`@angular/forms`);',
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 22 }],
    },
    {
      name: 'Reports import() type queries on @angular/forms',
      code: `type Control = import('@angular/forms').FormControl;`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 23 }],
    },
    {
      name: 'Reports typeof import() type queries on @angular/forms',
      code: `let formsModule: typeof import('@angular/forms');`,
      errors: [{ messageId: 'noLegacyForms', line: 1, column: 32 }],
    },
  ],
});
