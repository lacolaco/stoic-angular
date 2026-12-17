# AGENTS.md

`eslint-plugin-stoic-angular` is an open source ESLint plugin for Angular projects. Its rules impose strict design constraints on code through lint checks.

## Language

Everything in this repository and everything published from it is written in English. Japanese is not allowed anywhere on the public surface:

- Source code, identifiers, string literals, and comments
- Rule messages and `meta.docs.description`
- Test names, test code, and fixtures
- Documentation, README, and configuration files
- Commit messages, pull request titles and bodies, issues, and review comments

`pnpm check:english` scans every tracked file and fails on hiragana, katakana, CJK ideographs, or full-width forms. Run it after `git add` and before committing; it only sees tracked files.

## Commands

- `pnpm build`: compile `src/` to `dist/`
- `pnpm typecheck`: type-check the whole repository
- `pnpm test`: run the rule specs and the smoke test with vitest
- `pnpm docs:generate`: build, then regenerate the README rules list and the rule doc headers with eslint-doc-generator
- `pnpm docs:check`: build, then fail if the generated docs are out of date
- `pnpm check:english`: enforce the language rule above

## Layout

- `src/rules/<category>/`: one rule per file, with its spec next to it (currently `functions/`, `classes/`, `types/`, `angular/`, `structure/`, `template/` and `css/`)
- `src/support/`: shared helpers; every rule is created through `createRule` in `create-rule.ts`
- `src/plugin-rules.ts`: the plugin rules, split into `tsRules` (TypeScript rules), `templateRules` (template rules, in `src/rules/template/`) and `cssRules` (CSS rules, in `src/rules/css/`)
- `src/index.ts`: the plugin object (`meta`, `rules`, `configure`, `defaults`, `templateDefaults`, and `cssDefaults`); `rules` holds `tsRules`, `templateRules` and `cssRules`
- `src/core-rules.ts`: the ESLint core rules that `configure` can enable (`coreRules`)
- `src/angular-eslint-rules.ts`: the `@angular-eslint` rules that `configure` and `defaults` can enable (`angularEslintRules`)
- `src/angular-eslint-template-rules.ts`: the `@angular-eslint/template` rules that `templateDefaults` enables (`angularEslintTemplateRules`)
- `src/eslint-css-rules.ts`: the `@eslint/css` rules that `cssDefaults` enables (`eslintCssRules`) and their option types (`EslintCssRuleOptions`)
- `src/support/configure.ts`: the types and the builder behind `configure`
- `test/smoke/`: enables a rule in a flat config and lints a sample through the `ESLint` class
- `test/oxlint/`: runs the built plugin under oxlint (see `docs/oxlint-compatibility.md`)

## Rule metadata

A rule that uses type information sets `meta.docs.requiresTypeChecking: true`, so the docs can tell users which rules need `parserOptions` for type-aware linting.

## No preset configs

The plugin does not export `configs` (no `recommended`, no `all`). Every rule imposes a strict constraint, and users should know what they enable. Do not add preset config objects.

There are four functions on the plugin object (and named exports) that return flat config objects without a `files` key:

- `configure(settings)` enables only the chosen rules.
- `defaults(overrides?)` enables every rule in `tsRules`, every core rule in `coreRules`, and every `@angular-eslint` rule in `angularEslintRules` with its default options. `overrides` changes the options of a rule, or leaves it out with `false`.
- `templateDefaults(overrides?)` enables every rule in `templateRules` and every `@angular-eslint/template` rule in `angularEslintTemplateRules` for template files (`**/*.html` and inline templates extracted by `processInlineTemplates`), because template rules require `@angular-eslint/template-parser` and cannot live in `configure()` or `defaults()`.
- `cssDefaults(overrides?)` enables every rule in `cssRules` and every `@eslint/css` rule in `eslintCssRules` for stylesheets, because CSS rules require the `css/css` language of `@eslint/css` and cannot live in `configure()`, `defaults()` or `templateDefaults()`.

Adding a rule to `tsRules`, a core rule to `coreRules`, or an `@angular-eslint` rule to `angularEslintRules` reaches `configure` and `defaults` automatically; adding a rule to `templateRules` or an `@angular-eslint/template` rule to `angularEslintTemplateRules` reaches `templateDefaults` automatically; adding a rule to `cssRules` or an `@eslint/css` rule to `eslintCssRules` reaches `cssDefaults` automatically. Do not list rule names by hand in those functions.

## `configure`

`plugin.configure(settings)` returns a flat config that registers the plugin and enables only the listed rules, always as `error`. Its `settings` type is derived from `typeof tsRules` in `src/plugin-rules.ts` and from each rule's `RuleModule` type arguments: the keys are the rule names, and a value is `true` or the rule's first option. Adding a rule to `tsRules` is therefore all `configure` needs; do not write per-rule types by hand. `src/configure.spec.ts` checks the types.

