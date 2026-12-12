# stoic-angular/require-form-root

📝 Requires the formRoot directive on a form element that contains formField fields and forbids submit bindings on form elements in Angular templates.

<!-- end auto-generated rule header -->

A form must submit through the `FormRoot` directive: every `<form>` that contains `[formField]` fields binds `[formRoot]`, and no `<form>` binds `(submit)` or `(ngSubmit)`.

This is a template rule. It runs on Angular templates parsed by `@angular-eslint/template-parser`, so `templateDefaults()` enables it, not `defaults()` or `configure()`. See [`templateDefaults`](../../README.md#templatedefaults).

## Rule details

The rule reports a `<form>` element that has, anywhere among its descendants, an element carrying the `formField` directive, while the `<form>` itself does not carry the `formRoot` directive. The report is placed on the start tag of the `<form>`.

- An element carries `formField` when it has `[formField]="..."`, `bind-formField="..."`, or a plain `formField` attribute.
- A `<form>` carries `formRoot` when it has `[formRoot]="..."`, `bind-formRoot="..."`, or a plain `formRoot` attribute. The directive selector is `form[formRoot]`.
- Descendants include elements inside control flow blocks (`@if`, `@else if`, `@else`, `@for`, `@empty`, `@switch`, `@case`, `@default`, `@defer`, `@placeholder`, `@loading`, `@error`), `<ng-template>`, `<ng-container>`, and elements with a structural directive such as `*ngIf`.
- Bindings that do not apply the directive are ignored: `[attr.formField]`, `[class.formField]`, and `[attr.formRoot]` do not count.
- The tag name is matched as written, like Angular's selector matching: `form[formRoot]` does not match `<FORM>` or `<Form>`, so the rule checks only lowercase `<form>` elements.
- A `<form>` without `formField` descendants is not reported, and neither is a `formField` element outside any `<form>`.
- A `<form>` nested in another `<form>` is invalid HTML. When it happens, each `<form>` is checked against its own descendants, so an outer `<form>` without `formRoot` is reported for the fields of an inner `<form>` too.

The rule also reports every `(submit)` and `(ngSubmit)` binding on a `<form>` element, including the `on-submit` form and global targets such as `(document:submit)` and `(window:submit)`, whether or not the `<form>` has `formRoot` or `formField` descendants. Each binding is reported on its own span. Other events on a `<form>`, such as `(reset)`, and submit bindings on other elements are not reported.

The rule has no options and provides no autofix.

Limitation: the rule sees one template at a time. A `[formField]` inside the template of a child component (for example `<form><app-address-fields /></form>`) is not visible, so such a `<form>` is not reported.

### Examples

Examples of incorrect code for this rule:

```html
<form (submit)="save()">
  <input [formField]="profileForm.name" />
  <button type="submit">Save</button>
</form>
```

```html
<form [formRoot]="profileForm" (submit)="save()">
  <input [formField]="profileForm.name" />
</form>
```

```html
<form (ngSubmit)="search()">
  <input name="q" />
</form>
```

```html
<form>
  @if (showEmail()) {
    <input type="email" [formField]="profileForm.email" />
  }
</form>
```

Examples of correct code for this rule:

```html
<form [formRoot]="profileForm">
  <input [formField]="profileForm.name" />
  <button type="submit">Save</button>
</form>
```

```html
<form role="search" action="/search">
  <input name="q" />
</form>
```

## Why

`FormRoot` (selector `form[formRoot]`, from `@angular/forms/signals`) connects a `<form>` element to a Signal Forms field tree. On the native `submit` event it calls `event.preventDefault()`, and when the form was created with a `submission` option it calls `submit()`, which marks every field as touched, skips the action while the form is invalid, tracks the submitting state, and applies the errors that the action returns to the fields.

A `<form>` with `[formField]` fields but no `[formRoot]` bypasses that path, and so does a `(submit)` or `(ngSubmit)` handler, which runs whether or not the form is valid. A hand-written handler has to repeat the touched marking, the validity check, the submitting state, and the error mapping, and a `<form>` without any handler performs a native submission that reloads the page.

## Instead of a submit binding

Pass the submit handler to `form()` as the `submission` option and bind `[formRoot]`:

```ts
readonly profileForm = form(this.profile, {
  submission: {
    action: async () => this.save(),
  },
});
```

```html
<form [formRoot]="profileForm">
  <input [formField]="profileForm.name" />
  <button type="submit">Save</button>
</form>
```

## Opting out

To allow one `<form>` without `formRoot` or with a submit binding, disable the rule for that element with an HTML comment and write the reason after `--`:

```html
<!-- eslint-disable-next-line stoic-angular/require-form-root -- reason -->
<form (submit)="save()">
  <input [formField]="profileForm.name" />
</form>
```
