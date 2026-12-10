# stoic-angular/no-template-url

📝 Forbids templateUrl in Angular components and requires an inline template instead.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

Templates in Angular components should always be inline `template` properties, never separate HTML files referenced by `templateUrl`.

## Rule details

The rule reports every `templateUrl` property in the object passed to a `Component` decorator, regardless of how long the template is.

It does not report a `templateUrl` property outside a `Component` decorator, a computed property `[templateUrl]`, or an inline `template`.

Keeping the template inline keeps the component class and its markup in one file, avoiding jumps between two files and encouraging small, focused components. If you want to cap the length of inline templates, pair this rule with `@angular-eslint/component-max-inline-declarations`.

### Autofix

`--fix` replaces a `templateUrl: '...'` property with `template: \`...\`` when the value is a string literal and the referenced file can be read (resolved relative to the file being linted):

- The HTML is re-indented one level (two spaces) deeper than the line that holds `templateUrl`.
- `\`, `` ` `` and `${` in the HTML are escaped.
- A file that contains only whitespace becomes an empty template literal.
- The HTML file is not deleted. Delete it yourself once nothing refers to it.
- `styleUrl` and `styleUrls` are not touched.

When the value is not a string literal or the referenced file cannot be read, the rule still reports `templateUrl` without applying a fix.

### How the decorator is recognized

The rule does not use type information. It reads the `import` declarations of the file and follows the same forms as [`no-declarable-private-method`](no-declarable-private-method.md#how-the-decorators-are-recognized):

- `import { Component } from '@angular/core'` with `@Component({...})`
- `import { Component as Alias } from '@angular/core'` with `@Alias({...})`
- `import * as ng from '@angular/core'` with `@ng.Component({...})`

A decorator imported from another module, a locally defined decorator with the same name, and a file that does not import from `@angular/core` are not checked.

Limitations: a decorator that is re-exported through another module is missed, because the rule does not follow imports across files. A local variable that shadows the imported name is not detected.

### Examples

Examples of incorrect code for this rule:

```ts
import { Component } from '@angular/core';

@Component({
  selector: 'app-card',
  templateUrl: './card.component.html',
})
export class Card {}
```

```ts
import * as ng from '@angular/core';

@ng.Component({
  selector: 'app-report',
  templateUrl: './report.component.html',
})
export class Report {}
```

Examples of correct code for this rule:

```ts
import { Component } from '@angular/core';

@Component({
  selector: 'app-card',
  template: `
    <h2>{{ title }}</h2>
    <p>{{ body }}</p>
  `,
})
export class Card {}
```

```ts
import { Component } from './my-framework';

@Component({
  selector: 'app-card',
  templateUrl: './card.component.html',
})
export class Card {}
```

## Opting out

To allow `templateUrl` in one place, disable the rule on the property and write the reason after `--`:

```ts
// eslint-disable-next-line stoic-angular/no-template-url -- reason
```
