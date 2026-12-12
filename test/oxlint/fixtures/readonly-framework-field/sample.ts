// @ts-nocheck -- @angular/core is not installed in this repository
import { input, signal } from '@angular/core';
import * as ng from '@angular/core';

export class Counter {
  count = signal(0);
  name = input.required<string>();
  label = ng.input<string>();
  readonly total = signal(0);
}
