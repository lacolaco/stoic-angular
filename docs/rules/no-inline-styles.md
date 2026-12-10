# stoic-angular/no-inline-styles

📝 Forbids inline styles in Angular components and requires external CSS files referenced by styleUrl or styleUrls instead.

<!-- end auto-generated rule header -->

Styles in Angular components should live in external CSS files referenced by `styleUrl` or `styleUrls`, never inline in the `styles` property.

## Rule details

The rule reports every `styles` property in the object passed to a `Component` decorator, regardless of whether its value is an array, a string, or an expression.

It does not report a `styles` property outside a `Component` decorator, a computed property `[styles]`, or components that use `styleUrl` or `styleUrls`.

Moving styles into external CSS files keeps CSS tooling, syntax highlighting, and formatting working natively and keeps component TypeScript files focused on behavior and template markup.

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
  template: '<h2>{{ title }}</h2>',
  styles: ['h2 { font-weight: 600; }'],
})
export class Card {}
```

```ts
import { Component } from '@angular/core';

@Component({
  selector: 'app-card',
  template: '<h2>{{ title }}</h2>',
  styles: `
    h2 {
      font-weight: 600;
    }
  `,
})
export class Card {}
```

Examples of correct code for this rule:

```ts
import { Component } from '@angular/core';

@Component({
  selector: 'app-card',
  template: '<h2>{{ title }}</h2>',
  styleUrl: './card.css',
})
export class Card {}
```

```ts
import { Component } from '@angular/core';

@Component({
  selector: 'app-card',
  template: '<h2>{{ title }}</h2>',
  styleUrls: ['./card.css'],
})
export class Card {}
```

## Opting out

To allow inline `styles` in one place, disable the rule on the property and write the reason after `--`:

```ts
// eslint-disable-next-line stoic-angular/no-inline-styles -- reason
```
