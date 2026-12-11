# stoic-angular/no-pipe-injection

📝 Forbids injecting or providing the built-in pipe classes of @angular/common.

<!-- end auto-generated rule header -->

A pipe exists to transform values in templates. Injecting a pipe class to call `transform()` from TypeScript couples the code to a template helper and its change detection behavior. Formatting logic in TypeScript should be a plain function.

## Rule details

The rule covers the pipe classes that `@angular/common` exports:

`AsyncPipe`, `CurrencyPipe`, `DatePipe`, `DecimalPipe`, `I18nPluralPipe`, `I18nSelectPipe`, `JsonPipe`, `KeyValuePipe`, `LowerCasePipe`, `PercentPipe`, `SlicePipe`, `TitleCasePipe` and `UpperCasePipe`.

A pipe is recognized through ESLint scope analysis when it comes from a named import of `@angular/common` (aliased or not) or is a member of a namespace import of `@angular/common`. The rule reports such a pipe when it is used:

- as the first argument of `inject()` from `@angular/core`;
- as the type annotation of a constructor parameter;
- as the argument of `@Inject()` from `@angular/core`;
- as an entry of a `providers` or `viewProviders` array literal;
- as the `provide`, `useClass` or `useExisting` value of a provider object literal in such an array.

`DatePipe`, `CurrencyPipe`, `DecimalPipe` and `PercentPipe` are reported with their replacement: `formatDate()`, `formatCurrency()`, `formatNumber()` and `formatPercent()` from `@angular/common`, called with `LOCALE_ID`. For the other pipes, extract the logic into a plain function.

The rule does not need type information, has no options and provides no autofix. Custom pipes are out of scope: declaring them is a separate concern.

### Examples

Examples of incorrect code for this rule:

```ts
import { Component, inject } from '@angular/core';
import { DatePipe, JsonPipe } from '@angular/common';

@Component({ selector: 'app-report', template: '{{ label }}', providers: [DatePipe] })
export class Report {
  private readonly date = inject(DatePipe);
  readonly label = this.date.transform(new Date(), 'medium');

  constructor(private readonly json: JsonPipe) {}
}
```

```ts
import { Inject } from '@angular/core';
import * as common from '@angular/common';

export class Prices {
  constructor(@Inject(common.CurrencyPipe) private readonly currency: unknown) {}
}

export const providers = [{ provide: 'percent', useExisting: common.PercentPipe }];
```

Examples of correct code for this rule:

```ts
import { Component, inject, LOCALE_ID } from '@angular/core';
import { DatePipe, formatDate } from '@angular/common';

@Component({ selector: 'app-report', imports: [DatePipe], template: '{{ today | date }} {{ label }}' })
export class Report {
  readonly today = new Date();
  readonly label = formatDate(this.today, 'medium', inject(LOCALE_ID));
}
```

The rule also allows the same names imported from another module and local declarations that shadow them:

```ts
import { inject } from '@angular/core';
import { DatePipe } from './my-date';

export class Report {
  readonly date = inject(DatePipe);
}
```
