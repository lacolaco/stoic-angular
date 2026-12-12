# stoic-angular/no-declarable-hidden-member

📝 Forbids private, protected and #private members in Angular components, directives and pipes and requires leaving every member public.

<!-- end auto-generated rule header -->

Inside a component, directive or pipe, `private`, `protected` and `#private` hide a member from no one. A component template reads private and protected members, `protected` exists for subclasses that [`no-class-inheritance`](no-class-inheritance.md) forbids, and code that reaches a declarable through queries or dependency injection is not something to design the class against. Leave every member public.

## Rule details

The rule checks class declarations decorated with `@Component({...})`, `@Directive({...})` or `@Pipe({...})` from `@angular/core` and reports every member that is hidden with the TypeScript `private` or `protected` modifier or with a `#private` name:

- Fields, including fields whose value is a function
- Methods, and `get` and `set` accessors
- `accessor` auto-accessor fields
- `static` members
- A constructor with a `private` or `protected` modifier
- Constructor parameter properties such as `constructor(private readonly x: X)` and `constructor(protected x: X)`

Each member is reported once, on the member; a parameter property is reported on the parameter. The message names the kind (component, directive or pipe) and the modifier (`private`, `protected` or `#private`). Public members, members without a modifier and members with an explicit `public` are not reported. The rule has no autofix.

Class expressions are not checked.

### How the decorators are recognized

The rule does not use type information. It reads the `import` declarations of the file and follows these forms, shown for `Component`:

- `import { Component } from '@angular/core'` with `@Component({...})`
- `import { Component as Alias } from '@angular/core'` with `@Alias({...})`
- `import * as ng from '@angular/core'` with `@ng.Component({...})`

A decorator imported from another module, a locally defined decorator with the same name, and a file that does not import from `@angular/core` are not checked. Only the call form `@Component({...})` is checked.

Limitations: a decorator that is re-exported through another module (for example `export { Component } from '@angular/core'` in a shared file) is missed, because the rule does not follow imports across files. A local variable that shadows the imported name is not detected.

## Options

The rule takes one optional object with three boolean keys, one per kind of class:

- `allowComponent`: allow hidden members in `@Component` classes
- `allowDirective`: allow hidden members in `@Directive` classes
- `allowPipe`: allow hidden members in `@Pipe` classes

Every key defaults to `false`, so all three kinds are checked without options and with `{}`. Setting a key to `true` excludes that kind from the check and leaves the others checked. Other keys and non-boolean values are rejected.

With `configure`, `true` checks all three kinds, and an option object excludes the kinds you allow:

```js
// Check components, directives and pipes
stoicAngular.configure({ 'no-declarable-hidden-member': true });

// Check components and directives; allow hidden members in pipes
stoicAngular.configure({ 'no-declarable-hidden-member': { allowPipe: true } });
```

With a flat config written by hand:

```js
export default [
  {
    plugins: { 'stoic-angular': stoicAngular },
    rules: {
      'stoic-angular/no-declarable-hidden-member': ['error', { allowPipe: true }],
    },
  },
];
```

### Examples

Examples of incorrect code for this rule:

```ts
import { Component } from '@angular/core';

@Component({ selector: 'app-panel', template: '' })
export class Panel {
  private readonly label = 'panel';
  protected tally(): number {
    return 1;
  }
}
```

```ts
import { Directive } from '@angular/core';

@Directive({ selector: '[appHighlight]' })
export class Highlight {
  constructor(private readonly host: ElementRef) {}

  #active = false;
}
```

```ts
import * as ng from '@angular/core';

@ng.Pipe({ name: 'double' })
export class DoublePipe {
  transform(value: number): number {
    return this.twice(value);
  }

  private twice = (value: number): number => value * 2;
}
```

Examples of correct code for this rule:

```ts
import { Component } from '@angular/core';

@Component({ selector: 'app-panel', template: '' })
export class Panel {
  readonly label = 'panel';
  tally(): number {
    return 1;
  }
}
```

```ts
import { Component } from './my-framework';

@Component({ selector: 'app-panel', template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}
```

Examples of correct code with the option `{ allowDirective: true }`:

```ts
import { Directive } from '@angular/core';

@Directive({ selector: '[appHighlight]' })
export class Highlight {
  private tally(): number {
    return 1;
  }
}
```

## Why

A component template can read `private` and `protected` members, so the modifiers do not protect anything the template touches. `protected` exists for subclasses, and [`no-class-inheritance`](no-class-inheritance.md) forbids inheritance. Hiding a member from queries or dependency injection is not a goal either. A modifier on these classes only adds a distinction that carries no meaning, so the rule leaves every member public.

## Opting out

To allow a hidden member in one place, disable the rule on the member and write the reason after `--`:

```ts
// eslint-disable-next-line stoic-angular/no-declarable-hidden-member -- reason
```
