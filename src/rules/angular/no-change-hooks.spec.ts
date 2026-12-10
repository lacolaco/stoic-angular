import { RuleTester } from '@typescript-eslint/rule-tester';
import { Linter } from 'eslint';
import { afterAll, describe, expect, it } from 'vitest';
import { noChangeHooks } from './no-change-hooks';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester();

type TargetKind = 'component' | 'directive';

const DECORATORS: Record<TargetKind, { name: string; args: string }> = {
  component: { name: 'Component', args: "{ template: '' }" },
  directive: { name: 'Directive', args: "{ selector: '[x]' }" },
};

const TARGET_KINDS = Object.keys(DECORATORS) as TargetKind[];

function targetClass(
  kind: TargetKind,
  body: string,
  opts: {
    importSource?: string;
    extraImports?: string;
    implementsClause?: string;
  } = {},
): string {
  const { name, args } = DECORATORS[kind];
  const importSource = opts.importSource ?? '@angular/core';
  const extra = opts.extraImports ? `\n${opts.extraImports}` : '';
  const impl = opts.implementsClause ? ` implements ${opts.implementsClause}` : '';
  return `import { ${name} } from '${importSource}';${extra}
@${name}(${args})
export class Target${impl} {
${body}
}`;
}

tester.run('no-change-hooks', noChangeHooks, {
  valid: [
    ...TARGET_KINDS.flatMap((kind) => [
      {
        name: `${kind}: signal inputs, computed, linkedSignal, effect, and other lifecycle hooks are allowed`,
        code: targetClass(
          kind,
          `  readonly value = input<number>(0);
  readonly doubled = computed(() => this.value() * 2);
  ngOnInit(): void {}
  ngAfterViewInit(): void {}
  ngOnDestroy(): void {}`,
          {
            extraImports:
              "import { computed, input, OnDestroy, OnInit } from '@angular/core';",
            implementsClause: 'OnInit, OnDestroy',
          },
        ),
      },
      {
        name: `${kind}: computed keys named ngOnChanges and ngDoCheck are not reported`,
        code: targetClass(
          kind,
          `  ['ngOnChanges'](): void {}
  [ngDoCheck](): void {}`,
          { extraImports: "const ngDoCheck = 'ngDoCheck';" },
        ),
      },
      {
        name: `${kind}: #private methods named ngOnChanges and ngDoCheck are not reported`,
        code: targetClass(kind, '  #ngOnChanges(): void {}\n  #ngDoCheck(): void {}'),
      },
      {
        name: `${kind}: accessors and fields named ngOnChanges or ngDoCheck are not methods`,
        code: targetClass(
          kind,
          `  readonly ngOnChanges = 1;
  get ngDoCheck(): number {
    return 1;
  }`,
        ),
      },
      {
        name: `${kind}: OnChanges and DoCheck imported from another module are not reported`,
        code: targetClass(kind, '', {
          extraImports: "import { OnChanges, DoCheck } from './my-interfaces';",
          implementsClause: 'OnChanges, DoCheck',
        }),
      },
      {
        name: `${kind}: locally declared OnChanges and DoCheck interfaces are not reported`,
        code: targetClass(kind, '', {
          extraImports: 'interface OnChanges {}\ninterface DoCheck {}',
          implementsClause: 'OnChanges, DoCheck',
        }),
      },
      {
        name: `${kind}: decorator imported from another module is ignored`,
        code: targetClass(kind, '  ngOnChanges(): void {}\n  ngDoCheck(): void {}', {
          importSource: './my-framework',
          extraImports: "import { OnChanges, DoCheck } from '@angular/core';",
          implementsClause: 'OnChanges, DoCheck',
        }),
      },
    ]),
    {
      name: 'pipes are out of scope',
      code: `import { Pipe, OnChanges, DoCheck } from '@angular/core';
@Pipe({ name: 'x' })
export class Target implements OnChanges, DoCheck {
  ngOnChanges(): void {}
  ngDoCheck(): void {}
}`,
    },
    {
      name: 'injectable classes are out of scope',
      code: `import { Injectable, OnChanges, DoCheck } from '@angular/core';
@Injectable()
export class Store implements OnChanges, DoCheck {
  ngOnChanges(): void {}
  ngDoCheck(): void {}
}`,
    },
    {
      name: 'plain undecorated classes are out of scope',
      code: `import { OnChanges, DoCheck } from '@angular/core';
export class Plain implements OnChanges, DoCheck {
  ngOnChanges(): void {}
  ngDoCheck(): void {}
}`,
    },
    {
      name: 'a locally defined Component is not Angulars',
      code: `import { OnChanges } from '@angular/core';
function Component(_: object): ClassDecorator {
  return () => {};
}
@Component({ template: '' })
export class Panel implements OnChanges {
  ngOnChanges(): void {}
}`,
    },
    {
      name: 'a bare @Component without call expression is ignored',
      code: `import { Component, OnChanges } from '@angular/core';
@Component
export class Panel implements OnChanges {
  ngOnChanges(): void {}
}`,
    },
    {
      name: 'a file that does not import @angular/core is out of scope',
      code: `@Component({ template: '' })
export class Panel implements OnChanges {
  ngOnChanges(): void {}
  ngDoCheck(): void {}
}`,
    },
    {
      name: 'a class expression is out of scope',
      code: `import { Component, OnChanges } from '@angular/core';
export const Panel = @Component({ template: '' }) class implements OnChanges {
  ngOnChanges(): void {}
};`,
    },
  ],
  invalid: [
    ...TARGET_KINDS.flatMap((kind) => [
      {
        name: `${kind}: ngOnChanges method is reported`,
        code: targetClass(kind, '  ngOnChanges(): void {}'),
        errors: [
          {
            messageId: 'hookMethod' as const,
            data: { name: 'ngOnChanges', kind },
            line: 4,
          },
        ],
      },
      {
        name: `${kind}: ngDoCheck method is reported`,
        code: targetClass(kind, '  ngDoCheck(): void {}'),
        errors: [
          {
            messageId: 'hookMethod' as const,
            data: { name: 'ngDoCheck', kind },
            line: 4,
          },
        ],
      },
      {
        name: `${kind}: implements OnChanges is reported`,
        code: targetClass(kind, '', {
          extraImports: "import { OnChanges } from '@angular/core';",
          implementsClause: 'OnChanges',
        }),
        errors: [
          {
            messageId: 'hookInterface' as const,
            data: { name: 'OnChanges', kind },
          },
        ],
      },
      {
        name: `${kind}: implements DoCheck is reported`,
        code: targetClass(kind, '', {
          extraImports: "import { DoCheck } from '@angular/core';",
          implementsClause: 'DoCheck',
        }),
        errors: [
          {
            messageId: 'hookInterface' as const,
            data: { name: 'DoCheck', kind },
          },
        ],
      },
      {
        name: `${kind}: implements both OnChanges and DoCheck and defines both methods`,
        code: targetClass(kind, '  ngOnChanges(): void {}\n  ngDoCheck(): void {}', {
          extraImports: "import { DoCheck, OnChanges } from '@angular/core';",
          implementsClause: 'OnChanges, DoCheck',
        }),
        errors: [
          { messageId: 'hookInterface' as const, data: { name: 'OnChanges', kind } },
          { messageId: 'hookInterface' as const, data: { name: 'DoCheck', kind } },
          { messageId: 'hookMethod' as const, data: { name: 'ngOnChanges', kind } },
          { messageId: 'hookMethod' as const, data: { name: 'ngDoCheck', kind } },
        ],
      },
    ]),
    ...(['public', 'protected', 'private', 'static', 'async', 'override'] as const).map((modifier) => ({
      name: `a ${modifier} ngOnChanges method is reported`,
      code: targetClass('component', `  ${modifier} ngOnChanges(): void {}`),
      errors: [{ messageId: 'hookMethod' as const, data: { name: 'ngOnChanges', kind: 'component' } }],
    })),
    {
      name: 'type-only import declaration for OnChanges and DoCheck is reported',
      code: `import { Component } from '@angular/core';
import type { OnChanges, DoCheck } from '@angular/core';
@Component({ template: '' })
export class Panel implements OnChanges, DoCheck {}`,
      errors: [
        { messageId: 'hookInterface', data: { name: 'OnChanges', kind: 'component' } },
        { messageId: 'hookInterface', data: { name: 'DoCheck', kind: 'component' } },
      ],
    },
    {
      name: 'inline type specifier for OnChanges and DoCheck is reported',
      code: `import { Component, type OnChanges, type DoCheck } from '@angular/core';
@Component({ template: '' })
export class Panel implements OnChanges, DoCheck {}`,
      errors: [
        { messageId: 'hookInterface', data: { name: 'OnChanges', kind: 'component' } },
        { messageId: 'hookInterface', data: { name: 'DoCheck', kind: 'component' } },
      ],
    },
    {
      name: 'aliased interface import is followed',
      code: `import { Component, OnChanges as OC, type DoCheck as DC } from '@angular/core';
@Component({ template: '' })
export class Panel implements OC, DC {}`,
      errors: [
        { messageId: 'hookInterface', data: { name: 'OnChanges', kind: 'component' } },
        { messageId: 'hookInterface', data: { name: 'DoCheck', kind: 'component' } },
      ],
    },
    {
      name: 'aliased decorator import is followed',
      code: `import { Component as C, Directive as D } from '@angular/core';
@C({ template: '' })
export class Panel {
  ngOnChanges(): void {}
}
@D({ selector: '[x]' })
export class Hint {
  ngDoCheck(): void {}
}`,
      errors: [
        { messageId: 'hookMethod', data: { name: 'ngOnChanges', kind: 'component' } },
        { messageId: 'hookMethod', data: { name: 'ngDoCheck', kind: 'directive' } },
      ],
    },
    {
      name: 'namespace import is followed for both decorator and interface',
      code: `import * as ng from '@angular/core';
@ng.Component({ template: '' })
export class Panel implements ng.OnChanges, ng.DoCheck {}`,
      errors: [
        { messageId: 'hookInterface', data: { name: 'OnChanges', kind: 'component' } },
        { messageId: 'hookInterface', data: { name: 'DoCheck', kind: 'component' } },
      ],
    },
    {
      name: 'namespace type import is followed for interface',
      code: `import { Directive } from '@angular/core';
import type * as ngTypes from '@angular/core';
@Directive({ selector: '[x]' })
export class Hint implements ngTypes.OnChanges {}`,
      errors: [{ messageId: 'hookInterface', data: { name: 'OnChanges', kind: 'directive' } }],
    },
    {
      name: 'only OnChanges is reported when implemented alongside OnInit',
      code: `import { Component, OnInit, OnChanges } from '@angular/core';
@Component({ template: '' })
export class Panel implements OnInit, OnChanges {
  ngOnInit(): void {}
}`,
      errors: [{ messageId: 'hookInterface', data: { name: 'OnChanges', kind: 'component' } }],
    },
  ],
});

describe('option schema', () => {
  it('rejects any option because the rule takes none', () => {
    expect(() =>
      new Linter().verify('', [
        {
          plugins: { x: { rules: { rule: noChangeHooks as never } } },
          rules: { 'x/rule': ['error', {}] as never },
        },
      ]),
    ).toThrow(/Key "x\/rule"/);
  });
});
