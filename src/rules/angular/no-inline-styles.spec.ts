import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';
import { noInlineStyles } from './no-inline-styles';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester();

const component = (props: string) => `
import { Component } from '@angular/core';
@Component({
  ${props}
})
export class Probe {}
`;

tester.run('no-inline-styles', noInlineStyles, {
  valid: [
    {
      name: 'External styleUrl is allowed',
      code: component(`template: '', styleUrl: './probe.css'`),
    },
    {
      name: 'External styleUrls is allowed',
      code: component(`template: '', styleUrls: ['./probe.css']`),
    },
    {
      name: 'Component without styles is allowed',
      code: component(`template: ''`),
    },
    {
      name: 'A styles property outside the Component decorator is ignored',
      code: `export const config = { styles: ['h1 { color: red; }'] };`,
    },
    {
      name: 'A locally defined Component function is not the Angular decorator',
      code: `
const Component = (o) => (c) => c;
@Component({
  styles: ['h1 { color: red; }']
})
export class Probe {}
`,
    },
    {
      name: 'A Component decorator imported from another module is ignored',
      code: `
import { Component } from './my-decorators';
@Component({
  styles: ['h1 { color: red; }']
})
export class Probe {}
`,
    },
    {
      name: 'A computed styles property is ignored',
      code: `
import { Component } from '@angular/core';
const styles = 'other';
@Component({
  [styles]: ['h1 { color: red; }']
})
export class Probe {}
`,
    },
    {
      name: 'A non-Component Angular decorator is ignored',
      code: `
import { Directive } from '@angular/core';
@Directive({
  styles: ['h1 { color: red; }']
})
export class Probe {}
`,
    },
  ],
  invalid: [
    {
      name: 'Reports array inline styles in Component',
      code: component(`template: '', styles: ['h1 { color: red; }']`),
      errors: [{ messageId: 'noInlineStyles' }],
    },
    {
      name: 'Reports string inline styles in Component',
      code: component(`template: '', styles: 'h1 { color: red; }'`),
      errors: [{ messageId: 'noInlineStyles' }],
    },
    {
      name: 'Reports an empty styles array in Component',
      code: component(`template: '', styles: []`),
      errors: [{ messageId: 'noInlineStyles' }],
    },
    {
      name: 'Reports shorthand styles property in Component',
      code: `
import { Component } from '@angular/core';
const styles = ['h1 { color: red; }'];
@Component({
  template: '',
  styles
})
export class Probe {}
`,
      errors: [{ messageId: 'noInlineStyles' }],
    },
    {
      name: 'Detects an aliased import of Component from @angular/core',
      code: `
import { Component as Cmp } from '@angular/core';
@Cmp({
  template: '',
  styles: ['h1 { color: red; }']
})
export class Probe {}
`,
      errors: [{ messageId: 'noInlineStyles' }],
    },
    {
      name: 'Detects a namespace import of @angular/core',
      code: `
import * as ng from '@angular/core';
@ng.Component({
  template: '',
  styles: ['h1 { color: red; }']
})
export class Probe {}
`,
      errors: [{ messageId: 'noInlineStyles' }],
    },
  ],
});
