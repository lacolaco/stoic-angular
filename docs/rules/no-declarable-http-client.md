# stoic-angular/no-declarable-http-client

📝 Forbids injecting HttpClient in Angular components and directives.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Angular recommends encapsulating backend calls in injectable services. For reactive reads, use `httpResource` from `@angular/common/http`. See [Making requests](https://angular.dev/guide/http/making-requests), [`Injectable`](https://angular.dev/api/core/Injectable), and [Reactive data fetching with httpResource](https://angular.dev/guide/http/http-resource).

## Rule details

In classes decorated with `@Component(...)` or `@Directive(...)`, the rule reports calls to Angular's `inject()`, and constructor parameters, that inject `HttpClient` from `@angular/common/http`. An `inject()` call is reported when its result type contains `HttpClient` or its token is an `HttpClient` token. An `inject()` call inside a class without an Angular decorator, such as a helper class declared in a component, belongs to the nearest enclosing class decorated with `@Component(...)`, `@Directive(...)`, `@Injectable(...)`, or `@Service(...)`, and is reported only when that class is a component or a directive. A constructor parameter is reported when its class is a component or a directive and its type contains `HttpClient` or its `@Inject(token)` decorator has an `HttpClient` token. A type contains `HttpClient` when it is `HttpClient`, a union or an intersection with `HttpClient` as a member (`HttpClient | Date`, `HttpClient & { brand: 1 }`), or a mapped type over `HttpClient` (`Readonly<HttpClient>`, `Partial<HttpClient>`, `Pick<HttpClient, 'get'>`, `{ [K in keyof HttpClient]: HttpClient[K] }`), at any depth.

A token is an `HttpClient` token when the token expression or any value it can hold has a token type for `HttpClient`: `typeof HttpClient`, `Type<HttpClient>`, `AbstractType<HttpClient>`, `InjectionToken<HttpClient>`, or a union or an intersection with one of them. The type is checked at every layer of the expression, so type arguments and assertions do not hide the token (`inject<unknown>(HttpClient)`, `inject(HttpClient as any)`, `inject(HttpClient as ProviderToken<unknown>)`, `@Inject(HttpClient) client: unknown`). The rule follows a value to every source the program gives it: variable and property initializers, every assignment (including destructuring assignments), parameter defaults and the arguments of every call to the function, object and array binding elements (matched by property name or index), element access with a literal or constant key, object properties, getters, function return values, `for...of` elements, and both branches of conditional and logical expressions. Because `forwardRef` erases the type of the class that its callback returns, a `forwardRef` token is followed into the values its callback returns. Only a value with no source in the program, such as one declared only in a `.d.ts` file, is decided by its declared type alone. The rule uses TypeScript to resolve the symbols across aliases and re-exports. `HttpClient` injection in services and `httpResource` calls are allowed. See [`Component`](https://angular.dev/api/core/Component), [`Directive`](https://angular.dev/api/core/Directive), [`inject`](https://angular.dev/api/core/inject), [`Inject`](https://angular.dev/api/core/Inject), [`forwardRef`](https://angular.dev/api/core/forwardRef), and [`HttpClient`](https://angular.dev/api/common/http/HttpClient).

The rule has no options and provides no autofix.

### Incorrect

```ts
import { HttpClient } from '@angular/common/http';
import { Component, Directive, inject } from '@angular/core';

@Component({ template: '' })
export class Profile {
  readonly http = inject(HttpClient);
}

@Directive({ selector: '[profile]' })
export class ProfileDirective {
  constructor(private readonly http: HttpClient) {}
}
```

### Correct

```ts
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, Injectable, inject } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);

  save(name: string) {
    return this.http.post('/api/profile', { name });
  }
}

@Component({ template: '' })
export class Profile {
  readonly profile = httpResource(() => '/api/profile');
  readonly service = inject(ProfileService);
}
```

## Type-aware linting

Use `@typescript-eslint/parser` with `projectService: true` and include the linted files in a `tsconfig.json`. You can also point `parserOptions.project` at a tsconfig. See [Linting with Type Information](https://typescript-eslint.io/getting-started/typed-linting/).

```js
import tsParser from '@typescript-eslint/parser';
import { defineConfig } from 'eslint/config';
import stoicAngular from 'eslint-plugin-stoic-angular';

export default defineConfig({
  files: ['**/*.ts'],
  languageOptions: {
    parser: tsParser,
    parserOptions: { projectService: true },
  },
  extends: [stoicAngular.configure({ 'no-declarable-http-client': true })],
});
```

`defaults()` enables this rule and requires the same parser setup. To use `defaults()` without type information, pass `defaults({ 'no-declarable-http-client': false })`.
