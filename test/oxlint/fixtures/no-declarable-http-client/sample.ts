import { HttpClient } from '@angular/common/http';
import { Component, inject } from '@angular/core';

@Component({ template: '' })
export class SampleComponent {
  readonly http = inject(HttpClient);
}
