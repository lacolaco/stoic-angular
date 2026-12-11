import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';
import { typedLanguageOptions } from '../../../test/support/typed-linting';
import { noDeclarableHttpClient } from './no-declarable-http-client';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const filename = 'typed-rule-test.ts';
const tester = new RuleTester({
  defaultFilenames: { ts: filename, tsx: 'typed-rule-test.tsx' },
  languageOptions: {
    ...typedLanguageOptions,
    parserOptions: {
      ...typedLanguageOptions.parserOptions,
      projectService: { allowDefaultProject: [filename] },
    },
  },
});

const messageId = 'noDeclarableHttpClient';

tester.run('no-declarable-http-client', noDeclarableHttpClient, {
  valid: [
    {
      name: 'Allows injecting HttpClient into services and using httpResource in components',
      code: `
import { Component, Injectable, inject, Pipe } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';
@Injectable({ providedIn: 'root' })
class DataService {
  readonly http = inject(HttpClient);
  constructor(client: HttpClient) {}
}
@Component({ template: '' })
class Profile {
  readonly user = httpResource(() => '/api/user');
  readonly service = inject(DataService);
  constructor(service: DataService) {}
}
@Pipe({ name: 'fetch' })
class FetchPipe {
  readonly http = inject(HttpClient);
  constructor(client: HttpClient) {}
}
`,
    },
    {
      name: 'Ignores unrelated symbols with Angular names and constructor types that only reference HttpClient',
      code: `
import { Component, forwardRef, inject } from '@angular/core';
import { inject as primitiveInject } from '@angular/core/primitives/di';
import { inject as testInject } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
const Directive = () => (target: Function) => {};
@Directive()
class Local {
  readonly http = inject(HttpClient);
  constructor(client: HttpClient) {}
}
class OtherClient extends HttpClient {}
@Component({ template: '' })
class Profile {
  readonly test = testInject([HttpClient], () => {});
  readonly primitive = primitiveInject(HttpClient);
  readonly client = inject(OtherClient);
  readonly date = inject(forwardRef(() => Date));
  constructor(clients: HttpClient[], token: typeof HttpClient) {
    const inject = (token: typeof HttpClient) => token;
    inject(HttpClient);
  }
}
`,
    },
    {
      name: 'Ignores a nested service and a local HttpClient in an Angular component',
      code: `
import { Component, Injectable, inject } from '@angular/core';
import { HttpClient as AngularClient } from '@angular/common/http';
class HttpClient {}
@Component({ template: '' })
class Profile {
  readonly client = inject(HttpClient);
  constructor(client: HttpClient) {
    @Injectable()
    class Nested {
      readonly http = inject(AngularClient);
      constructor(client: AngularClient) {}
    }
  }
}
`,
    },
    {
      name: 'Ignores inject() in an undecorated class nested in a service',
      code: `
import { Component, Service, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
@Component({ template: '' })
class Profile {
  readonly store = new (@Service() class Store {
    readonly helper = new (class { readonly http = inject(HttpClient); })();
  })();
}
`,
    },
    {
      name: 'Ignores tokens whose traced values select a member other than HttpClient',
      code: `
import { Component, forwardRef, Inject, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
const refs = { date: forwardRef(() => Date), http: forwardRef(() => HttpClient) };
const { date } = refs;
const [first] = [forwardRef(() => Date), forwardRef(() => HttpClient)];
const DATE = 'date';
function pick(token: unknown) {
  return token;
}
pick(HttpClient);
@Component({ template: '' })
class Profile {
  readonly destructured = inject(date);
  readonly indexed = inject(first);
  readonly element = inject([forwardRef(() => Date), forwardRef(() => HttpClient)][0]);
  readonly keyed = inject(refs[DATE]);
  readonly asserted = inject(Date as unknown as typeof Date);
  constructor(@Inject(Date) date: unknown) {}
  use(token: unknown = Date) {
    return inject(token as typeof Date);
  }
}
`,
    },
  ],
  invalid: [
    {
      name: 'Reports inject() in undecorated classes nested in a component',
      code: `
import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
@Component({ template: '' })
class Profile {
  inner = class { z = inject(HttpClient); };
  constructor() {
    class Helper {
      http = inject(HttpClient);
      constructor(client: HttpClient) {}
    }
    new Helper(undefined as never);
  }
}
`,
      errors: [6, 9].map((line) => ({ messageId, line })),
    },
    {
      name: 'Reports every injection in a component field, constructor, or method',
      code: `
import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
@Component({ template: '' })
class Profile {
  readonly http = inject(HttpClient, { optional: true });
  constructor(private readonly first: HttpClient, second: HttpClient) {
    inject(HttpClient);
  }
  request() {
    return () => inject(HttpClient);
  }
}
`,
      errors: [6, 7, 7, 8, 11].map((line) => ({ messageId, line })),
    },
    {
      name: 'Reports re-exported symbols, a token binding, and an aliased constructor parameter type',
      code: `
import { Client as Backend, View, angularHttp, clientToken, deferredClient, resolve } from './test/helpers/fixtures/angular-http';
const token = angularHttp.HttpClient;
const di = resolve;
type OptionalClient = Backend | null;
@View({ template: '' })
class Profile {
  readonly client = di(token);
  constructor(client: OptionalClient) {}
  readonly explicit = di(clientToken);
  readonly deferred = di(deferredClient);
}
`,
      errors: [8, 9, 10, 11].map((line) => ({ messageId, line })),
    },
    {
      name: 'Reports HttpClient injection through a static token or a type assertion',
      code: `
import { Component, inject, type ProviderToken } from '@angular/core';
import { HttpClient } from '@angular/common/http';
class Holder {
  static readonly tok: ProviderToken<HttpClient> = HttpClient;
}
declare const x: unknown;
@Component({ template: '' })
class Profile {
  readonly staticToken = inject(Holder.tok);
  readonly assertedToken = inject(x as ProviderToken<HttpClient>);
}
`,
      errors: [10, 11].map((line) => ({ messageId, line })),
    },
    {
      name: 'Reports namespace imports, forwardRef, tuple arguments, and type-only imports',
      code: `
import * as core from '@angular/core';
import * as http from '@angular/common/http';
import type { HttpClient as Client } from '@angular/common/http';
@core.Directive({ selector: '[profile]' })
class Profile {
  readonly http = core.inject(core.forwardRef(() => http.HttpClient));
  readonly tuple = core.inject(...[http.HttpClient] as const);
  constructor(client?: Client) {}
}
`,
      errors: [7, 8, 9].map((line) => ({ messageId, line })),
    },
    {
      name: 'Reports custom InjectionToken tokens that resolve to HttpClient',
      code: `
import { Component, Directive, inject, InjectionToken } from '@angular/core';
import { HttpClient } from '@angular/common/http';
const HTTP = new InjectionToken<HttpClient>('http');
const CUSTOM = new InjectionToken<HttpClient>('custom', { providedIn: 'root', factory: () => inject(HttpClient) });
@Component({ template: '' })
class Profile {
  readonly custom = inject(CUSTOM);
}
@Directive({ selector: '[profile]' })
class ProfileDirective {
  readonly http = inject(HTTP, { optional: true });
}
`,
      errors: [8, 12].map((line) => ({ messageId, line })),
    },
    {
      name: 'Reports HttpClient inside unions, intersections, and mapped types for inject() and constructor parameters',
      code: `
import { Component, inject, InjectionToken } from '@angular/core';
import { HttpClient } from '@angular/common/http';
type Branded = HttpClient & { brand: 1 };
type Frozen = Readonly<HttpClient>;
type Mirror = { readonly [K in keyof HttpClient]: HttpClient[K] };
const EITHER = new InjectionToken<HttpClient | Date>('either');
const BRANDED = new InjectionToken<Branded>('branded');
const FROZEN = new InjectionToken<Readonly<HttpClient>>('frozen');
const PARTIAL = new InjectionToken<Partial<Readonly<HttpClient>>>('partial');
const PICKED = new InjectionToken<Pick<HttpClient, 'get'>>('picked');
const MIRROR = new InjectionToken<Mirror>('mirror');
@Component({ template: '' })
class Profile {
  readonly either = inject(EITHER);
  readonly branded = inject(BRANDED);
  readonly frozen = inject(FROZEN);
  readonly partial = inject(PARTIAL);
  readonly picked = inject(PICKED);
  readonly mirror = inject(MIRROR);
  constructor(a: HttpClient | Date, b: Branded, c: Frozen, d: Omit<HttpClient, 'post'>, e: Mirror) {}
}
`,
      errors: [15, 16, 17, 18, 19, 20, 21, 21, 21, 21, 21].map((line) => ({ messageId, line })),
    },
    {
      name: 'Reports forwardRef tokens held in properties, getters, function results, and reassigned bindings',
      code: `
import { Component, forwardRef, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
class Probes {
  static readonly ref = forwardRef(() => HttpClient);
  readonly instanceRef = forwardRef(() => HttpClient);
  static get getter() {
    return forwardRef(() => HttpClient);
  }
}
function makeRef() {
  return forwardRef(() => HttpClient);
}
let later;
later = forwardRef(() => HttpClient);
var either = forwardRef(() => Date);
either = forwardRef(() => HttpClient);
const config = { ref: forwardRef(() => HttpClient) };
@Component({ template: '' })
class Profile {
  readonly staticRef = inject(Probes.ref);
  readonly instanceRef = inject(new Probes().instanceRef);
  readonly getterRef = inject(Probes.getter);
  readonly returned = inject(makeRef());
  readonly reassigned = inject(later);
  readonly var = inject(either);
  readonly property = inject(config.ref);
  readonly conditional = inject(Math.random() > 0.5 ? Probes.ref : either);
}
`,
      errors: [21, 22, 23, 24, 25, 26, 27, 28].map((line) => ({ messageId, line })),
    },
    {
      name: 'Reports HttpClient tokens hidden behind type arguments and assertions',
      code: `
import { Component, inject, InjectionToken, type AbstractType, type ProviderToken } from '@angular/core';
import { HttpClient } from '@angular/common/http';
const HTTP = new InjectionToken<HttpClient>('http');
declare const abstract: AbstractType<HttpClient>;
const widened: unknown = HttpClient;
@Component({ template: '' })
class Profile {
  readonly typeArgument = inject<unknown>(HttpClient);
  readonly any = inject(HttpClient as any);
  readonly provider = inject(HttpClient as ProviderToken<unknown>);
  readonly angle = inject(<ProviderToken<unknown>>(<unknown>HttpClient));
  readonly layered = inject((HttpClient satisfies unknown)! as unknown as ProviderToken<unknown>);
  readonly injectionToken = inject(HTTP as ProviderToken<unknown>);
  readonly abstractToken = inject(abstract as ProviderToken<unknown>);
  readonly traced = inject(widened as ProviderToken<unknown>);
}
`,
      errors: [9, 10, 11, 12, 13, 14, 15, 16].map((line) => ({ messageId, line })),
    },
    {
      name: 'Reports @Inject parameter decorators with HttpClient tokens',
      code: `
import { Component, forwardRef, Inject, InjectionToken } from '@angular/core';
import { HttpClient } from '@angular/common/http';
const HTTP = new InjectionToken<HttpClient>('http');
@Component({ template: '' })
class Profile {
  constructor(
    @Inject(HttpClient) a: unknown,
    @Inject(HttpClient as any) private readonly b: unknown,
    @Inject(HTTP) c: unknown,
    @Inject(forwardRef(() => HttpClient as any)) d: unknown,
  ) {}
}
`,
      errors: [8, 9, 10, 11].map((line) => ({ messageId, line })),
    },
    {
      name: 'Reports forwardRef tokens held in parameters, binding elements, and element access',
      code: `
import { Component, forwardRef, inject, type ProviderToken } from '@angular/core';
import { HttpClient } from '@angular/common/http';
const { t } = { t: forwardRef(() => HttpClient) };
const { ref: renamed } = { ref: forwardRef(() => HttpClient) };
const { outer: { inner } } = { outer: { inner: forwardRef(() => HttpClient) } };
const [, second] = [forwardRef(() => Date), forwardRef(() => HttpClient)];
const { missing = forwardRef(() => HttpClient) } = {} as { missing?: ProviderToken<unknown> };
const refs = { http: forwardRef(() => HttpClient) };
const KEY = 'http';
let assigned;
({ assigned } = { assigned: forwardRef(() => HttpClient) });
function relay(token: unknown) {
  return token as ProviderToken<unknown>;
}
@Component({ template: '' })
class Profile {
  readonly binding = inject(t);
  readonly renamedBinding = inject(renamed);
  readonly nested = inject(inner);
  readonly arrayBinding = inject(second);
  readonly bindingDefault = inject(missing);
  readonly literalIndex = inject([forwardRef(() => HttpClient)][0]);
  readonly literalKey = inject(refs['http']);
  readonly constKey = inject(refs[KEY]);
  readonly destructuringAssignment = inject(assigned);
  readonly callSite = inject(relay(HttpClient));
  method(token = forwardRef(() => HttpClient)) {
    return inject(token);
  }
  destructured({ token } = { token: forwardRef(() => HttpClient) }) {
    return inject(token);
  }
  passed(token: unknown) {
    return inject(token as ProviderToken<unknown>);
  }
  loop() {
    for (const token of [forwardRef(() => HttpClient)]) {
      inject(token);
    }
    this.passed(forwardRef(() => HttpClient));
  }
}
`,
      errors: [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 29, 32, 35, 39].map((line) => ({ messageId, line })),
    },
  ],
});
