// @ts-nocheck -- @angular/core and @angular/common are not installed in this repository
import { Component, Inject, inject } from '@angular/core';
import { DatePipe, JsonPipe, KeyValuePipe, SlicePipe } from '@angular/common';

@Component({
  selector: 'app-report',
  imports: [DatePipe],
  template: '',
  providers: [JsonPipe, { provide: 'pairs', useClass: KeyValuePipe }],
})
export class Report {
  readonly date = inject(DatePipe);
  constructor(
    private readonly json: JsonPipe,
    @Inject(SlicePipe) private readonly slice: unknown,
  ) {}
}
