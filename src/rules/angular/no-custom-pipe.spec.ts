import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';
import { noCustomPipe } from './no-custom-pipe';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester();

tester.run('no-custom-pipe', noCustomPipe, {
  valid: [
    {
      name: 'a component uses a built-in pipe in its template',
      code: `import { UpperCasePipe } from '@angular/common';
import { Component } from '@angular/core';
@Component({ imports: [UpperCasePipe], template: "{{ 'hello' | uppercase }}" })
class Example {}`,
    },
    `import { Pipe } from '@angular/core';
class FormatPipe {}`,
    {
      name: 'a named import from another module',
      code: `import { Pipe } from './decorators';
@Pipe({ name: 'format' })
class FormatPipe {}`,
    },
    {
      name: 'an aliased import from another module on a named export',
      code: `import { Pipe as LocalPipe } from './decorators';
@LocalPipe({ name: 'format' })
export class FormatPipe {}`,
    },
    {
      name: 'a namespace import from another module on a default export',
      code: `import * as local from './decorators';
export default @local.Pipe({ name: 'format' }) class {}`,
    },
    {
      name: 'bracket notation on a namespace import from another module',
      code: `import * as local from './decorators';
const FormatPipe = @(local['Pipe']({ name: 'format' })) class {};`,
    },
    {
      name: 'a local declaration with the same name',
      code: `function Pipe(metadata: object): ClassDecorator {
  return () => {};
}
@Pipe({ name: 'format' })
class FormatPipe {}`,
    },
    {
      name: 'a non-Pipe member of an Angular namespace import',
      code: `import * as ng from '@angular/core';
@ng.Component({ template: '' })
class Example {}`,
    },
    `import { Pipe } from '@angular/core';
function defineClass(Pipe: (metadata: object) => ClassDecorator) {
  @Pipe({ name: 'format' })
  class FormatPipe {}
}`,
    `import * as ng from '@angular/core';
function defineClass(ng: { Pipe: (metadata: object) => ClassDecorator }) {
  return @ng.Pipe({ name: 'format' }) class {};
}`,
    `import * as ng from '@angular/core';
function defineClass(ng: { Pipe: (metadata: object) => ClassDecorator }) {
  return @(ng['Pipe']({ name: 'format' })) class {};
}`,
    `import { Pipe as AngularPipe } from '@angular/core';
function defineClass(AngularPipe: (metadata: object) => ClassDecorator) {
  @AngularPipe({ name: 'format' })
  class FormatPipe {}
}`,
    `import { Pipe } from '@angular/core';
class Example {
  @Pipe({ name: 'member' }) method() {}
}`,
    `import type { Pipe } from '@angular/core';
@Pipe({ name: 'format' })
class FormatPipe {}`,
  ],
  invalid: [
    {
      name: 'a named import on a class declaration',
      code: `import { Pipe } from '@angular/core';
@Pipe({ name: 'format' })
class FormatPipe {}`,
      errors: [{ messageId: 'noCustomPipe', line: 2, column: 1, endLine: 2, endColumn: 26 }],
      output: null,
    },
    {
      name: 'an aliased import on a named export',
      code: `import { Pipe as AngularPipe } from '@angular/core';
@AngularPipe({ name: 'format' })
export class FormatPipe {}`,
      errors: [{ messageId: 'noCustomPipe', line: 2 }],
    },
    {
      name: 'a namespace import on an anonymous default export',
      code: `import * as ng from '@angular/core';
export default @ng.Pipe({ name: 'format' }) class {}`,
      errors: [{ messageId: 'noCustomPipe', line: 2, column: 16 }],
    },
    {
      name: 'a named import on a named default export',
      code: `import { Pipe } from '@angular/core';
@Pipe({ name: 'format' })
export default class FormatPipe {}`,
      errors: [{ messageId: 'noCustomPipe', line: 2 }],
    },
    {
      name: 'a named import on a class expression',
      code: `import { Pipe } from '@angular/core';
const FormatPipe = @Pipe({ name: 'format' }) class {};`,
      errors: [{ messageId: 'noCustomPipe', line: 2, column: 20 }],
    },
    {
      name: 'a namespace import on a class expression',
      code: `import * as ng from '@angular/core';
const FormatPipe = @ng.Pipe({ name: 'format' }) class {};`,
      errors: [{ messageId: 'noCustomPipe', line: 2, column: 20 }],
    },
    {
      name: 'a named class expression shares the decorator name',
      code: `import { Pipe } from '@angular/core';
const FormatPipe = @Pipe({ name: 'format' }) class Pipe {};`,
      errors: [{ messageId: 'noCustomPipe', line: 2 }],
    },
    {
      name: 'bracket notation on a namespace import',
      code: `import * as ng from '@angular/core';
@(ng['Pipe']({ name: 'format' }))
class FormatPipe {}`,
      errors: [{ messageId: 'noCustomPipe', line: 2, column: 1 }],
    },
    {
      name: 'a bare Angular Pipe decorator',
      code: `import { Pipe } from '@angular/core';
@Pipe
class FormatPipe {}`,
      errors: [{ messageId: 'noCustomPipe', line: 2 }],
    },
    {
      name: 'multiple classes in the same file',
      code: `import { Pipe } from '@angular/core';
@Pipe({ name: 'format' })
class FormatPipe {}
@Pipe({ name: 'label' })
class LabelPipe {}`,
      errors: [
        { messageId: 'noCustomPipe', line: 2 },
        { messageId: 'noCustomPipe', line: 4 },
      ],
    },
  ],
});
