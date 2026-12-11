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
| `no-custom-pipe` | yes | `ClassDeclaration` and `ClassExpression` decorators, `sourceCode.getScope` import bindings |
| `no-declarable-accessor` | yes | `ClassDeclaration` decorators, `sourceCode.ast` import declarations |
| `no-declarable-http-client` | yes | `CallExpression` and constructor `MethodDefinition` nodes, `sourceCode.getScope` import bindings |
| `no-declarable-private-method` | yes | `ClassDeclaration` decorators, `sourceCode.ast` import declarations |
| `no-declarable-suffix` | yes | `ClassDeclaration` and named `ClassExpression` decorators and identifiers, `sourceCode.getScope` with import bindings |
| `no-detect-changes` | no | Leave this rule disabled in oxlint. It requires TypeScript parser services. Enabling it replaces all `stoic-angular` diagnostics for every linted file with `Error running JS plugin`. |
| `no-effect-signal-write` | no | Enabling the rule replaces all `stoic-angular` diagnostics on every linted file with `Error running JS plugin` due to missing type information. oxlint exits with status 1. |
| `no-else` | yes | `sourceCode.getFirstToken` |
| `no-extra-exports` | yes | `Program:exit`, export declarations and specifiers, `sourceCode.ast` import declarations |
| `no-inline-styles` | yes | `Decorator > CallExpression > ObjectExpression > Property` selector, `sourceCode.ast` import declarations |
| `no-inline-union` | yes | `TSUnionType` visitor, parent chain walk |
| `no-legacy-animations` | yes | `ImportDeclaration`, `ExportNamedDeclaration`, `ExportAllDeclaration`, `ImportExpression`, `TSImportType` |
| `no-legacy-forms` | yes | `ImportDeclaration`, `ExportNamedDeclaration`, `ExportAllDeclaration`, `ImportExpression`, `TSImportType` |
| `no-legacy-http` | yes | `Program` with `sourceCode.scopeManager` (`variables`, `defs`, `references`, `isWrite`, `writeExpr`), `ImportDeclaration`, `ExportNamedDeclaration`, `TSImportEqualsDeclaration` definitions, `MemberExpression`, `ObjectPattern`, `TSQualifiedName`, `TSImportType`, `ImportExpression` and `AwaitExpression` nodes |
| `no-pipe-injection` | yes | `CallExpression`, `Decorator > CallExpression` and `MethodDefinition[kind="constructor"]` selectors, `Property` nodes, `sourceCode.getScope` with import bindings |
| `no-switch` | yes | `SwitchStatement` and `SwitchCase` nodes |
| `no-template-url` | yes | `context.filename`, `context.sourceCode.ast` import declarations, `context.sourceCode.lines`, `node:fs`, `--fix` |

Other findings:

- Rules created with `ESLintUtils.RuleCreator` from `@typescript-eslint/utils` run unchanged; no `eslintCompatPlugin` wrapper is needed.
- The plugin is loaded with an alias (`{ "name": "stoic-angular", "specifier": ... }`), so diagnostics appear as `stoic-angular(<rule>)` and rules are configured as `stoic-angular/<rule>`.
- oxlint JS plugins have no type information, so rules that need it cannot run there.
- Importing `@angular-eslint/eslint-plugin` from `dist/index.js` does not break loading `stoic-angular` in oxlint. None of the `@angular-eslint` rules are re-exported in `stoic-angular`'s `rules` object, so oxlint users load `@angular-eslint/eslint-plugin` separately in `jsPlugins` (e.g. `{ "name": "@angular-eslint", "specifier": "./node_modules/@angular-eslint/eslint-plugin/dist/index.js" }`):
  - `@angular-eslint/prefer-signals`: runs under default options (`useTypeChecking: false`) and reports `@Input()`, `@ViewChild()`, and signal properties missing `readonly`; passing `{ "useTypeChecking": true }` fails because oxlint JS plugins have no type information.
  - `@angular-eslint/prefer-output-emitter-ref`: runs and reports `@Output()`.
  - `@angular-eslint/prefer-host-metadata-property`: runs and reports `@HostBinding` and `@HostListener`.
  - `@angular-eslint/prefer-service-decorator`: runs, reports `@Injectable({ providedIn: 'root' })`, and supports `--fix` to rewrite it to `@Service()` and update the `@angular/core` import.
  - `@angular-eslint/no-pipe-impure`: runs and reports `pure: false` on `@Pipe`.
- Importing `@angular-eslint/eslint-plugin-template` from `dist/index.js` does not break loading `stoic-angular` in oxlint, and `@angular-eslint/template/prefer-self-closing-tags` is not re-exported in `stoic-angular`'s `rules` object. `@angular-eslint/template/prefer-self-closing-tags` is **unsupported** in oxlint: oxlint does not lint `.html` files (`No files found to lint`), and it does not support custom parsers (`@angular-eslint/template-parser`) or ESLint processors (`processInlineTemplates`), so running the rule against `.ts` files fails with `You have used a rule which requires '@angular-eslint/template-parser' to be used as the 'parser' in your ESLint config.` (verified in `test/oxlint/oxlint.spec.ts`).

## How to verify

```sh
pnpm test test/oxlint
```

The spec builds the plugin (`pnpm build`), runs the oxlint CLI over `test/oxlint/fixtures/` with `test/oxlint/.oxlintrc.json`, and checks its diagnostics. Separate configs enable `no-detect-changes` or `no-effect-signal-write` alongside `no-else` and verify that the plugin error about missing type information replaces the `no-else` diagnostic on every file.

To try it by hand:

```sh
pnpm build
cd test/oxlint
npx oxlint -c .oxlintrc.json fixtures
```
