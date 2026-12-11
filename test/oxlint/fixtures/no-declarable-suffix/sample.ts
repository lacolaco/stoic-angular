// @ts-nocheck -- @angular/core is not installed in this repository
import { Component, Directive, Injectable, Pipe } from '@angular/core';
import { Component as NgComponent, Directive as NgDirective } from '@angular/core';
import * as ng from '@angular/core';

@Component({ selector: 'app-panel', template: '' })
export class PanelComponent {}

@Directive({ selector: '[appHighlight]' })
export class HighlightDirective {}

const _dialog = @Component({ selector: 'app-dialog', template: '' }) class DialogComponent {};

const _focus = @Directive({ selector: '[appFocus]' }) class FocusDirective {};

@ng.Component({ selector: 'app-card', template: '' })
export class CardComponent {}

@Directive
export class TooltipDirective {}

@NgComponent({ selector: 'app-component', template: '' })
export class Component {}

@NgDirective({ selector: '[appDirective]' })
export class Directive {}

@Pipe({ name: 'double' })
export class DoublePipe {
  transform(value: number): number {
    return value * 2;
  }
}

@Injectable({ providedIn: 'root' })
export class UserService {}
