import { signal } from '@angular/core';

export { effect as watch } from '@angular/core';

export class Store {
  readonly count = signal(0);

  increment(): void {
    this.count.update((count) => count + 1);
  }
}

const store = new Store();

export function increment(): void {
  store.count.update((count) => count + 1);
}