### `defaults`

`plugin.defaults(overrides)` is built on the same pieces as `configure`. Its `overrides` type is `DefaultsOverrides`, which is `ConfigureSettings` with `false` added to every value, so it is derived and never written per rule. `false` leaves the rule out of `rules` instead of writing `'off'`, so that the output only lists enabled rules. `src/configure.spec.ts` checks the runtime behavior and the types.

### Core rules

`configure` and `defaults` also enable ESLint core rules, chosen one by one. A core rule is keyed by its own name and written without a prefix (`'no-nested-ternary': 'error'`). Only add a core rule that fits this project's discipline; do not add one just because it is popular.

To add one, append its name to `coreRules` in `src/core-rules.ts`. The setting type follows from `ESLintRules` (`eslint/rules`): the options are read from its `Linter.RuleEntry<Options>`, so do not write them by hand. A name shared with a plugin rule makes `ConfigureSettings` resolve to `never`, so the clash fails to compile. Then add the rule to the "Core rules" list in `README.md` (outside the generated section, so write it by hand) and cover it in `src/configure.spec.ts` and the smoke test.

### `@angular-eslint` rules

`configure` and `defaults` also enable selected rules from `@angular-eslint/eslint-plugin`, which is a required peer dependency (`^22.0.0`). An `@angular-eslint` rule is keyed in `configure()` and `defaults()` by its full `@angular-eslint/<name>` name. When at least one `@angular-eslint` rule is enabled, the returned config also registers `@angular-eslint` in `plugins` using the plugin object imported from `@angular-eslint/eslint-plugin`, matching what `angular-eslint` configs register so both can be combined without a plugin redefinition error.

To add one, append its name (without the `@angular-eslint/` prefix) to `angularEslintRules` in `src/angular-eslint-rules.ts`. The setting type follows from `typeof angularEslintPlugin.rules`, so a misspelled name fails to compile and option types are never written by hand. Then add the rule to the `@angular-eslint rules` list in `README.md` (outside the generated section, so write it by hand) and cover it in `src/configure.spec.ts` and the smoke test.

### Template rules

A plugin rule that lints Angular templates goes in `templateRules` in `src/plugin-rules.ts`, not in `tsRules`: it needs `@angular-eslint/template-parser`, so `configure` and `defaults` (used for `.ts` files) do not accept it, and `templateDefaults` enables it under `stoic-angular/<name>` with an unprefixed override key. `templateDefaults` always registers `stoic-angular` with the same plugin object as `defaults`, so a `**/*.ts` block and a `**/*.html` block can both register it. Test the rule with `RuleTester` and `languageOptions: { parser: angular.templateParser }` (from `angular-eslint`), parse samples to check the node shapes instead of assuming them, and record it as unsupported in `docs/oxlint-compatibility.md`, because oxlint lints neither `.html` files nor inline templates.

### CSS rules

A plugin rule that lints stylesheets goes in `cssRules` in `src/plugin-rules.ts`, in `src/rules/css/`. It runs on the `css/css` language of `@eslint/css` (CSSTree AST), so `configure`, `defaults` and `templateDefaults` do not accept it, and `cssDefaults` enables it under `stoic-angular/<name>` with an unprefixed override key.

- `@eslint/css` is an optional peer dependency (`peerDependenciesMeta`) and a devDependency. `dist/index.js` must load without it: a CSS rule imports `@eslint/css` only with `import type`, reads the lexer from `context.sourceCode.lexer`, and is exported with the local `CssRuleModule` type so that the published declarations do not reference `@eslint/css` either.
- `cssDefaults()` registers only `stoic-angular`. It does not register the `css` plugin or set `language`; the user's `**/*.css` block does.
- Write the rule as a `CSSRuleDefinition` with `meta.languages: ['css/css']` and `meta.docs.url` pointing to its page in `docs/rules/`. ESLint then rejects the rule in a block that is not `css/css`.
- Use the CSSTree lexer (`matchProperty`, `matchAtruleDescriptor`, `getProperty`, `getType`) to tell value types apart instead of hand-written lists, and run samples through `@eslint/css` to check the node shapes instead of assuming them (for example, a `var()` fallback is a `Raw` node, and `@supports (color: red)` contains a `Declaration` in its prelude). To look inside a `Raw` node, parse it with `sourceCode.lexer.syntax.parse`, the parser `@eslint/css` built the lexer from, with `positions` and the node's start `offset`, `line` and `column`, so that reports point into the original source; do not import `@eslint/css-tree`. A custom property value is also a `Raw` node.
- Test the rule with ESLint's `RuleTester` and `{ plugins: { css }, language: 'css/css' }`, cover it in `src/configure.spec.ts` and `test/smoke/smoke.spec.ts`, and record it as unsupported in `docs/oxlint-compatibility.md`, because oxlint does not lint `.css` files.

