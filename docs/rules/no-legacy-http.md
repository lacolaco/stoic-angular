# stoic-angular/no-legacy-http

📝 Forbids legacy HTTP APIs from @angular/common/http and requires provideHttpClient(...) and functional interceptors with withInterceptors([...]) and HttpInterceptorFn instead.

<!-- end auto-generated rule header -->

HTTP client configuration and interceptors should use `provideHttpClient(...)` and functional interceptors (`HttpInterceptorFn` registered with `withInterceptors([...])`) instead of the NgModule and DI-based interceptor APIs of `@angular/common/http`.

## Forbidden exports

The rule forbids the following exports from `@angular/common/http`:

| Forbidden API | Kind | Replacement |
| --- | --- | --- |
| `HttpClientModule` | NgModule (`@deprecated`) | `provideHttpClient(...)` |
| `HttpClientJsonpModule` | NgModule (`@deprecated`) | Standard HTTP requests with CORS |
| `withJsonpSupport` | HTTP feature function (`@deprecated` since v22.1) | Standard HTTP requests with CORS |
| `JsonpClientBackend` | JSONP `HttpBackend` class (`@deprecated` since v22.1) | Standard HTTP requests with CORS |
| `JsonpInterceptor` | JSONP interceptor class (`@deprecated` since v22.1) | Standard HTTP requests with CORS |
| `HttpClientXsrfModule` | NgModule (`@deprecated`) | `provideHttpClient(withXsrfConfiguration(...))` or `withNoXsrfProtection()` |
| `HTTP_INTERCEPTORS` | `InjectionToken<readonly HttpInterceptor[]>` | `withInterceptors([...])` |
| `withInterceptorsFromDi` | `HttpFeature` function (prefers `withInterceptors`) | `withInterceptors([...])` |
| `HttpInterceptor` | Class-based interceptor interface | `HttpInterceptorFn` |

## Rule details

The rule decides from the import syntax of each file and does not need type information. It reports the nine names above when they name an export of `@angular/common/http` (the module specifier exactly):

- Named import specifiers, including aliases (`import { HttpClientModule as Legacy }`), string-literal names, `import type` and inline `type` specifiers
- Re-exports `export { X } from '@angular/common/http'` and `export { X as Y } from '@angular/common/http'`, including `export type`
- Members of a namespace import (`import * as http`) or of `import http = require('@angular/common/http')` accessed by name: `http.X`, `http['X']`, and the type `http.X`
- Members of a dynamic import: `(await import('@angular/common/http')).X`, a variable whose every assignment is `await import('@angular/common/http')`, and the parameter of a callback passed directly to `import('@angular/common/http').then(...)`
- Destructuring of any of these namespaces, such as `const { HttpClientModule } = await import('@angular/common/http')`
- Type queries `import('@angular/common/http').X`

Each report is placed on the specifier or the member name that names the export.

The rule does not report:

- `export * from '@angular/common/http'` and `export * as http from '@angular/common/http'`, which name no export
- Side-effect imports and namespace imports by themselves
- The same names imported from other modules or subpaths, or declared locally
- A name used only through a local binding later in the file; the import that brings it in is reported instead
- Computed member access with a non-literal key

The rule has no options and provides no autofix.

## Examples

Examples of incorrect code for this rule:

```ts
import { HttpClientModule, HTTP_INTERCEPTORS } from '@angular/common/http';
import type { HttpInterceptor } from '@angular/common/http';
```

```ts
import * as http from '@angular/common/http';

export class AuthInterceptor implements http.HttpInterceptor {}
export const feature = http.withInterceptorsFromDi();
```

```ts
export { HttpClientXsrfModule } from '@angular/common/http';
type Backend = import('@angular/common/http').JsonpClientBackend;
const { withJsonpSupport } = await import('@angular/common/http');
```

Examples of correct code for this rule:

```ts
import { inject } from '@angular/core';
import { HttpHandlerFn, HttpRequest, provideHttpClient, withInterceptors, type HttpInterceptorFn } from '@angular/common/http';

export const authInterceptor: HttpInterceptorFn = (req: HttpRequest<unknown>, next: HttpHandlerFn) =>
  next(req.clone({ setHeaders: { Authorization: 'token' } }));

export const appConfig = { providers: [provideHttpClient(withInterceptors([authInterceptor]))] };
```

```ts
export * from '@angular/common/http';
```
