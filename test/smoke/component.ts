// @ts-nocheck -- @angular/core is not installed in this repository
import { Component, EventEmitter, HostBinding, HostListener, Injectable, Input, Output, Pipe, PipeTransform } from '@angular/core';

@Component({
  selector: 'app-sample',
  template: '<p>{{ value }}</p>',
})
export class SampleComponent {
  @Input() value = '';
  @Output() changed = new EventEmitter<void>();
  @HostBinding('class.active') active = false;
  @HostListener('click') onClick(): void {}
}

@Injectable({ providedIn: 'root' })
export class SampleService {}

@Pipe({ name: 'sample', pure: false })
export class SamplePipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}
