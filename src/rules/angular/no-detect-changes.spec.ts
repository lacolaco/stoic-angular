import { createTypedRuleTester } from '../../../test/support/typed-linting';
import { noDetectChanges } from './no-detect-changes';

const tester = createTypedRuleTester();
const filename = 'test/fixtures/typed/lint-target.ts';
const error = { messageId: 'noDetectChanges' } as const;

tester.run('no-detect-changes', noDetectChanges, {
  valid: [
    {
      filename,
      name: 'allows waiting for an Angular fixture to stabilize',
      code: `
import type { ComponentFixture } from '@angular/core/testing';
async function render(fixture: ComponentFixture<unknown>) {
  await fixture.whenStable();
}
`,
    },
    {
      filename,
      name: 'allows calls on ChangeDetectorRef and other receiver types',
      code: `
import type { ChangeDetectorRef } from '@angular/core';
import type { ComponentFixture as AngularFixture } from '@angular/core/testing';
class ComponentFixture {
  detectChanges() {}
}
declare const fixture: AngularFixture<unknown>;
declare const detector: ChangeDetectorRef;
fixture.changeDetectorRef.detectChanges();
detector.detectChanges();
new ComponentFixture().detectChanges();
`,
    },
    {
      filename,
      name: 'allows a mixed union until it has narrowed to a fixture',
      code: `
import type { ChangeDetectorRef } from '@angular/core';
import type { ComponentFixture } from '@angular/core/testing';
declare const receiver: ComponentFixture<unknown> | ChangeDetectorRef;
receiver.detectChanges();
`,
    },
    {
      filename,
      name: 'allows references to the fixture method without calling it',
      code: `
import type { ComponentFixture } from '@angular/core/testing';
declare const fixture: ComponentFixture<unknown>;
const method = fixture.detectChanges;
`,
    },
  ],
  invalid: [
    {
      filename,
      name: 'reports direct and inferred TestBed fixtures',
      code: `
import { TestBed as Bed } from '@angular/core/testing';
class ExampleComponent {}
Bed.createComponent(ExampleComponent).detectChanges();
const fixture = Bed.createComponent(ExampleComponent);
fixture.detectChanges(false);
`,
      errors: [{ ...error, line: 4 }, { ...error, line: 6 }],
    },
    {
      filename,
      name: 'reports fixtures inferred from imports and helper return values',
      code: `
import { createFixture, sharedFixture } from './angular-testing.js';
function setup() {
  return createFixture();
}
setup().detectChanges();
sharedFixture.detectChanges();
`,
      errors: [{ ...error, line: 6 }, { ...error, line: 7 }],
    },
    {
      filename,
      name: 'reports aliases re-exported by another file in parameters and fields',
      code: `
import type { Fixture as TestFixture } from './angular-testing.js';
type Fixture = TestFixture<unknown>;
function render(fixture: Fixture) {
  fixture.detectChanges();
}
class Harness {
  constructor(private fixture: Fixture) {}
  render() {
    this.fixture.detectChanges();
  }
}
`,
      errors: [{ ...error, line: 5 }, { ...error, line: 10 }],
    },
    {
      filename,
      name: 'reports optional, computed, and asserted method calls',
      code: `
import type { ComponentFixture } from '@angular/core/testing';
declare const fixture: ComponentFixture<unknown> | undefined;
const method = 'detectChanges';
fixture?.detectChanges();
fixture?.[method]();
fixture?.['detectChanges']();
fixture!['detectChanges']!();
`,
      errors: [{ ...error, line: 5 }, { ...error, line: 6 }, { ...error, line: 7 }, { ...error, line: 8 }],
    },
    {
      filename,
      name: 'reports subclasses, intersections, and constrained type parameters',
      code: `
import { ComponentFixture } from '@angular/core/testing';
class Fixture<T> extends ComponentFixture<T> {}
declare const derived: Fixture<string>;
derived.detectChanges();
function render<T extends ComponentFixture<unknown>>(fixture: T & { extra: boolean }) {
  fixture.detectChanges();
}
`,
      errors: [{ ...error, line: 5 }, { ...error, line: 7 }],
    },
    {
      filename,
      name: 'reports a receiver narrowed to a fixture',
      code: `
import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture } from '@angular/core/testing';
declare const receiver: ComponentFixture<unknown> | ChangeDetectorRef;
if (receiver instanceof ComponentFixture) {
  receiver.detectChanges();
}
`,
      errors: [{ ...error, line: 6 }],
    },
  ],
});
