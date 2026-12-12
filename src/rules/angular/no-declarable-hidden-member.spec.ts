import { RuleTester } from '@typescript-eslint/rule-tester';
import { Linter } from 'eslint';
import { afterAll, describe, expect, it } from 'vitest';
import { noDeclarableHiddenMember } from './no-declarable-hidden-member';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester();

tester.run('no-declarable-hidden-member', noDeclarableHiddenMember, {
  valid: [
    {
      name: 'public methods are allowed',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  close(): void {}
}`,
    },
    {
      name: 'hidden members in a class without a decorator are allowed',
      code: `class Plain {
  private tally(): number {
    return 1;
  }
}`,
    },
    {
      name: 'hidden members in a class with another decorator are allowed',
      code: `import { Injectable } from '@angular/core';
@Injectable()
export class Store {
  private tally(): number {
    return 1;
  }
}`,
    },
    {
      name: "a Component imported from another module is not Angular's",
      code: `import { Component } from './my-framework';
@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
    },
    {
      name: "a locally defined Component is not Angular's",
      code: `function Component(_: object): ClassDecorator {
  return () => {};
}
@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
    },
    {
      name: 'a file that does not import @angular/core is out of scope',
      code: `@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
    },
    {
      name: 'a type-only import cannot be the decorator',
      code: `import type { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
    },
    {
      name: 'the bare decorator form is out of scope',
      code: `import { Component } from '@angular/core';
@Component
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
    },
    {
      name: "a namespace import of another module is not Angular's",
      code: `import * as ng from './my-framework';
@ng.Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
    },
    {
      name: 'an aliased import of an unrelated export is not a target',
      code: `import { Injectable as Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
    },
    {
      name: 'a class expression is out of scope',
      code: `import { Component } from '@angular/core';
export const Panel = @Component({ template: '' }) class {
  private tally(): number {
    return 1;
  }
};`,
    },
    {
      name: "directive: a Directive imported from another module is not Angular's",
      code: `import { Directive } from './my-framework';
@Directive({ name: 'x' })
export class Highlight {
  private tally(): number {
    return 1;
  }
}`,
    },
    {
      name: "pipe: a Pipe imported from another module is not Angular's",
      code: `import { Pipe } from './my-framework';
@Pipe({ name: 'x' })
export class DoublePipe {
  private tally(): number {
    return 1;
  }
}`,
    },
    {
      name: 'with { allowPipe: true } a pipe is not checked',
      code: `import { Pipe } from '@angular/core';
@Pipe({ name: 'x' })
export class DoublePipe {
  private tally(): number {
    return 1;
  }
}`,
      options: [{ allowPipe: true }],
    },
    {
      name: 'with { allowComponent: true } a component is not checked',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
      options: [{ allowComponent: true }],
    },
    {
      name: 'with { allowDirective: true } a directive is not checked',
      code: `import { Directive } from '@angular/core';
@Directive({ selector: '[x]' })
export class Highlight {
  private tally(): number {
    return 1;
  }
}`,
      options: [{ allowDirective: true }],
    },
    {
      name: 'with { allowComponent: true, allowDirective: true } a component is not checked',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
      options: [{ allowComponent: true, allowDirective: true }],
    },
    {
      name: 'with { allowComponent: true, allowDirective: true } a directive is not checked',
      code: `import { Directive } from '@angular/core';
@Directive({ selector: '[x]' })
export class Highlight {
  private tally(): number {
    return 1;
  }
}`,
      options: [{ allowComponent: true, allowDirective: true }],
    },
  
    {
      name: 'public members are allowed',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  readonly label = 'a';
  count = 0;
  static total = 0;
  readonly tick = signal(0);
  readonly toggle = (): void => {};
  close(): void {}
  get size(): number {
    return 1;
  }
  accessor depth = 0;
  constructor(readonly service: Service) {}
}`,
    },
    {
      name: 'explicit public is allowed',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  public label = 'a';
  public close(): void {}
  public constructor(public readonly service: Service) {}
}`,
    },
    {
      name: 'a plain constructor parameter and a readonly parameter property are allowed',
      code: `import { Directive } from '@angular/core';
@Directive({ selector: '[x]' })
export class Highlight {
  constructor(service: Service, readonly other: Other) {}
}`,
    },
    {
      name: 'hidden members in a class implementing a decorator-less service are allowed',
      code: `class Service {
  private readonly label = 'a';
  constructor(private readonly dep: Dep) {}
}`,
    },
  ],
  invalid: [
    {
      name: 'private fields are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private readonly label = 'a';
}`,
      errors: [{ messageId: 'hiddenMember', data: { kind: 'component', modifier: 'private' } }],
    },
    {
      name: 'protected fields are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  protected count = 0;
}`,
      errors: [{ messageId: 'hiddenMember', data: { kind: 'component', modifier: 'protected' } }],
    },
    {
      name: '#private fields are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  #count = 0;
}`,
      errors: [{ messageId: 'hiddenMember', data: { kind: 'component', modifier: '#private' } }],
    },
    {
      name: 'private function-valued fields are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private readonly tally = (): number => 1;
  private readonly other = function (): number {
    return 1;
  };
}`,
      errors: [
        { messageId: 'hiddenMember', line: 4, data: { kind: 'component', modifier: 'private' } },
        { messageId: 'hiddenMember', line: 5, data: { kind: 'component', modifier: 'private' } },
      ],
    },
    {
      name: '#private function-valued fields are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  readonly #tally = (): number => 1;
}`,
      errors: [{ messageId: 'hiddenMember', data: { kind: 'component', modifier: '#private' } }],
    },
    {
      name: 'protected methods are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  protected close(): void {}
}`,
      errors: [{ messageId: 'hiddenMember', data: { kind: 'component', modifier: 'protected' } }],
    },
    {
      name: 'private and protected accessors are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  protected get total(): number {
    return 1;
  }
  private set total(value: number) {}
}`,
      errors: [
        { messageId: 'hiddenMember', line: 4, data: { kind: 'component', modifier: 'protected' } },
        { messageId: 'hiddenMember', line: 7, data: { kind: 'component', modifier: 'private' } },
      ],
    },
    {
      name: '#private accessors are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  get #total(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember', data: { kind: 'component', modifier: '#private' } }],
    },
    {
      name: 'auto-accessor fields are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private accessor a = 0;
  protected accessor b = 0;
  accessor #c = 0;
  accessor d = 0;
}`,
      errors: [
        { messageId: 'hiddenMember', line: 4, data: { kind: 'component', modifier: 'private' } },
        { messageId: 'hiddenMember', line: 5, data: { kind: 'component', modifier: 'protected' } },
        { messageId: 'hiddenMember', line: 6, data: { kind: 'component', modifier: '#private' } },
      ],
    },
    {
      name: 'static members are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private static count = 0;
  protected static tally(): number {
    return 1;
  }
  static #secret = 1;
  static open = 1;
}`,
      errors: [
        { messageId: 'hiddenMember', line: 4, data: { kind: 'component', modifier: 'private' } },
        { messageId: 'hiddenMember', line: 5, data: { kind: 'component', modifier: 'protected' } },
        { messageId: 'hiddenMember', line: 8, data: { kind: 'component', modifier: '#private' } },
      ],
    },
    {
      name: 'private and protected constructors are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private constructor() {}
}`,
      errors: [{ messageId: 'hiddenMember', data: { kind: 'component', modifier: 'private' } }],
    },
    {
      name: 'protected constructors are reported',
      code: `import { Directive } from '@angular/core';
@Directive({ selector: '[x]' })
export class Highlight {
  protected constructor() {}
}`,
      errors: [{ messageId: 'hiddenMember', data: { kind: 'directive', modifier: 'protected' } }],
    },
    {
      name: 'constructor parameter properties are reported on the parameter',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  constructor(
    private readonly a: A,
    protected b: B,
    readonly c: C,
    d: D,
  ) {}
}`,
      errors: [
        { messageId: 'hiddenMember', line: 5, column: 5, data: { kind: 'component', modifier: 'private' } },
        { messageId: 'hiddenMember', line: 6, column: 5, data: { kind: 'component', modifier: 'protected' } },
      ],
    },
    {
      name: 'a hidden constructor with hidden parameter properties reports both',
      code: `import { Pipe } from '@angular/core';
