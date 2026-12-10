# stoic-angular/no-legacy-forms

📝 Forbids importing from @angular/forms and requires Signal Forms from @angular/forms/signals instead.

<!-- end auto-generated rule header -->

Form code should use Signal Forms (`@angular/forms/signals`), not the legacy `@angular/forms` entry point.

## Rule details

The rule checks every module specifier that is exactly `'@angular/forms'` and reports it in:

- `import` declarations, including value imports, default and namespace imports, `import type`, inline `type` specifiers, and side-effect `import '@angular/forms'`
- Re-exports: `export { ... } from '@angular/forms'`, `export type { ... } from '@angular/forms'`, `export * from '@angular/forms'`, and `export * as ... from '@angular/forms'`
- Dynamic `import('@angular/forms')` with a string literal or a template literal without expressions
- Type queries using `import('@angular/forms')` (`TSImportType`)

The rule has no options and provides no autofix.

Subpaths such as `@angular/forms/signals` and `@angular/forms/signals/compat` are not reported, nor are similarly named packages or dynamic `import()` calls whose specifier is a variable or interpolated template literal.

### Why a dedicated rule instead of `no-restricted-imports`

This rule is not implemented as a wrapper over ESLint's core `no-restricted-imports` rule. Because `defaults()` enables every rule in the plugin at once, configuring `no-restricted-imports` inside `defaults()` would collide with the user's own `no-restricted-imports` options in flat config. Keeping `no-legacy-forms` as its own rule leaves `no-restricted-imports` free for project-specific restrictions and also covers re-exports, dynamic `import()`, and `import()` type queries.

### Examples

Examples of incorrect code for this rule:

```ts
import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule],
  template: '<input [formControl]="name" />',
})
export class Profile {
  readonly name = new FormControl('');
}
```

```ts
import type { ControlValueAccessor } from '@angular/forms';
```

```ts
export { FormsModule } from '@angular/forms';
export * from '@angular/forms';
```

```ts
const forms = import('@angular/forms');
type LegacyControl = import('@angular/forms').FormControl;
```

Examples of correct code for this rule:

```ts
import { Component, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';

@Component({
  selector: 'app-profile',
  imports: [FormField],
  template: '<input [formField]="profileForm.name" />',
})
export class Profile {
  readonly profile = signal({ name: '' });
  readonly profileForm = form(this.profile);
}
```

```ts
import { Component, model } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';

@Component({
  selector: 'app-text-input',
  template: '<input [value]="value()" (input)="value.set($any($event.target).value)" />',
})
export class TextInput implements FormValueControl<string> {
  readonly value = model('');
}
```

## Why

Forbidding imports from `@angular/forms` forces form code onto Signal Forms (`@angular/forms/signals`):

- Components cannot import `FormsModule` or `ReactiveFormsModule`, so template-driven and reactive directives such as `ngModel` and `formControl` stop compiling in templates as well.
- Custom form controls cannot import `ControlValueAccessor` or `NG_VALUE_ACCESSOR` and must implement `FormValueControl` or `FormCheckboxControl` from `@angular/forms/signals` instead.
- Third-party `ControlValueAccessor` components (such as Angular Material controls) keep working through the `FormField` directive from `@angular/forms/signals`, which accepts them for backwards compatibility without the application importing `@angular/forms`.

## Interop and migration

`@angular/forms/signals/compat` interop (`compatForm()`) bridges Signal Forms with legacy `FormControl` instances and therefore requires importing `FormControl` from `@angular/forms`. Projects mid-migration can either disable this rule in `defaults()`:

```js
stoicAngular.defaults({
  'no-legacy-forms': false,
});
```

Or limit it by `files` / `ignores` with `configure()` so that migrated code enforces `no-legacy-forms` while legacy or interop files stay excluded:

```js
export default defineConfig([
  {
    files: ['src/app/new-feature/**/*.ts'],
    languageOptions: { parser: tsParser },
    extends: [stoicAngular.configure({ 'no-legacy-forms': true })],
  },
]);
```

## Opting out

To allow an import from `@angular/forms` in one place, disable the rule on that line and write the reason after `--`:

```ts
// eslint-disable-next-line stoic-angular/no-legacy-forms -- compatForm interop with legacy FormControl
import { FormControl } from '@angular/forms';
```
