import * as path from 'node:path';
import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';
import { noTemplateUrl } from './no-template-url';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const fixturesDir = path.join(__dirname, 'fixtures');
const inFixtures = (name: string) => path.join(fixturesDir, name);

const longBody = Array.from({ length: 21 }, (_, i) => `    <p>Line ${i + 1}</p>`).join('\n');

const tester = new RuleTester();

const component = (props: string) => `
import { Component } from '@angular/core';
@Component({
  ${props}
})
export class Probe {}
`;

tester.run('no-template-url', noTemplateUrl, {
  valid: [
    {
      name: 'Inline templates are allowed',
      filename: inFixtures('probe.ts'),
      code: component(`template: '<p>Inline</p>'`),
    },
    {
      name: 'A templateUrl property outside the Component decorator is ignored',
      filename: inFixtures('probe.ts'),
      code: `export const config = { templateUrl: './short.html' };`,
    },
    {
      name: 'A locally defined Component function is not the Angular decorator',
      filename: inFixtures('probe.ts'),
      code: `
const Component = (o) => (c) => c;
@Component({
  templateUrl: './short.html'
})
export class Probe {}
`,
    },
    {
      name: 'A Component decorator imported from another module is ignored',
      filename: inFixtures('probe.ts'),
      code: `
import { Component } from './my-decorators';
@Component({
  templateUrl: './short.html'
})
export class Probe {}
`,
    },
    {
      name: 'A computed templateUrl property is ignored',
      filename: inFixtures('probe.ts'),
      code: `
import { Component } from '@angular/core';
const templateUrl = 'other';
@Component({
  [templateUrl]: './short.html'
})
export class Probe {}
`,
    },
    {
      name: 'A non-Component Angular decorator is ignored',
      filename: inFixtures('probe.ts'),
      code: `
import { Directive } from '@angular/core';
@Directive({
  templateUrl: './short.html'
})
export class Probe {}
`,
    },
  ],
  invalid: [
    {
      name: 'Detects short external templates and autofixes them to inline templates',
      filename: inFixtures('probe.ts'),
      code: component(`templateUrl: './short.html'`),
      errors: [{ messageId: 'noTemplateUrl' }],
      output: component('template: `\n    <p>Short {{ value }}</p>\n  `'),
    },
    {
      name: 'Detects long external templates regardless of length and autofixes them',
      filename: inFixtures('probe.ts'),
      code: component(`templateUrl: './long.html'`),
      errors: [{ messageId: 'noTemplateUrl' }],
      output: component(`template: \`\n${longBody}\n  \``),
    },
    {
      name: 'Indents a single-line decorator by the line indent, not the property column',
      filename: inFixtures('probe.ts'),
      code: `
import { Component } from '@angular/core';
@Component({ selector: 'b', templateUrl: './short.html' }) export class B {}
`,
      errors: [{ messageId: 'noTemplateUrl' }],
      output: `
import { Component } from '@angular/core';
@Component({ selector: 'b', template: \`
  <p>Short {{ value }}</p>
\` }) export class B {}
`,
    },
    {
      name: 'Uses the leading spaces of the line for a single-line decorator in an indented context',
      filename: inFixtures('probe.ts'),
      code: `
import { Component } from '@angular/core';
namespace N {
    @Component({ selector: 'b', templateUrl: './short.html' }) export class B {}
}
`,
      errors: [{ messageId: 'noTemplateUrl' }],
      output: `
import { Component } from '@angular/core';
namespace N {
    @Component({ selector: 'b', template: \`
      <p>Short {{ value }}</p>
    \` }) export class B {}
}
`,
    },
    {
      name: 'Preserves tabs in the leading whitespace of the line',
      filename: inFixtures('probe.ts'),
      code: "import { Component } from '@angular/core';\nnamespace N {\n\t@Component({ selector: 'b', templateUrl: './short.html' }) export class B {}\n}\n",
      errors: [{ messageId: 'noTemplateUrl' }],
      output:
        "import { Component } from '@angular/core';\nnamespace N {\n\t@Component({ selector: 'b', template: `\n\t  <p>Short {{ value }}</p>\n\t` }) export class B {}\n}\n",
    },
    {
      name: 'Escapes backslashes, backticks and template interpolations in the autofix',
      filename: inFixtures('probe.ts'),
      code: component(`templateUrl: './escape.html'`),
      errors: [{ messageId: 'noTemplateUrl' }],
      output: component(
        'template: `\n    <p data-path="a\\\\b" title="\\`quoted\\`">\\${value}</p>\n  `',
      ),
    },
    {
      name: 'Converts a whitespace-only file into an empty template literal',
      filename: inFixtures('probe.ts'),
      code: component(`templateUrl: './whitespace.html'`),
      errors: [{ messageId: 'noTemplateUrl' }],
      output: component('template: ``'),
    },
    {
      name: 'Reports without a fix when the referenced file cannot be read',
      filename: inFixtures('probe.ts'),
      code: component(`templateUrl: './missing.html'`),
      errors: [{ messageId: 'noTemplateUrl' }],
      output: null,
    },
    {
      name: 'Reports without a fix when the value is not a string literal (identifier)',
      filename: inFixtures('probe.ts'),
      code: `
import { Component } from '@angular/core';
const url = './short.html';
@Component({
  templateUrl: url
})
export class Probe {}
`,
      errors: [{ messageId: 'noTemplateUrl' }],
      output: null,
    },
    {
      name: 'Reports without a fix when the value is a template literal',
      filename: inFixtures('probe.ts'),
      code: component('templateUrl: `./short.html`'),
      errors: [{ messageId: 'noTemplateUrl' }],
      output: null,
    },
    {
      name: 'Reports without a fix when templateUrl uses shorthand property syntax',
      filename: inFixtures('probe.ts'),
      code: `
import { Component } from '@angular/core';
const templateUrl = './short.html';
@Component({
  templateUrl
})
export class Probe {}
`,
      errors: [{ messageId: 'noTemplateUrl' }],
      output: null,
    },
    {
      name: 'Detects an aliased import of Component from @angular/core',
      filename: inFixtures('probe.ts'),
      code: `
import { Component as Cmp } from '@angular/core';
@Cmp({
  templateUrl: './short.html'
})
export class Probe {}
`,
      errors: [{ messageId: 'noTemplateUrl' }],
      output: `
import { Component as Cmp } from '@angular/core';
@Cmp({
  template: \`
    <p>Short {{ value }}</p>
  \`
})
export class Probe {}
`,
    },
    {
      name: 'Detects a namespace import of @angular/core',
      filename: inFixtures('probe.ts'),
      code: `
import * as ng from '@angular/core';
@ng.Component({
  templateUrl: './short.html'
})
export class Probe {}
`,
      errors: [{ messageId: 'noTemplateUrl' }],
      output: `
import * as ng from '@angular/core';
@ng.Component({
  template: \`
    <p>Short {{ value }}</p>
  \`
})
export class Probe {}
`,
    },
  ],
});
