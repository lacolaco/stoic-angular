// @ts-nocheck -- @angular/common/http is not installed in this repository
import { HttpClient, HttpClientModule, HTTP_INTERCEPTORS as TOKENS } from '@angular/common/http';
import type { HttpInterceptor, HttpInterceptorFn } from '@angular/common/http';
import * as http from '@angular/common/http';
export { HttpClientJsonpModule, withInterceptorsFromDi, provideHttpClient } from '@angular/common/http';

export const mod = http.HttpClientXsrfModule;
export const clientType: http.HttpClient | null = null;
export const refs = [HttpClient, HttpClientModule, TOKENS];
export type Fn = HttpInterceptorFn;
export type NamedInterceptor = HttpInterceptor;

export class LegacyInterceptor implements http.HttpInterceptor {
  intercept() {
    return null as never;
  }
}

export type InterceptorType = http.HttpInterceptor;
export type ImportType = import('@angular/common/http').HttpInterceptor;
export type ModernImportType = import('@angular/common/http').HttpInterceptorFn;

export const { HttpClientModule: destructured, HttpClient: client } = http;
export const { withJsonpSupport: jsonp } = await import('@angular/common/http');
export const legacyFeature = (await import('@angular/common/http')).withInterceptorsFromDi;
let lazy = await import('@angular/common/http');
lazy = await import('@angular/common/http');
export const backend = lazy.JsonpClientBackend;
export const { JsonpInterceptor: jsonpInterceptor } = lazy;
export const loaded = import('@angular/common/http').then(({ HTTP_INTERCEPTORS: token }) => token);

import legacy = require('@angular/common/http');
export const required = legacy.HttpClientModule;
export type RequiredInterceptor = legacy.HttpInterceptor;
export type RequiredClient = legacy.HttpClient;
