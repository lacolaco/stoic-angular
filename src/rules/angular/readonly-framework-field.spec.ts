import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';
import { readonlyFrameworkField } from './readonly-framework-field';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester();

const CORE = "import { input, model, output, signal, inject, viewChild, effect } from '@angular/core';\n";

tester.run('readonly-framework-field', readonlyFrameworkField, {
  valid: [
    { name: 'Allows readonly fields', code: `${CORE}class A { readonly a = signal(0); readonly b = input.required<string>(); }` },
    { name: 'Allows readonly static fields', code: `${CORE}class A { static readonly a = signal(0); }` },
    { name: 'Allows fields without an initializer', code: `${CORE}class A { a: number; b?: string; static c; }` },
    { name: 'Allows a member access on the call result', code: `${CORE}class A { a = inject(X).foo; }` },
    { name: 'Allows a constructed object', code: `import { FormControl } from '@angular/forms';\nclass A { a = new FormControl(); }` },
    { name: 'Allows a conditional initializer', code: `${CORE}class A { a = cond ? signal(1) : signal(2); }` },
    { name: 'Allows an arrow function initializer', code: `${CORE}class A { a = () => signal(0); }` },
    { name: 'Allows a call of a locally defined function', code: `${CORE}function make() { return 1; }\nclass A { a = make(); }` },
    { name: 'Allows a call without any import', code: `class A { a = signal(0); }` },
    { name: 'Allows a function imported from a non-Angular module', code: `import { signal } from './signals';\nclass A { a = signal(0); }` },
    { name: 'Allows @angularx packages', code: `import { signal } from '@angularx/core';\nclass A { a = signal(0); }` },
    { name: 'Allows a default import', code: `import ng from '@angular/core';\nclass A { a = ng.signal(0); }` },
    { name: 'Allows angular-foo packages', code: `import { signal } from 'angular-foo';\nclass A { a = signal(0); }` },
    { name: 'Allows the bare @angular scope', code: `import { signal } from '@angular';\nclass A { a = signal(0); }` },
    { name: 'Allows a namespace import of a non-Angular module', code: `import * as ng from 'ng-lib';\nclass A { a = ng.input(); b = ng.input.required(); }` },
    { name: 'Allows a type-only import declaration', code: `import type { signal } from '@angular/core';\nclass A { a = signal(0); }` },
    { name: 'Allows a type-only import specifier', code: `import { type signal } from '@angular/core';\nclass A { a = signal(0); }` },
    { name: 'Allows a type-only namespace import', code: `import type * as ng from '@angular/core';\nclass A { a = ng.signal(0); }` },
    { name: 'Allows accessor properties', code: `${CORE}class A { accessor a = signal(0); }` },
    { name: 'Allows methods and getters', code: `${CORE}class A { a() { return signal(0); } get b() { return signal(0); } }` },
    { name: 'Allows constructor parameters', code: `${CORE}class A { constructor(public a = signal(0), private b = inject(X)) {} }` },
    { name: 'Allows a callee shadowed by a parameter', code: `${CORE}function f(signal: () => number) { class B { a = signal(); } }` },
    { name: 'Allows a computed callee', code: `${CORE}class A { a = input['required'](); }` },
    { name: 'Allows a call on a call result', code: `${CORE}class A { a = inject(X)(); }` },
  ],
  invalid: [
    {
      name: 'Reports a signal field',
      code: `${CORE}class A { a = signal(0); }`,
      errors: [{ messageId: 'makeReadonly', data: { name: 'signal()' }, line: 2 }],
    },
    {
      name: 'Reports input, model and output',
      code: `${CORE}class A { a = input(0); b = model(0); c = output<string>(); }`,
      errors: [
        { messageId: 'makeReadonly', data: { name: 'input()' } },
        { messageId: 'makeReadonly', data: { name: 'model()' } },
        { messageId: 'makeReadonly', data: { name: 'output()' } },
      ],
    },
    {
      name: 'Reports inject, queries and effect',
      code: `${CORE}class A { a = inject(X); b = viewChild(X); c = effect(() => {}); }`,
      errors: [
        { messageId: 'makeReadonly', data: { name: 'inject()' } },
        { messageId: 'makeReadonly', data: { name: 'viewChild()' } },
        { messageId: 'makeReadonly', data: { name: 'effect()' } },
      ],
    },
    {
      name: 'Reports a member chain on a named import',
      code: `${CORE}class A { a = input.required<string>(); b = model.required<number>(); c = viewChild.required(X); }`,
      errors: [
        { messageId: 'makeReadonly', data: { name: 'input.required()' } },
        { messageId: 'makeReadonly', data: { name: 'model.required()' } },
        { messageId: 'makeReadonly', data: { name: 'viewChild.required()' } },
      ],
    },
    {
      name: 'Reports an aliased import by the name as written',
      code: `import { input as i } from '@angular/core';\nclass A { a = i(); b = i.required(); }`,
      errors: [
        { messageId: 'makeReadonly', data: { name: 'i()' } },
        { messageId: 'makeReadonly', data: { name: 'i.required()' } },
      ],
    },
    {
      name: 'Reports namespace imports',
      code: `import * as ng from '@angular/core';\nclass A { a = ng.input(); b = ng.input.required(); }`,
      errors: [
        { messageId: 'makeReadonly', data: { name: 'ng.input()' } },
        { messageId: 'makeReadonly', data: { name: 'ng.input.required()' } },
      ],
    },
    {
      name: 'Reports static fields',
      code: `${CORE}class A { static a = signal(0); }`,
      errors: [{ messageId: 'makeReadonly' }],
    },
    {
      name: 'Reports private, protected and public fields',
      code: `${CORE}class A { private a = signal(0); protected b = signal(0); public c = signal(0); }`,
      errors: [{ messageId: 'makeReadonly' }, { messageId: 'makeReadonly' }, { messageId: 'makeReadonly' }],
    },
    {
      name: 'Reports #private keys',
      code: `${CORE}class A { #a = signal(0); static #b = signal(0); }`,
      errors: [{ messageId: 'makeReadonly' }, { messageId: 'makeReadonly' }],
    },
    {
      name: 'Reports computed, string and numeric keys',
      code: `${CORE}const k = 'k';\nclass A { [k] = signal(0); 'x-y' = signal(0); 1 = signal(0); ['lit'] = signal(0); }`,
      errors: [
        { messageId: 'makeReadonly' },
        { messageId: 'makeReadonly' },
        { messageId: 'makeReadonly' },
        { messageId: 'makeReadonly' },
      ],
    },
    {
      name: 'Reports a field with a type annotation and a definite assignment',
      code: `${CORE}class A { a: WritableSignal<number> = signal(0); b!: Signal<number>; }`,
      errors: [{ messageId: 'makeReadonly' }],
    },
    {
      name: 'Reports fields of class expressions',
      code: `${CORE}const A = class { a = signal(0); };\nconst B = class Named { b = signal(0); };`,
      errors: [{ messageId: 'makeReadonly' }, { messageId: 'makeReadonly' }],
    },
    {
      name: 'Reports fields of a class that is not a declarable or a service',
      code: `${CORE}export class Plain { a = signal(0); }`,
      errors: [{ messageId: 'makeReadonly' }],
    },
    {
      name: 'Reports fields of components, directives and pipes',
      code: `${CORE}@Component({ selector: 'x', template: '' }) class C { a = signal(0); }\n@Directive({ selector: 'y' }) class D { b = input(); }\n@Pipe({ name: 'p' }) class P { c = inject(X); }`,
      errors: [{ messageId: 'makeReadonly' }, { messageId: 'makeReadonly' }, { messageId: 'makeReadonly' }],
    },
    {
      name: 'Reports calls imported from several Angular packages',
      code: [
        "import { toSignal } from '@angular/core/rxjs-interop';",
        "import { form } from '@angular/forms/signals';",
        "import { httpResource } from '@angular/common/http';",
        "import { injectLocation } from '@angular/router';",
        "import { x } from '@angular/platform-browser';",
        'class A { a = toSignal(o); b = form(m); c = httpResource(u); d = injectLocation(); e = x(); }',
      ].join('\n'),
      errors: [
        { messageId: 'makeReadonly', data: { name: 'toSignal()' } },
        { messageId: 'makeReadonly', data: { name: 'form()' } },
        { messageId: 'makeReadonly', data: { name: 'httpResource()' } },
        { messageId: 'makeReadonly', data: { name: 'injectLocation()' } },
        { messageId: 'makeReadonly', data: { name: 'x()' } },
      ],
    },
    {
      name: 'Reports a namespace import of a sub-entry',
      code: `import * as rx from '@angular/core/rxjs-interop';\nclass A { a = rx.toSignal(o); }`,
      errors: [{ messageId: 'makeReadonly', data: { name: 'rx.toSignal()' } }],
    },
    {
      name: 'Reports through parentheses and TypeScript wrappers',
      code: `${CORE}class A {
  a = (signal(0));
  b = signal(0) as Foo;
  c = signal(0) satisfies Foo;
  d = signal(0)!;
  e = <Foo>signal(0);
  f = ((signal(0) as unknown) as Foo)!;
  g = input<string>();
  h = (input as Foo)<string>();
}`,
      errors: [
        { messageId: 'makeReadonly', data: { name: 'signal()' } },
        { messageId: 'makeReadonly', data: { name: 'signal()' } },
        { messageId: 'makeReadonly', data: { name: 'signal()' } },
        { messageId: 'makeReadonly', data: { name: 'signal()' } },
        { messageId: 'makeReadonly', data: { name: 'signal()' } },
        { messageId: 'makeReadonly', data: { name: 'signal()' } },
        { messageId: 'makeReadonly', data: { name: 'input()' } },
        { messageId: 'makeReadonly', data: { name: 'input()' } },
      ],
    },
    {
      name: 'Reports an instantiation expression callee',
      code: `${CORE}class A { a = (input<string>)(); }`,
      errors: [{ messageId: 'makeReadonly', data: { name: 'input()' } }],
    },
    {
      name: 'Reports decorated fields',
      code: `${CORE}class A { @Foo() a = signal(0); }`,
      errors: [{ messageId: 'makeReadonly' }],
    },
  ],
});
