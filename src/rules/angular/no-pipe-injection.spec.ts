import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';
import { noPipeInjection } from './no-pipe-injection';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester();

tester.run('no-pipe-injection', noPipeInjection, {
  valid: [
    {
      name: 'Allows importing a built-in pipe into a component',
      code: `
import { Component } from '@angular/core';
import { DatePipe } from '@angular/common';

@Component({ selector: 'app-date', imports: [DatePipe], template: '{{ now | date }}' })
export class DateView {
  readonly now = new Date();
}
`,
    },
    {
      name: 'Allows formatter functions with LOCALE_ID',
      code: `
import { inject, LOCALE_ID } from '@angular/core';
import { formatDate } from '@angular/common';

export class ReportService {
  private readonly locale = inject(LOCALE_ID);
  format(value: Date): string {
    return formatDate(value, 'medium', this.locale);
  }
}
`,
    },
    {
      name: 'Allows the same names from another module in every form',
      code: `
import { Component, Inject, inject } from '@angular/core';
import { DatePipe, AsyncPipe } from './pipes';
import * as common from './common';

@Component({ selector: 'app-x', template: '', providers: [DatePipe, { provide: AsyncPipe, useClass: common.DatePipe }], viewProviders: [common.AsyncPipe] })
export class X {
  readonly date = inject(DatePipe);
  readonly async = inject(common.AsyncPipe);
  constructor(json: common.JsonPipe, @Inject(DatePipe) other: DatePipe) {}
}
`,
    },
    {
      name: 'Allows local declarations that shadow a built-in pipe name',
      code: `
import { inject } from '@angular/core';
import { DatePipe } from '@angular/common';

export function create() {
  class DatePipe {}
  return inject(DatePipe);
}

export function provide() {
  const DatePipe = Symbol('date');
  return { providers: [DatePipe, { provide: DatePipe, useExisting: DatePipe }] };
}

export class Holder<DatePipe> {
  constructor(date: DatePipe) {}
}
`,
    },
    {
      name: 'Allows a local class with a built-in pipe name without any import',
      code: `
import { inject } from '@angular/core';

class DatePipe {}

export class X {
  readonly date = inject(DatePipe);
  constructor(date: DatePipe) {}
}
`,
    },
    {
      name: 'Allows inject and Inject that do not come from @angular/core',
      code: `
import { DatePipe } from '@angular/common';
import { inject, Inject } from './di';

export class X {
  readonly date = inject(DatePipe);
  constructor(@Inject(DatePipe) other: unknown) {}
}
`,
    },
    {
      name: 'Allows non-pipe exports of @angular/common',
      code: `
import { inject } from '@angular/core';
import { Location, DOCUMENT } from '@angular/common';

export class X {
  readonly location = inject(Location);
  readonly document = inject(DOCUMENT);
  constructor(location: Location) {}
}
export const config = { providers: [Location, { provide: DOCUMENT, useValue: document }] };
`,
    },
    {
      name: 'Allows a built-in pipe as a value of other provider keys and other arrays',
      code: `
import { DatePipe } from '@angular/common';

export const config = {
  providers: [{ provide: 'date', useValue: DatePipe }],
  declarations: [DatePipe],
};
`,
    },
  ],
  invalid: [
    {
      name: 'Reports inject() with a built-in pipe that has a formatter',
      code: `
import { inject } from '@angular/core';
import { DatePipe, CurrencyPipe, DecimalPipe, PercentPipe } from '@angular/common';

export class X {
  readonly date = inject(DatePipe);
  readonly currency = inject(CurrencyPipe);
  readonly decimal = inject(DecimalPipe);
  readonly percent = inject(PercentPipe);
}
`,
      errors: [
        { messageId: 'useFormatter', data: { pipe: 'DatePipe', formatter: 'formatDate' }, line: 6 },
        { messageId: 'useFormatter', data: { pipe: 'CurrencyPipe', formatter: 'formatCurrency' }, line: 7 },
        { messageId: 'useFormatter', data: { pipe: 'DecimalPipe', formatter: 'formatNumber' }, line: 8 },
        { messageId: 'useFormatter', data: { pipe: 'PercentPipe', formatter: 'formatPercent' }, line: 9 },
      ],
    },
    {
      name: 'Reports inject() with every other built-in pipe',
      code: `
import { inject } from '@angular/core';
import { AsyncPipe, I18nPluralPipe, I18nSelectPipe, JsonPipe, KeyValuePipe, LowerCasePipe, SlicePipe, TitleCasePipe, UpperCasePipe } from '@angular/common';

export const pipes = [
  inject(AsyncPipe),
  inject(I18nPluralPipe),
  inject(I18nSelectPipe),
  inject(JsonPipe),
  inject(KeyValuePipe),
  inject(LowerCasePipe),
  inject(SlicePipe),
  inject(TitleCasePipe),
  inject(UpperCasePipe),
];
`,
      errors: [
        'AsyncPipe',
        'I18nPluralPipe',
        'I18nSelectPipe',
        'JsonPipe',
        'KeyValuePipe',
        'LowerCasePipe',
        'SlicePipe',
        'TitleCasePipe',
        'UpperCasePipe',
      ].map((pipe) => ({ messageId: 'extractPipeLogic' as const, data: { pipe } })),
    },
    {
      name: 'Reports aliased imports of the pipe and of inject()',
      code: `
import { inject as di } from '@angular/core';
import { DatePipe as Dates, JsonPipe as Json } from '@angular/common';

export class X {
  readonly date = di(Dates);
  readonly json = di(Json, { optional: true });
}
`,
      errors: [
        { messageId: 'useFormatter', data: { pipe: 'DatePipe', formatter: 'formatDate' }, line: 6, column: 22 },
        { messageId: 'extractPipeLogic', data: { pipe: 'JsonPipe' }, line: 7, column: 22 },
      ],
    },
    {
      name: 'Reports namespace imports of the pipe and of inject()',
      code: `
import * as core from '@angular/core';
import * as common from '@angular/common';

export class X {
  readonly date = core.inject(common.DatePipe);
}
`,
      errors: [{ messageId: 'useFormatter', data: { pipe: 'DatePipe', formatter: 'formatDate' }, line: 6, column: 31 }],
    },
    {
      name: 'Reports a built-in pipe as the type of a constructor parameter',
      code: `
import { Component } from '@angular/core';
import { DatePipe, AsyncPipe } from '@angular/common';
import * as common from '@angular/common';

@Component({ selector: 'app-x', template: '' })
export class X {
  constructor(
    date: DatePipe,
    private readonly async: AsyncPipe,
    public json: common.JsonPipe = null!,
  ) {}
}
`,
      errors: [
        { messageId: 'useFormatter', data: { pipe: 'DatePipe', formatter: 'formatDate' }, line: 9, column: 11 },
        { messageId: 'extractPipeLogic', data: { pipe: 'AsyncPipe' }, line: 10, column: 29 },
        { messageId: 'extractPipeLogic', data: { pipe: 'JsonPipe' }, line: 11, column: 18 },
      ],
    },
    {
      name: 'Reports a built-in pipe as the argument of @Inject()',
      code: `
import { Inject } from '@angular/core';
import * as core from '@angular/core';
import { CurrencyPipe, SlicePipe } from '@angular/common';

export class X {
  constructor(@Inject(CurrencyPipe) currency: unknown, @core.Inject(SlicePipe) slice: unknown) {}
}
`,
      errors: [
        { messageId: 'useFormatter', data: { pipe: 'CurrencyPipe', formatter: 'formatCurrency' }, line: 7, column: 23 },
        { messageId: 'extractPipeLogic', data: { pipe: 'SlicePipe' }, line: 7, column: 69 },
      ],
    },
    {
      name: 'Reports a built-in pipe as an entry of providers and viewProviders',
      code: `
import { Component } from '@angular/core';
import { DatePipe, UpperCasePipe } from '@angular/common';
import * as common from '@angular/common';

@Component({
  selector: 'app-x',
  template: '',
  providers: [DatePipe],
  viewProviders: [UpperCasePipe, common.PercentPipe],
})
export class X {}
`,
      errors: [
        { messageId: 'useFormatter', data: { pipe: 'DatePipe', formatter: 'formatDate' }, line: 9, column: 15 },
        { messageId: 'extractPipeLogic', data: { pipe: 'UpperCasePipe' }, line: 10, column: 19 },
        { messageId: 'useFormatter', data: { pipe: 'PercentPipe', formatter: 'formatPercent' }, line: 10, column: 34 },
      ],
    },
    {
      name: 'Reports a built-in pipe as provide, useClass or useExisting of a provider object',
      code: `
import { DecimalPipe, KeyValuePipe, TitleCasePipe } from '@angular/common';

export const config = {
  providers: [
    { provide: DecimalPipe, useValue: null },
    { provide: 'formatter', useClass: KeyValuePipe },
    { provide: 'title', useExisting: TitleCasePipe },
  ],
};
`,
      errors: [
        { messageId: 'useFormatter', data: { pipe: 'DecimalPipe', formatter: 'formatNumber' }, line: 6, column: 16 },
        { messageId: 'extractPipeLogic', data: { pipe: 'KeyValuePipe' }, line: 7, column: 39 },
        { messageId: 'extractPipeLogic', data: { pipe: 'TitleCasePipe' }, line: 8, column: 38 },
      ],
    },
  ],
});
