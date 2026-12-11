import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';
import { noLegacyAnimations } from './no-legacy-animations';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester();

tester.run('no-legacy-animations', noLegacyAnimations, {
  valid: [
    {
      name: 'Allows @angular/core animation callback types and tokens',
      code: `import { Component, MAX_ANIMATION_TIMEOUT, type AnimationCallbackEvent, type AnimationFunction } from '@angular/core';`,
    },
    {
      name: 'Allows @angular/platform-browser itself and non-animation subpaths',
      code: `
import { bootstrapApplication, BrowserModule } from '@angular/platform-browser';
import { By } from '@angular/platform-browser/testing';
`,
    },
    {
      name: 'Allows re-exports and dynamic imports from @angular/platform-browser itself',
      code: `
export { BrowserModule } from '@angular/platform-browser';
export * from '@angular/platform-browser';
const pb = import('@angular/platform-browser');
type Pb = typeof import('@angular/platform-browser');
`,
    },
    {
      name: 'Allows similarly named packages that are not legacy Angular animation entry points',
      code: `
import { something } from '@angular/animations-extra';
import { other } from 'my-@angular/animations';
import { extra } from '@angular/platform-browser/animations-extra';
import { nested } from '@angular/platform-browser/animations/async/extra';
`,
    },
    {
      name: 'Ignores local exports without a from clause',
      code: `
const value = 1;
export { value };
export const answer = 42;
`,
    },
    {
      name: 'Ignores dynamic imports with non-literal or interpolated specifiers',
      code: `
const pkg = '@angular/animations';
const a = import(pkg);
const b = import(\`@angular/\${'animations'}\`);
`,
    },
  ],
  invalid: [
    {
      name: 'Reports named value imports from @angular/animations',
      code: `import { trigger, state, style, animate, transition } from '@angular/animations';`,
      errors: [{ messageId: 'noLegacyAnimations', line: 1, column: 60 }],
    },
    {
      name: 'Reports default imports from @angular/animations',
      code: `import animations from '@angular/animations';`,
      errors: [{ messageId: 'noLegacyAnimations', line: 1, column: 24 }],
    },
    {
      name: 'Reports namespace imports from @angular/animations',
      code: `import * as animations from '@angular/animations';`,
      errors: [{ messageId: 'noLegacyAnimations', line: 1, column: 29 }],
    },
    {
      name: 'Reports import type declarations from @angular/animations',
      code: `import type { AnimationEvent } from '@angular/animations';`,
      errors: [{ messageId: 'noLegacyAnimations', line: 1, column: 37 }],
    },
    {
      name: 'Reports inline type-only import specifiers from @angular/animations',
      code: `import { type AnimationTriggerMetadata } from '@angular/animations';`,
      errors: [{ messageId: 'noLegacyAnimations', line: 1, column: 47 }],
    },
    {
      name: 'Reports side-effect imports from @angular/animations',
      code: `import '@angular/animations';`,
      errors: [{ messageId: 'noLegacyAnimations', line: 1, column: 8 }],
    },
    {
      name: 'Reports @angular/animations/... subpath imports',
      code: `import { AnimationDriver } from '@angular/animations/browser';`,
      errors: [{ messageId: 'noLegacyAnimations', line: 1, column: 33 }],
    },
    {
      name: 'Reports deeper @angular/animations/... subpath imports',
      code: `import { MockAnimationDriver } from '@angular/animations/browser/testing';`,
      errors: [{ messageId: 'noLegacyAnimations', line: 1, column: 37 }],
    },
    {
      name: 'Reports imports from @angular/platform-browser/animations',
      code: `import { BrowserAnimationsModule, NoopAnimationsModule, provideAnimations, provideNoopAnimations } from '@angular/platform-browser/animations';`,
      errors: [{ messageId: 'noLegacyAnimations', line: 1, column: 105 }],
    },
    {
      name: 'Reports type-only imports from @angular/platform-browser/animations',
      code: `import type { BrowserAnimationsModuleConfig } from '@angular/platform-browser/animations';`,
      errors: [{ messageId: 'noLegacyAnimations', line: 1, column: 52 }],
    },
    {
      name: 'Reports imports from @angular/platform-browser/animations/async',
      code: `import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';`,
      errors: [{ messageId: 'noLegacyAnimations', line: 1, column: 40 }],
    },
    {
      name: 'Reports side-effect imports from @angular/platform-browser/animations and /async',
      code: `
import '@angular/platform-browser/animations';
import '@angular/platform-browser/animations/async';
`,
      errors: [
        { messageId: 'noLegacyAnimations', line: 2, column: 8 },
        { messageId: 'noLegacyAnimations', line: 3, column: 8 },
      ],
    },
    {
      name: 'Reports named and type re-exports from legacy animation modules',
      code: `
export { trigger } from '@angular/animations';
export type { AnimationDriver } from '@angular/animations/browser';
export { provideAnimations } from '@angular/platform-browser/animations';
export { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
`,
      errors: [
        { messageId: 'noLegacyAnimations', line: 2, column: 25 },
        { messageId: 'noLegacyAnimations', line: 3, column: 38 },
        { messageId: 'noLegacyAnimations', line: 4, column: 35 },
        { messageId: 'noLegacyAnimations', line: 5, column: 40 },
      ],
    },
    {
      name: 'Reports export-all and namespace export-all declarations from legacy animation modules',
      code: `
export * from '@angular/animations';
export * as animBrowser from '@angular/animations/browser';
export * from '@angular/platform-browser/animations';
export * from '@angular/platform-browser/animations/async';
`,
      errors: [
        { messageId: 'noLegacyAnimations', line: 2, column: 15 },
        { messageId: 'noLegacyAnimations', line: 3, column: 30 },
        { messageId: 'noLegacyAnimations', line: 4, column: 15 },
        { messageId: 'noLegacyAnimations', line: 5, column: 15 },
      ],
    },
    {
      name: 'Reports dynamic import() with string literals and expressionless template literals',
      code: `
const a = import('@angular/animations');
const b = import(\`@angular/animations/browser\`);
const c = import('@angular/platform-browser/animations');
const d = import(\`@angular/platform-browser/animations/async\`);
`,
      errors: [
        { messageId: 'noLegacyAnimations', line: 2, column: 18 },
        { messageId: 'noLegacyAnimations', line: 3, column: 18 },
        { messageId: 'noLegacyAnimations', line: 4, column: 18 },
        { messageId: 'noLegacyAnimations', line: 5, column: 18 },
      ],
    },
    {
      name: 'Reports import() and typeof import() type queries on legacy animation modules',
      code: `
type AnimTrigger = import('@angular/animations').AnimationTriggerMetadata;
type AnimDriver = typeof import('@angular/animations/browser').AnimationDriver;
type ProvideAnim = typeof import('@angular/platform-browser/animations').provideAnimations;
type ProvideAnimAsync = typeof import('@angular/platform-browser/animations/async').provideAnimationsAsync;
`,
      errors: [
        { messageId: 'noLegacyAnimations', line: 2, column: 27 },
        { messageId: 'noLegacyAnimations', line: 3, column: 33 },
        { messageId: 'noLegacyAnimations', line: 4, column: 34 },
        { messageId: 'noLegacyAnimations', line: 5, column: 39 },
      ],
    },
  ],
});
