# stoic-angular/no-declarable-suffix

📝 Forbids Component and Directive suffixes on Angular component and directive class names.

<!-- end auto-generated rule header -->

A `@Component` or `@Directive` decorator already states the Angular role of a class. Name the class after what it represents instead of repeating the role as a suffix.

## Rule details

The rule reports the name of a class declaration or a named class expression when:

- the name ends with `Component` and the class is decorated with `@Component` from `@angular/core`, or
- the name ends with `Directive` and the class is decorated with `@Directive` from `@angular/core`.

The decorator is resolved with scope analysis, without type information. It counts when it refers to a value import from `@angular/core`, called or not:

- a named import, aliased or not: `@Component({...})`, `@Component`, `@NgComponent({...})`
- a member of a namespace import: `@ng.Component({...})`, `@(ng['Component'])({...})`

The rule has no options and provides no autofix.

Examples of incorrect code for this rule:

```ts
import { Component } from '@angular/core';

@Component({ selector: 'app-user-profile', template: '' })
export class UserProfileComponent {}
```

```ts
import { Directive as NgDirective } from '@angular/core';

@NgDirective({ selector: '[appHighlight]' })
export class HighlightDirective {}
```

```ts
import * as ng from '@angular/core';

export const Panel = @ng.Component({ selector: 'app-panel', template: '' }) class PanelComponent {};
```

Examples of correct code for this rule:

```ts
import { Component, Directive } from '@angular/core';

@Component({ selector: 'app-user-profile', template: '' })
export class UserProfile {}

@Directive({ selector: '[appHighlight]' })
export class Highlight {}
```

```ts
import { Injectable, Pipe } from '@angular/core';

@Pipe({ name: 'double' })
export class DoublePipe {}

@Injectable({ providedIn: 'root' })
export class UserService {}
```

```ts
import { Component } from './my-framework';

@Component({ template: '' })
export class PanelComponent {}
```

The rule does not report:

- classes named exactly `Component` or `Directive`, and anonymous classes
- a suffix that does not match the decorator (`@Component` on `FooDirective`, `@Directive` on `FooComponent`)
- `@Pipe` and `@Injectable` classes
- a decorator imported from another module, a type-only import, or a local declaration (a function, a parameter, a variable) that shadows the import
- a decorator re-exported through another module, because the rule does not follow imports across files

## Opting out

To allow a suffix in one place, disable the rule on the class and write the reason after `--`:

```ts
@Component({ template: '' })
// eslint-disable-next-line stoic-angular/no-declarable-suffix -- legacy public API export name
export class LegacyDialogComponent {}
```
