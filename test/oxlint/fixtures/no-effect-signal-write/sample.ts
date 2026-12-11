import { effect, signal } from '@angular/core';

const count = signal(0);

effect(() => count.set(1));