### `@angular-eslint/template` rules

`templateDefaults(overrides?)` enables selected rules from `@angular-eslint/eslint-plugin-template`, which is a required peer dependency (`^22.0.0`). An `@angular-eslint/template` rule is keyed by its full `@angular-eslint/template/<name>` name. When at least one rule is enabled, the returned config registers `@angular-eslint/template` in `plugins` using the plugin object imported from `@angular-eslint/eslint-plugin-template`, matching what `angular-eslint` configs register so both can be combined in either order without a plugin redefinition error. `templateDefaults()` omits `files` and `languageOptions.parser` so users combine it with `...angular.configs.templateRecommended` inside a `files: ['**/*.html']` block.

To add one, append its name (without the `@angular-eslint/template/` prefix) to `angularEslintTemplateRules` in `src/angular-eslint-template-rules.ts`. The setting type follows from `typeof angularEslintTemplatePlugin.rules`, so a misspelled name fails to compile and option types are never written by hand. Then document it in `README.md` and cover it in `src/configure.spec.ts` and `test/smoke/smoke.spec.ts`.

### `@eslint/css` rules

`cssDefaults(overrides?)` enables selected rules from `@eslint/css` under their full `css/<name>` keys, so that stylesheets use cascade layers instead of `!important`. Unlike the `@angular-eslint` rules, the returned config does not register the `css` plugin: `@eslint/css` is an optional peer dependency that `dist/index.js` must not import, so the user's `**/*.css` block registers it under the name `css`. Without that name, ESLint fails with `Could not find plugin "css" in configuration`.

To add one, append its name (without the `css/` prefix) to `eslintCssRules` in `src/eslint-css-rules.ts`; the `satisfies` check against `@eslint/css` (type-only) makes a misspelled name fail to compile. Also add its first option (or `never`) to `EslintCssRuleOptions` in the same file. The option types are written by hand so that the published declarations do not reference `@eslint/css`, and `src/configure.spec.ts` checks them against the rule schemas in the `@eslint/css` typings. Then document the rule in the `@eslint/css rules` list in `README.md` and cover it in `src/configure.spec.ts` and `test/smoke/smoke.spec.ts`.

## Commits

Use Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `chore:`, ...), written in English.

## Releasing

Releases are automated with release-please (`release-please-config.json`, `.release-please-manifest.json`, `.github/workflows/release.yml`).

1. Merge pull requests into `main`. The squash commit message is the PR title, so the title must be a Conventional Commit.
2. On every push to `main`, release-please opens or updates a release PR that bumps `package.json` and updates `CHANGELOG.md`.
3. Merging the release PR creates the `vX.Y.Z` tag and the GitHub release. The same workflow then runs `pnpm stage publish` with trusted publishing (OIDC, no token) and provenance, which stages the version on npm without releasing it.
4. A maintainer approves the staged version with two-factor authentication, on npmjs.com or with `npm stage approve <stage-id>`. Only then is it published.

Version bumps follow the commit types: `fix:` is a patch, `feat:` is a minor, and `!` (or a `BREAKING CHANGE:` footer) is a major. Other types (`docs:`, `chore:`, `test:`, ...) do not release by themselves. The first release is `1.0.0` (`initial-version`). Do not edit `version` or `CHANGELOG.md` by hand.

### One-time setup (done by a person)

- The workflow publishes with trusted publishing only and never uses an npm token. npm cannot attach a trusted publisher to a package that does not exist yet, so the package is created once by hand: from a clean checkout of `main` (version `0.0.0`), run `pnpm install --frozen-lockfile` and `pnpm build`, sign in with `npm login --auth-type=web` (browser-based, with two-factor authentication), run `pnpm publish`, and then `npm logout`, which also revokes the session token so that no npm token is kept.
- On npmjs.com, open the package settings, add a trusted publisher (GitHub Actions, owner `lacolaco`, repository `stoic-angular`, workflow filename `release.yml`) limited to stage publish, and set publishing access to disallow tokens. With a stage-only trusted publisher, a direct publish from the workflow is rejected and only a staged publish is accepted.
- After `1.0.0` has been approved and published, deprecate the bootstrap version: `npm deprecate eslint-plugin-stoic-angular@0.0.0 "Bootstrap release; use 1.0.0 or later"`.
- Store a GitHub App installation token or a personal access token as the `RELEASE_PLEASE_TOKEN` secret. A release PR opened with the default `GITHUB_TOKEN` would not start CI, so it could never pass the required checks on `main`; the workflow therefore fails when the secret is missing instead of falling back.
