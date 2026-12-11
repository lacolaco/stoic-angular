import { HttpClient } from '@angular/common/http';
import { forwardRef, type ProviderToken } from '@angular/core';

export { Component as View, Directive as Behavior, inject as resolve } from '@angular/core';
export { HttpClient as Client } from '@angular/common/http';
export * as angularHttp from '@angular/common/http';

export const clientToken: ProviderToken<HttpClient> = HttpClient;
export const deferredClient = forwardRef(() => HttpClient);
