import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';
import { noDeclarableHttpClient } from './no-declarable-http-client';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester();

const messageId = 'noDeclarableHttpClient';
const imports = `import { Component, Directive, Inject, Injectable, Service, inject } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';`;

tester.run('no-declarable-http-client', noDeclarableHttpClient, {
  valid: [
    {
      name: 'allows every form in an @Injectable class',
      code: `${imports}
@Injectable({ providedIn: 'root' })
class Api {
  readonly http = inject(HttpClient);
  constructor(client: HttpClient, @Inject(HttpClient) other: unknown) {}
}`,
    },
    {
      name: 'allows every form in a @Service class',
      code: `${imports}
@Service()
class Api {
  readonly http = inject(HttpClient);
  constructor(client: HttpClient, @Inject(HttpClient) other: unknown) {}
}`,
    },
    {
      name: 'allows httpResource and other services in a component',
      code: `${imports}
@Component({ template: '' })
class Profile {
  readonly user = httpResource(() => '/api/user');
  readonly api = inject(Api);
  constructor(api: Api, @Inject(Api) other: Api) {}
}`,
    },
    {
      name: 'allows every form in an undecorated class and a class with another decorator',
      code: `${imports}
import { Pipe } from '@angular/core';
class Plain {
  readonly http = inject(HttpClient);
  constructor(client: HttpClient) {}
}
@Pipe({ name: 'fetch' })
class FetchPipe {
  readonly http = inject(HttpClient);
  constructor(client: HttpClient) {}
}`,
    },
    {
      name: 'allows a nested @Injectable class in a component',
      code: `${imports}
@Component({ template: '' })
class Profile {
  readonly api = new (
    @Injectable()
    class {
      readonly http = inject(HttpClient);
      constructor(client: HttpClient) {}
    }
  )();
}`,
    },
    {
      name: 'allows a constructor parameter of an undecorated class nested in a component',
      code: `${imports}
@Component({ template: '' })
class Profile {
  readonly helper = class {
    constructor(client: HttpClient) {}
  };
}`,
    },
    {
      name: 'allows HttpClient from another module',
      code: `import { Component, Inject, inject } from '@angular/core';
import { HttpClient } from './http';
import * as http from './http';
@Component({ template: '' })
class Profile {
  readonly http = inject(HttpClient);
  readonly other = inject(http.HttpClient);
  constructor(client: HttpClient, other: http.HttpClient, @Inject(HttpClient) third: unknown) {}
}`,
    },
    {
      name: 'allows inject, Inject, Component and Directive from another module',
      code: `import { Component, Directive, Inject, inject } from './angular';
import { HttpClient } from '@angular/common/http';
@Component({ template: '' })
class Profile {
  readonly http = inject(HttpClient);
  constructor(client: HttpClient) {}
}
@Directive({ selector: '[x]' })
class Behavior {
  constructor(client: HttpClient) {}
}
class Plain {
  readonly http = inject(HttpClient);
}`,
    },
    {
      name: 'allows inject and Inject from another module in a component',
      code: `import { Component } from '@angular/core';
import { Inject, inject } from './angular';
import { HttpClient } from '@angular/common/http';
@Component({ template: '' })
class Profile {
  readonly http = inject(HttpClient);
  constructor(@Inject(HttpClient) client: unknown) {}
}`,
    },
    {
      name: 'allows local declarations with the Angular names',
      code: `const Component = (options: object) => (target: Function) => {};
const inject = (token: unknown) => token;
class HttpClient {}
@Component({ template: '' })
class Profile {
  readonly http = inject(HttpClient);
  constructor(client: HttpClient) {}
}`,
    },
    {
      name: 'allows local declarations that shadow the imports',
      code: `${imports}
@Component({ template: '' })
class Profile {
  readonly load = (inject: (token: unknown) => unknown) => inject(HttpClient);
  readonly create = (HttpClient: unknown) => inject(HttpClient);
}
function shadowType() {
  type HttpClient = string;
  @Component({ template: '' })
  class Inner {
    constructor(client: HttpClient) {}
  }
}
function shadowInject() {
  const Inject = (token: unknown) => (target: object, key: unknown, index: number) => {};
  @Component({ template: '' })
  class Inner {
    constructor(@Inject(HttpClient) client: unknown) {}
  }
}
function shadowDecorator() {
  const Component = (options: object) => (target: Function) => {};
  @Component({ template: '' })
  class Inner {
    readonly http = inject(HttpClient);
    constructor(client: HttpClient) {}
  }
}`,
    },
  ],
  invalid: [
    {
      name: 'reports inject(HttpClient) in a component and a directive',
      code: `${imports}
@Component({ template: '' })
class Profile {
  readonly http = inject(HttpClient);
}
@Directive({ selector: '[x]' })
class Behavior {
  readonly http = inject(HttpClient, { optional: true });
}`,
      errors: [
        { messageId, line: 5 },
        { messageId, line: 9 },
      ],
    },
    {
      name: 'reports aliased imports',
      code: `import { Component as View, inject as resolve } from '@angular/core';
import { HttpClient as Client } from '@angular/common/http';
@View({ template: '' })
class Profile {
  readonly http = resolve(Client);
  constructor(client: Client) {}
}`,
      errors: [
        { messageId, line: 5 },
        { messageId, line: 6 },
      ],
    },
    {
      name: 'reports namespace imports',
      code: `import * as core from '@angular/core';
import * as http from '@angular/common/http';
@core.Directive({ selector: '[x]' })
class Behavior {
  readonly http = core.inject(http.HttpClient);
  constructor(client: http.HttpClient, @core.Inject(http.HttpClient) other: unknown) {}
}`,
      errors: [
        { messageId, line: 5 },
        { messageId, line: 6, column: 15 },
        { messageId, line: 6, column: 70 },
      ],
    },
    {
      name: 'reports constructor parameters typed with HttpClient',
      code: `${imports}
import type { HttpClient as Client } from '@angular/common/http';
@Component({ template: '' })
class Profile {
  constructor(
    client: HttpClient,
    private readonly other: Client,
    readonly maybe: HttpClient | null,
    frozen: Readonly<HttpClient>,
  ) {}
}`,
      errors: [
        { messageId, line: 7 },
        { messageId, line: 8 },
        { messageId, line: 9 },
        { messageId, line: 10 },
      ],
    },
    {
      name: 'reports @Inject(HttpClient) on constructor parameters',
      code: `${imports}
@Directive({ selector: '[x]' })
class Behavior {
  constructor(@Inject(HttpClient) client: unknown, @Inject(HttpClient) private readonly other: unknown) {}
}`,
      errors: [
        { messageId, line: 5, column: 35 },
        { messageId, line: 5, column: 52 },
      ],
    },
    {
      name: 'reports inject(HttpClient) in an undecorated class and a function nested in a component',
      code: `${imports}
@Component({ template: '' })
class Profile {
  readonly helper = new (class {
    readonly http = inject(HttpClient);
  })();
  readonly load = () => inject(HttpClient);
}`,
      errors: [
        { messageId, line: 6 },
        { messageId, line: 8 },
      ],
    },
    {
      name: 'reports a component declared as a class expression',
      code: `${imports}
export const Profile = @Component({ template: '' }) class {
  readonly http = inject(HttpClient);
};`,
      errors: [{ messageId, line: 4 }],
    },
  ],
});
