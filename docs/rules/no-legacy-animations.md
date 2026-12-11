# stoic-angular/no-legacy-animations

📝 Forbids importing legacy Angular animation APIs and requires native CSS with animate.enter / animate.leave instead.

<!-- end auto-generated rule header -->

Animations should use native CSS with Angular's `animate.enter` and `animate.leave` template features (introduced in Angular 20.2), not the deprecated `@angular/animations` DSL or legacy animation providers.

## Rule details

The rule checks every module specifier that matches any of the following legacy Angular animation entry points:

- `'@angular/animations'`
- Any `'@angular/animations/...'` subpath (such as `'@angular/animations/browser'`)
- `'@angular/platform-browser/animations'`
- `'@angular/platform-browser/animations/async'`

It reports matching specifiers in:

- `import` declarations, including value imports, default and namespace imports, `import type`, inline `type` specifiers, and side-effect imports
- Re-exports: `export { ... } from ...`, `export type { ... } from ...`, `export * from ...`, and `export * as ... from ...`
- Dynamic `import(...)` with a string literal or a template literal without expressions
- Type queries using `import(...)` (`TSImportType`)

The rule has no options and provides no autofix.

`@angular/platform-browser` itself, `@angular/platform-browser/testing`, `@angular/core`, unrelated packages, and dynamic `import()` calls whose specifier is a variable or interpolated template literal are not reported.

### Why a dedicated rule instead of `no-restricted-imports`

Like [`no-legacy-forms`](no-legacy-forms.md), this rule is not implemented as a wrapper over ESLint's core `no-restricted-imports` rule. Configuring `no-restricted-imports` inside `defaults()` would collide with a project's own `no-restricted-imports` options in flat config, and a dedicated rule also covers re-exports, dynamic `import()`, and `import()` type queries.

### Angular 22.0.0 entry points and deprecation status

Verified against the Angular 22.0.0 packages:

- `@angular/platform-browser` (`package.json` `exports`) exposes `./animations` and `./animations/async`, and lists `@angular/animations` as an optional peer dependency (`peerDependenciesMeta["@angular/animations"].optional: true`).
- `@angular/platform-browser/animations` (`types/animations.d.ts`) exports `BrowserAnimationsModule`, `BrowserAnimationsModuleConfig`, `NoopAnimationsModule`, `provideAnimations`, and `provideNoopAnimations`, all marked `@deprecated 20.2 Use \`animate.enter\` or \`animate.leave\` instead. Intent to remove in v23` (alongside a re-export of `ANIMATION_MODULE_TYPE` from `@angular/core`).
- `@angular/platform-browser/animations/async` (`types/animations-async.d.ts`) exports `provideAnimationsAsync`, also marked `@deprecated 20.2 Use \`animate.enter\` or \`animate.leave\` instead. Intent to remove in v23`.
- `@angular/platform-browser` (`types/platform-browser.d.ts`) does not export legacy animation modules or providers.
- `@angular/core` (`types/core.d.ts` and component metadata types) marks `Component.animations` as `@deprecated 20.2 Use \`animate.enter\` or \`animate.leave\` instead. Intent to remove in v23`, and exports the native animation callback types and timeout token introduced in 20.2 (`AnimationCallbackEvent`, `AnimationFunction`, and `MAX_ANIMATION_TIMEOUT`).

`@angular/animations` and its subpaths are reported even though `@angular/animations` is optional in Angular 22, because older Angular versions and projects upgrading from them still import those entry points directly.

### Examples

Examples of incorrect code for this rule:

```ts
import { Component } from '@angular/core';
import { trigger, state, transition } from '@angular/animations';

@Component({
  selector: 'app-panel',
  template: '<div @openClose>Panel</div>',
  animations: [trigger('openClose', [state('open', {}), transition('* => open', [])])],
})
export class Panel {}
```

```ts
import { bootstrapApplication } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';

bootstrapApplication(App, {
  providers: [provideAnimations()],
});
```

```ts
import type { AnimationDriver } from '@angular/animations/browser';
export { BrowserAnimationsModule } from '@angular/platform-browser/animations';
export * from '@angular/animations';

const anim = import('@angular/animations');
type ProvideAnimAsync = typeof import('@angular/platform-browser/animations/async').provideAnimationsAsync;
```

Examples of correct code for this rule:

```ts
import { Component } from '@angular/core';

@Component({
  selector: 'app-panel',
  template: '<div animate.enter="fade-in" animate.leave="fade-out">Panel</div>',
  styleUrl: './panel.css',
})
export class Panel {}
```

```ts
import { Component, type AnimationCallbackEvent } from '@angular/core';

@Component({
  selector: 'app-panel',
  template: '<div (animate.leave)="onLeave($event)">Panel</div>',
})
export class Panel {
  onLeave(event: AnimationCallbackEvent): void {
    event.animationComplete();
  }
}
```

```ts
import { bootstrapApplication } from '@angular/platform-browser';

bootstrapApplication(App);
```

## Why

Forbidding imports from `@angular/animations`, its subpaths, `@angular/platform-browser/animations`, and `@angular/platform-browser/animations/async` prevents new and migrated code from depending on the deprecated animation DSL and renderer providers ahead of their planned removal in Angular 23, keeping animations in standard CSS with `animate.enter` and `animate.leave`.

## Migration

Projects mid-migration can disable this rule in `defaults()`:

```js
stoicAngular.defaults({
  'no-legacy-animations': false,
});
```

Or enable it selectively with `configure()` and `files` / `ignores` while migrating components off `@angular/animations`:

```js
export default defineConfig([
  {
    files: ['src/app/new-feature/**/*.ts'],
    languageOptions: { parser: tsParser },
    extends: [stoicAngular.configure({ 'no-legacy-animations': true })],
  },
]);
```

## Opting out

To allow a legacy animation import in one place during migration, disable the rule on that line and write the reason after `--`:

```ts
// eslint-disable-next-line stoic-angular/no-legacy-animations -- legacy component pending CSS migration
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
```
