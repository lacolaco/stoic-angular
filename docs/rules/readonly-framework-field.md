# stoic-angular/readonly-framework-field

📝 Requires class fields initialized by an Angular framework function to be readonly.

<!-- end auto-generated rule header -->

A field that an Angular framework function initializes holds the object that Angular wires up: a signal, an input, a model, an output, a query or an injected dependency. Reassigning the field replaces that object and breaks the wiring, so such a field must be `readonly`. Angular's style guide also asks for `readonly` on properties initialized by `input`, `model`, `output` and the query functions.

## Rule details

The rule checks every class field (`PropertyDefinition`, static or not, with any accessibility and any kind of key) in every class declaration and class expression, not only in components, directives and pipes. It reports a field that lacks `readonly` when its initializer is a call to a function imported from an Angular package, such as `signal()`, `input()`, `inject()` or `toSignal()`.

A package counts as an Angular package when its module specifier is `@angular/<name>` or starts with `@angular/<name>/`, for example `@angular/core`, `@angular/core/rxjs-interop`, `@angular/forms/signals`, `@angular/common/http` or `@angular/router`. `@angularx/core` and `angular-foo` do not count.

The callee may be:

- a named import, aliased or not: `signal()` or `i()` after `import { input as i }`;
- a member chain whose root is a named import: `input.required()`, `model.required()`, `viewChild.required()`;
- a member chain whose root is a namespace import: `ng.input()`, `ng.input.required()`.

Parentheses and TypeScript wrappers around the call or the callee are ignored: `as`, `satisfies`, `!`, `<T>` assertions and instantiation expressions such as `input<string>`. Type-only imports and default imports do not count.

The message names the function as written, for example `input.required()` or `ng.input()`.

The rule does not report:

- fields that are already `readonly`, and fields without an initializer;
- initializers that are not a direct framework call, such as `inject(X).foo`, `new FormControl()`, a conditional expression, an arrow function, or a call of a locally defined function;
- calls of functions imported from non-Angular modules;
- accessor properties (`accessor x = signal(0)`), methods and constructor parameters.

The rule needs no type information, has no options and provides no autofix.

### Limitations

- The rule resolves the callee through the imports of the current file only. It does not follow re-exports or wrappers across files, so a function that a local module re-exports from Angular is not recognized.
- Only a direct call is checked. A framework call nested in a larger expression, such as `cond ? signal(1) : signal(2)`, is not.

### Examples

Examples of incorrect code for this rule:

```ts
import { Component, inject, input, model, output, signal, viewChild } from '@angular/core';

@Component({ selector: 'app-counter', template: '' })
export class Counter {
  count = signal(0);
  label = input.required<string>();
  value = model(0);
  changed = output<number>();
  field = viewChild('field');
  static shared = signal(0);
  #secret = inject(Secret);
}
```

```ts
import * as ng from '@angular/core';

export class Store {
  state = ng.signal(0);
  name = ng.input.required<string>();
}
```

Examples of correct code for this rule:

```ts
import { Component, inject, input, model, output, signal, viewChild } from '@angular/core';

@Component({ selector: 'app-counter', template: '' })
export class Counter {
  readonly count = signal(0);
  readonly label = input.required<string>();
  readonly value = model(0);
  readonly changed = output<number>();
  readonly field = viewChild('field');
  static readonly shared = signal(0);
  readonly #secret = inject(Secret);
}
```

The rule allows initializers that are not a direct framework call, and functions from other modules:

```ts
import { inject } from '@angular/core';
import { FormControl } from '@angular/forms';
import { signal } from './signals';

export class Form {
  control = new FormControl('');
  http = inject(Http).client;
  local = signal(0);
}
```
