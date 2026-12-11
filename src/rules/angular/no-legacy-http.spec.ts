import { RuleTester } from '@typescript-eslint/rule-tester';
import { Linter } from 'eslint';
import { afterAll, describe, expect, it } from 'vitest';
import { noLegacyHttp } from './no-legacy-http';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester();

const LEGACY_APIS = [
  'HttpClientModule',
  'HttpClientJsonpModule',
  'withJsonpSupport',
  'JsonpClientBackend',
  'JsonpInterceptor',
  'HttpClientXsrfModule',
  'HTTP_INTERCEPTORS',
  'withInterceptorsFromDi',
  'HttpInterceptor',
] as const;

tester.run('no-legacy-http', noLegacyHttp, {
  valid: [
    {
      name: 'Allows modern HttpClient setup and functional interceptors from @angular/common/http',
      code: `
import {
  HttpClient,
  httpResource,
  provideHttpClient,
  withFetch,
  withInterceptors,
  withNoXsrfProtection,
  withRequestsMadeViaParent,
  withXhr,
  withXsrfConfiguration,
} from '@angular/common/http';
import type { HttpInterceptorFn, HttpHandlerFn, HttpRequest, HttpEvent } from '@angular/common/http';
`,
    },
    {
      name: 'Allows namespace import when only modern HTTP APIs are accessed',
      code: `
import * as http from '@angular/common/http';
const provider = http.provideHttpClient(http.withInterceptors([]));
type Interceptor = http.HttpInterceptorFn;
type Client = typeof http.HttpClient;
const client: http.HttpClient | null = null;
`,
    },
    {
      name: 'Allows computed namespace access with a dynamic key',
      code: `
import * as http from '@angular/common/http';
const key = 'HttpClient';
const value = http[key];
`,
    },
    {
      name: 'Ignores shadowed namespace imports in value and type positions',
      code: `
import * as http from '@angular/common/http';
function read(http: { HttpClientModule: unknown }) {
  const { HttpClientModule } = http;
  return http.HttpClientModule;
}
function readType() {
  namespace http { export type HttpInterceptor = unknown; }
  type Interceptor = http.HttpInterceptor;
}
`,
    },
    {
      name: 'Allows modern or unnamed dynamic imports and ignores other modules and shadowed callbacks',
      code: `
await import('@angular/common/http');
const { HttpClient } = await import('@angular/common/http');
const local = await import('./local-http');
local.HttpClientModule;
import('./local-http').then(http => http.HttpClientModule);
import('@angular/common/http').then(http => {
  function read(http: { HttpClientModule: unknown }) {
    return http.HttpClientModule;
  }
  return http.HttpClient;
});
`,
    },
    {
      name: 'Ignores let and var bindings that are ever assigned anything other than the awaited dynamic import',
      code: `
let mixed = await import('@angular/common/http');
mixed = await import('./local-http');
mixed.HttpClientModule;
var other = await import('./local-http');
other.HttpClientModule;
let unassigned;
unassigned.HttpClientModule;
let patterned;
({ ns: patterned } = await import('@angular/common/http'));
patterned.HttpClientModule;
let counter = await import('@angular/common/http');
counter++;
counter.HttpClientModule;
`,
    },
    {
      name: 'Allows re-exporting modern APIs and namespace/wildcard re-exports from @angular/common/http',
      code: `
export { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
export type { HttpInterceptorFn, HttpHandlerFn } from '@angular/common/http';
export * from '@angular/common/http';
export * as http from '@angular/common/http';
`,
    },
    {
      name: 'Allows import() type queries for modern APIs from @angular/common/http',
      code: `
type Client = import('@angular/common/http').HttpClient;
type Fn = import('@angular/common/http').HttpInterceptorFn;
`,
    },
    {
      name: 'Ignores same symbol names imported from other modules or subpaths',
      code: `
import { HttpClientModule, HttpInterceptor, HTTP_INTERCEPTORS } from './legacy-http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import * as other from './other-http';
const mod = other.HttpClientModule;
`,
    },
    {
      name: 'Ignores locally declared symbols and local exports without a from clause',
      code: `
interface HttpInterceptor {
  intercept(): void;
}
class HttpClientModule {}
const HTTP_INTERCEPTORS = 'interceptors';
export { HttpClientModule, HTTP_INTERCEPTORS };
export type { HttpInterceptor };
`,
    },
    {
      name: 'Ignores side-effect imports from @angular/common/http',
      code: `import '@angular/common/http';`,
    },
    {
      name: 'Allows modern members of an import-equals require binding and ignores other modules',
      code: `
import http = require('@angular/common/http');
import other = require('./legacy-http');
const provider = http.provideHttpClient();
type Client = http.HttpClient;
const mod = other.HttpClientModule;
type Interceptor = other.HttpInterceptor;
`,
    },
    {
      name: 'Ignores locals that shadow the legacy names imported from another module',
      code: `
import { HttpClient } from '@angular/common/http';
function setup(HttpClientModule: unknown, HTTP_INTERCEPTORS: unknown) {
  return [HttpClientModule, HTTP_INTERCEPTORS, HttpClient];
}
const { HttpClientModule } = { HttpClientModule: 1 };
`,
    },
  ],
  invalid: [
    ...LEGACY_APIS.map((name) => ({
      name: `Reports named import of ${name} from @angular/common/http`,
      code: `import { ${name} } from '@angular/common/http';`,
      errors: [{ messageId: 'noLegacyHttp' as const, data: { name }, line: 1, column: 10 }],
    })),
    ...LEGACY_APIS.map((name) => ({
      name: `Reports named re-export of ${name} from @angular/common/http`,
      code: `export { ${name} } from '@angular/common/http';`,
      errors: [{ messageId: 'noLegacyHttp' as const, data: { name }, line: 1, column: 10 }],
    })),
    {
      name: 'Reports only legacy specifiers when mixed with modern imports',
      code: `import { HttpClient, HttpClientModule, provideHttpClient, HTTP_INTERCEPTORS, withInterceptorsFromDi } from '@angular/common/http';`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' } },
        { messageId: 'noLegacyHttp', data: { name: 'HTTP_INTERCEPTORS' } },
        { messageId: 'noLegacyHttp', data: { name: 'withInterceptorsFromDi' } },
      ],
    },
    {
      name: 'Reports aliased legacy imports',
      code: `import { HttpClientModule as LegacyModule, HttpClientXsrfModule as LegacyXsrf, withInterceptorsFromDi as di } from '@angular/common/http';`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' } },
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientXsrfModule' } },
        { messageId: 'noLegacyHttp', data: { name: 'withInterceptorsFromDi' } },
      ],
    },
    {
      name: 'Reports string literal import specifier',
      code: `import { 'HttpClientJsonpModule' as JsonpMod } from '@angular/common/http';`,
      errors: [{ messageId: 'noLegacyHttp', data: { name: 'HttpClientJsonpModule' } }],
    },
    {
      name: 'Reports type-only import declarations and inline type specifiers',
      code: `
import type { HttpInterceptor, HttpClient } from '@angular/common/http';
import { provideHttpClient, type HttpInterceptor as LegacyInterceptor } from '@angular/common/http';
`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpInterceptor' }, line: 2 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpInterceptor' }, line: 3 },
      ],
    },
    {
      name: 'Reports aliased, type-only, and inline type re-exports',
      code: `
export { HttpClient, HttpClientModule as LegacyHttp } from '@angular/common/http';
export type { HttpInterceptor } from '@angular/common/http';
export { type HttpInterceptor as LegacyInterceptor, HTTP_INTERCEPTORS } from '@angular/common/http';
`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' }, line: 2 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpInterceptor' }, line: 3 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpInterceptor' }, line: 4 },
        { messageId: 'noLegacyHttp', data: { name: 'HTTP_INTERCEPTORS' }, line: 4 },
      ],
    },
    {
      name: 'Reports namespace-member uses in expressions and implements clauses',
      code: `
import * as http from '@angular/common/http';
const modules = [http.HttpClientModule, http.HttpClientJsonpModule, http.HttpClientXsrfModule.disable()];
const providers = [
  http.provideHttpClient(http.withInterceptorsFromDi()),
  { provide: http.HTTP_INTERCEPTORS, useValue: null },
];
class AuthInterceptor implements http.HttpInterceptor {}
`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' }, line: 3 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientJsonpModule' }, line: 3 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientXsrfModule' }, line: 3 },
        { messageId: 'noLegacyHttp', data: { name: 'withInterceptorsFromDi' }, line: 5 },
        { messageId: 'noLegacyHttp', data: { name: 'HTTP_INTERCEPTORS' }, line: 6 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpInterceptor' }, line: 8 },
      ],
    },
    {
      name: 'Reports namespace-member uses in type positions and typeof queries',
      code: `
import * as http from '@angular/common/http';
import type * as httpTypes from '@angular/common/http';
const interceptor: http.HttpInterceptor | null = null;
type Mod = typeof http.HttpClientModule;
class AuthInterceptor implements httpTypes.HttpInterceptor {}
type LegacyType = httpTypes.HttpInterceptor;
`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpInterceptor' }, line: 4 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' }, line: 5 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpInterceptor' }, line: 6 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpInterceptor' }, line: 7 },
      ],
    },
    {
      name: 'Reports computed string literal namespace member access',
      code: `
import * as http from '@angular/common/http';
const mod = http['HttpClientModule'];
`,
      errors: [{ messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' }, line: 3 }],
    },
    {
      name: 'Reports namespace destructuring by export name, including defaults and assignment',
      code: `
import * as http from '@angular/common/http';
const { HttpClientModule, withJsonpSupport: jsonp, HttpClient } = http;
const { HttpClientXsrfModule: { disable } = {} } = http;
const { ns: { ['HttpClientJsonpModule']: JsonpModule = fallback } = http } = options;
({ HTTP_INTERCEPTORS: token } = http);
`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' }, line: 3 },
        { messageId: 'noLegacyHttp', data: { name: 'withJsonpSupport' }, line: 3 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientXsrfModule' }, line: 4 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientJsonpModule' }, line: 5 },
        { messageId: 'noLegacyHttp', data: { name: 'HTTP_INTERCEPTORS' }, line: 6 },
      ],
    },
    {
      name: 'Reports member accesses and destructuring on awaited dynamic imports',
      code: `
(await import('@angular/common/http')).HttpClientModule;
const { withJsonpSupport: jsonp = fallback } = await import('@angular/common/http');
const http = await import('@angular/common/http');
http['HTTP_INTERCEPTORS'];
`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' }, line: 2 },
        { messageId: 'noLegacyHttp', data: { name: 'withJsonpSupport' }, line: 3 },
        { messageId: 'noLegacyHttp', data: { name: 'HTTP_INTERCEPTORS' }, line: 5 },
      ],
    },
    {
      name: 'Reports member accesses and destructuring on let and var bindings of awaited dynamic imports',
      code: `
let http = await import('@angular/common/http');
http.HttpClientModule;
const { JsonpInterceptor } = http;
var legacy = await import('@angular/common/http');
legacy['JsonpClientBackend'];
let later;
later = await import('@angular/common/http');
later = await import('@angular/common/http');
type Backend = typeof later.JsonpClientBackend;
later.withInterceptorsFromDi;
`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' }, line: 3 },
        { messageId: 'noLegacyHttp', data: { name: 'JsonpInterceptor' }, line: 4 },
        { messageId: 'noLegacyHttp', data: { name: 'JsonpClientBackend' }, line: 6 },
        { messageId: 'noLegacyHttp', data: { name: 'JsonpClientBackend' }, line: 10 },
        { messageId: 'noLegacyHttp', data: { name: 'withInterceptorsFromDi' }, line: 11 },
      ],
    },
    {
      name: 'Reports member accesses and destructuring in direct dynamic import callbacks',
      code: `
import('@angular/common/http').then(http => http.HttpClientModule);
import('@angular/common/http')['then'](function ({ HttpClientJsonpModule: JsonpModule }) {});
import('@angular/common/http').then(http => {
  const { withInterceptorsFromDi: di } = http;
});
`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' }, line: 2 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientJsonpModule' }, line: 3 },
        { messageId: 'noLegacyHttp', data: { name: 'withInterceptorsFromDi' }, line: 5 },
      ],
    },
    {
      name: 'Reports string literal and aliased re-exports at the specifier',
      code: `export { 'HTTP_INTERCEPTORS' as TOKENS, withJsonpSupport as jsonp } from '@angular/common/http';`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HTTP_INTERCEPTORS' }, line: 1, column: 10, endColumn: 39 },
        { messageId: 'noLegacyHttp', data: { name: 'withJsonpSupport' }, line: 1, column: 41, endColumn: 66 },
      ],
    },
    {
      name: 'Reports members of an import-equals require binding in values and types',
      code: `
import http = require('@angular/common/http');
const modules = [http.HttpClientModule, http['JsonpClientBackend']];
class AuthInterceptor implements http.HttpInterceptor {}
type Mod = typeof http.HttpClientJsonpModule;
`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' }, line: 3, column: 23, endColumn: 39 },
        { messageId: 'noLegacyHttp', data: { name: 'JsonpClientBackend' }, line: 3, column: 46, endColumn: 66 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpInterceptor' }, line: 4, column: 39, endColumn: 54 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientJsonpModule' }, line: 5, column: 24, endColumn: 45 },
      ],
    },
    {
      name: 'Reports a namespace member and a destructured property at the name of the export',
      code: `
import * as http from '@angular/common/http';
const mod = http.HttpClientModule;
const { HTTP_INTERCEPTORS: token } = http;
`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' }, line: 3, column: 18, endColumn: 34 },
        { messageId: 'noLegacyHttp', data: { name: 'HTTP_INTERCEPTORS' }, line: 4, column: 9, endColumn: 26 },
      ],
    },
    {
      name: 'Reports import() type queries at the name of the export',
      code: `type LegacyInterceptor = import('@angular/common/http').HttpInterceptor;`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpInterceptor' }, line: 1, column: 57, endColumn: 72 },
      ],
    },
    {
      name: 'Reports import() type queries referencing legacy HTTP APIs',
      code: `
type LegacyInterceptor = import('@angular/common/http').HttpInterceptor;
type LegacyMod = typeof import('@angular/common/http').HttpClientModule;
type XsrfDisable = typeof import('@angular/common/http').HttpClientXsrfModule.disable;
`,
      errors: [
        { messageId: 'noLegacyHttp', data: { name: 'HttpInterceptor' }, line: 2 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientModule' }, line: 3 },
        { messageId: 'noLegacyHttp', data: { name: 'HttpClientXsrfModule' }, line: 4 },
      ],
    },
  ],
});

describe('option schema', () => {
  it('rejects any option because the rule takes none', () => {
    expect(() =>
      new Linter().verify('', [
        {
          plugins: { x: { rules: { rule: noLegacyHttp as never } } },
          rules: { 'x/rule': ['error', {}] as never },
        },
      ]),
    ).toThrow(/Key "x\/rule"/);
  });
});
