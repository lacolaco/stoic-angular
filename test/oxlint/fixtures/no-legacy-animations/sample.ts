// @ts-nocheck -- @angular/animations and @angular/platform-browser are not installed in this repository
import { trigger } from '@angular/animations';
import type { AnimationEvent } from '@angular/animations';
import '@angular/animations';
import { AnimationDriver } from '@angular/animations/browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
export { state } from '@angular/animations';
export * from '@angular/platform-browser/animations';
import { BrowserModule } from '@angular/platform-browser';
import { Component } from '@angular/core';

export type LegacyAnim = import('@angular/animations').AnimationTriggerMetadata;

export function loadLegacyAnimations() {
  return import('@angular/animations');
}

export function loadLegacyAnimationsAsyncTemplate() {
  return import(`@angular/platform-browser/animations/async`);
}

export const refs = [trigger, AnimationDriver, provideAnimations, provideAnimationsAsync, BrowserModule, Component];
export type AnimEvent = AnimationEvent;
