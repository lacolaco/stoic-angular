import { RuleTester } from '@typescript-eslint/rule-tester';
import { Linter } from 'eslint';
import { afterAll, describe, expect, it } from 'vitest';
import { noDeclarableSuffix } from './no-declarable-suffix';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester();

tester.run('no-declarable-suffix', noDeclarableSuffix, {
  valid: [
    {
      name: 'allows a component without the Component suffix',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class UserProfile {}`,
    },
    {
      name: 'allows a directive without the Directive suffix',
      code: `import { Directive } from '@angular/core';
@Directive({ selector: '[appHighlight]' })
export class Highlight {}`,
    },
    {
      name: 'allows a component whose name starts with Component but does not end with it',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class ComponentList {}`,
    },
    {
      name: 'allows a directive whose name starts with Directive but does not end with it',
      code: `import { Directive } from '@angular/core';
@Directive({ selector: '[x]' })
export class DirectiveHelper {}`,
    },
    {
      name: 'allows a component class named exactly Component',
      code: `import { Component as NgComponent } from '@angular/core';
@NgComponent({ template: '' })
export class Component {}`,
    },
    {
      name: 'allows a directive class named exactly Directive',
      code: `import { Directive as NgDirective } from '@angular/core';
@NgDirective({ selector: '[x]' })
export class Directive {}`,
    },
    {
      name: 'does not report a component ending with Directive',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class UserDirective {}`,
    },
    {
      name: 'does not report a directive ending with Component',
      code: `import { Directive } from '@angular/core';
@Directive({ selector: '[x]' })
export class UserComponent {}`,
    },
    {
      name: 'pipes are out of scope',
      code: `import { Pipe } from '@angular/core';
@Pipe({ name: 'double' })
export class DoublePipe {}`,
    },
    {
      name: 'services are out of scope',
      code: `import { Injectable } from '@angular/core';
@Injectable({ providedIn: 'root' })
export class UserService {}`,
    },
    {
      name: 'plain undecorated classes are out of scope',
      code: `export class FakeComponent {}
export class FakeDirective {}`,
    },
    {
      name: 'anonymous default-exported component class without an identifier is ignored',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export default class {}`,
    },
    {
      name: "decorators imported from another module are not Angular's",
      code: `import { Component, Directive } from './my-framework';
@Component({ template: '' })
export class PanelComponent {}
@Directive({ selector: '[x]' })
export class FocusDirective {}`,
    },
    {
      name: "locally defined decorators are not Angular's",
      code: `function Component(_: object): ClassDecorator {
  return () => {};
}
function Directive(_: object): ClassDecorator {
  return () => {};
}
@Component({ template: '' })
export class PanelComponent {}
@Directive({ selector: '[x]' })
export class FocusDirective {}`,
    },
    {
      name: 'a file that does not import @angular/core is out of scope',
      code: `@Component({ template: '' })
export class PanelComponent {}`,
    },
    {
      name: 'a type-only import cannot be the decorator',
      code: `import type { Component, Directive } from '@angular/core';
@Component({ template: '' })
export class PanelComponent {}
@Directive({ selector: '[x]' })
export class FocusDirective {}`,
    },
    {
      name: "a namespace import of another module is not Angular's",
      code: `import * as ng from './my-framework';
@ng.Component({ template: '' })
export class PanelComponent {}`,
    },
    {
      name: 'an aliased import of an unrelated export is not a target',
      code: `import { Injectable as Component } from '@angular/core';
@Component({ template: '' })
export class PanelComponent {}`,
    },
    {
      name: "a computed namespace member of another module is not Angular's",
      code: `import * as ng from './my-framework';
@(ng['Component'])({ template: '' })
export class PanelComponent {}
@ng.Directive
export class FocusDirective {}`,
    },
    {
      name: 'a local function parameter shadowing the imported decorator is not Angular\'s',
      code: `import { Component, Directive } from '@angular/core';
export function define(Component: ClassDecorator, Directive: ClassDecorator) {
  @Component
  class PanelComponent {}
  @Directive
  class FocusDirective {}
  return [PanelComponent, FocusDirective];
}`,
    },
    {
      name: 'a local variable shadowing the namespace import is not Angular\'s',
      code: `import * as ng from '@angular/core';
export function define() {
  const ng = { Component: (_: object): ClassDecorator => () => {} };
  @ng.Component({ template: '' })
  class PanelComponent {}
  return PanelComponent;
}`,
    },
    {
      name: 'a pipe or service decorator from a namespace import is out of scope',
      code: `import * as ng from '@angular/core';
@ng.Pipe({ name: 'double' })
export class DoubleComponent {}
@(ng['Injectable'])({ providedIn: 'root' })
export class UserDirective {}`,
    },
    {
      name: 'a namespace member that is not a string key is ignored',
      code: `import * as ng from '@angular/core';
const key = 'Component';
@(ng[key])({ template: '' })
export class PanelComponent {}`,
    },
    {
      name: 'ignores an anonymous component class expression assigned to a suffixed variable',
      code: `import { Component } from '@angular/core';
export const PanelComponent = @Component({ template: '' }) class {};`,
    },
    {
      name: 'only checks exact PascalCase Component and Directive suffixes',
      code: `import { Component, Directive } from '@angular/core';
@Component({ template: '' })
export class Usercomponent {}
@Directive({ selector: '[x]' })
export class Focusdirective {}`,
    },
  ],
  invalid: [
    {
      name: 'reports a component class ending with Component on the class name identifier',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class UserProfileComponent {}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 3,
          column: 14,
          endLine: 3,
          endColumn: 34,
        },
      ],
    },
    {
      name: 'reports a directive class ending with Directive on the class name identifier',
      code: `import { Directive } from '@angular/core';
@Directive({ selector: '[appHighlight]' })
export class HighlightDirective {}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'directive', suffix: 'Directive' },
          line: 3,
          column: 14,
          endLine: 3,
          endColumn: 32,
        },
      ],
    },
    {
      name: 'reports an unexported component or directive class',
      code: `import { Component, Directive } from '@angular/core';
@Component({ template: '' })
class PanelComponent {}
@Directive({ selector: '[x]' })
class FocusDirective {}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 3,
          column: 7,
          endLine: 3,
          endColumn: 21,
        },
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'directive', suffix: 'Directive' },
          line: 5,
          column: 7,
          endLine: 5,
          endColumn: 21,
        },
      ],
    },
    {
      name: 'reports a default-exported named component class',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export default class AppComponent {}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 3,
          column: 22,
          endLine: 3,
          endColumn: 34,
        },
      ],
    },
    {
      name: 'reports the names of component and directive class expressions',
      code: `import { Component, Directive } from '@angular/core';
const X = @Component({ template: '' }) class PanelComponent {};
const Y = @Directive({ selector: '[x]' }) class FocusDirective {};`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 2,
          column: 46,
          endLine: 2,
          endColumn: 60,
        },
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'directive', suffix: 'Directive' },
          line: 3,
          column: 49,
          endLine: 3,
          endColumn: 63,
        },
      ],
    },
    {
      name: 'follows aliased decorator imports',
      code: `import { Component as C, Directive as D } from '@angular/core';
@C({ template: '' })
export class PanelComponent {}
@D({ selector: '[x]' })
export class FocusDirective {}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 3,
          column: 14,
          endLine: 3,
          endColumn: 28,
        },
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'directive', suffix: 'Directive' },
          line: 5,
          column: 14,
          endLine: 5,
          endColumn: 28,
        },
      ],
    },
    {
      name: 'follows namespace decorator imports',
      code: `import * as ng from '@angular/core';
@ng.Component({ template: '' })
export class PanelComponent {}
@ng.Directive({ selector: '[x]' })
export class FocusDirective {}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 3,
          column: 14,
          endLine: 3,
          endColumn: 28,
        },
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'directive', suffix: 'Directive' },
          line: 5,
          column: 14,
          endLine: 5,
          endColumn: 28,
        },
      ],
    },
    {
      name: 'reports the bare decorator form without a call',
      code: `import { Component, Directive } from '@angular/core';
@Component
export class PanelComponent {}
@Directive
export class FocusDirective {}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 3,
          column: 14,
          endLine: 3,
          endColumn: 28,
        },
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'directive', suffix: 'Directive' },
          line: 5,
          column: 14,
          endLine: 5,
          endColumn: 28,
        },
      ],
    },
    {
      name: 'reports the bare aliased decorator form',
      code: `import { Component as C } from '@angular/core';
@C
export class PanelComponent {}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 3,
          column: 14,
          endLine: 3,
          endColumn: 28,
        },
      ],
    },
    {
      name: 'follows computed string members of a namespace import',
      code: `import * as ng from '@angular/core';
@(ng['Component'])({ template: '' })
export class PanelComponent {}
@(ng['Directive'])({ selector: '[x]' })
export class FocusDirective {}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 3,
          column: 14,
          endLine: 3,
          endColumn: 28,
        },
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'directive', suffix: 'Directive' },
          line: 5,
          column: 14,
          endLine: 5,
          endColumn: 28,
        },
      ],
    },
    {
      name: 'follows bare namespace members',
      code: `import * as ng from '@angular/core';
@ng.Component
export class PanelComponent {}
@(ng['Directive'])
export class FocusDirective {}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 3,
          column: 14,
          endLine: 3,
          endColumn: 28,
        },
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'directive', suffix: 'Directive' },
          line: 5,
          column: 14,
          endLine: 5,
          endColumn: 28,
        },
      ],
    },
    {
      name: 'reports a namespace-decorated class expression',
      code: `import * as ng from '@angular/core';
export const X = @ng.Component({ template: '' }) class PanelComponent {};`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 2,
          column: 56,
          endLine: 2,
          endColumn: 70,
        },
      ],
    },
    {
      name: 'follows the import into nested scopes that do not shadow it',
      code: `import { Component } from '@angular/core';
export function define() {
  @Component({ template: '' })
  class PanelComponent {}
  return PanelComponent;
}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 4,
          column: 9,
          endLine: 4,
          endColumn: 23,
        },
      ],
    },
    {
      name: 'finds the Angular decorator among multiple decorators',
      code: `import { Component } from '@angular/core';
import { Sealed } from './sealed';
@Sealed()
@Component({ template: '' })
export class PanelComponent {}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 5,
          column: 14,
          endLine: 5,
          endColumn: 28,
        },
      ],
    },
    {
      name: 'reports only the class identifier when generics and implements clauses are present',
      code: `import { Component, type OnInit } from '@angular/core';
@Component({ template: '' })
export class ListComponent<T> implements OnInit {
  ngOnInit(): void {}
}`,
      errors: [
        {
          messageId: 'noDeclarableSuffix',
          data: { kind: 'component', suffix: 'Component' },
          line: 3,
          column: 14,
          endLine: 3,
          endColumn: 27,
        },
      ],
    },
  ],
});

describe('option schema', () => {
  it('rejects any option because the rule takes none', () => {
    expect(() =>
      new Linter().verify('', [
        {
          plugins: { x: { rules: { rule: noDeclarableSuffix as never } } },
          rules: { 'x/rule': ['error', {}] as never },
        },
      ]),
    ).toThrow(/Key "x\/rule"/);
  });
});
