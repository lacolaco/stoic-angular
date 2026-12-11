// @ts-nocheck -- Angular is not installed in this repository
import { Pipe as AngularPipe } from '@angular/core';
import * as ng from '@angular/core';

@AngularPipe({ name: 'double' })
export default class {
  transform(value: number): number {
    return value * 2;
  }
}

const _TriplePipe = @ng.Pipe({ name: 'triple' }) class {
  transform(value: number): number {
    return value * 3;
  }
};

function _defineLocalClass(AngularPipe: (metadata: object) => ClassDecorator) {
  @AngularPipe({ name: 'local' })
  class LocalClass {}
  return LocalClass;
}
