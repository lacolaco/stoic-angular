// @ts-nocheck -- @angular/core is not installed in this repository
import { Component, Directive, Pipe } from '@angular/core';

@Component({ selector: 'app-panel', template: '' })
export class Panel {
  private tally = 1;
}

@Directive({ selector: '[appHighlight]' })
export class Highlight {
  protected tally(): number {
    return 1;
  }
}

@Pipe({ name: 'double' })
export class DoublePipe {
  readonly #factor = 2;

  transform(value: number): number {
    return value * this.#factor;
  }
}
