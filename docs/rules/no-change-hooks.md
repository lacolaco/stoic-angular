# stoic-angular/no-change-hooks

📝 Forbids ngOnChanges and ngDoCheck lifecycle hooks in Angular components and directives and requires computed, linkedSignal, or effect with signal inputs instead.

<!-- end auto-generated rule header -->

A component or directive class should not react to changes through `ngOnChanges` or `ngDoCheck`. Derive state from signal inputs with `computed` or `linkedSignal`, and use `effect` only for side effects.

## Rule details

The rule checks class declarations decorated with `@Component({...})` or `@Directive({...})` from `@angular/core` and reports:

- Methods named `ngOnChanges` or `ngDoCheck`, regardless of modifier (`public`, `protected`, `private`, `static`, `async`, `override`). Computed keys such as `['ngOnChanges']()` and private identifiers such as `#ngOnChanges()` are not reported.
- `implements OnChanges` and `implements DoCheck` clauses whose interface comes from `@angular/core`.

The rule has no options and provides no autofix. `@Pipe` classes are out of scope because pipes have no inputs. Classes without `@Component` or `@Directive` from `@angular/core` (such as `@Injectable` services or plain classes) and class expressions are not checked.

### Pairing with `@angular-eslint/prefer-signals`

This rule is meant to be used together with `@angular-eslint/prefer-signals`, which forbids decorator-based `@Input()` and requires signal inputs (`input()` / `input.required()`). `defaults()` enables both rules; with `configure()`, enable `@angular-eslint/prefer-signals` alongside this rule.

Both hooks are covered because neither should remain as an imperative fallback once signal inputs are in place:

- **Why `ngOnChanges` is covered:** Even with `@Input()` forbidden, Angular still delivers signal input value changes to `ngOnChanges` (as noted in the Angular `OnChanges` documentation). Leaving `ngOnChanges` allowed leaves an imperative escape hatch for reacting to signal inputs instead of declaring derivations with `computed` or `linkedSignal`.
- **Why `ngDoCheck` is covered:** `ngDoCheck` is the other imperative change-detection escape route, running on every change-detection cycle so a class can manually inspect and diff values instead of expressing reactive dependencies with signals.

### How the decorators and interfaces are recognized

The rule does not use type information. It reads the `import` declarations of the file.

Decorators (`Component` and `Directive`) follow the same value-import forms as [`no-declarable-private-method`](no-declarable-private-method.md#how-the-decorators-are-recognized):

- `import { Component } from '@angular/core'` with `@Component({...})`
- `import { Component as Alias } from '@angular/core'` with `@Alias({...})`
- `import * as ng from '@angular/core'` with `@ng.Component({...})`

Interfaces (`OnChanges` and `DoCheck`) match both value imports and type-only imports from `@angular/core`:

- `import { OnChanges } from '@angular/core'`, `import type { OnChanges } from '@angular/core'`, or `import { type OnChanges } from '@angular/core'` with `implements OnChanges`
- `import { OnChanges as Alias } from '@angular/core'` (or `import type`) with `implements Alias`
- `import * as ng from '@angular/core'` (or `import type * as ng`) with `implements ng.OnChanges`

A decorator or interface imported from another module, locally defined symbols with the same name, and a file that does not import from `@angular/core` are not checked. Only the call form `@Component({...})` / `@Directive({...})` is checked.

Limitations: a symbol re-exported through another module is missed, because the rule does not follow imports across files. A local declaration that shadows an imported name is not detected.

### Examples

Examples of incorrect code for this rule:

```ts
import { Component, input, OnChanges, SimpleChanges } from '@angular/core';

@Component({ selector: 'app-user', template: '' })
export class User implements OnChanges {
  readonly firstName = input.required<string>();
  fullName = '';

  ngOnChanges(_changes: SimpleChanges): void {
    this.fullName = this.firstName().trim();
  }
}
```

```ts
import { Directive, type DoCheck } from '@angular/core';

@Directive({ selector: '[appTrack]' })
export class Track implements DoCheck {
  ngDoCheck(): void {}
}
```

```ts
import * as ng from '@angular/core';

@ng.Component({ selector: 'app-panel', template: '' })
export class Panel implements ng.OnChanges {
  ngOnChanges(): void {}
}
```

Examples of correct code for this rule:

```ts
import { Component, computed, input, linkedSignal } from '@angular/core';

@Component({ selector: 'app-user', template: '' })
export class User {
  readonly firstName = input.required<string>();
  protected readonly trimmedName = computed(() => this.firstName().trim());
  protected readonly draftName = linkedSignal(() => this.firstName());
}
```

```ts
import { Component, effect, input } from '@angular/core';

@Component({ selector: 'app-title', template: '' })
export class Title {
  readonly title = input.required<string>();

  constructor() {
    effect(() => {
      document.title = this.title();
    });
  }
}
```

```ts
import { Component, OnInit } from '@angular/core';

@Component({ selector: 'app-panel', template: '' })
export class Panel implements OnInit {
  ngOnInit(): void {}
}
```

```ts
import { Pipe, OnChanges } from '@angular/core';

@Pipe({ name: 'format' })
export class FormatPipe implements OnChanges {
  ngOnChanges(): void {}

  transform(value: string): string {
    return value;
  }
}
```

## Why

Change hooks encourage mutable fields that have to be kept in sync manually whenever inputs change or change detection runs. Declaring derived state with `computed` or `linkedSignal` makes dependencies explicit and keeps updates lazy and consistent without imperative bookkeeping. When an input change genuinely needs an external side effect such as updating the DOM or syncing with a third-party library, `effect` isolates that side effect from state derivation.

## Instead of change hooks

Replace `ngOnChanges` or `ngDoCheck` with `computed` for read-only derived state, `linkedSignal` for writable state that resets when a source signal changes, and `effect` only for side effects.

```ts
// Before
import { Component, input, OnChanges, SimpleChanges } from '@angular/core';

@Component({ selector: 'app-price', template: '' })
export class Price implements OnChanges {
  readonly amount = input.required<number>();
  protected discounted = 0;

  ngOnChanges(_changes: SimpleChanges): void {
    this.discounted = this.amount() * 0.9;
  }
}
```

```ts
// After
import { Component, computed, input } from '@angular/core';

@Component({ selector: 'app-price', template: '' })
export class Price {
  readonly amount = input.required<number>();
  protected readonly discounted = computed(() => this.amount() * 0.9);
}
```

## Opting out

To allow `ngOnChanges` or `ngDoCheck` in one place, disable the rule on the `implements` clause or method and write the reason after `--`:

```ts
// eslint-disable-next-line stoic-angular/no-change-hooks -- reason
```
