// @ts-nocheck -- @angular/core is not installed in this repository
import { Component, Directive, Pipe, type OnChanges } from '@angular/core';
import type * as ng from '@angular/core';

@Component({ selector: 'app-panel', template: '' })
export class Panel implements OnChanges {
  ngOnChanges(): void {}
}

@Directive({ selector: '[appHighlight]' })
export class Highlight implements ng.DoCheck {
  ngDoCheck(): void {}
}

@Pipe({ name: 'double' })
export class DoublePipe implements OnChanges {
  ngOnChanges(): void {}

  transform(value: number): number {
    return value * 2;
  }
}
