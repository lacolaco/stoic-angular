# stoic-angular/no-custom-pipe

📝 Forbids custom Angular pipes and requires deriving values with computed() in the component instead.

<!-- end auto-generated rule header -->

Derive template values with `computed()` in the component class. For shared transformations, call a shared function from the computation. Angular exposes [`computed`](https://angular.dev/api/core/computed) in `@angular/core` to derive a reactive value from an expression.

## Rule details

The rule reports Angular's [`@Pipe` decorator](https://angular.dev/api/core/Pipe) on a class declaration, a default export, or a class expression, and locates each report on the decorator. It decides from the decorator's import alone, without type information: the decorator must resolve through scope analysis to `Pipe` imported from `@angular/core` by a named import (aliased or not) or a namespace import member (`ng.Pipe` or `ng['Pipe']`).

The rule allows:

- a `Pipe` decorator imported from another module, or declared locally;
- a parameter or local binding that shadows the Angular import;
- Angular's [built-in pipes](https://angular.dev/guide/templates/pipes#built-in-pipes) in templates, such as [`UpperCasePipe`](https://angular.dev/api/common/UpperCasePipe) from `@angular/common`.

The rule has no options and provides no autofix. `defaults()` enables it automatically.

### Incorrect

```ts
import { Pipe } from '@angular/core';

@Pipe({ name: 'double' })
export class DoublePipe {
  transform(value: number): number {
    return value * 2;
  }
}
```

### Correct

The [`Component`](https://angular.dev/api/core/Component) template reads the derived value, and the component supplies the source value through a signal [`input`](https://angular.dev/api/core/input).

```ts
import { Component, computed, input } from '@angular/core';

@Component({ selector: 'app-total', template: '{{ doubled() }}' })
export class Total {
  readonly count = input.required<number>();
  protected readonly doubled = computed(() => this.count() * 2);
}
```
