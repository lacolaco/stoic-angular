# oxlint compatibility

Verified with oxlint 1.86.0 (JS plugins, alpha) on Node.js 22. The built plugin (`dist/index.js`) is loaded through `jsPlugins` and run against a fixture that violates the rule.

## Result

| Rule | Works | APIs exercised |
| --- | --- | --- |
| `call-or-pass` | yes | `sourceCode.scopeManager` (`variables`, `references`), `getFunctionHeadLocation` |
| `if-only-at-start` | yes | `sourceCode.getFirstToken` |
| `max-function-lines` | yes | rule options, `sourceCode` |
| `no-change-hooks` | yes | `ClassDeclaration` decorators, `implements` clauses, `MethodDefinition` nodes, `sourceCode.ast` import declarations |
| `no-class-inheritance` | yes | `ClassDeclaration` and `ClassExpression` nodes |
| `no-declarable-accessor` | yes | `ClassDeclaration` decorators, `sourceCode.ast` import declarations |
| `no-declarable-private-method` | yes | `ClassDeclaration` decorators, `sourceCode.ast` import declarations |
| `no-else` | yes | `sourceCode.getFirstToken` |
| `no-extra-exports` | yes | `Program:exit`, export declarations and specifiers, `sourceCode.ast` import declarations |
| `no-inline-styles` | yes | `Decorator > CallExpression > ObjectExpression > Property` selector, `sourceCode.ast` import declarations |
| `no-inline-union` | yes | `TSUnionType` visitor, parent chain walk |
| `no-legacy-forms` | yes | `ImportDeclaration`, `ExportNamedDeclaration`, `ExportAllDeclaration`, `ImportExpression`, `TSImportType` |
| `no-switch` | yes | `SwitchStatement` and `SwitchCase` nodes |
| `no-template-url` | yes | `context.filename`, `context.sourceCode.ast` import declarations, `context.sourceCode.lines`, `node:fs`, `--fix` |

Other findings:

- Rules created with `ESLintUtils.RuleCreator` from `@typescript-eslint/utils` run unchanged; no `eslintCompatPlugin` wrapper is needed.
- The plugin is loaded with an alias (`{ "name": "stoic-angular", "specifier": ... }`), so diagnostics appear as `stoic-angular(<rule>)` and rules are configured as `stoic-angular/<rule>`.
- oxlint JS plugins have no type information, so rules that need it cannot run there.
- Importing `@angular-eslint/eslint-plugin` from `dist/index.js` does not break loading `stoic-angular` in oxlint. `@angular-eslint/prefer-signals` is not re-exported in `stoic-angular`'s `rules` object, so oxlint users load `@angular-eslint/eslint-plugin` separately in `jsPlugins` (e.g. `{ "name": "@angular-eslint", "specifier": "./node_modules/@angular-eslint/eslint-plugin/dist/index.js" }`). With default options (`useTypeChecking: false`), `@angular-eslint/prefer-signals` runs in oxlint and reports `@Input()`, `@ViewChild()`, and signal properties missing `readonly`; passing `{ "useTypeChecking": true }` fails because oxlint JS plugins have no type information.

## How to verify

```sh
pnpm test test/oxlint
```

The spec builds the plugin (`pnpm build`), runs the oxlint CLI over `test/oxlint/fixtures/` with `test/oxlint/.oxlintrc.json`, and asserts that the rule reports and that no internal error occurs.

To try it by hand:

```sh
pnpm build
cd test/oxlint
npx oxlint -c .oxlintrc.json fixtures
```
