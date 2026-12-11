# stoic-angular/no-declarable-http-client

📝 Forbids injecting HttpClient in Angular components and directives.

<!-- end auto-generated rule header -->

Angular recommends encapsulating backend calls in injectable services. For reactive reads, use `httpResource` from `@angular/common/http`. See [Making requests](https://angular.dev/guide/http/making-requests) and [Reactive data fetching with httpResource](https://angular.dev/guide/http/http-resource).

## Rule details

The rule checks classes decorated with `@Component(...)` or `@Directive(...)` from `@angular/core`. Inside such a class, it reports:

- `inject(HttpClient)`, where `inject` comes from `@angular/core`
- a constructor parameter whose type annotation references `HttpClient`, such as `HttpClient` or `HttpClient | null`
- `@Inject(HttpClient)` on a constructor parameter

`HttpClient` must come from `@angular/common/http`. The rule decides every name from the import declarations of the file, through named, aliased (`import { HttpClient as Client }`) and namespace (`http.HttpClient`) imports, without type information. The same names from other modules and local declarations that shadow the imports are not reported.

An `inject()` call in a function or an undecorated class nested in a component or a directive belongs to that component or directive. A nested class with a decorator of its own, such as `@Injectable(...)` or `@Service(...)`, does not.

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
