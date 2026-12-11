# eslint-plugin-stoic-angular

An ESLint plugin that imposes strict design constraints on Angular projects through lint checks. Many of the rules come from the rules in the book _Five Lines of Code_ by Christian Clausen. This project is not affiliated with or endorsed by the book or its author.

## Installation

```sh
pnpm add -D eslint-plugin-stoic-angular @angular-eslint/eslint-plugin @angular-eslint/eslint-plugin-template @typescript-eslint/parser typescript@~6.0.2
```

It requires ESLint 10 (`eslint@^10.0.0`), `@angular-eslint/eslint-plugin@^22.0.0`, `@angular-eslint/eslint-plugin-template@^22.0.0`, and TypeScript (`>=4.8.4 <6.1.0`) as peer dependencies.

## Usage

### ESLint

The plugin has no preset config objects (no `configs`). It exposes functions that return flat config objects without a `files` key:

- `defaults(overrides?)` enables every TypeScript rule at once — plugin rules, [core rules](#core-rules), and [@angular-eslint rules](#angular-eslint-rules) alike — with the default options. Use it to adopt the whole discipline and then change or remove what does not fit.
- `configure(settings)` enables only the rules you list. Use it to adopt the rules one by one, so that every constraint in your project is one you chose.
- `templateDefaults(overrides?)` enables the [@angular-eslint/template rules](#angular-eslinttemplate-rules) (`@angular-eslint/template/prefer-self-closing-tags`) for Angular templates and inline templates.

`defaults()` and `configure()` register `stoic-angular` and register `@angular-eslint` when they enable an Angular ESLint rule. Use unprefixed names for Stoic Angular and ESLint core rules, and full `@angular-eslint/<name>` keys for Angular ESLint rules.

`templateDefaults()` registers `@angular-eslint/template` when it enables a template rule. Use full `@angular-eslint/template/<name>` keys for its overrides.

All three functions enable rules at the `error` severity. TypeScript configs reject unknown keys.

#### `defaults`

`defaults()` enables [`no-detect-changes`](docs/rules/no-detect-changes.md) and [`no-effect-signal-write`](docs/rules/no-effect-signal-write.md), which require TypeScript type information. Use `@typescript-eslint/parser` with `parserOptions.projectService: true` and include the linted files in a TypeScript project. For syntax-only linting, use `stoicAngular.defaults({ 'no-detect-changes': false, 'no-effect-signal-write': false })`. The same parser setup is required when enabling either rule through `configure()`. See the [typed linting setup](https://typescript-eslint.io/getting-started/typed-linting/).

```js
// eslint.config.js
import tsParser from '@typescript-eslint/parser';
import { defineConfig } from 'eslint/config';
import stoicAngular from 'eslint-plugin-stoic-angular';

export default defineConfig({
  files: ['**/*.ts'],
  languageOptions: { parser: tsParser, parserOptions: { projectService: true } },
  extends: [
    stoicAngular.defaults({
      'max-function-lines': { maxLines: 8 }, // override the options
      'no-else': false, // leave the rule out
    }),
  ],
});
```

- A rule that is not listed stays enabled with its default options. A rule you add to the plugin later is enabled the same way.
- The value is the first option of the rule (an override), `true` (enabled with the default options, to make it explicit) or `false` (the rule is not enabled).
- `defaults()` without an argument enables everything.

#### `configure`

```js
export default defineConfig({
  files: ['**/*.ts'],
  languageOptions: { parser: tsParser },
  extends: [
    stoicAngular.configure({
      'max-function-lines': { maxLines: 8 },
      'no-nested-ternary': true,
    }),
  ],
});
```

- Only the rules you list are enabled.
- `true` enables a rule with its default options. A rule that takes options also accepts them as the value.
- The same call also enables the ESLint core rules listed under [Core rules](#core-rules). Their keys have no prefix, and they are enabled under their own names (`no-nested-ternary`, not `stoic-angular/no-nested-ternary`).
- The same call also enables the `@angular-eslint` rules listed under [@angular-eslint rules](#angular-eslint-rules) using their full names (`@angular-eslint/prefer-signals`). When at least one is enabled, the returned config also registers the `@angular-eslint` plugin using the same object from `@angular-eslint/eslint-plugin` so it can be combined with `angular-eslint` configs without redefining the plugin.

#### `templateDefaults`

Template rules require `@angular-eslint/template-parser`, so they live in a separate config block for `**/*.html` rather than in `defaults()` or `configure()`. Pair `templateDefaults()` with `...angular.configs.templateRecommended` inside a `files: ['**/*.html']` block, and add `processor: angular.processInlineTemplates` to your `**/*.ts` block so that inline templates (enforced by `no-template-url`) are extracted and linted too:

```js
// eslint.config.js
import angular from 'angular-eslint';
import { defineConfig } from 'eslint/config';
import stoicAngular from 'eslint-plugin-stoic-angular';

export default defineConfig(
  {
    files: ['**/*.ts'],
    extends: [...angular.configs.tsRecommended, stoicAngular.defaults()],
    processor: angular.processInlineTemplates,
  },
  {
    files: ['**/*.html'],
    extends: [...angular.configs.templateRecommended, stoicAngular.templateDefaults()],
  },
);
```

- `templateDefaults()` returns `{ plugins, rules }` without `files` or `languageOptions.parser`. It registers `@angular-eslint/template` using the same plugin object from `@angular-eslint/eslint-plugin-template`, so it can appear before or after `...angular.configs.templateRecommended` without redefining the plugin.
- Pass `false` for a rule to leave it out, for example `stoicAngular.templateDefaults({ '@angular-eslint/template/prefer-self-closing-tags': false })`.

#### Limit the files

`defaults()`, `configure()`, and `templateDefaults()` return `{ plugins, rules }` without `files`, so on their own they apply to every file that ESLint lints. Narrow them with `files` and `ignores` on the `defineConfig` entry, for example to lint only `src/` and skip the specs:

```js
export default defineConfig({
  files: ['src/**/*.ts'],
  ignores: ['**/*.spec.ts'],
  languageOptions: { parser: tsParser, parserOptions: { projectService: true } },
  extends: [stoicAngular.defaults()],
});
```

Without `defineConfig`, add the keys to the returned object:

```js
export default [
  {
    ...stoicAngular.configure({ 'no-else': true }),
    files: ['src/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    languageOptions: { parser: tsParser },
  },
];
```

### oxlint

The plugin runs as an oxlint JS plugin (alpha). Load the built entry point (`dist/index.js`) with an alias in `.oxlintrc.json` and enable the rules by their prefixed names:

```json
{
  "jsPlugins": [{ "name": "stoic-angular", "specifier": "./node_modules/eslint-plugin-stoic-angular/dist/index.js" }],
  "rules": {
    "stoic-angular/max-function-lines": "error"
  }
}
```

To limit the files, enable the rules in `overrides` with `files`. `ignorePatterns` skips files for the whole oxlint run, not only for this plugin:

```json
{
  "jsPlugins": [{ "name": "stoic-angular", "specifier": "./node_modules/eslint-plugin-stoic-angular/dist/index.js" }],
  "ignorePatterns": ["**/*.spec.ts"],
  "overrides": [
    {
      "files": ["src/**/*.ts"],
      "rules": {
        "stoic-angular/max-function-lines": "error"
      }
    }
  ]
}
```

See [oxlint compatibility](docs/oxlint-compatibility.md) for what has been verified.

## Rules

<!-- begin auto-generated rules list -->

🔧 Automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/user-guide/command-line-interface#--fix).\
💭 Requires [type information](https://typescript-eslint.io/linting/typed-linting).

| Name                                                                       | Description                                                                                                                                                                    | 🔧 | 💭 |
| :------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :- | :- |
| [call-or-pass](docs/rules/call-or-pass.md)                                 | Disallows using the same variable for both member access and argument passing.                                                                                                 |    |    |
| [if-only-at-start](docs/rules/if-only-at-start.md)                         | Requires an if statement to be only at the start of a function, which does nothing else.                                                                                       |    |    |
| [max-function-lines](docs/rules/max-function-lines.md)                     | Limits the number of logic lines in a function body.                                                                                                                           |    |    |
| [no-change-hooks](docs/rules/no-change-hooks.md)                           | Forbids ngOnChanges and ngDoCheck lifecycle hooks in Angular components and directives and requires computed, linkedSignal, or effect with signal inputs instead.              |    |    |
| [no-class-inheritance](docs/rules/no-class-inheritance.md)                 | Forbids inheriting from classes and requires sharing implementation through delegation.                                                                                        |    |    |
| [no-custom-pipe](docs/rules/no-custom-pipe.md)                             | Forbids custom Angular pipes and requires deriving values with computed() in the component instead.                                                                            |    |    |
| [no-declarable-accessor](docs/rules/no-declarable-accessor.md)             | Forbids getters and setters in Angular components, directives and pipes and requires signals, signal inputs or methods instead.                                                |    |    |
| [no-declarable-http-client](docs/rules/no-declarable-http-client.md)       | Forbids injecting HttpClient in Angular components and directives.                                                                                                             |    |    |
| [no-declarable-private-method](docs/rules/no-declarable-private-method.md) | Forbids private methods in Angular components, directives and pipes and requires moving the logic to collaborating objects.                                                    |    |    |
| [no-declarable-suffix](docs/rules/no-declarable-suffix.md)                 | Forbids Component and Directive suffixes on Angular component and directive class names.                                                                                       |    |    |
| [no-detect-changes](docs/rules/no-detect-changes.md)                       | Requires await fixture.whenStable() instead of calling ComponentFixture.detectChanges().                                                                                       |    | 💭 |
| [no-effect-signal-write](docs/rules/no-effect-signal-write.md)             | Disallows writing to Angular writable signals inside effects and render effects.                                                                                               |    | 💭 |
| [no-else](docs/rules/no-else.md)                                           | Disallows combining if and else.                                                                                                                                               |    |    |
| [no-extra-exports](docs/rules/no-extra-exports.md)                         | Requires a file that exports a class decorated with an Angular decorator to export nothing else.                                                                               |    |    |
| [no-inline-styles](docs/rules/no-inline-styles.md)                         | Forbids inline styles in Angular components and requires external CSS files referenced by styleUrl or styleUrls instead.                                                       |    |    |
| [no-inline-union](docs/rules/no-inline-union.md)                           | Requires union types to be written only inside type alias declarations.                                                                                                        |    |    |
| [no-legacy-animations](docs/rules/no-legacy-animations.md)                 | Forbids importing legacy Angular animation APIs and requires native CSS with animate.enter / animate.leave instead.                                                            |    |    |
| [no-legacy-forms](docs/rules/no-legacy-forms.md)                           | Forbids importing from @angular/forms and requires Signal Forms from @angular/forms/signals instead.                                                                           |    |    |
| [no-legacy-http](docs/rules/no-legacy-http.md)                             | Forbids legacy HTTP APIs from @angular/common/http and requires provideHttpClient(...) and functional interceptors with withInterceptors([...]) and HttpInterceptorFn instead. |    |    |
| [no-pipe-injection](docs/rules/no-pipe-injection.md)                       | Forbids injecting or providing the built-in pipe classes of @angular/common.                                                                                                   |    |    |
| [no-switch](docs/rules/no-switch.md)                                       | Disallows default in switch and requires every case to end with return.                                                                                                        |    |    |
| [no-template-url](docs/rules/no-template-url.md)                           | Forbids templateUrl in Angular components and requires an inline template instead.                                                                                             | 🔧 |    |

<!-- end auto-generated rules list -->

## Core rules

`configure` can enable the following ESLint core rules, which fit the same discipline, and `defaults` enables all of them. With `configure`, each one is opt-in, like the plugin rules.

- [`no-nested-ternary`](https://eslint.org/docs/latest/rules/no-nested-ternary): Disallows nested ternary expressions.
- [`complexity`](https://eslint.org/docs/latest/rules/complexity): Limits the cyclomatic complexity of a function. `true` keeps ESLint's default limit of 20; pass a number, for example `complexity: 5`, for a stricter one.
- [`no-sequences`](https://eslint.org/docs/latest/rules/no-sequences): Disallows the comma operator, so that several expressions cannot be packed into one statement. `true` keeps ESLint's default, which allows a sequence in explicit parentheses; pass `{ allowInParentheses: false }` to forbid those too.

## @angular-eslint rules

`configure` can enable the following `@angular-eslint` rules under their full `@angular-eslint/<name>` keys, and `defaults` enables all of them. `@angular-eslint/eslint-plugin` (`^22.0.0`) is a required peer dependency, and the `@angular-eslint` plugin is registered in the returned config whenever at least one of these rules is enabled.

- [`@angular-eslint/prefer-signals`](https://github.com/angular-eslint/angular-eslint/blob/main/packages/eslint-plugin/docs/rules/prefer-signals.md): Enforces readonly signals and signal-based APIs (`input()`, `viewChild()`, etc.) instead of legacy decorators such as `@Input()` and `@ViewChild()`. `true` keeps the rule's defaults (`useTypeChecking: false`); pass an option object to override them.
- [`@angular-eslint/prefer-output-emitter-ref`](https://github.com/angular-eslint/angular-eslint/blob/main/packages/eslint-plugin/docs/rules/prefer-output-emitter-ref.md): Enforces `OutputEmitterRef` via `output()` instead of the `@Output()` decorator. Takes no options.
- [`@angular-eslint/prefer-host-metadata-property`](https://github.com/angular-eslint/angular-eslint/blob/main/packages/eslint-plugin/docs/rules/prefer-host-metadata-property.md): Enforces the `host` metadata property in `@Component` or `@Directive` instead of `@HostBinding` and `@HostListener` decorators. Takes no options.
- [`@angular-eslint/prefer-service-decorator`](https://github.com/angular-eslint/angular-eslint/blob/main/packages/eslint-plugin/docs/rules/prefer-service-decorator.md): Enforces `@Service()` instead of `@Injectable({ providedIn: 'root' })`. Takes no options.
- [`@angular-eslint/no-pipe-impure`](https://github.com/angular-eslint/angular-eslint/blob/main/packages/eslint-plugin/docs/rules/no-pipe-impure.md): Disallows impure pipes (`pure: false`). Takes no options.

To add another `@angular-eslint` rule in this repository, append its name (without the `@angular-eslint/` prefix) to `angularEslintRules` in `src/angular-eslint-rules.ts` and document it in this list.

### `@angular-eslint/template` rules

`templateDefaults` enables the following `@angular-eslint/template` rules under their full `@angular-eslint/template/<name>` keys. `@angular-eslint/eslint-plugin-template` (`^22.0.0`) is a required peer dependency, and the `@angular-eslint/template` plugin is registered in the returned config whenever at least one of these rules is enabled.

- [`@angular-eslint/template/prefer-self-closing-tags`](https://github.com/angular-eslint/angular-eslint/blob/main/packages/eslint-plugin-template/docs/rules/prefer-self-closing-tags.md): Requires self-closing tags for elements with a closing tag and no content (components, `<ng-content>`, and `<ng-template>`).

To add another `@angular-eslint/template` rule in this repository, append its name (without the `@angular-eslint/template/` prefix) to `angularEslintTemplateRules` in `src/angular-eslint-template-rules.ts` and document it in this list.

## License

[MIT](LICENSE)