@Pipe({ name: 'x' })
export class DoublePipe {
  private constructor(private readonly a: A) {}
}`,
      errors: [
        { messageId: 'hiddenMember', column: 3, data: { kind: 'pipe', modifier: 'private' } },
        { messageId: 'hiddenMember', column: 23, data: { kind: 'pipe', modifier: 'private' } },
      ],
    },
    {
      name: 'a decorated member is reported once',
      code: `import { Component, Input } from '@angular/core';
@Component({ template: '' })
export class Panel {
  @Input() private label = '';
}`,
      errors: [{ messageId: 'hiddenMember', data: { kind: 'component', modifier: 'private' } }],
    },
    {
      name: 'private methods are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember' }],
    },
    {
      name: '#private methods are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  #tally(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember' }],
    },
    {
      name: 'private accessors are reported',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private get total(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember' }],
    },
    {
      name: 'an aliased import is followed',
      code: `import { Component as C } from '@angular/core';
@C({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember' }],
    },
    {
      name: 'a namespace import is followed',
      code: `import * as ng from '@angular/core';
@ng.Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember' }],
    },
    {
      name: 'the decorator is found among several',
      code: `import { Component } from '@angular/core';
import { Sealed } from './sealed';
@Sealed()
@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember' }],
    },
    {
      name: 'every hidden member is reported, public ones are not',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private a(): void {}
  protected b(): void {}
  c(): void {}
  private d = () => {};
}`,
      errors: [
        { messageId: 'hiddenMember', line: 4, data: { kind: 'component', modifier: 'private' } },
        { messageId: 'hiddenMember', line: 5, data: { kind: 'component', modifier: 'protected' } },
        { messageId: 'hiddenMember', line: 7, data: { kind: 'component', modifier: 'private' } },
      ],
    },
    {
      name: 'directive: private methods are reported',
      code: `import { Directive } from '@angular/core';
@Directive({ name: 'x' })
export class Highlight {
  private tally(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember' }],
    },
    {
      name: 'directive: an aliased import is followed',
      code: `import { Directive as D } from '@angular/core';
@D({ name: 'x' })
export class Highlight {
  private tally(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember' }],
    },
    {
      name: 'pipe: private methods are reported',
      code: `import { Pipe } from '@angular/core';
@Pipe({ name: 'x' })
export class DoublePipe {
  private tally(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember' }],
    },
    {
      name: 'pipe: an aliased import is followed',
      code: `import { Pipe as D } from '@angular/core';
@D({ name: 'x' })
export class DoublePipe {
  private tally(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember' }],
    },
    {
      name: 'without options a component is checked',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember', data: { kind: 'component', modifier: 'private' } }],
    },
    {
      name: 'without options a directive is checked',
      code: `import { Directive } from '@angular/core';
@Directive({ selector: '[x]' })
export class Highlight {
  private tally(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember', data: { kind: 'directive', modifier: 'private' } }],
    },
    {
      name: 'without options a pipe is checked',
      code: `import { Pipe } from '@angular/core';
@Pipe({ name: 'x' })
export class DoublePipe {
  private tally(): number {
    return 1;
  }
}`,
      errors: [{ messageId: 'hiddenMember', data: { kind: 'pipe', modifier: 'private' } }],
    },
    {
      name: 'with { allowPipe: true } a component is checked',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
      options: [{ allowPipe: true }],
      errors: [{ messageId: 'hiddenMember', data: { kind: 'component', modifier: 'private' } }],
    },
    {
      name: 'with { allowPipe: true } a directive is checked',
      code: `import { Directive } from '@angular/core';
@Directive({ selector: '[x]' })
export class Highlight {
  private tally(): number {
    return 1;
  }
}`,
      options: [{ allowPipe: true }],
      errors: [{ messageId: 'hiddenMember', data: { kind: 'directive', modifier: 'private' } }],
    },
    {
      name: 'with { allowComponent: true, allowDirective: true } a pipe is checked',
      code: `import { Pipe } from '@angular/core';
@Pipe({ name: 'x' })
export class DoublePipe {
  private tally(): number {
    return 1;
  }
}`,
      options: [{ allowComponent: true, allowDirective: true }],
      errors: [{ messageId: 'hiddenMember', data: { kind: 'pipe', modifier: 'private' } }],
    },
    {
      name: 'with { allowPipe: false } a component is checked',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
      options: [{ allowPipe: false }],
      errors: [{ messageId: 'hiddenMember', data: { kind: 'component', modifier: 'private' } }],
    },
    {
      name: 'with { allowPipe: false } a directive is checked',
      code: `import { Directive } from '@angular/core';
@Directive({ selector: '[x]' })
export class Highlight {
  private tally(): number {
    return 1;
  }
}`,
      options: [{ allowPipe: false }],
      errors: [{ messageId: 'hiddenMember', data: { kind: 'directive', modifier: 'private' } }],
    },
    {
      name: 'with { allowPipe: false } a pipe is checked',
      code: `import { Pipe } from '@angular/core';
@Pipe({ name: 'x' })
export class DoublePipe {
  private tally(): number {
    return 1;
  }
}`,
      options: [{ allowPipe: false }],
      errors: [{ messageId: 'hiddenMember', data: { kind: 'pipe', modifier: 'private' } }],
    },
    {
      name: 'with {} a component is checked',
      code: `import { Component } from '@angular/core';
@Component({ template: '' })
export class Panel {
  private tally(): number {
    return 1;
  }
}`,
      options: [{}],
      errors: [{ messageId: 'hiddenMember', data: { kind: 'component', modifier: 'private' } }],
    },
    {
      name: 'with {} a pipe is checked',
      code: `import { Pipe } from '@angular/core';
@Pipe({ name: 'x' })
export class DoublePipe {
  private tally(): number {
    return 1;
  }
}`,
      options: [{}],
      errors: [{ messageId: 'hiddenMember', data: { kind: 'pipe', modifier: 'private' } }],
    },
  ],
});

describe('option schema', () => {
  // ESLint validates the options of a rule against its schema and throws on a violation
  function lintWith(option: unknown): void {
    new Linter().verify('', [
      {
        plugins: { x: { rules: { rule: noDeclarableHiddenMember as never } } },
        rules: { 'x/rule': ['error', option] as never },
      },
    ]);
  }

  it.each([[{}], [{ allowPipe: true }], [{ allowComponent: true, allowDirective: false, allowPipe: true }]])(
    'accepts %j',
    (option) => {
      expect(() => lintWith(option)).not.toThrow();
    },
  );

  it.each([[{ pipe: true }], [{ service: true }], [{ allowPipe: 'yes' }], [{ allowPipe: 1 }], [['allowPipe']]])(
    'rejects %j',
    (option) => {
      expect(() => lintWith(option)).toThrow(/Key "x\/rule"/);
    },
  );
});
