# stoic-angular/no-detect-changes

📝 Requires await fixture.whenStable() instead of calling ComponentFixture.detectChanges().

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

In zoneless component tests, act on the component, wait for Angular to finish scheduled work with `await fixture.whenStable()`, then assert. Calling `fixture.detectChanges()` forces a change detection cycle and can hide missing change notifications. See the [Angular zoneless testing guide](https://angular.dev/guide/zoneless#using-zoneless-in-testbed) and the [ComponentFixture API](https://angular.dev/api/core/testing/ComponentFixture).

## Rule details

The rule reports calls to `detectChanges()` when the TypeScript checker resolves the receiver to Angular's [`ComponentFixture`](https://angular.dev/api/core/testing/ComponentFixture) from `@angular/core/testing`. This applies to fixtures returned by [`TestBed.createComponent()`](https://angular.dev/api/core/testing/TestBedStatic#createComponent), passed to helpers, stored in fields, or imported from other files. Calls to [`ChangeDetectorRef.detectChanges()`](https://angular.dev/api/core/ChangeDetectorRef#detectChanges) are outside the rule's scope.

The rule has no options or autofix.

### Incorrect

```ts
import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';

const fixture = TestBed.createComponent(AppComponent);
fixture.detectChanges();
expect(fixture.nativeElement.textContent).toContain('Hello');
```

### Correct

```ts
import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';

const fixture = TestBed.createComponent(AppComponent);
await fixture.whenStable();
expect(fixture.nativeElement.textContent).toContain('Hello');
```

## Type-aware linting

Enable type-aware linting with `@typescript-eslint/parser` and `parserOptions.projectService: true`. Include the files under lint in a TypeScript project. See the [typescript-eslint typed linting guide](https://typescript-eslint.io/getting-started/typed-linting/).

```js
import tsParser from '@typescript-eslint/parser';
import { defineConfig } from 'eslint/config';
import stoicAngular from 'eslint-plugin-stoic-angular';

export default defineConfig({
  files: ['**/*.ts'],
  languageOptions: { parser: tsParser, parserOptions: { projectService: true } },
  extends: [stoicAngular.configure({ 'no-detect-changes': true })],
});
```

`stoicAngular.defaults()` also enables this rule and requires the same parser setup. To use it in a syntax-only config, omit the rule with `stoicAngular.defaults({ 'no-detect-changes': false })`.
