// @ts-nocheck -- @angular/core is not installed in this repository
import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-sample',
  template: '<p>{{ value }}</p>',
})
export class SampleComponent {
  @Input() value = '';
}
