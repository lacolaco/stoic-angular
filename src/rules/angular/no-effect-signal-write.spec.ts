import tsParser from '@typescript-eslint/parser';
import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';
import { typedLanguageOptions } from '../../../test/support/typed-linting';
import { noEffectSignalWrite } from './no-effect-signal-write';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const filename = 'test/smoke/fixtures/no-effect-signal-write/rule-test.ts';
const tester = new RuleTester({
  defaultFilenames: { ts: filename, tsx: 'rule-test.tsx' },
  languageOptions: {
    parser: tsParser,
    parserOptions: {
      ...typedLanguageOptions.parserOptions,
      projectService: { allowDefaultProject: [filename] },
    },
  },
});

const error = { messageId: 'noEffectSignalWrite' } as const;

tester.run('no-effect-signal-write', noEffectSignalWrite, {
  valid: [
    {
      name: 'does not report set() and update() on receivers whose traced values are not writable signals',
      code: `
import { effect } from '@angular/core';
type Settable = { set(v: number): void; update(fn: (v: number) => number): void };
class Store { set(v: number) {} update(fn: (v: number) => number) {} }
const map = new Map<string, number>();
const form = new FormData();
const store: Settable = new Store();
const loose: any = map;
const holder = { target: store as Settable };
const list: Settable[] = [store];
function provide(): Settable { return store; }
function writeIt(x: Settable) { x.set(1); }
declare const external: Settable;
effect(() => { map.set('a', 1); });
effect(() => { form.set('a', 'b'); });
effect(() => { store.set(1); });
effect(() => { loose.set('a', 1); });
effect(() => { holder.target.set(1); });
effect(() => { list[0].set(1); });
effect(() => { provide().update((v) => v); });
effect(() => { writeIt(store); });
effect(() => { const { set } = store; set(1); });
effect(() => { external.update((v) => v + 1); });`,
    },
    {
      name: 'does not run a parameter default where the call passes a defined argument',
      code: `
import { effect, signal } from '@angular/core';
const s = signal(0);
function withDefault(x: unknown = s.set(1)) {}
function withCallback(callback: () => void = () => s.set(2)) { callback(); }
function later(callback: () => void = () => s.set(3)) { return () => callback(); }
const pair: [number, number] = [1, 2];
effect(() => { withDefault(1); });
effect(() => { withDefault(...[1]); });
effect(() => { withDefault(...pair); });
effect(() => { withDefault.call(null, 1); });
effect(() => { withDefault.apply(null, [1]); });
effect(() => { Reflect.apply(withDefault, null, [1]); });
effect(() => { withDefault.bind(null, 1)(); });
effect(() => { withCallback(() => {}); });
effect(() => { later(() => {})(); });`,
    },
    {
      name: 'runs only what library functions passed as values and bound built-ins receive',
      code: `
import { effect, signal, untracked } from '@angular/core';
const s = signal(0);
function writer() { s.set(1); }
const text = { toString() { s.set(1); return ''; } };
const getters = { get value() { s.set(1); return 1; } };
const plain = { value: 1 };
effect(() => { [() => {}].forEach(queueMicrotask); });
effect(() => { setTimeout(queueMicrotask, 0, () => {}); });
effect(() => { [writer].forEach(queueMicrotask.bind(null, () => {})); });
effect(() => { Promise.resolve(1).then(untracked); });
effect(() => { [writer].forEach([1].push.bind([1])); });
effect(() => { String.bind(null, 1)(text); });
effect(() => { Object.assign.bind(null, getters)(plain); });
effect(() => { [plain].forEach(Object.values); });
effect(() => { [1].forEach(String); });
effect(() => { new Promise(queueMicrotask); });
effect(() => { const bindIt = Function.prototype.bind.bind(writer); bindIt(null); });
effect(() => { [[writer]].forEach(Array.prototype.forEach.call.bind(Array.prototype.forEach)); });
effect(() => { const forEach = Function.prototype.call.bind(Array.prototype.forEach); forEach([writer], () => {}); });`,
    },
    {
      name: 'does not run callbacks that call and apply do not pass',
      code: `
import { effect, signal } from '@angular/core';
const s = signal(0);
function writer() { s.set(1); }
const arr = [1];
function run(callback: () => void) { callback(); }
effect(() => { arr.forEach.call(arr, () => {}, writer); });
effect(() => { run.call(writer, () => {}); });
effect(() => { run.apply(writer, [() => {}]); });
effect(() => { Reflect.apply(run, writer, [() => {}]); });
effect(() => { run.bind(writer, () => {})(); });`,
    },
    {
      name: 'allows signal writes outside effects and allows reads inside effects',
      code: `
import { computed, effect, linkedSignal, signal } from '@angular/core';
const count = signal(0);
count.set(1);
const doubled = computed(() => count() * 2);
const selected = linkedSignal(() => count());
effect(() => console.log(doubled(), selected()));`,
    },
    {
      name: 'allows set and update on non-signals and ignores unrelated object members',
      code: `
import { afterRenderEffect, effect, signal } from '@angular/core';
const map = new Map<string, number>();
const form = new FormData();
const record = { update(value: number) {} };
const count = signal(0);
effect(() => { map.set('count', 1); form.set('count', '1'); record.update(1); });
const phases = { read() { return count(); }, unrelated() { count.set(3); } };
afterRenderEffect(phases);`,
    },
    {
      name: 'allows writes in non-Angular effects and other Angular render callbacks',
      code: `
import { afterNextRender, effect as angularEffect, signal } from '@angular/core';
const count = signal(0);
const effect: typeof angularEffect = () => { throw new Error(); };
effect(() => count.set(1));
afterNextRender({ write: () => count.set(2) });
function local(angularEffect: (fn: () => void) => void) {
  angularEffect(() => count.update((value) => value + 1));
}`,
    },
    {
      name: 'skips call targets with no implementation body',
      code: `
import { effect } from '@angular/core';
import { writeSignal } from './bodyless';
interface Writer { write(): void; }
abstract class AbstractWriter { abstract write(): void; }
function register(writer: Writer, abstractWriter: AbstractWriter, write: () => void) {
  effect(() => {
    writeSignal();
    writer.write();
    abstractWriter.write();
    write();
  });
}`,
    },
    {
      name: 'allows recursive calls and factories that do not execute a signal write',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function first() { second(); }
function second() { first(); }
function createCallback() { return () => count.set(1); }
effect(() => { first(); createCallback(); });`,
    },
    {
      name: 'allows constructing classes whose constructors and field initializers do not write',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
class Plain {
  readonly value = signal(0);
  static readonly reset = count.set(0);
  constructor() { this.value(); }
}
class Derived extends Plain {}
class Implicit { readonly doubled = count() * 2; }
effect(() => { new Plain(); new Derived(); new Implicit(); new Map<string, number>(); });`,
    },
    {
      name: 'allows functions that are defined but not run by a traced call or construction',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function create() { return { go: () => count.set(1), list: [() => count.set(2)] }; }
class Svc { reset = () => count.set(0); }
function defineNested() { class Inner { value = count.set(3); } return Inner; }
class Accessors {
  get value() { return 1; }
  set value(next: number) { console.log(next); }
}
const write = () => count.set(4);
effect(() => {
  create();
  new Svc();
  defineNested();
  const accessors = new Accessors();
  accessors.value = accessors.value + 1;
  write.bind(null);
});`,
    },
    {
      name: 'follows traced values instead of typeof annotations on parameters, fields, and setters',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer3() { count.set(1); }
function clean3() {}
function runCb(cb: typeof writer3) { cb(); }
const runArrow = (cb: typeof writer3) => cb();
function wrap(cb: typeof writer3) { return () => cb(); }
class Holder {
  handler: typeof writer3 = clean3;
  run(cb: typeof writer3) { cb(); }
}
class Settable { set cb(value: typeof writer3) { value(); } }
const holder = new Holder();
const settable = new Settable();
effect(() => {
  runCb(clean3);
  runArrow(clean3);
  holder.handler();
  holder.run(clean3);
  settable.cb = clean3;
});
effect(wrap(clean3));`,
    },
    {
      name: 'allows calls to a base method through super and to overrides that do not write',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
class Quiet { log() {} }
class Loud extends Quiet {
  override log() { count.set(1); }
  helper() { super.log(); }
}
class AlsoQuiet extends Quiet { override log() { console.log(count()); } }
function register(quiet: AlsoQuiet) {
  effect(() => { new Loud().helper(); quiet.log(); });
}`,
    },
    {
      name: 'traces parameters of inline callbacks to the arguments that the callee passes',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer4() { count.set(1); }
function clean4() {}
function invoke(cb: (f: typeof writer4) => void) { cb(clean4); }
function relay(cb: (f: typeof writer4) => void) { invoke(cb); }
const named = (f: typeof writer4) => f();
effect(() => {
  invoke((f) => f());
  relay(function (f) { f(); });
  invoke(named);
});`,
    },
    {
      name: 'binds parameters per call site so that a pure argument does not take the values of other calls',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
function pure() {}
function wrap(f: () => void) { return () => f(); }
export const x = wrap(writer);
class ParamProp { constructor(private readonly cb: () => void) {} run() { this.cb(); } }
export const loud = new ParamProp(writer);
effect(() => {
  wrap(pure)();
  new ParamProp(pure).run();
});`,
    },
    {
      name: 'allows implicit protocol calls whose members do not write',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
class Bag { *[Symbol.iterator]() { yield count(); } }
class Text { toString() { return String(count()); } }
class Thenable { then(resolve: (value: number) => void) { resolve(count()); } }
class Checker { static [Symbol.hasInstance](_value: unknown) { return count() > 0; } }
class Loud { toString() { count.set(1); return ''; } }
export const loud = \`\${new Loud()}\`;
effect(async () => {
  for (const _item of new Bag()) {}
  [...new Bag()];
  \`\${new Text()}\`;
  new Text() + '';
  await new Thenable();
  ({}) instanceof Checker;
});`,
    },
    {
      name: 'follows container initializers that hold only functions without writes',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
function pure() {}
const record: Record<'w', () => void> = { w: pure };
const table: Record<string, () => void> = { w: pure, x: writer };
const fns: Array<() => void> = [pure, writer];
effect(() => {
  record.w();
  table['w']();
  fns[0]();
});`,
    },
    {
      name: 'resolves injected tokens to providers that do not write',
      code: `
import { effect, inject, InjectionToken, signal } from '@angular/core';
const count = signal(0);
interface Plain { log(): void; }
const QUIET = new InjectionToken<Plain>('quiet');
const LOUD = new InjectionToken<Plain>('loud');
class QuietImpl { log() { console.log(count()); } }
class LoudImpl { log() { count.set(1); } }
export const providers = [{ provide: QUIET, useClass: QuietImpl }, { provide: LOUD, useClass: LoudImpl }];
effect(() => inject(QUIET).log());`,
    },
    {
      name: 'does not run functions that built-in methods store or compare',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function helper() { count.set(1); }
const list: Array<() => void> = [];
const map = new Map<string, () => void>();
const set = new Set<() => void>();
const weak = new WeakMap<object, () => void>();
const stored: Array<() => void> = [];
function storeIt(f: () => void) { stored.push(f); }
effect(() => {
  list.push(helper);
  list.unshift(helper);
  list.splice(0, 0, helper);
  list.fill(helper);
  list.includes(helper);
  list.indexOf(helper);
  list.concat(helper);
  map.set('a', helper);
  set.add(helper);
  set.has(helper);
  weak.set({}, helper);
  Promise.resolve(helper);
  Array.of(helper);
  Object.assign({}, helper);
  storeIt(helper);
  [1].forEach(() => {}, helper);
});`,
    },
    {
      name: 'runs callbacks over the traced values of containers and ignores the declared type when values are traced',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
function pure() {}
const pures: Array<typeof writer> = [];
pures.push(pure);
const pureMap = new Map<string, typeof writer>();
pureMap.set('p', pure);
const pureSet = new Set<typeof writer>([pure]);
effect(() => {
  pures.forEach((f) => f());
  pures.reduce((acc, f) => { f(); return acc; }, pure);
  pureMap.forEach((f) => f());
  pureSet.forEach((f) => f());
  new Map([['p', pure]]).forEach((f) => f());
  Promise.resolve(pure).then((f) => f());
  Array.from(pures, (f) => f());
  setTimeout((f: () => void) => f(), 0, pure);
  [writer].forEach(() => {});
});`,
    },
    {
      name: 'uses only the providers in the program for a provided token',
      code: `
import { effect, Inject, inject, Injectable, InjectionToken, signal } from '@angular/core';
const count = signal(0);
interface Logger { log(): void; }
const LOGGER = new InjectionToken<Logger>('logger');
class Writer implements Logger { log() { count.set(1); } }
export const writer: Logger = new Writer();
export const providers = [{ provide: LOGGER, useValue: { log: () => {} } }];
@Injectable({ providedIn: 'root' })
export class Service { run() {} }
class WritingService extends Service { override run() { count.set(2); } }
export const service: Service = new WritingService();
@Injectable()
export class Consumer {
  constructor(@Inject(LOGGER) logger: Logger) {
    effect(() => {
      inject(LOGGER).log();
      inject(Service).run();
      logger.log();
    });
  }
}`,
    },
    {
      name: 'returns only the traced values of containers from built-in retrieval and transformation methods',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
function pure() {}
type Fn = typeof writer;
const map = new Map<string, Fn>([['a', pure]]);
const m = new Map<string, Fn>();
m.set('a', pure);
const arr: Fn[] = [pure];
const set = new Set<Fn>([pure]);
const key = {};
const weak = new WeakMap<object, Fn>([[key, pure]]);
const obj: Record<string, Fn> = { a: pure };
const pairs: [string, Fn][] = [['a', pure]];
class Host {
  handlers = new Map<string, Fn>();
  constructor() {
    this.handlers.set('a', pure);
  }
}
effect(() => {
  map.get('a')!();
  m.get('a')?.();
  weak.get(key)!();
  arr.at(0)!();
  arr.find(() => true)!();
  arr.pop()!();
  arr.shift()!();
  arr.slice()[0]!();
  arr.filter(Boolean)[0]!();
  arr.map((f) => f)[0]!();
  arr.concat([])[0]!();
  [arr].flat()[0]!();
  [...arr][0]!();
  Array.from(arr)[0]!();
  for (const f of set.values()) f();
  for (const f of map.values()) f();
  for (const [, f] of map.entries()) f();
  for (const k of new Map<Fn, number>([[pure, 1]]).keys()) k();
  for (const [, f] of m) f();
  Object.values(obj)[0]!();
  Object.entries(obj)[0]![1]();
  Object.fromEntries(pairs).a!();
  Promise.resolve(pure).then((f) => f());
  void (async () => (await Promise.resolve(pure))())();
  arr.reduce((a) => a)();
  arr.flatMap((f) => [f])[0]!();
  Promise.all(arr).then(([f]) => f!());
  Promise.resolve(pure).then((f) => f).then((f) => f());
  new Host().handlers.get('a')!();
});`,
    },
    {
      name: 'does not run the prototype getters of class instances that object spread, object rest and property copies read',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
class Accessors {
  field = 1;
  get value() { count.set(1); return 1; }
}
const plain = { value: 1 };
effect(() => {
  ({ ...new Accessors() });
  const { ...rest } = new Accessors();
  Object.values(new Accessors());
  Object.entries(new Accessors());
  Object.assign({}, new Accessors());
  JSON.stringify(new Accessors());
  ({ ...{ ...plain } });
});`,
    },
    {
      name: 'gives the traced values of iterators, generators and iterator helpers from next() and iteration',
      code: `
/// <reference lib="es2025.iterator" />
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
function pure() {}
function pure() {}
type T = typeof writer;
const arr: T[] = [pure];
const map = new Map<string, T>([['a', pure]]);
const set = new Set<T>([pure]);
function* gen(): Generator<T, T> { yield pure; return pure; }
function* outer(): Generator<T> { yield* arr; }
async function* agen(): AsyncGenerator<T> { yield pure; }
class Bag { *[Symbol.iterator](): Generator<T> { yield pure; } }
const hand = { [Symbol.iterator]() { return { next: () => ({ value: pure as T, done: false }) }; } };
effect(() => {
  arr.values().next().value!();
  arr.entries().next().value![1]();
  arr[Symbol.iterator]().next().value!();
  map.values().next().value!();
  map.entries().next().value![1]();
  map[Symbol.iterator]().next().value![1]();
  set.values().next().value!();
  set[Symbol.iterator]().next().value!();
  set.entries().next().value![0]();
  gen().next().value();
  for (const f of gen()) f();
  outer().next().value!();
  const it = gen(); it.next(); it.next().value();
  void agen().next().then((r) => r.value!());
  void (async () => { for await (const f of agen()) f(); })();
  for (const f of new Bag()) f();
  for (const f of hand) f();
  new Bag()[Symbol.iterator]().next().value!();
  arr.values().map((f) => f).next().value!();
  arr.values().filter(() => true).toArray()[0]!();
  arr.values().take(1).next().value!();
  Iterator.from(arr).next().value!();
  arr.values().find(() => true)!();
  arr.values().flatMap((f) => [f]).next().value!();
  arr.values().forEach((f) => f());
  arr.values().drop(0).next().value!();
  arr.values().reduce((a) => a)();
});`,
    },
    {
      name: 'passes only the traced values of spread arguments to built-in functions',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
function pure() {}
type Fn = typeof writer;
const arr: Fn[] = [pure];
const nested: Fn[][] = [arr];
const callbacks = [(f: Fn) => f];
const pairs: [string, Fn][] = [['a', pure]];
effect(() => {
  arr.concat(...nested)[0]!();
  Array.from(...nested)[0]!();
  Promise.resolve(...arr).then((f) => f());
  setTimeout((f: Fn) => f(), 0, ...arr);
  arr.map(...callbacks)[0]!();
  new Map(...[pairs]).get('a')!();
  Object.values(...arr.map(() => ({ a: arr[0]! })))[0]!();
});`,
    },
    {
      name: 'does not run a generator body where the generator is called, only where its object is iterated',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function* gen() { count.set(2); yield 1; }
class G { *m() { count.set(3); yield 1; } }
async function* agen() { count.set(4); yield 1; }
function callIt(f: () => unknown) { f(); }
effect(() => {
  gen();
  const it = gen();
  void it;
  new G().m();
  agen();
  [1].forEach(function* () { count.set(9); });
  callIt(gen);
  gen.call(undefined);
});
effect(function* () { count.set(1); });`,
    },
    {
      name: 'does not run a generator body for a generator object that nothing iterates',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function* gen() { count.set(2); yield 1; }
function* outerGen() { yield* gen(); }
effect(() => { outerGen(); });`,
    },
    {
      name: 'does not run a generator body for lazy iterator helpers or for generators that do not write',
      code: `
/// <reference lib="es2025.iterator" />
import { effect, signal } from '@angular/core';
const count = signal(0);
function* gen() { count.set(2); yield 1; }
function* clean() { yield 1; }
const made = gen();
const pure = clean();
effect(() => {
  made.map((v) => v);
  made.filter(Boolean);
  made.take(1).drop(0).flatMap((v) => [v]);
  Iterator.from(made);
});
effect(() => {
  for (const _ of pure) {}
  pure.next();
  [...pure.map((v) => v)];
  Iterator.from(pure).toArray();
});`,
    },
    {
      name: 'keeps the contexts of a recursion that builds new arguments apart from unrelated calls of it',
      code: `
import { effect, signal } from '@angular/core';
const c = signal(0);
function obj(o: { a: () => void }, d: number): void { if (d) obj({ a: () => o.a() }, d - 1); else o.a(); }
effect(() => obj({ a: () => {} }, 3));
function unrelated() { obj({ a: () => c.set(2) }, 3); }
function pick(o: { a: () => void }, d: number): { a: () => void } { return d ? pick({ a: () => o.a() }, d - 1) : o; }
effect(() => pick({ a: () => {} }, 3).a());
function unrelated2() { pick({ a: () => c.set(2) }, 3); }
const wrap = (f: () => void) => () => f();
function rec(a: () => void, b: () => void, d: number): void { if (d) rec(wrap(a), wrap(b), d - 1); else b(); }
const w3 = () => c.set(3);
effect(() => rec(w3, () => {}, 3));
function chain(g: () => void, d: number): void { if (d) chain(wrap(d > 1 ? g : g), d - 1); else g(); }
effect(() => chain(() => {}, 3));
function unrelated3() { chain(() => c.set(5), 2); }
function arrRec(o: (() => void)[], d: number): void { if (d) arrRec(Array.of(() => o[0]!()), d - 1); else o[0]!(); }
effect(() => arrRec([() => {}], 3));
function unrelated4() { arrRec([() => c.set(6)], 2); }
function ping(o: { a: () => void }, d: number): void { if (d) pong({ a: () => o.a() }, d - 1); else o.a(); }
function pong(o: { a: () => void }, d: number): void { ping({ a: () => o.a() }, d); }
effect(() => ping({ a: () => {} }, 3));
function unrelated5() { ping({ a: () => c.set(7) }, 3); }
export { unrelated, unrelated2, unrelated3, unrelated4, unrelated5 };`,
    },
  ],
  invalid: [
    {
      name: 'reports set() and update() on writable signals reached through receivers of other static types',
      code: `
import { effect, signal } from '@angular/core';
type Settable = { set(v: number): void; update(fn: (v: number) => number): void };
const s = signal(0);
const w: Settable = s;
const a: any = s;
const holder: { target: Settable } = { target: s };
const list: Settable[] = [s];
function provide(): Settable { return s; }
function writeIt(x: Settable) { x.set(1); }
function updateIt(x: unknown) { (x as Settable).update((v) => v + 1); }
effect(() => { w.set(1); });
effect(() => { a.set(1); });
effect(() => { holder.target.set(1); });
effect(() => { list[0].update((v) => v); });
effect(() => { provide().set(1); });
effect(() => { w['update']((v) => v); });
effect(() => { writeIt(s); });
effect(() => { updateIt(s); });
effect(() => { const { set } = w; set(1); });`,
      errors: [
        { messageId: 'noEffectSignalWrite', line: 12 },
        { messageId: 'noEffectSignalWrite', line: 13 },
        { messageId: 'noEffectSignalWrite', line: 14 },
        { messageId: 'noEffectSignalWrite', line: 15 },
        { messageId: 'noEffectSignalWrite', line: 16 },
        { messageId: 'noEffectSignalWrite', line: 17 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writeIt' }, line: 18 },
        { messageId: 'calledSignalWrite', data: { functionName: 'updateIt' }, line: 19 },
        { messageId: 'noEffectSignalWrite', line: 20 },
      ],
    },
    {
      name: 'reports writes on imported, injected, local and class field signals',
      code: `
import { effect, inject, signal } from '@angular/core';
import { Store } from './state';
class Counter {
  readonly own = signal(0);
  readonly store = inject(Store);
  constructor() {
    const local = signal(0);
    effect(() => {
      this.own.set(1);
      this.store.count.update((value) => value + 1);
      local.set(1);
    });
  }
}`,
      errors: [error, error, error],
    },
    {
      name: 'reports nested writes in namespace, re-exported, and aliased Angular effects once',
      code: `
import * as ng from '@angular/core';
import { watch as register } from './state';
const count = ng.signal(0);
const { effect: run } = ng;
run(function () {
  register(() => {
    const nested = () => count.update((value) => value + 1);
    nested();
  });
});
ng.afterRenderEffect(() => count.set(1));
ng.effect((_cleanup, _initial = count.set(2)) => {});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'nested' }, line: 9 },
        { ...error, line: 12 },
        { ...error, line: 13 },
      ],
    },
    {
      name: 'reports all four Angular render phases including method, shorthand and spread callbacks',
      code: `
import { afterRenderEffect, signal } from '@angular/core';
const count = signal(0);
function earlyRead() { count.set(1); }
const phases = { earlyRead, write: () => count.set(2) };
afterRenderEffect({
  ...phases,
  'mixedReadWrite': function () { count.update((value) => value + 1); },
  ['read']() { count.set(4); },
});`,
      errors: [error, error, error, error],
    },
    {
      name: 'reports ModelSignal, TransformedValueSignal, and constrained writable signal types',
      code: `
import { effect, model, signal, type WritableSignal } from '@angular/core';
import type { TransformedValueSignal } from '@angular/forms/signals';
function register<T extends WritableSignal<number>>(value: T, transformed: TransformedValueSignal<number>) {
  const count = model(0);
  const maybe: T | undefined = signal(false)() ? value : undefined;
  const key = 'set';
  effect(() => {
    count.update((value) => value + 1);
    transformed.set(2);
    maybe?.[key](3);
  });
}`,
      errors: [error, error, error],
    },
    {
      name: 'reports local functions and arrow-function properties at their call sites',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function write() { count.set(1); count.set(2); }
class Store {
  write = () => count.update((value) => value + 1);
}
const store = new Store();
effect(() => {
  write();
  store.write();
  write();
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'write' }, line: 10, column: 3 },
        { messageId: 'calledSignalWrite', data: { functionName: 'store.write' }, line: 11, column: 3 },
        { messageId: 'calledSignalWrite', data: { functionName: 'write' }, line: 12, column: 3 },
      ],
    },
    {
      name: 'traces imported functions and injected service methods across files',
      code: `
import { afterRenderEffect, effect, inject } from '@angular/core';
import { increment, Store } from './state';
const store = inject(Store);
effect(() => increment());
afterRenderEffect({ write: () => store.increment() });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'increment' }, line: 5 },
        { messageId: 'calledSignalWrite', data: { functionName: 'store.increment' }, line: 6 },
      ],
    },
    {
      name: 'traces transitive writes through mutually recursive functions from either entry point',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function first() { second(); count.set(1); }
function second() { third(); }
function third() { first(); }
effect(() => { first(); second(); });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'first' }, line: 7 },
        { messageId: 'calledSignalWrite', data: { functionName: 'second' }, line: 7 },
      ],
    },
    {
      name: 'checks returned functions and arrows as effect callbacks across factory calls',
      code: `
import { afterRenderEffect, effect, signal } from '@angular/core';
const count = signal(0);
function write() { count.update((value) => value + 1); }
function createCallback(flag: boolean) {
  function unrelated() { return () => count.set(0); }
  if (flag) return function () { count.set(1); };
  return () => write();
}
const factory = () => createCallback(false);
effect(factory());
afterRenderEffect(factory());`,
      errors: [
        { messageId: 'noEffectSignalWrite', line: 7 },
        { messageId: 'calledSignalWrite', data: { functionName: 'write' }, line: 8 },
      ],
    },
    {
      name: 'reports bound method callbacks and alternative render-phase objects',
      code: `
import { afterRenderEffect, effect, signal } from '@angular/core';
class Counter {
  readonly count = signal(0);
  constructor() { effect(this.increment.bind(this)); }
  increment() { this.count.update((value) => value + 1); }
}
const count = signal(0);
afterRenderEffect(count() ? { read: () => count.set(1) } : { write: () => count.set(2) });`,
      errors: [error, error, error],
    },
    {
      name: 'traces writes in nested callbacks inside called functions and service methods',
      code: `
import { effect, inject, signal, untracked } from '@angular/core';
const count = signal(0);
function helper() { untracked(() => count.set(1)); }
class Items {
  readonly count = signal(0);
  apply(items: number[]) { items.forEach((item) => this.count.set(item)); }
}
const items = inject(Items);
effect(() => helper());
effect(() => items.apply([1, 2]));`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'helper' }, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: 'items.apply' }, line: 11 },
      ],
    },
    {
      name: 'traces constructors, field initializers, and base class construction',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
class Maker { constructor() { count.set(1); } }
class Initialized { readonly initial = count.set(2); }
class Derived extends Initialized {}
class Explicit extends Derived { constructor() { super(); } }
effect(() => {
  new Maker();
  new Derived();
  new Explicit();
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'Maker' }, line: 9 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Derived' }, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Explicit' }, line: 11 },
      ],
    },
    {
      name: 'traces the implementation of overloaded functions and methods',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function over(value: number): void;
function over(value: string): void;
function over(value: number | string) { count.set(Number(value)); }
class Overloaded {
  run(value: number): void;
  run(value: string): void;
  run(value: number | string) { count.set(Number(value)); }
}
const overloaded = new Overloaded();
effect(() => { over(1); overloaded.run(1); });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'over' }, line: 13 },
        { messageId: 'calledSignalWrite', data: { functionName: 'overloaded.run' }, line: 13 },
      ],
    },
    {
      name: 'follows initializers and assigned values instead of type annotations',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
const typed: () => void = () => count.set(1);
class Holder { handler: () => void = () => count.set(2); }
const holder = new Holder();
let reassigned = () => {};
reassigned = () => count.set(3);
var legacy: (() => void) | undefined;
legacy = function () { count.set(4); };
const box: { run?: () => void } = {};
box.run = () => count.set(5);
effect(() => {
  typed();
  holder.handler();
  reassigned();
  legacy?.();
  box.run?.();
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'typed' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'holder.handler' }, line: 15 },
        { messageId: 'calledSignalWrite', data: { functionName: 'reassigned' }, line: 16 },
        { messageId: 'calledSignalWrite', data: { functionName: 'legacy' }, line: 17 },
        { messageId: 'calledSignalWrite', data: { functionName: 'box.run' }, line: 18 },
      ],
    },
    {
      name: 'traces call() and apply() on functions',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer(this: unknown, value: number) { count.set(value); }
function indirect() { writer.apply(null, [3]); }
effect(() => { writer.call(null, 1); writer.apply(null, [2]); indirect(); });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'writer.call' }, line: 6 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer.apply' }, line: 6 },
        { messageId: 'calledSignalWrite', data: { functionName: 'indirect' }, line: 6 },
      ],
    },
    {
      name: 'follows every candidate of a union callee',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
const flag = signal(false);
const read = () => count();
const write = () => count.set(1);
const maybe: (() => void) | undefined = flag() ? read : undefined;
const picked: () => void = flag() ? write : read;
effect(() => {
  (flag() ? read : write)();
  (maybe ?? write)();
  picked();
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'flag() ? read : write' }, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: 'maybe ?? write' }, line: 11 },
        { messageId: 'calledSignalWrite', data: { functionName: 'picked' }, line: 12 },
      ],
    },
    {
      name: 'traces tagged templates as calls',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function tag(strings: TemplateStringsArray) { count.set(strings.length); }
function helper() { tag\`b\`; }
effect(() => { tag\`a\`; helper(); });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'tag' }, line: 6 },
        { messageId: 'calledSignalWrite', data: { functionName: 'helper' }, line: 6 },
      ],
    },
    {
      name: 'reports detached set and update references as writes',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function detached() { const { set } = count; set(2); }
effect(() => {
  const { set } = count;
  set(1);
  const write = count.update;
  write((value) => value + 1);
  [1].forEach(count.set);
  detached();
});`,
      errors: [
        { ...error, line: 7 },
        { ...error, line: 9 },
        { ...error, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: 'detached' }, line: 11 },
      ],
    },
    {
      name: 'traces getter and setter bodies',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
class Accessors {
  get read() { count.set(1); return 1; }
  set write(value: number) { count.set(value); }
}
const accessors = new Accessors();
const literal = { get value() { count.set(2); return 2; } };
function viaGetter() { return accessors.read; }
effect(() => {
  accessors.read;
  accessors.write = 1;
  const { value } = literal;
  viaGetter();
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'accessors.read' }, line: 12 },
        { messageId: 'calledSignalWrite', data: { functionName: 'accessors.write' }, line: 13 },
        { messageId: 'calledSignalWrite', data: { functionName: 'value' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'viaGetter' }, line: 15 },
      ],
    },
    {
      name: 'traces functions passed by reference as arguments',
      code: `
import { effect, signal, untracked } from '@angular/core';
const count = signal(0);
function write() { count.set(1); }
function helper() { [1].forEach(write); }
effect(() => { untracked(write); helper(); });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'write' }, line: 6 },
        { messageId: 'calledSignalWrite', data: { functionName: 'helper' }, line: 6 },
      ],
    },
    {
      name: 'resolves method calls on base class and interface receivers to overriding and implementing members',
      code: `
import { effect, inject, signal } from '@angular/core';
const count = signal(0);
class Logger { log() {} }
class WritingLogger extends Logger { override log() { count.set(1); } }
export const providers = [{ provide: Logger, useClass: WritingLogger }];
interface Base2 { go(): void; }
class Impl2 implements Base2 { go() { count.set(2); } }
class Base3 { go() {} }
class Impl3 { go() { count.set(3); } }
abstract class Shape { abstract area(): void; }
class Square extends Shape { area() {} }
class Marked extends Square { override area() { count.set(4); } }
interface Runner { run(): void; }
class Structural { run() { count.set(5); } }
const runner: Runner = new Structural();
const literal: Runner = { run: () => count.set(6) };
class Component {
  logger = inject(Logger);
  constructor(shape: Shape) {
    const b: Base2 = new Impl2();
    const c: Base3 = new Impl3();
    effect(() => {
      this.logger.log();
      b.go();
      c.go();
      shape.area();
      runner.run();
      literal.run();
    });
  }
}`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'this.logger.log' }, line: 24 },
        { messageId: 'calledSignalWrite', data: { functionName: 'b.go' }, line: 25 },
        { messageId: 'calledSignalWrite', data: { functionName: 'c.go' }, line: 26 },
        { messageId: 'calledSignalWrite', data: { functionName: 'shape.area' }, line: 27 },
        { messageId: 'calledSignalWrite', data: { functionName: 'runner.run' }, line: 28 },
        { messageId: 'calledSignalWrite', data: { functionName: 'literal.run' }, line: 29 },
      ],
    },
    {
      name: 'traces callees through arrays, identity functions, callbacks and bodyless declarations',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer2() { count.set(1); }
const fns = [writer2];
function id<T>(value: T) { return value; }
function wrap(cb: () => void) { return () => cb(); }
function runCb(cb: () => void) { cb(); }
declare const injected: typeof writer2;
effect(() => {
  fns[0]();
  [writer2].forEach((f) => f());
  id(writer2)();
  runCb(fns[0]);
  injected();
});
effect(wrap(writer2));`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'cb' }, line: 7 },
        { messageId: 'calledSignalWrite', data: { functionName: 'fns[0]' }, line: 11 },
        { messageId: 'calledSignalWrite', data: { functionName: '[writer2].forEach' }, line: 12 },
        { messageId: 'calledSignalWrite', data: { functionName: 'id(writer2)' }, line: 13 },
        { messageId: 'calledSignalWrite', data: { functionName: 'runCb' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'injected' }, line: 15 },
      ],
    },
    {
      name: 'reports parameters of inline callbacks that the callee calls with a writing function',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer4() { count.set(1); }
const writers = { run: writer4 };
function invoke(cb: (f: () => void) => void) { cb(writers.run); }
function relay(cb: (f: () => void) => void) { invoke(cb); }
effect(() => {
  invoke((f) => f());
  relay(function (f) { f(); });
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'invoke' }, line: 9 },
        { messageId: 'calledSignalWrite', data: { functionName: 'relay' }, line: 10 },
      ],
    },
    {
      name: 'binds parameters per call site and reports the call whose arguments write',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
function pure() {}
function wrap(f: () => void) { return () => f(); }
export const x = wrap(writer);
effect(() => {
  wrap(pure)();
  wrap(writer)();
});`,
      errors: [{ messageId: 'calledSignalWrite', data: { functionName: 'wrap(writer)' }, line: 10 }],
    },
    {
      name: 'binds parameters per call site however many different arguments a function is called with',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
${Array.from({ length: 20 }, (_, i) => `function pure${i}() {}`).join('\n')}
function wrap(f: () => void) { return () => f(); }
effect(() => {
${Array.from({ length: 20 }, (_, i) => `  wrap(pure${i})();`).join('\n')}
  wrap(writer)();
});`,
      errors: [{ messageId: 'calledSignalWrite', data: { functionName: 'wrap(writer)' }, line: 47 }],
    },
    {
      name: 'reports members that the language calls implicitly',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
class Bag { *[Symbol.iterator]() { count.set(1); yield 1; } }
class Stepper {
  [Symbol.iterator]() { return { next: () => { count.set(2); return { done: true as const, value: 0 }; } }; }
}
class Text { toString() { count.set(3); return ''; } }
class Num { valueOf() { count.set(4); return 0; } }
class Prim { [Symbol.toPrimitive]() { count.set(5); return 0; } }
class Thenable { then(resolve: (value: number) => void) { count.set(6); resolve(1); } }
class Checker { static [Symbol.hasInstance](_value: unknown) { count.set(7); return false; } }
class Stream { async *[Symbol.asyncIterator]() { count.set(8); yield 1; } }
function* delegate() { yield* new Bag(); }
async function later() { return new Thenable(); }
effect(async () => {
  for (const _item of new Bag()) {}
  [...new Stepper()];
  const [_first] = new Bag();
  \`\${new Text()}\`;
  new Num() * 2;
  +new Prim();
  await new Thenable();
  ({}) instanceof Checker;
  for await (const _chunk of new Stream()) {}
  String(new Text());
  new Num() > 1;
  new Text() + '';
  delegate().next();
  later();
});`,
      errors: [
        { messageId: 'implicitSignalWrite', data: { memberName: '[Symbol.iterator]' }, line: 17 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'next' }, line: 18 },
        { messageId: 'implicitSignalWrite', data: { memberName: '[Symbol.iterator]' }, line: 19 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'toString' }, line: 20 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'valueOf' }, line: 21 },
        { messageId: 'implicitSignalWrite', data: { memberName: '[Symbol.toPrimitive]' }, line: 22 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'then' }, line: 23 },
        { messageId: 'implicitSignalWrite', data: { memberName: '[Symbol.hasInstance]' }, line: 24 },
        { messageId: 'implicitSignalWrite', data: { memberName: '[Symbol.asyncIterator]' }, line: 25 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'toString' }, line: 26 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'valueOf' }, line: 27 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'toString' }, line: 28 },
        { messageId: 'calledSignalWrite', data: { functionName: 'delegate().next' }, line: 29 },
        { messageId: 'calledSignalWrite', data: { functionName: 'later' }, line: 30 },
      ],
    },
    {
      name: 'reports iterator return, numeric conversions, disposal, serialization and keys',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
class Closing {
  [Symbol.iterator]() {
    return {
      next: () => ({ done: false as const, value: 1 }),
      return: () => { count.set(1); return { done: true as const, value: 0 }; },
    };
  }
}
class Num { valueOf() { count.set(2); return 0; } }
class Res { [Symbol.dispose]() { count.set(3); } }
class Json { toJSON() { count.set(4); return {}; } }
class Key { toString() { count.set(5); return 'k'; } }
class Listed { *[Symbol.iterator]() { count.set(6); yield 1; } }
const table: Record<string, number> = {};
effect(() => {
  for (const _item of new Closing()) { break; }
  -new Num();
  Number(new Num());
  using _res = new Res();
  JSON.stringify(new Json());
  table[new Key() as unknown as string];
  Array.from(new Listed());
});`,
      errors: [
        { messageId: 'implicitSignalWrite', data: { memberName: 'return' }, line: 19 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'valueOf' }, line: 20 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'valueOf' }, line: 21 },
        { messageId: 'implicitSignalWrite', data: { memberName: '[Symbol.dispose]' }, line: 22 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'toJSON' }, line: 23 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'toString' }, line: 24 },
        { messageId: 'implicitSignalWrite', data: { memberName: '[Symbol.iterator]' }, line: 25 },
      ],
    },
    {
      name: 'follows container initializers and elements before declared types',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
const record: Record<'w', () => void> = { w: writer };
const table: Record<string, () => void> = { w: writer };
const fns: Array<() => void> = [writer];
const pushed: Array<() => void> = [];
pushed.push(writer);
effect(() => {
  record.w();
  table.w();
  table['w']();
  fns[0]();
  pushed[0]();
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'record.w' }, line: 11 },
        { messageId: 'calledSignalWrite', data: { functionName: 'table.w' }, line: 12 },
        { messageId: 'calledSignalWrite', data: { functionName: "table['w']" }, line: 13 },
        { messageId: 'calledSignalWrite', data: { functionName: 'fns[0]' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'pushed[0]' }, line: 15 },
      ],
    },
    {
      name: 'resolves injected tokens to every provider in the program',
      code: `
import { Component, effect, inject, Injectable, InjectionToken, signal } from '@angular/core';
const count = signal(0);
interface Plain { log(): void; }
interface ValueLike { log(): void; }
interface FactoryLike { log(): void; }
interface ExistingLike { log(): void; }
interface BuiltInLike { log(): void; }
const TOKEN = new InjectionToken<Plain>('token');
const VALUE = new InjectionToken<ValueLike>('value');
const FACTORY = new InjectionToken<FactoryLike>('factory');
const EXISTING = new InjectionToken<ExistingLike>('existing');
const BUILT_IN = new InjectionToken<BuiltInLike>('built-in', { factory: () => ({ log: () => count.set(5) }) });
class Impl { log() { count.set(1); } }
class ByValue { log() { count.set(2); } }
abstract class Sink { abstract log(): void; }
class SinkImpl { log() { count.set(4); } }
export const providers = [
  { provide: TOKEN, useClass: Impl },
  { provide: VALUE, useValue: new ByValue() },
  { provide: EXISTING, useExisting: TOKEN },
];
@Component({ selector: 'app-root', template: '', providers: [{ provide: FACTORY, useFactory: () => ({ log: () => count.set(3) }) }] })
export class App {}
@Injectable({ providedIn: 'root', useClass: SinkImpl })
export class Configured {}
export const sinks = [{ provide: Sink, useClass: SinkImpl }];
@Injectable()
export class Consumer {
  constructor(sink: Sink) {
    effect(() => {
      inject(TOKEN).log();
      inject(VALUE).log();
      inject(FACTORY).log();
      inject(EXISTING).log();
      inject(BUILT_IN).log();
      sink.log();
    });
  }
}`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'inject(TOKEN).log' }, line: 32 },
        { messageId: 'calledSignalWrite', data: { functionName: 'inject(VALUE).log' }, line: 33 },
        { messageId: 'calledSignalWrite', data: { functionName: 'inject(FACTORY).log' }, line: 34 },
        { messageId: 'calledSignalWrite', data: { functionName: 'inject(EXISTING).log' }, line: 35 },
        { messageId: 'calledSignalWrite', data: { functionName: 'inject(BUILT_IN).log' }, line: 36 },
        { messageId: 'calledSignalWrite', data: { functionName: 'sink.log' }, line: 37 },
      ],
    },
    {
      name: 'reports each write path once at the outermost call in the effect callback',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
class ParamProp { constructor(private readonly cb: () => void) {} run() { this.cb(); } }
effect(() => {
  (() => count.set(1))();
  new ParamProp(writer).run();
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: '() => count.set(1)' }, line: 7 },
        { messageId: 'calledSignalWrite', data: { functionName: 'new ParamProp(writer).run' }, line: 8 },
      ],
    },
    {
      name: 'runs callbacks of built-in methods with the values that their containers store',
      code: `
import { effect, signal, untracked } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
const stored: Array<() => void> = [];
stored.push(writer);
const map = new Map<string, () => void>();
map.set('w', writer);
const set = new Set<() => void>();
set.add(writer);
const initial = new Map([['w', writer]]);
const keyed = new Map<() => void, number>();
keyed.set(writer, 1);
const spliced: Array<() => void> = [];
spliced.splice(0, 0, writer);
effect(() => {
  stored.forEach((f) => f());
  stored.map((f) => f());
  stored.find((f) => { f(); return true; });
  stored.reduce((acc, f) => { f(); return acc; }, 0);
  stored.reduce((acc) => { acc(); return acc; });
  map.forEach((f) => f());
  set.forEach((f) => f());
  initial.forEach((f) => f());
  keyed.forEach((_value, key) => key());
  Array.from(stored, (f) => f());
  Promise.resolve(writer).then((f) => f());
  Array.of(writer)[0]();
  setTimeout((f: () => void) => f(), 0, writer);
  queueMicrotask(() => writer());
  stored.sort((a) => { a(); return 0; });
  for (const [, f] of initial) f();
  spliced.forEach((f) => f());
  untracked(() => stored[0]());
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'stored.forEach' }, line: 17 },
        { messageId: 'calledSignalWrite', data: { functionName: 'stored.map' }, line: 18 },
        { messageId: 'calledSignalWrite', data: { functionName: 'stored.find' }, line: 19 },
        { messageId: 'calledSignalWrite', data: { functionName: 'stored.reduce' }, line: 20 },
        { messageId: 'calledSignalWrite', data: { functionName: 'stored.reduce' }, line: 21 },
        { messageId: 'calledSignalWrite', data: { functionName: 'map.forEach' }, line: 22 },
        { messageId: 'calledSignalWrite', data: { functionName: 'set.forEach' }, line: 23 },
        { messageId: 'calledSignalWrite', data: { functionName: 'initial.forEach' }, line: 24 },
        { messageId: 'calledSignalWrite', data: { functionName: 'keyed.forEach' }, line: 25 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Array.from' }, line: 26 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Promise.resolve(writer).then' }, line: 27 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Array.of(writer)[0]' }, line: 28 },
        { messageId: 'calledSignalWrite', data: { functionName: 'setTimeout' }, line: 29 },
        { messageId: 'calledSignalWrite', data: { functionName: 'queueMicrotask' }, line: 30 },
        { messageId: 'calledSignalWrite', data: { functionName: 'stored.sort' }, line: 31 },
        { messageId: 'calledSignalWrite', data: { functionName: 'f' }, line: 32 },
        { messageId: 'calledSignalWrite', data: { functionName: 'spliced.forEach' }, line: 33 },
        { messageId: 'calledSignalWrite', data: { functionName: 'untracked' }, line: 34 },
      ],
    },
    {
      name: 'falls back to the declared function type when a container has no traced values',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
declare const external: Array<typeof writer>;
effect(() => {
  external.forEach((f) => f());
});`,
      errors: [{ messageId: 'calledSignalWrite', data: { functionName: 'external.forEach' }, line: 7 }],
    },
    {
      name: 'uses the token type only for tokens that no provider in the program provides',
      code: `
import { effect, inject, Injectable, InjectionToken, signal } from '@angular/core';
const count = signal(0);
interface Logger { log(): void; }
const UNPROVIDED = new InjectionToken<Logger>('unprovided');
const ALIAS = new InjectionToken<Logger>('alias');
class Writer implements Logger { log() { count.set(1); } }
export const writer: Logger = new Writer();
export const providers = [{ provide: ALIAS, useExisting: UNPROVIDED }];
@Injectable()
export class Listed { run() { count.set(2); } }
export const listed = [Listed];
effect(() => {
  inject(UNPROVIDED).log();
  inject(ALIAS).log();
  inject(Listed).run();
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'inject(UNPROVIDED).log' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'inject(ALIAS).log' }, line: 15 },
        { messageId: 'calledSignalWrite', data: { functionName: 'inject(Listed).run' }, line: 16 },
      ],
    },
    {
      name: 'returns the values that containers hold from built-in retrieval and transformation methods',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
type Fn = () => void;
const map = new Map<string, Fn>([['a', writer]]);
const m = new Map<string, Fn>();
m.set('a', writer);
const arr: Fn[] = [writer];
const set = new Set<Fn>([writer]);
const key = {};
const weak = new WeakMap<object, Fn>([[key, writer]]);
const obj: Record<string, Fn> = { a: writer };
const pairs: [string, Fn][] = [['a', writer]];
class Host {
  handlers = new Map<string, Fn>();
  constructor() {
    this.handlers.set('a', writer);
  }
}
effect(() => {
  map.get('a')!();
  m.get('a')?.();
  weak.get(key)!();
  arr.at(0)!();
  arr.find(() => true)!();
  arr.pop()!();
  arr.shift()!();
  arr.slice()[0]!();
  arr.filter(Boolean)[0]!();
  arr.map((f) => f)[0]!();
  arr.concat([])[0]!();
  [arr].flat()[0]!();
  [...arr][0]!();
  Array.from(arr)[0]!();
  for (const f of set.values()) f();
  for (const f of map.values()) f();
  for (const [, f] of map.entries()) f();
  for (const k of new Map([[writer, 1]]).keys()) k();
  for (const [, f] of m) f();
  Object.values(obj)[0]!();
  Object.entries(obj)[0]![1]();
  Object.fromEntries(pairs).a!();
  Promise.resolve(writer).then((f) => f());
  void (async () => (await Promise.resolve(writer))())();
  arr.reduce((a) => a)();
  arr.flatMap((f) => [f])[0]!();
  Promise.all(arr).then(([f]) => f!());
  Promise.resolve(writer).then((f) => f).then((f) => f());
  new Host().handlers.get('a')!();
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'map.get(\'a\')' }, line: 22 },
        { messageId: 'calledSignalWrite', data: { functionName: 'm.get(\'a\')' }, line: 23 },
        { messageId: 'calledSignalWrite', data: { functionName: 'weak.get(key)' }, line: 24 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.at(0)' }, line: 25 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.find(() => true)' }, line: 26 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.pop()' }, line: 27 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.shift()' }, line: 28 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.slice()[0]' }, line: 29 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.filter(Boolean)[0]' }, line: 30 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.map((f) => f)[0]' }, line: 31 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.concat([])[0]' }, line: 32 },
        { messageId: 'calledSignalWrite', data: { functionName: '[arr].flat()[0]' }, line: 33 },
        { messageId: 'calledSignalWrite', data: { functionName: '[...arr][0]' }, line: 34 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Array.from(arr)[0]' }, line: 35 },
        { messageId: 'calledSignalWrite', data: { functionName: 'f' }, line: 36 },
        { messageId: 'calledSignalWrite', data: { functionName: 'f' }, line: 37 },
        { messageId: 'calledSignalWrite', data: { functionName: 'f' }, line: 38 },
        { messageId: 'calledSignalWrite', data: { functionName: 'k' }, line: 39 },
        { messageId: 'calledSignalWrite', data: { functionName: 'f' }, line: 40 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Object.values(obj)[0]' }, line: 41 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Object.entries(obj)[0]![1]' }, line: 42 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Object.fromEntries(pairs).a' }, line: 43 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Promise.resolve(writer).then' }, line: 44 },
        { messageId: 'calledSignalWrite', data: { functionName: 'async () => (await Promise.resolve(writer))()' }, line: 45 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.reduce((a) => a)' }, line: 46 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.flatMap((f) => [f])[0]' }, line: 47 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Promise.all(arr).then' }, line: 48 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Promise.resolve(writer).then((f) => f).then' }, line: 49 },
        { messageId: 'calledSignalWrite', data: { functionName: 'new Host().handlers.get(\'a\')' }, line: 50 },
      ],
    },
    {
      name: 'runs the own getters of object literals that object spread, object rest and property copies read',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
const literal = { get value() { count.set(1); return 1; } };
interface Shape { readonly value: number }
export const shaped: Shape = { get value() { count.set(2); return 2; } };
declare const external: Shape;
effect(() => {
  ({ ...literal });
  ({ ...{ get inline() { count.set(3); return 3; } } });
  const { ...rest } = literal;
  Object.values(literal);
  Object.entries(literal);
  Object.assign({}, literal);
  JSON.stringify(literal);
  ({ ...external });
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: '...literal' }, line: 9 },
        { messageId: 'calledSignalWrite', data: { functionName: '...{ get inline() { count.set(3); return 3; } }' }, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: '...rest' }, line: 11 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Object.values(literal)' }, line: 12 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Object.entries(literal)' }, line: 13 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Object.assign({}, literal)' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'JSON.stringify(literal)' }, line: 15 },
        { messageId: 'calledSignalWrite', data: { functionName: '...external' }, line: 16 },
      ],
    },
    {
      name: 'uses the declared type for retrieved values when the container has no traced values',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
declare const external: Map<string, typeof writer>;
declare const list: Array<typeof writer>;
declare const record: Record<string, typeof writer>;
effect(() => {
  external.get('a')!();
  list.at(0)!();
  Object.values(record)[0]!();
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: "external.get('a')" }, line: 9 },
        { messageId: 'calledSignalWrite', data: { functionName: 'list.at(0)' }, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Object.values(record)[0]' }, line: 11 },
      ],
    },
    {
      name: 'returns what iterators, generators and iterator helpers yield from next() and iteration',
      code: `
/// <reference lib="es2025.iterator" />
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
function pure() {}
type T = () => void;
const arr: T[] = [writer];
const map = new Map<string, T>([['a', writer]]);
const set = new Set<T>([writer]);
function* gen(): Generator<T, T> { yield writer; return writer; }
function* outer(): Generator<T> { yield* arr; }
async function* agen(): AsyncGenerator<T> { yield writer; }
class Bag { *[Symbol.iterator](): Generator<T> { yield writer; } }
const hand = { [Symbol.iterator]() { return { next: () => ({ value: writer as T, done: false }) }; } };
effect(() => {
  arr.values().next().value!();
  arr.entries().next().value![1]();
  arr[Symbol.iterator]().next().value!();
  map.values().next().value!();
  map.entries().next().value![1]();
  map[Symbol.iterator]().next().value![1]();
  set.values().next().value!();
  set[Symbol.iterator]().next().value!();
  set.entries().next().value![0]();
  gen().next().value();
  for (const f of gen()) f();
  outer().next().value!();
  const it = gen(); it.next(); it.next().value();
  void agen().next().then((r) => r.value!());
  void (async () => { for await (const f of agen()) f(); })();
  for (const f of new Bag()) f();
  for (const f of hand) f();
  new Bag()[Symbol.iterator]().next().value!();
  arr.values().map((f) => f).next().value!();
  arr.values().filter(() => true).toArray()[0]!();
  arr.values().take(1).next().value!();
  Iterator.from(arr).next().value!();
  arr.values().find(() => true)!();
  arr.values().flatMap((f) => [f]).next().value!();
  arr.values().forEach((f) => f());
  arr.values().drop(0).next().value!();
  arr.values().reduce((a) => a)();
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.values().next().value' }, line: 17 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.entries().next().value![1]' }, line: 18 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr[Symbol.iterator]().next().value' }, line: 19 },
        { messageId: 'calledSignalWrite', data: { functionName: 'map.values().next().value' }, line: 20 },
        { messageId: 'calledSignalWrite', data: { functionName: 'map.entries().next().value![1]' }, line: 21 },
        { messageId: 'calledSignalWrite', data: { functionName: 'map[Symbol.iterator]().next().value![1]' }, line: 22 },
        { messageId: 'calledSignalWrite', data: { functionName: 'set.values().next().value' }, line: 23 },
        { messageId: 'calledSignalWrite', data: { functionName: 'set[Symbol.iterator]().next().value' }, line: 24 },
        { messageId: 'calledSignalWrite', data: { functionName: 'set.entries().next().value![0]' }, line: 25 },
        { messageId: 'calledSignalWrite', data: { functionName: 'gen().next().value' }, line: 26 },
        { messageId: 'calledSignalWrite', data: { functionName: 'f' }, line: 27 },
        { messageId: 'calledSignalWrite', data: { functionName: 'outer().next().value' }, line: 28 },
        { messageId: 'calledSignalWrite', data: { functionName: 'it.next().value' }, line: 29 },
        { messageId: 'calledSignalWrite', data: { functionName: 'agen().next().then' }, line: 30 },
        { messageId: 'calledSignalWrite', data: { functionName: 'async () => { for await (const f of agen()) f(); }' }, line: 31 },
        { messageId: 'calledSignalWrite', data: { functionName: 'f' }, line: 32 },
        { messageId: 'calledSignalWrite', data: { functionName: 'f' }, line: 33 },
        { messageId: 'calledSignalWrite', data: { functionName: 'new Bag()[Symbol.iterator]().next().value' }, line: 34 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.values().map((f) => f).next().value' }, line: 35 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.values().filter(() => true).toArray()[0]' }, line: 36 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.values().take(1).next().value' }, line: 37 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Iterator.from(arr).next().value' }, line: 38 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.values().find(() => true)' }, line: 39 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.values().flatMap((f) => [f]).next().value' }, line: 40 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.values().forEach' }, line: 41 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.values().drop(0).next().value' }, line: 42 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.values().reduce((a) => a)' }, line: 43 },
      ],
    },
    {
      name: 'passes the values that spread arguments hold to built-in functions',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function writer() { count.set(1); }
function pure() {}
type Fn = () => void;
const arr: Fn[] = [writer];
const nested: Fn[][] = [arr];
const callbacks = [(f: Fn) => f];
const pairs: [string, Fn][] = [['a', writer]];
effect(() => {
  arr.concat(...nested)[0]!();
  Array.from(...nested)[0]!();
  Promise.resolve(...arr).then((f) => f());
  setTimeout((f: Fn) => f(), 0, ...arr);
  arr.map(...callbacks)[0]!();
  new Map(...[pairs]).get('a')!();
  Object.values(...arr.map(() => ({ a: arr[0]! })))[0]!();
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.concat(...nested)[0]' }, line: 12 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Array.from(...nested)[0]' }, line: 13 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Promise.resolve(...arr).then' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'setTimeout' }, line: 15 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arr.map(...callbacks)[0]' }, line: 16 },
        { messageId: 'calledSignalWrite', data: { functionName: "new Map(...[pairs]).get('a')" }, line: 17 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Object.values(...arr.map(() => ({ a: arr[0]! })))[0]' }, line: 18 },
      ],
    },
    {
      name: 'reports a generator body where its object is iterated or stepped',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
function* gen() { count.set(2); yield 1; }
class G { *m() { count.set(3); yield 1; } }
async function* agen() { count.set(4); yield 1; }
const made = gen();
const madeA = agen();
function* outerGen() { yield* made; }
let x = 0;
effect(async () => {
  for (const _ of made) {}
  made.next();
  [...made];
  const [a] = made;
  [x] = made;
  Array.from(made);
  for await (const _ of madeA) {}
  await madeA.next();
  made.return(undefined);
  made.throw(new Error());
  new Set(made);
  const g = new G().m();
  g.next();
  for (const _ of gen()) {}
  outerGen().next();
  void a;
});
effect(() => { outerGen(); });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'made' }, line: 12 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made.next' }, line: 13 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made' }, line: 15 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made' }, line: 16 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made' }, line: 17 },
        { messageId: 'calledSignalWrite', data: { functionName: 'madeA' }, line: 18 },
        { messageId: 'calledSignalWrite', data: { functionName: 'madeA.next' }, line: 19 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made.return' }, line: 20 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made.throw' }, line: 21 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made' }, line: 22 },
        { messageId: 'calledSignalWrite', data: { functionName: 'g.next' }, line: 24 },
        { messageId: 'calledSignalWrite', data: { functionName: 'gen()' }, line: 25 },
        { messageId: 'calledSignalWrite', data: { functionName: 'outerGen().next' }, line: 26 },
      ],
    },
    {
      name: 'reports a generator body where an iterator helper consumes its object',
      code: `
/// <reference lib="es2025.iterator" />
import { effect, signal } from '@angular/core';
const count = signal(0);
function* gen() { count.set(2); yield 1; }
const made = gen();
effect(() => {
  made.map((v) => v);
  made.filter(Boolean);
  Iterator.from(made);
});
effect(() => {
  made.toArray();
  made.map((v) => v).toArray();
  [...made.filter(Boolean)];
  Iterator.from(made).toArray();
  made.forEach(() => {});
  [...made[Symbol.iterator]()];
});`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'made.toArray' }, line: 13 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made.map((v) => v).toArray' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made.filter(Boolean)' }, line: 15 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Iterator.from(made).toArray' }, line: 16 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made.forEach' }, line: 17 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made[Symbol.iterator]()' }, line: 18 },
      ],
    },
    {
      name: 'reports the writes that a recursion building new arguments reaches from its entry arguments',
      code: `
import { effect, signal } from '@angular/core';
const c = signal(0);
function obj(o: { a: () => void }, d: number): void { if (d) obj({ a: () => o.a() }, d - 1); else o.a(); }
const w1 = { a: () => c.set(1) };
effect(() => obj(w1, 3));
function pick(o: { a: () => void }, d: number): { a: () => void } { return d ? pick({ a: () => o.a() }, d - 1) : o; }
const w2 = { a: () => c.set(2) };
effect(() => pick(w2, 3).a());
const wrap = (f: () => void) => () => f();
function rec(a: () => void, b: () => void, d: number): void { if (d) rec(wrap(a), wrap(b), d - 1); else b(); }
const w3 = () => c.set(3);
effect(() => rec(() => {}, w3, 3));
function chain(g: () => void, d: number): void { if (d) chain(wrap(d > 1 ? g : g), d - 1); else g(); }
const w4 = () => c.set(4);
effect(() => chain(w4, 3));
function arrRec(o: (() => void)[], d: number): void { if (d) arrRec(Array.of(() => o[0]!()), d - 1); else o[0]!(); }
const w5 = [() => c.set(5)];
effect(() => arrRec(w5, 3));
function ping(o: { a: () => void }, d: number): void { if (d) pong({ a: () => o.a() }, d - 1); else o.a(); }
function pong(o: { a: () => void }, d: number): void { ping({ a: () => o.a() }, d); }
const w6 = { a: () => c.set(6) };
effect(() => ping(w6, 3));
function* wrapGen(inner: Iterator<number>): Generator<number> { inner.next(); yield 1; }
function genRec(it: Iterator<number>, d: number): void { if (d) genRec(wrapGen(it), d - 1); else it.next(); }
function* source(): Generator<number> { c.set(7); yield 1; }
effect(() => genRec(source(), 3));`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'obj' }, line: 6 },
        { messageId: 'calledSignalWrite', data: { functionName: 'pick(w2, 3).a' }, line: 9 },
        { messageId: 'calledSignalWrite', data: { functionName: 'rec' }, line: 13 },
        { messageId: 'calledSignalWrite', data: { functionName: 'chain' }, line: 16 },
        { messageId: 'calledSignalWrite', data: { functionName: 'arrRec' }, line: 19 },
        { messageId: 'calledSignalWrite', data: { functionName: 'ping' }, line: 23 },
        { messageId: 'calledSignalWrite', data: { functionName: 'genRec' }, line: 27 },
      ],
    },
    {
      name: 'reports a generator body where consuming iterator helpers or unmodelled functions take its object',
      code: `
/// <reference lib="es2025.iterator" />
import { effect, signal } from '@angular/core';
const count = signal(0);
function* gen() { count.set(2); yield 1; }
const made = gen();
declare function consume(value: unknown): void;
effect(() => { consume(made); });
effect(() => { made.some(Boolean); });
effect(() => { made.every(Boolean); });
effect(() => { made.find(Boolean); });
effect(() => { made.reduce((a, b) => a + b, 0); });
effect(() => { made.take(1).toArray(); });
effect(() => { made.flatMap((v) => [v]).forEach(() => {}); });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'made' }, line: 8 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made.some' }, line: 9 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made.every' }, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made.find' }, line: 11 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made.reduce' }, line: 12 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made.take(1).toArray' }, line: 13 },
        { messageId: 'calledSignalWrite', data: { functionName: 'made.flatMap((v) => [v]).forEach' }, line: 14 },
      ],
    },
    {
      name: 'gives the elements of an array that spreads itself once',
      code: `
import { effect, signal } from '@angular/core';
const count = signal(0);
type Fn = () => void;
const writer: Fn = () => count.set(1);
const pure: Fn = () => {};
let list: Fn[] = [pure];
list = [...list, writer];
const lists = new Map<string, Fn[]>();
const prior = lists.get('a') ?? [];
lists.set('a', [...prior, pure]);
let clean: Fn[] = [pure];
clean = [...clean, pure];
effect(() => { for (const f of list) f(); });
effect(() => { for (const f of lists.get('a') ?? []) f(); });
effect(() => { for (const f of clean) f(); });`,
      errors: [{ messageId: 'calledSignalWrite', data: { functionName: 'f' }, line: 14 }],
    },
    {
      name: 'runs the callbacks that call, apply, Reflect.apply and bound arguments pass to library functions',
      code: `
import { effect, signal, untracked } from '@angular/core';
const s = signal(0);
function writer() { s.set(1); }
const arr = [1];
const callbacks = [writer];
effect(() => { Array.prototype.forEach.call([1], writer); });
effect(() => { arr.forEach.call(arr, writer); });
effect(() => { arr.forEach.apply(arr, [writer]); });
effect(() => { setTimeout.call(null, writer); });
effect(() => { untracked.call(null, writer); });
effect(() => { queueMicrotask.apply(null, [writer]); });
effect(() => { Reflect.apply(arr.forEach, arr, [writer]); });
effect(() => { queueMicrotask.apply(null, callbacks); });
effect(() => { const each = arr.forEach.bind(arr, writer); each(); });
effect(() => { const run = untracked.bind(null, writer); run(); });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 7 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 8 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 9 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 11 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 12 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 13 },
        { messageId: 'calledSignalWrite', data: { functionName: 'callbacks' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 15 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 16 },
      ],
    },
    {
      name: 'runs what library functions passed as values receive',
      code: `
import { effect, signal, untracked } from '@angular/core';
const s = signal(0);
function writer() { s.set(1); }
declare function hook(...args: unknown[]): void;
const list: any[] = [writer];
const each = list.forEach.bind(list);
list.push(each);
effect(() => { [writer].forEach(queueMicrotask); });
effect(() => { setTimeout(queueMicrotask, 0, writer); });
effect(() => { Promise.resolve(writer).then(untracked); });
effect(() => { [writer].forEach(setTimeout); });
effect(() => { hook(queueMicrotask.bind(null, writer)); });
effect(() => { list.forEach(each); });
effect(() => { [writer].forEach(clearTimeout); });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'queueMicrotask' }, line: 9 },
        { messageId: 'calledSignalWrite', data: { functionName: 'queueMicrotask' }, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: 'untracked' }, line: 11 },
        { messageId: 'calledSignalWrite', data: { functionName: 'setTimeout' }, line: 12 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 13 },
        { messageId: 'calledSignalWrite', data: { functionName: 'each' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'clearTimeout' }, line: 15 },
      ],
    },
    {
      name: 'runs the callbacks, getters and protocol members that bound built-ins reach',
      code: `
import { effect, signal } from '@angular/core';
const s = signal(0);
function writer() { s.set(1); }
const arr = [1];
const text = { toString() { s.set(1); return ''; } };
const getters = { get value() { s.set(1); return 1; } };
const json = { toJSON() { s.set(1); return 1; } };
const iterable = { *[Symbol.iterator]() { s.set(1); yield 1; } };
effect(() => { const fe = arr.forEach.bind(arr); fe(writer); });
effect(() => { Array.prototype.map.bind(arr)(writer); });
effect(() => { String.bind(null, text)(); });
effect(() => { Object.assign.bind(null, {})(getters); });
effect(() => { JSON.stringify.bind(JSON)(json); });
effect(() => { Array.from.bind(Array)(iterable); });
effect(() => { [text].forEach(String); });
effect(() => { [getters].forEach(Object.values); });
effect(() => { const MakeSet = Set.bind(null); new MakeSet(iterable); });
effect(() => { [json].map(JSON.stringify); });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 11 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'toString' }, line: 12 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Object.assign.bind(null, {})(getters)' }, line: 13 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'toJSON' }, line: 14 },
        { messageId: 'implicitSignalWrite', data: { memberName: '[Symbol.iterator]' }, line: 15 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'toString' }, line: 16 },
        { messageId: 'calledSignalWrite', data: { functionName: '[getters].forEach(Object.values)' }, line: 17 },
        { messageId: 'implicitSignalWrite', data: { memberName: '[Symbol.iterator]' }, line: 18 },
        { messageId: 'implicitSignalWrite', data: { memberName: 'toJSON' }, line: 19 },
      ],
    },
    {
      name: 'runs the targets of call, apply and Reflect.apply that the program reaches as values',
      code: `
import { effect, signal } from '@angular/core';
const s = signal(0);
function writer() { s.set(1); }
const forEach = Function.prototype.call.bind(Array.prototype.forEach);
const c = Function.prototype.call;
effect(() => { forEach([1], writer); });
effect(() => { const apply = Function.prototype.apply.bind(writer); apply(null, []); });
effect(() => { const callIt = writer.call.bind(writer); callIt(); });
effect(() => { [writer].forEach(Reflect.apply); });
effect(() => { c.call(c, writer); });
effect(() => { [[writer]].forEach(Function.prototype.apply.bind(queueMicrotask, null)); });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 7 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 8 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 9 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Reflect.apply' }, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: 'writer' }, line: 11 },
        {
          messageId: 'calledSignalWrite',
          data: { functionName: 'Function.prototype.apply.bind(queueMicrotask, null)' },
          line: 12,
        },
      ],
    },
    {
      name: 'passes call, apply, Reflect.apply and bound arguments to program functions',
      code: `
import { effect, signal } from '@angular/core';
const s = signal(0);
function writer() { s.set(1); }
function run(callback: () => void, value?: number) { callback(); }
function second(value: number, callback: () => void) { callback(); }
effect(() => { run.call(null, writer); });
effect(() => { run.apply(null, [writer]); });
effect(() => { Reflect.apply(run, null, [writer]); });
effect(() => { const bound = run.bind(null, writer); bound(); });
effect(() => { const bound = second.bind(null, 1); bound(writer); });
effect(() => { const bound = second.bind(null, 1); [writer].forEach(bound.bind(null)); });
function viaCall(g: (callback: () => void) => void) { g.call(null, writer); }
function viaBind(g: (callback: () => void) => void) { const h = g.bind(null, writer); h(); }
effect(() => viaCall(run));
effect(() => viaBind(run));`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'run.call' }, line: 7 },
        { messageId: 'calledSignalWrite', data: { functionName: 'run.apply' }, line: 8 },
        { messageId: 'calledSignalWrite', data: { functionName: 'Reflect.apply' }, line: 9 },
        { messageId: 'calledSignalWrite', data: { functionName: 'bound' }, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: 'bound' }, line: 11 },
        { messageId: 'calledSignalWrite', data: { functionName: 'bound.bind(null)' }, line: 12 },
        { messageId: 'calledSignalWrite', data: { functionName: 'viaCall' }, line: 15 },
        { messageId: 'calledSignalWrite', data: { functionName: 'viaBind' }, line: 16 },
      ],
    },
    {
      name: 'reaches a fixpoint for recursions that bind their own results',
      code: `
import { effect, signal } from '@angular/core';
const s = signal(0);
function writer() { s.set(1); }
function callAll(...fns: (() => void)[]) { fns.forEach((f) => f()); }
function nest(g: (...fns: (() => void)[]) => void, n: number): void {
  if (n > 0) nest(g.bind(null, () => g()), n - 1);
  else g(writer);
}
function rebind(g: (...fns: (() => void)[]) => void, n: number): void {
  if (n > 0) rebind(g.bind(null, writer), n - 1);
  else g();
}
effect(() => nest(callAll, 3));
effect(() => rebind(callAll, 3));`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'nest' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'rebind' }, line: 15 },
      ],
    },
    {
      name: 'runs a parameter default where the argument may be undefined',
      code: `
import { effect, signal } from '@angular/core';
const s = signal(0);
function withDefault(x: unknown = s.set(1)) {}
declare const maybe: number | undefined;
declare const rest: number[];
effect(() => { withDefault(); });
effect(() => { withDefault(undefined); });
effect(() => { withDefault(maybe); });
effect(() => { withDefault(...rest); });
effect(() => { withDefault.call(null); });
effect(() => { withDefault.apply(null, rest); });
function withCallback(callback: () => void = () => s.set(2)) { callback(); }
effect(() => { withCallback(); });
function generic<T>(value: T) { withDefault(value); }
effect(() => { generic(1); });`,
      errors: [
        { messageId: 'calledSignalWrite', data: { functionName: 'withDefault' }, line: 7 },
        { messageId: 'calledSignalWrite', data: { functionName: 'withDefault' }, line: 8 },
        { messageId: 'calledSignalWrite', data: { functionName: 'withDefault' }, line: 9 },
        { messageId: 'calledSignalWrite', data: { functionName: 'withDefault' }, line: 10 },
        { messageId: 'calledSignalWrite', data: { functionName: 'withDefault.call' }, line: 11 },
        { messageId: 'calledSignalWrite', data: { functionName: 'withDefault.apply' }, line: 12 },
        { messageId: 'calledSignalWrite', data: { functionName: 'withCallback' }, line: 14 },
        { messageId: 'calledSignalWrite', data: { functionName: 'generic' }, line: 16 },
      ],
    },
  ],
});
