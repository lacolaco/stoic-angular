// @ts-nocheck -- @angular/forms is not installed in this repository
import { FormControl } from '@angular/forms';
import type { ControlValueAccessor } from '@angular/forms';
import '@angular/forms';
export { ReactiveFormsModule } from '@angular/forms';
export * from '@angular/forms';
import { form } from '@angular/forms/signals';
import { compatForm } from '@angular/forms/signals/compat';

export type LegacyControl = import('@angular/forms').FormControl;

export function loadLegacyForms() {
  return import('@angular/forms');
}

export function loadLegacyFormsTemplate() {
  return import(`@angular/forms`);
}

export const refs = [FormControl, form, compatForm];
export type Cva = ControlValueAccessor;
