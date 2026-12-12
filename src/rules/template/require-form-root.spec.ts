import { RuleTester } from '@typescript-eslint/rule-tester';
import angular from 'angular-eslint';
import { afterAll, describe, it } from 'vitest';
import { requireFormRoot } from './require-form-root';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parser: angular.templateParser } });

const error = { messageId: 'requireFormRoot' } as const;

tester.run('require-form-root', requireFormRoot, {
  valid: [
    {
      name: 'An uppercase FORM tag, which the form[formRoot] selector does not match',
      code: '<FORM><input [formField]="f.name" /></FORM>',
    },
    {
      name: 'A form with [formRoot] and a direct [formField] child',
      code: '<form [formRoot]="profileForm"><input [formField]="profileForm.name" /></form>',
    },
    {
      name: 'A form with a plain formRoot attribute',
      code: '<form formRoot><input [formField]="profileForm.name" /></form>',
    },
    {
      name: 'A form with bind-formRoot',
      code: '<form bind-formRoot="profileForm"><input [formField]="profileForm.name" /></form>',
    },
    {
      name: 'A form with [formRoot] and fields nested in blocks',
      code: `
<form [formRoot]="f">
  @if (show) { <input [formField]="f.a" /> }
  @for (item of items; track item) { <input [formField]="f.b" /> }
</form>`,
    },
    {
      name: 'A form without formField descendants',
      code: '<form role="search" action="/search"><input name="q" /><button type="submit">Go</button></form>',
    },
    {
      name: 'Other events on a form',
      code: '<form [formRoot]="f" (reset)="clear()" (keydown.enter)="next()"><input [formField]="f.name" /></form>',
    },
    {
      name: 'A submit binding on an element that is not a form',
      code: '<app-dialog (submit)="save()"></app-dialog><button (click)="save()">Save</button>',
    },
    {
      name: 'A formField outside any form',
      code: '<div><input [formField]="f.name" /></div>',
    },
    {
      name: 'A formField on the form element itself is not a descendant',
      code: '<form [formField]="f.name"></form>',
    },
    {
      name: 'An attribute binding is not the formField directive',
      code: '<form><input [attr.formField]="value" /></form>',
    },
    {
      name: 'A class binding is not the formField directive',
      code: '<form><input [class.formField]="active" /></form>',
    },
    {
      name: 'formField in a sibling of the form is not inside it',
      code: '<form></form><input [formField]="f.name" />',
    },
    {
      name: 'A formField inside a child component template is not visible',
      code: '<form><app-name-field /></form>',
    },
    {
      name: 'An element named like form but not a form element',
      code: '<app-form><input [formField]="f.name" /></app-form>',
    },
    {
      name: 'Nested forms where each form binds formRoot',
      code: '<form [formRoot]="outer"><form [formRoot]="inner"><input [formField]="inner.a" /></form></form>',
    },
  ],
  invalid: [
    {
      name: 'A direct [formField] child',
      code: '<form><input [formField]="f.name" /></form>',
      errors: [{ ...error, line: 1, column: 1, endLine: 1, endColumn: 7 }],
    },
    {
      name: 'A (submit) binding on a form with formRoot',
      code: '<form [formRoot]="f" (submit)="save()"><input [formField]="f.name" /></form>',
      errors: [{ messageId: 'noSubmitBinding', data: { name: 'submit' }, line: 1, column: 22, endLine: 1, endColumn: 39 }],
    },
    {
      name: 'A (submit) binding on a form without fields',
      code: '<form (submit)="save()"><input name="q" /></form>',
      errors: [{ messageId: 'noSubmitBinding', data: { name: 'submit' } }],
    },
    {
      name: 'An (ngSubmit) binding on a form',
      code: '<form (ngSubmit)="save()"></form>',
      errors: [{ messageId: 'noSubmitBinding', data: { name: 'ngSubmit' } }],
    },
    {
      name: 'Global submit targets on a form',
      code: '<form (document:submit)="a()" (window:submit)="b()"></form>',
      errors: [
        { messageId: 'noSubmitBinding', data: { name: 'submit' }, column: 7 },
        { messageId: 'noSubmitBinding', data: { name: 'submit' }, column: 31 },
      ],
    },
    {
      name: 'An on-submit binding on a form',
      code: '<form on-submit="save()"></form>',
      errors: [{ messageId: 'noSubmitBinding', data: { name: 'submit' } }],
    },
    {
      name: 'A (submit) binding and missing formRoot are both reported',
      code: '<form (submit)="save()"><input [formField]="f.name" /></form>',
      errors: [
        { ...error, line: 1, column: 1, endLine: 1, endColumn: 25 },
        { messageId: 'noSubmitBinding', data: { name: 'submit' } },
      ],
    },
    {
      name: 'A plain formField attribute',
      code: '<form><app-text formField></app-text></form>',
      errors: [error],
    },
    {
      name: 'bind-formField',
      code: '<form><input bind-formField="f.name" /></form>',
      errors: [error],
    },
    {
      name: 'An attribute binding of formRoot does not apply the directive',
      code: '<form [attr.formRoot]="f"><input [formField]="f.name" /></form>',
      errors: [error],
    },
    {
      name: 'A field nested in plain elements',
      code: '<form><fieldset><label>Name <input [formField]="f.name" /></label></fieldset></form>',
      errors: [error],
    },
    {
      name: 'A field in @if',
      code: '<form>@if (show) { <input [formField]="f.name" /> }</form>',
      errors: [error],
    },
    {
      name: 'A field in @else if',
      code: '<form>@if (a) { <p></p> } @else if (b) { <input [formField]="f.name" /> }</form>',
      errors: [error],
    },
    {
      name: 'A field in @else',
      code: '<form>@if (a) { <p></p> } @else { <input [formField]="f.name" /> }</form>',
      errors: [error],
    },
    {
      name: 'A field in @for',
      code: '<form>@for (item of items; track item) { <input [formField]="f.items[$index]" /> }</form>',
      errors: [error],
    },
    {
      name: 'A field in @empty',
      code: '<form>@for (item of items; track item) { <p></p> } @empty { <input [formField]="f.name" /> }</form>',
      errors: [error],
    },
    {
      name: 'A field in @case',
      code: '<form>@switch (kind) { @case (1) { <input [formField]="f.name" /> } }</form>',
      errors: [error],
    },
    {
      name: 'A field in @default',
      code: '<form>@switch (kind) { @case (1) { <p></p> } @default { <input [formField]="f.name" /> } }</form>',
      errors: [error],
    },
    {
      name: 'A field in @defer',
      code: '<form>@defer { <input [formField]="f.name" /> }</form>',
      errors: [error],
    },
    {
      name: 'A field in @placeholder',
      code: '<form>@defer { <p></p> } @placeholder { <input [formField]="f.name" /> }</form>',
      errors: [error],
    },
    {
      name: 'A field in @loading',
      code: '<form>@defer { <p></p> } @loading { <input [formField]="f.name" /> }</form>',
      errors: [error],
    },
    {
      name: 'A field in @error',
      code: '<form>@defer { <p></p> } @error { <input [formField]="f.name" /> }</form>',
      errors: [error],
    },
    {
      name: 'A field in <ng-template>',
      code: '<form><ng-template><input [formField]="f.name" /></ng-template></form>',
      errors: [error],
    },
    {
      name: 'A field in <ng-container>',
      code: '<form><ng-container><input [formField]="f.name" /></ng-container></form>',
      errors: [error],
    },
    {
      name: 'A field with a structural directive',
      code: '<form><input *ngIf="show" [formField]="f.name" /></form>',
      errors: [error],
    },
    {
      name: 'A field inside an element with a structural directive',
      code: '<form><div *ngIf="show"><input [formField]="f.name" /></div></form>',
      errors: [error],
    },
    {
      name: 'A form with a structural directive',
      code: '<form *ngIf="show"><input [formField]="f.name" /></form>',
      errors: [error],
    },
    {
      name: 'Several fields report the form once',
      code: '<form><input [formField]="f.a" /><input [formField]="f.b" /></form>',
      errors: [error],
    },
    {
      name: 'Each form without formRoot is reported on its start tag',
      code: [
        '<form [formRoot]="a"><input [formField]="a.x" /></form>',
        '<form><input [formField]="b.x" /></form>',
        '<form><p></p></form>',
        '<form class="c"><input [formField]="c.x" /></form>',
      ].join('\n'),
      errors: [
        { ...error, line: 2, column: 1, endLine: 2, endColumn: 7 },
        { ...error, line: 4, column: 1, endLine: 4, endColumn: 17 },
      ],
    },
    {
      name: 'Nested forms: the outer form contains the fields of the inner form',
      code: '<form><form [formRoot]="inner"><input [formField]="inner.a" /></form></form>',
      errors: [{ ...error, column: 1, endColumn: 7 }],
    },
    {
      name: 'Nested forms without formRoot are both reported',
      code: '<form><form><input [formField]="inner.a" /></form></form>',
      errors: [
        { ...error, column: 1, endColumn: 7 },
        { ...error, column: 7, endColumn: 13 },
      ],
    },
    {
      name: 'Nested forms: only the inner form contains a field and lacks formRoot',
      code: '<form [formRoot]="outer"><form><input [formField]="inner.a" /></form></form>',
      errors: [{ ...error, column: 26, endColumn: 32 }],
    },
  ],
});
