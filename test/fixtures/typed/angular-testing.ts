import { TestBed } from '@angular/core/testing';

export { ComponentFixture as Fixture } from '@angular/core/testing';

class ExampleComponent {}

export const sharedFixture = TestBed.createComponent(ExampleComponent);

export function createFixture() {
  return TestBed.createComponent(ExampleComponent);
}
