import angularEslintPlugin from '@angular-eslint/eslint-plugin';
import angularEslintTemplatePlugin from '@angular-eslint/eslint-plugin-template';
import type css from '@eslint/css';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { angularEslintRules, type AngularEslintRuleName } from './angular-eslint-rules';
import {
  angularEslintTemplateRules,
  type AngularEslintTemplateRuleName,
} from './angular-eslint-template-rules';
import { coreRules, type CoreRuleName } from './core-rules';
import { eslintCssRules, type EslintCssRuleName, type EslintCssRuleOptions } from './eslint-css-rules';
import { cssRules, templateRules, tsRules } from './plugin-rules';
import plugin, { configure, cssDefaults, defaults, rules, templateDefaults } from './index';
import type {
  ConfigureSettings,
  CoreRuleSetting,
  CssDefaultsOverrides,
  DefaultsOverrides,
  TemplateDefaultsOverrides,
} from './support/configure';
import type { Linter } from 'eslint';

describe('configure', () => {
  it('is exposed on the plugin object', () => {
    expect(plugin.configure).toBe(configure);
  });

  it('registers the plugin and enables nothing for empty settings', () => {
    const config = configure({});
    expect(config.plugins?.['stoic-angular']).toBe(plugin);
    expect(config.plugins?.['@angular-eslint']).toBeUndefined();
    expect(config.rules).toEqual({});
  });

  it('enables max-directory-entries with only the severity for true and passes options through', () => {
    expect(configure({ 'max-directory-entries': true }).rules).toEqual({
      'stoic-angular/max-directory-entries': 'error',
    });
    expect(configure({ 'max-directory-entries': { maxEntries: 5 } }).rules).toEqual({
      'stoic-angular/max-directory-entries': ['error', { maxEntries: 5 }],
    });
  });

  it('enables a rule with only the severity for true', () => {
    expect(configure({ 'max-function-lines': true }).rules).toEqual({
      'stoic-angular/max-function-lines': 'error',
    });
  });

  it('enables a rule without options with only the severity', () => {
    expect(configure({ 'if-only-at-start': true }).rules).toEqual({
      'stoic-angular/if-only-at-start': 'error',
    });
  });

  it('enables no-else with only the severity', () => {
    expect(configure({ 'no-else': true }).rules).toEqual({
      'stoic-angular/no-else': 'error',
    });
  });

  it('enables no-change-hooks with only the severity', () => {
    expect(configure({ 'no-change-hooks': true }).rules).toEqual({
      'stoic-angular/no-change-hooks': 'error',
    });
  });

  it('enables no-class-inheritance with only the severity', () => {
    expect(configure({ 'no-class-inheritance': true }).rules).toEqual({
      'stoic-angular/no-class-inheritance': 'error',
    });
  });

  it('enables no-inline-union with only the severity', () => {
    expect(configure({ 'no-inline-union': true }).rules).toEqual({
      'stoic-angular/no-inline-union': 'error',
    });
  });

  it('accepts only true for no-inline-union', () => {
    // @ts-expect-error no-inline-union has no options
    configure({ 'no-inline-union': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-inline-union': false });
  });

  it('enables no-declarable-accessor with only the severity', () => {
    expect(configure({ 'no-declarable-accessor': true }).rules).toEqual({
      'stoic-angular/no-declarable-accessor': 'error',
    });
  });

  it('passes the option of no-declarable-accessor through', () => {
    expect(configure({ 'no-declarable-accessor': { allowPipe: true } }).rules).toEqual({
      'stoic-angular/no-declarable-accessor': ['error', { allowPipe: true }],
    });
  });

  it('enables no-declarable-http-client with only the severity', () => {
    expect(configure({ 'no-declarable-http-client': true }).rules).toEqual({
      'stoic-angular/no-declarable-http-client': 'error',
    });
  });

  it('enables no-declarable-hidden-member with only the severity', () => {
    expect(configure({ 'no-declarable-hidden-member': true }).rules).toEqual({
      'stoic-angular/no-declarable-hidden-member': 'error',
    });
  });

  it('passes the option of no-declarable-hidden-member through', () => {
    expect(configure({ 'no-declarable-hidden-member': { allowPipe: true } }).rules).toEqual({
      'stoic-angular/no-declarable-hidden-member': ['error', { allowPipe: true }],
    });
  });

  it('enables no-declarable-suffix with only the severity', () => {
    expect(configure({ 'no-declarable-suffix': true }).rules).toEqual({
      'stoic-angular/no-declarable-suffix': 'error',
    });
  });

  it('enables no-extra-exports with only the severity', () => {
    expect(configure({ 'no-extra-exports': true }).rules).toEqual({
      'stoic-angular/no-extra-exports': 'error',
    });
  });

  it('enables no-switch with only the severity', () => {
    expect(configure({ 'no-switch': true }).rules).toEqual({
      'stoic-angular/no-switch': 'error',
    });
  });

  it('enables call-or-pass with only the severity', () => {
    expect(configure({ 'call-or-pass': true }).rules).toEqual({
      'stoic-angular/call-or-pass': 'error',
    });
  });

  it('enables no-inline-styles with only the severity', () => {
    expect(configure({ 'no-inline-styles': true }).rules).toEqual({
      'stoic-angular/no-inline-styles': 'error',
    });
  });

  it('enables no-legacy-animations with only the severity', () => {
    expect(configure({ 'no-legacy-animations': true }).rules).toEqual({
      'stoic-angular/no-legacy-animations': 'error',
    });
  });

  it('enables no-custom-pipe with only the severity', () => {
    expect(configure({ 'no-custom-pipe': true }).rules).toEqual({
      'stoic-angular/no-custom-pipe': 'error',
    });
  });

  it('enables no-legacy-forms with only the severity', () => {
    expect(configure({ 'no-legacy-forms': true }).rules).toEqual({
      'stoic-angular/no-legacy-forms': 'error',
    });
  });

  it('enables no-legacy-http with only the severity', () => {
    expect(configure({ 'no-legacy-http': true }).rules).toEqual({
      'stoic-angular/no-legacy-http': 'error',
    });
  });

  it('enables no-pipe-injection with only the severity', () => {
    expect(configure({ 'no-pipe-injection': true }).rules).toEqual({
      'stoic-angular/no-pipe-injection': 'error',
    });
    expect(defaults().rules).toHaveProperty(['stoic-angular/no-pipe-injection'], 'error');
    expect(defaults({ 'no-pipe-injection': false }).rules).not.toHaveProperty(['stoic-angular/no-pipe-injection']);
  });

  it('enables readonly-framework-field with only the severity', () => {
    expect(configure({ 'readonly-framework-field': true }).rules).toEqual({
      'stoic-angular/readonly-framework-field': 'error',
    });
    expect(defaults().rules).toHaveProperty(['stoic-angular/readonly-framework-field'], 'error');
    expect(defaults({ 'readonly-framework-field': false }).rules).not.toHaveProperty([
      'stoic-angular/readonly-framework-field',
    ]);
  });

  it('enables no-template-url with only the severity', () => {
    expect(configure({ 'no-template-url': true }).rules).toEqual({
      'stoic-angular/no-template-url': 'error',
    });
  });

  it('enables a core rule without the plugin prefix', () => {
    expect(configure({ 'no-nested-ternary': true }).rules).toEqual({
      'no-nested-ternary': 'error',
    });
  });

  it('enables core rules and plugin rules in one call without registering @angular-eslint', () => {
    const config = configure({ 'no-nested-ternary': true, 'max-function-lines': { maxLines: 8 } });
    expect(config.plugins?.['stoic-angular']).toBe(plugin);
    expect(config.plugins?.['@angular-eslint']).toBeUndefined();
    expect(config.rules).toEqual({
      'no-nested-ternary': 'error',
      'stoic-angular/max-function-lines': ['error', { maxLines: 8 }],
    });
  });

  it('does not register @angular-eslint when its rule setting is undefined', () => {
    const config = configure({ '@angular-eslint/prefer-signals': undefined });
    expect(config.plugins?.['@angular-eslint']).toBeUndefined();
    expect(config.rules).toEqual({});
  });

  it('enables @angular-eslint/prefer-signals and registers the @angular-eslint plugin', () => {
    const config = configure({ '@angular-eslint/prefer-signals': true });
    expect(config.plugins?.['stoic-angular']).toBe(plugin);
    expect(config.plugins?.['@angular-eslint']).toBe(angularEslintPlugin);
    expect(config.rules).toEqual({
      '@angular-eslint/prefer-signals': 'error',
    });
  });

  it.each([
    '@angular-eslint/prefer-output-emitter-ref',
    '@angular-eslint/prefer-host-metadata-property',
    '@angular-eslint/prefer-service-decorator',
    '@angular-eslint/no-pipe-impure',
  ] as const)('enables %s and registers the @angular-eslint plugin', (ruleName) => {
    const config = configure({ [ruleName]: true });
    expect(config.plugins?.['stoic-angular']).toBe(plugin);
    expect(config.plugins?.['@angular-eslint']).toBe(angularEslintPlugin);
    expect(config.rules).toEqual({
      [ruleName]: 'error',
    });
  });

  it('passes @angular-eslint/prefer-signals options through', () => {
    const options = { useTypeChecking: true };
    const config = configure({ '@angular-eslint/prefer-signals': options });
    expect(config.plugins?.['@angular-eslint']).toBe(angularEslintPlugin);
    expect(config.rules).toEqual({
      '@angular-eslint/prefer-signals': ['error', options],
    });
  });

  it('passes the options after the severity', () => {
    expect(configure({ 'max-function-lines': { maxLines: 8 } }).rules).toEqual({
      'stoic-angular/max-function-lines': ['error', { maxLines: 8 }],
    });
  });
});

describe('configure settings types', () => {
  it('accepts valid settings', () => {
    configure({});
    configure({ 'max-function-lines': true });
    configure({ 'max-function-lines': {} });
    configure({ 'max-function-lines': { maxLines: 8 } });
    configure({ 'max-directory-entries': true });
    configure({ 'max-directory-entries': {} });
    configure({ 'max-directory-entries': { maxEntries: 5 } });
    configure({ 'if-only-at-start': true });
    configure({ 'if-only-at-start': true, 'max-function-lines': { maxLines: 8 } });
  });

  it('rejects unknown rule names', () => {
    // @ts-expect-error unknown rule name
    configure({ 'no-such-rule': true });
  });

  it('rejects invalid options', () => {
    // @ts-expect-error maxLines must be a number
    configure({ 'max-function-lines': { maxLines: 'eight' } });
    // @ts-expect-error unknown option key
    configure({ 'max-function-lines': { maxLine: 8 } });
    // @ts-expect-error false is not a valid setting
    configure({ 'max-function-lines': false });
    // @ts-expect-error maxEntries must be a number
    configure({ 'max-directory-entries': { maxEntries: 'five' } });
    // @ts-expect-error unknown option key
    configure({ 'max-directory-entries': { maxEntry: 5 } });
    // @ts-expect-error false is not a valid setting
    configure({ 'max-directory-entries': false });
  });

  it('accepts only true for a rule without options', () => {
    // @ts-expect-error if-only-at-start has no options
    configure({ 'if-only-at-start': {} });
    // @ts-expect-error if-only-at-start has no options
    configure({ 'if-only-at-start': { maxLines: 8 } });
    // @ts-expect-error false is not a valid setting
    configure({ 'if-only-at-start': false });
  });

  it('accepts only true for no-else', () => {
    // @ts-expect-error no-else has no options
    configure({ 'no-else': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-else': false });
  });

  it('accepts only true for no-change-hooks', () => {
    configure({ 'no-change-hooks': true });
    // @ts-expect-error no-change-hooks has no options
    configure({ 'no-change-hooks': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-change-hooks': false });
  });

  it('accepts only true for no-class-inheritance', () => {
    // @ts-expect-error no-class-inheritance has no options
    configure({ 'no-class-inheritance': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-class-inheritance': false });
  });

  it('accepts boolean keys for the kinds of no-declarable-accessor', () => {
    configure({ 'no-declarable-accessor': true });
    configure({ 'no-declarable-accessor': { allowPipe: true } });
    configure({ 'no-declarable-accessor': {} });
    // @ts-expect-error the key is allowPipe, not pipe
    configure({ 'no-declarable-accessor': { pipe: true } });
    // @ts-expect-error the value must be a boolean
    configure({ 'no-declarable-accessor': { allowPipe: 'yes' } });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-declarable-accessor': false });
  });

  it('accepts boolean keys for the kinds of no-declarable-hidden-member', () => {
    configure({ 'no-declarable-hidden-member': true });
    configure({ 'no-declarable-hidden-member': { allowPipe: true } });
    configure({ 'no-declarable-hidden-member': {} });
    // @ts-expect-error the key is allowPipe, not pipe
    configure({ 'no-declarable-hidden-member': { pipe: true } });
    // @ts-expect-error the value must be a boolean
    configure({ 'no-declarable-hidden-member': { allowPipe: 'yes' } });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-declarable-hidden-member': false });
  });

  it('accepts only true for no-declarable-http-client', () => {
    configure({ 'no-declarable-http-client': true });
    // @ts-expect-error no-declarable-http-client has no options
    configure({ 'no-declarable-http-client': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-declarable-http-client': false });
  });

  it('accepts only true for no-declarable-suffix', () => {
    configure({ 'no-declarable-suffix': true });
    // @ts-expect-error no-declarable-suffix has no options
    configure({ 'no-declarable-suffix': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-declarable-suffix': false });
  });

  it('accepts only true for no-extra-exports', () => {
    // @ts-expect-error no-extra-exports has no options
    configure({ 'no-extra-exports': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-extra-exports': false });
  });

  it('accepts only true for no-switch', () => {
    // @ts-expect-error no-switch has no options
    configure({ 'no-switch': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-switch': false });
  });

  it('accepts only true for call-or-pass', () => {
    // @ts-expect-error call-or-pass has no options
    configure({ 'call-or-pass': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'call-or-pass': false });
  });

  it('accepts only true for no-inline-styles', () => {
    configure({ 'no-inline-styles': true });
    // @ts-expect-error no-inline-styles has no options
    configure({ 'no-inline-styles': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-inline-styles': false });
  });

  it('accepts only true for no-legacy-animations', () => {
    configure({ 'no-legacy-animations': true });
    // @ts-expect-error no-legacy-animations has no options
    configure({ 'no-legacy-animations': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-legacy-animations': false });
  });

  it('accepts only true for no-custom-pipe', () => {
    configure({ 'no-custom-pipe': true });
    // @ts-expect-error no-custom-pipe has no options
    configure({ 'no-custom-pipe': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-custom-pipe': false });
  });

  it('accepts only true for no-legacy-forms', () => {
    configure({ 'no-legacy-forms': true });
    // @ts-expect-error no-legacy-forms has no options
    configure({ 'no-legacy-forms': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-legacy-forms': false });
  });

  it('accepts only true for no-legacy-http', () => {
    configure({ 'no-legacy-http': true });
    // @ts-expect-error no-legacy-http has no options
    configure({ 'no-legacy-http': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-legacy-http': false });
  });

  it('accepts only true for no-template-url', () => {
    configure({ 'no-template-url': true });
    // @ts-expect-error no-template-url has no options
    configure({ 'no-template-url': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-template-url': false });
  });

  it('checks the core rule settings', () => {
    configure({ 'no-nested-ternary': true });
    configure({ 'no-nested-ternary': true, 'max-function-lines': { maxLines: 8 } });
    // @ts-expect-error no-nested-ternary has no options
    configure({ 'no-nested-ternary': {} });
    // @ts-expect-error false is not a valid setting
    configure({ 'no-nested-ternary': false });
    // @ts-expect-error a core rule that is not listed in coreRules
    configure({ 'no-nested-ternary-x': true });
    // @ts-expect-error a core rule that is not listed in coreRules
    configure({ 'no-new': true });
    configure({ complexity: true });
    configure({ complexity: 5 });
    configure({ complexity: { max: 5 } });
    // @ts-expect-error complexity takes a number or an object
    configure({ complexity: 'five' });
    configure({ 'no-sequences': true });
    configure({ 'no-sequences': { allowInParentheses: false } });
    // @ts-expect-error no-sequences has no such option
    configure({ 'no-sequences': { allowAnywhere: true } });
  });

  it('enables complexity and no-sequences without a prefix', () => {
    expect(configure({ complexity: 5, 'no-sequences': true }).rules).toEqual({
      complexity: ['error', 5],
      'no-sequences': 'error',
    });
  });

  it('checks the @angular-eslint rule settings', () => {
    configure({ '@angular-eslint/prefer-signals': true });
    configure({ '@angular-eslint/prefer-signals': {} });
    configure({ '@angular-eslint/prefer-signals': { useTypeChecking: true } });
    configure({
      '@angular-eslint/prefer-signals': {
        preferReadonlySignalProperties: true,
        preferInputSignals: true,
        preferQuerySignals: false,
        useTypeChecking: false,
        additionalSignalCreationFunctions: [],
      },
    });
    // @ts-expect-error unprefixed angular-eslint rule name is not allowed
    configure({ 'prefer-signals': true });
    // @ts-expect-error misspelled angular-eslint rule name
    configure({ '@angular-eslint/prefer-signal': true });
    // @ts-expect-error false is not a valid setting
    configure({ '@angular-eslint/prefer-signals': false });
    // @ts-expect-error preferInputSignals must be a boolean
    configure({ '@angular-eslint/prefer-signals': { preferInputSignals: 'yes' } });
    // @ts-expect-error unknown option key
    configure({ '@angular-eslint/prefer-signals': { unknownOption: true } });

    configure({ '@angular-eslint/prefer-output-emitter-ref': true });
    configure({ '@angular-eslint/prefer-host-metadata-property': true });
    configure({ '@angular-eslint/prefer-service-decorator': true });
    configure({ '@angular-eslint/no-pipe-impure': true });
    // @ts-expect-error prefer-output-emitter-ref has no options
    configure({ '@angular-eslint/prefer-output-emitter-ref': {} });
    // @ts-expect-error false is not a valid setting
    configure({ '@angular-eslint/prefer-output-emitter-ref': false });
    // @ts-expect-error prefer-host-metadata-property has no options
    configure({ '@angular-eslint/prefer-host-metadata-property': {} });
    // @ts-expect-error false is not a valid setting
    configure({ '@angular-eslint/prefer-host-metadata-property': false });
    // @ts-expect-error prefer-service-decorator has no options
    configure({ '@angular-eslint/prefer-service-decorator': {} });
    // @ts-expect-error false is not a valid setting
    configure({ '@angular-eslint/prefer-service-decorator': false });
    // @ts-expect-error no-pipe-impure has no options
    configure({ '@angular-eslint/no-pipe-impure': {} });
    // @ts-expect-error false is not a valid setting
    configure({ '@angular-eslint/no-pipe-impure': false });
  });

  it('returns a flat config object', () => {
    expectTypeOf(configure({})).toEqualTypeOf<Linter.Config>();
  });
});

describe('settings derived from rule definitions', () => {
  type Settings = ConfigureSettings<typeof tsRules, CoreRuleName, AngularEslintRuleName>;

  it('allows only true for a rule without options', () => {
    expectTypeOf<Settings['if-only-at-start']>().toEqualTypeOf<true | undefined>();
  });

  it('allows true or the first option for a rule with options', () => {
    expectTypeOf<Settings['max-function-lines']>().toEqualTypeOf<
      true | { maxLines?: number } | undefined
    >();
    expectTypeOf<Settings['max-directory-entries']>().toEqualTypeOf<
      true | { maxEntries?: number } | undefined
    >();
  });

  it('allows only true for a core rule without options', () => {
    expectTypeOf<Settings['no-nested-ternary']>().toEqualTypeOf<true | undefined>();
  });

  it('allows true or the first option for a core rule with options', () => {
    expectTypeOf<CoreRuleSetting<'max-depth'>>().toEqualTypeOf<
      true | number | { maximum?: number; max?: number }
    >();
  });

  it('allows true or a partial first option for an @angular-eslint rule', () => {
    expectTypeOf<Settings['@angular-eslint/prefer-signals']>().toEqualTypeOf<
      | true
      | {
          preferReadonlySignalProperties?: boolean;
          preferInputSignals?: boolean;
          preferQuerySignals?: boolean;
          useTypeChecking?: boolean;
          additionalSignalCreationFunctions?: string[];
        }
      | undefined
    >();
    expectTypeOf<Settings['@angular-eslint/prefer-output-emitter-ref']>().toEqualTypeOf<true | undefined>();
    expectTypeOf<Settings['@angular-eslint/prefer-host-metadata-property']>().toEqualTypeOf<
      true | undefined
    >();
    expectTypeOf<Settings['@angular-eslint/prefer-service-decorator']>().toEqualTypeOf<true | undefined>();
    expectTypeOf<Settings['@angular-eslint/no-pipe-impure']>().toEqualTypeOf<true | undefined>();
  });

  it('keeps plugin rule names and core rule names apart', () => {
    expectTypeOf<Extract<keyof typeof rules, CoreRuleName>>().toBeNever();
    expect(coreRules.filter((name) => name in rules)).toEqual([]);
  });

  it('only accepts known rule names', () => {
    expectTypeOf<keyof Settings>().toEqualTypeOf<
      | 'call-or-pass'
      | 'if-only-at-start'
      | 'max-directory-entries'
      | 'max-function-lines'
      | 'no-change-hooks'
      | 'no-class-inheritance'
      | 'no-custom-pipe'
      | 'no-declarable-accessor'
      | 'no-declarable-http-client'
      | 'no-declarable-hidden-member'
      | 'no-declarable-suffix'
      | 'no-else'
      | 'no-extra-exports'
      | 'no-inline-styles'
      | 'no-inline-union'
      | 'no-legacy-animations'
      | 'no-legacy-forms'
      | 'no-legacy-http'
      | 'no-pipe-injection'
      | 'no-switch'
      | 'no-template-url'
      | 'readonly-framework-field'
      | 'no-nested-ternary'
      | 'complexity'
      | 'no-sequences'
      | '@angular-eslint/prefer-signals'
      | '@angular-eslint/prefer-output-emitter-ref'
      | '@angular-eslint/prefer-host-metadata-property'
      | '@angular-eslint/prefer-service-decorator'
      | '@angular-eslint/no-pipe-impure'
    >();
  });
});

describe('defaults', () => {
  const pluginRuleKeys = Object.keys(tsRules).map((name) => `stoic-angular/${name}`);
  const angularEslintRuleKeys = angularEslintRules.map((name) => `@angular-eslint/${name}`);
  const allKeys = [...pluginRuleKeys, ...coreRules, ...angularEslintRuleKeys].sort();

  it('enables max-directory-entries by default, accepts options, and allows opting out', () => {
    expect(defaults().rules).toHaveProperty(['stoic-angular/max-directory-entries'], 'error');
    expect(defaults({ 'max-directory-entries': { maxEntries: 5 } }).rules).toHaveProperty(
      ['stoic-angular/max-directory-entries'],
      ['error', { maxEntries: 5 }],
    );
    expect(defaults({ 'max-directory-entries': false }).rules).not.toHaveProperty([
      'stoic-angular/max-directory-entries',
    ]);
  });

  it('enables no-declarable-http-client by default and allows opting out', () => {
    expect(defaults().rules).toHaveProperty(['stoic-angular/no-declarable-http-client'], 'error');
    expect(defaults({ 'no-declarable-http-client': false }).rules).not.toHaveProperty([
      'stoic-angular/no-declarable-http-client',
    ]);
  });

  it('includes no-custom-pipe', () => {
    expect(defaults().rules).toHaveProperty(['stoic-angular/no-custom-pipe'], 'error');
  });

  it('includes no-inline-union', () => {
    expect(defaults().rules).toHaveProperty(['stoic-angular/no-inline-union'], 'error');
  });

  it('enables no-legacy-http by default and accepts false to omit it', () => {
    const rule = 'stoic-angular/no-legacy-http';
    expect(defaults().rules).toHaveProperty([rule], 'error');
    expect(defaults({ 'no-legacy-http': false }).rules).not.toHaveProperty([rule]);
  });

  it('is exposed on the plugin object', () => {
    expect(plugin.defaults).toBe(defaults);
  });

  it('registers the plugins and enables every plugin rule, core rule, and @angular-eslint rule as error', () => {
    const config = defaults();
    expect(config.plugins?.['stoic-angular']).toBe(plugin);
    expect(config.plugins?.['@angular-eslint']).toBe(angularEslintPlugin);
    expect(Object.keys(config.rules ?? {}).sort()).toEqual(allKeys);
    expect(Object.values(config.rules ?? {}).every((value) => value === 'error')).toBe(true);
  });

  it('writes core rules without the plugin prefix', () => {
    for (const name of coreRules) {
      expect(defaults().rules).toHaveProperty([name], 'error');
      expect(defaults().rules).not.toHaveProperty([`stoic-angular/${name}`]);
    }
  });

  it('treats an empty object and true like no override', () => {
    expect(defaults({})).toEqual(defaults());
    expect(
      defaults({
        'no-else': true,
        'no-nested-ternary': true,
        '@angular-eslint/prefer-signals': true,
        '@angular-eslint/prefer-output-emitter-ref': true,
        '@angular-eslint/prefer-host-metadata-property': true,
        '@angular-eslint/prefer-service-decorator': true,
        '@angular-eslint/no-pipe-impure': true,
      }),
    ).toEqual(defaults());
  });

  it('replaces the options of the rule that is overridden', () => {
    const config = defaults({ 'max-function-lines': { maxLines: 8 } });
    expect(config.rules?.['stoic-angular/max-function-lines']).toEqual(['error', { maxLines: 8 }]);
    expect(config.rules?.['stoic-angular/no-else']).toBe('error');
    expect(Object.keys(config.rules ?? {}).sort()).toEqual(allKeys);
  });

  it('replaces the options of @angular-eslint/prefer-signals when overridden', () => {
    const options = { useTypeChecking: true };
    const config = defaults({ '@angular-eslint/prefer-signals': options });
    expect(config.plugins?.['@angular-eslint']).toBe(angularEslintPlugin);
    expect(config.rules?.['@angular-eslint/prefer-signals']).toEqual(['error', options]);
  });

  it('leaves a rule out of rules for false, without writing off', () => {
    const config = defaults({ 'no-else': false, 'no-nested-ternary': false });
    expect(config.rules).not.toHaveProperty(['stoic-angular/no-else']);
    expect(config.rules).not.toHaveProperty(['no-nested-ternary']);
    expect(Object.values(config.rules ?? {})).not.toContain('off');
    expect(Object.keys(config.rules ?? {}).sort()).toEqual(
      allKeys.filter((key) => key !== 'stoic-angular/no-else' && key !== 'no-nested-ternary'),
    );
  });

  it('does not register @angular-eslint when all @angular-eslint rules are false', () => {
    const config = defaults({
      '@angular-eslint/prefer-signals': false,
      '@angular-eslint/prefer-output-emitter-ref': false,
      '@angular-eslint/prefer-host-metadata-property': false,
      '@angular-eslint/prefer-service-decorator': false,
      '@angular-eslint/no-pipe-impure': false,
    });
    expect(config.plugins?.['@angular-eslint']).toBeUndefined();
    for (const key of angularEslintRuleKeys) {
      expect(config.rules).not.toHaveProperty([key]);
    }
    expect(Object.values(config.rules ?? {})).not.toContain('off');
    expect(Object.keys(config.rules ?? {}).sort()).toEqual(
      allKeys.filter((key) => !key.startsWith('@angular-eslint/')),
    );
  });

  it('keeps @angular-eslint registered when only some @angular-eslint rules are false', () => {
    const config = defaults({ '@angular-eslint/no-pipe-impure': false });
    expect(config.plugins?.['@angular-eslint']).toBe(angularEslintPlugin);
    expect(config.rules).not.toHaveProperty(['@angular-eslint/no-pipe-impure']);
    expect(config.rules).toHaveProperty(['@angular-eslint/prefer-output-emitter-ref'], 'error');
  });

  it('does not change configure', () => {
    expect(() => configure({})).not.toThrow();
    expect(configure({}).rules).toEqual({});
  });
});

describe('defaults overrides types', () => {
  it('accepts true, the first option and false', () => {
    defaults();
    defaults({});
    defaults({ 'no-else': false });
    defaults({ 'no-else': true });
    defaults({ 'max-function-lines': { maxLines: 8 }, 'no-nested-ternary': false });
    defaults({ 'max-directory-entries': true });
    defaults({ 'max-directory-entries': false });
    defaults({ 'max-directory-entries': { maxEntries: 5 } });
    defaults({ 'no-else': false, 'max-function-lines': { maxLines: 8 } });
    defaults({ '@angular-eslint/prefer-signals': false });
    defaults({ '@angular-eslint/prefer-signals': true });
    defaults({ '@angular-eslint/prefer-signals': { useTypeChecking: true } });
    defaults({
      '@angular-eslint/prefer-signals': {
        preferReadonlySignalProperties: true,
        preferInputSignals: true,
        preferQuerySignals: true,
        useTypeChecking: false,
        additionalSignalCreationFunctions: [],
      },
    });
    defaults({ '@angular-eslint/prefer-output-emitter-ref': true });
    defaults({ '@angular-eslint/prefer-output-emitter-ref': false });
    defaults({ '@angular-eslint/prefer-host-metadata-property': true });
    defaults({ '@angular-eslint/prefer-host-metadata-property': false });
    defaults({ '@angular-eslint/prefer-service-decorator': true });
    defaults({ '@angular-eslint/prefer-service-decorator': false });
    defaults({ '@angular-eslint/no-pipe-impure': true });
    defaults({ '@angular-eslint/no-pipe-impure': false });
  });

  it('rejects unknown names and invalid options', () => {
    // @ts-expect-error unknown rule name
    defaults({ 'no-such-rule': false });
    // @ts-expect-error a core rule that is not listed in coreRules
    defaults({ 'no-new': false });
    // @ts-expect-error misspelled angular-eslint rule name
    defaults({ '@angular-eslint/prefer-signal': false });
    // @ts-expect-error preferInputSignals must be a boolean
    defaults({ '@angular-eslint/prefer-signals': { preferInputSignals: 'yes' } });
    // @ts-expect-error prefer-output-emitter-ref has no options
    defaults({ '@angular-eslint/prefer-output-emitter-ref': {} });
    // @ts-expect-error prefer-host-metadata-property has no options
    defaults({ '@angular-eslint/prefer-host-metadata-property': {} });
    // @ts-expect-error prefer-service-decorator has no options
    defaults({ '@angular-eslint/prefer-service-decorator': {} });
    // @ts-expect-error no-pipe-impure has no options
    defaults({ '@angular-eslint/no-pipe-impure': {} });
    // @ts-expect-error maxLines must be a number
    defaults({ 'max-function-lines': { maxLines: 'eight' } });
    // @ts-expect-error maxEntries must be a number
    defaults({ 'max-directory-entries': { maxEntries: 'five' } });
    // @ts-expect-error unknown option key
    defaults({ 'max-directory-entries': { maxEntry: 5 } });
    // @ts-expect-error no-else has no options
    defaults({ 'no-else': {} });
  });

  it('returns a flat config object', () => {
    expectTypeOf(defaults()).toEqualTypeOf<Linter.Config>();
  });

  it('adds false to the settings of configure', () => {
    type Overrides = DefaultsOverrides<typeof tsRules, CoreRuleName, AngularEslintRuleName>;
    expectTypeOf<Overrides['no-else']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<Overrides['max-function-lines']>().toEqualTypeOf<
      boolean | { maxLines?: number } | undefined
    >();
    expectTypeOf<Overrides['max-directory-entries']>().toEqualTypeOf<
      boolean | { maxEntries?: number } | undefined
    >();
    expectTypeOf<Overrides['no-nested-ternary']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<Overrides['@angular-eslint/prefer-signals']>().toEqualTypeOf<
      | boolean
      | {
          preferReadonlySignalProperties?: boolean;
          preferInputSignals?: boolean;
          preferQuerySignals?: boolean;
          useTypeChecking?: boolean;
          additionalSignalCreationFunctions?: string[];
        }
      | undefined
    >();
    expectTypeOf<Overrides['@angular-eslint/prefer-output-emitter-ref']>().toEqualTypeOf<
      boolean | undefined
    >();
    expectTypeOf<Overrides['@angular-eslint/prefer-host-metadata-property']>().toEqualTypeOf<
      boolean | undefined
    >();
    expectTypeOf<Overrides['@angular-eslint/prefer-service-decorator']>().toEqualTypeOf<
      boolean | undefined
    >();
    expectTypeOf<Overrides['@angular-eslint/no-pipe-impure']>().toEqualTypeOf<boolean | undefined>();
  });

  it('only accepts the same rule names as configure', () => {
    expectTypeOf<keyof DefaultsOverrides<typeof tsRules, CoreRuleName, AngularEslintRuleName>>().toEqualTypeOf<
      keyof ConfigureSettings<typeof tsRules, CoreRuleName, AngularEslintRuleName>
    >();
  });
});

describe('templateDefaults', () => {
  const templateRuleKeys = [
    ...Object.keys(templateRules).map((name) => `stoic-angular/${name}`),
    ...angularEslintTemplateRules.map((name) => `@angular-eslint/template/${name}`),
  ];

  it('is exposed on the plugin object', () => {
    expect(plugin.templateDefaults).toBe(templateDefaults);
  });

  it('registers the plugins and enables every template rule as error without a files key', () => {
    const config = templateDefaults();
    expect(config.files).toBeUndefined();
    expect(config.plugins?.['stoic-angular']).toBe(plugin);
    expect(config.plugins?.['@angular-eslint/template']).toBe(angularEslintTemplatePlugin);
    expect(config.plugins?.['@angular-eslint']).toBeUndefined();
    expect(Object.keys(config.rules ?? {}).sort()).toEqual([...templateRuleKeys].sort());
    expect(config.rules?.['stoic-angular/require-form-root']).toBe('error');
    expect(config.rules?.['@angular-eslint/template/prefer-self-closing-tags']).toBe('error');
  });

  it('treats an empty object and true like no override', () => {
    expect(templateDefaults({})).toEqual(templateDefaults());
    expect(
      templateDefaults({
        'require-form-root': true,
        '@angular-eslint/template/prefer-self-closing-tags': true,
      }),
    ).toEqual(templateDefaults());
  });

  it('leaves require-form-root out of rules for false, without writing off', () => {
    const config = templateDefaults({ 'require-form-root': false });
    expect(config.plugins?.['stoic-angular']).toBe(plugin);
    expect(config.rules).toEqual({ '@angular-eslint/template/prefer-self-closing-tags': 'error' });
  });

  it('leaves an @angular-eslint/template rule out and omits its plugin when set to false, without writing off', () => {
    const config = templateDefaults({ '@angular-eslint/template/prefer-self-closing-tags': false });
    expect(config.plugins?.['@angular-eslint/template']).toBeUndefined();
    expect(config.rules).toEqual({ 'stoic-angular/require-form-root': 'error' });
  });

  it('enables nothing when every rule is false', () => {
    const config = templateDefaults({
      'require-form-root': false,
      '@angular-eslint/template/prefer-self-closing-tags': false,
    });
    expect(config.rules).toEqual({});
  });

  it('does not add template rules to defaults or configure', () => {
    expect(defaults().rules).not.toHaveProperty(['stoic-angular/require-form-root']);
    expect(defaults().rules).not.toHaveProperty(['@angular-eslint/template/prefer-self-closing-tags']);
    expect(defaults().plugins?.['@angular-eslint/template']).toBeUndefined();
    expect(configure({}).plugins?.['@angular-eslint/template']).toBeUndefined();
  });

  it('registers require-form-root in the plugin rules', () => {
    expect(plugin.rules['require-form-root']).toBe(templateRules['require-form-root']);
    expect(Object.keys(rules).sort()).toEqual(
      [...Object.keys(tsRules), ...Object.keys(templateRules), ...Object.keys(cssRules)].sort(),
    );
  });
});

describe('templateDefaults overrides types', () => {
  it('accepts true and false', () => {
    templateDefaults();
    templateDefaults({});
    templateDefaults({ 'require-form-root': true });
    templateDefaults({ 'require-form-root': false });
    templateDefaults({ '@angular-eslint/template/prefer-self-closing-tags': true });
    templateDefaults({ '@angular-eslint/template/prefer-self-closing-tags': false });
  });

  it('rejects unknown names and invalid options', () => {
    // @ts-expect-error unprefixed template rule name is not allowed
    templateDefaults({ 'prefer-self-closing-tags': true });
    // @ts-expect-error misspelled template rule name
    templateDefaults({ '@angular-eslint/template/prefer-self-closing-tag': true });
    // @ts-expect-error unknown template rule name
    templateDefaults({ '@angular-eslint/template/no-such-rule': false });
    // @ts-expect-error prefer-self-closing-tags has no options
    templateDefaults({ '@angular-eslint/template/prefer-self-closing-tags': {} });
    // @ts-expect-error require-form-root has no options
    templateDefaults({ 'require-form-root': {} });
    // @ts-expect-error the plugin rule is keyed without the stoic-angular prefix
    templateDefaults({ 'stoic-angular/require-form-root': false });
    // @ts-expect-error a TypeScript rule is not a template rule
    templateDefaults({ 'no-else': false });
  });

  it('keeps require-form-root out of configure and defaults', () => {
    // @ts-expect-error require-form-root needs the template parser and is enabled by templateDefaults
    configure({ 'require-form-root': true });
    // @ts-expect-error require-form-root needs the template parser and is enabled by templateDefaults
    defaults({ 'require-form-root': false });
  });

  it('returns a flat config object', () => {
    expectTypeOf(templateDefaults()).toEqualTypeOf<Linter.Config>();
  });

  it('derives the setting types from the rule definitions and @angular-eslint/eslint-plugin-template', () => {
    type Overrides = TemplateDefaultsOverrides<AngularEslintTemplateRuleName, typeof templateRules>;
    expectTypeOf<Overrides['require-form-root']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<
      Overrides['@angular-eslint/template/prefer-self-closing-tags']
    >().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<keyof Overrides>().toEqualTypeOf<
      'require-form-root' | '@angular-eslint/template/prefer-self-closing-tags'
    >();
  });

  it('keeps the single type argument form of TemplateDefaultsOverrides', () => {
    type Overrides = TemplateDefaultsOverrides<AngularEslintTemplateRuleName>;
    expectTypeOf<keyof Overrides>().toEqualTypeOf<'@angular-eslint/template/prefer-self-closing-tags'>();
  });
});

describe('cssDefaults', () => {
  const eslintCssDefaults = Object.fromEntries(eslintCssRules.map((name) => [`css/${name}`, 'error']));

  it('is exposed on the plugin object', () => {
    expect(plugin.cssDefaults).toBe(cssDefaults);
  });

  it('enables every plugin CSS rule and every chosen @eslint/css rule as error without files or language', () => {
    const config = cssDefaults();
    expect(config.files).toBeUndefined();
    expect(config.language).toBeUndefined();
    expect(config.rules).toEqual({
      ...Object.fromEntries(Object.keys(cssRules).map((name) => [`stoic-angular/${name}`, 'error'])),
      ...eslintCssDefaults,
    });
    expect(config.rules?.['stoic-angular/no-hardcoded-color']).toBe('error');
    expect(config.rules?.['stoic-angular/no-hardcoded-length']).toBe('error');
    expect(config.rules?.['css/use-layers']).toBe('error');
    expect(config.rules?.['css/no-important']).toBe('error');
  });

  it('registers only stoic-angular, not the css plugin', () => {
    const config = cssDefaults();
    expect(Object.keys(config.plugins ?? {})).toEqual(['stoic-angular']);
    expect(config.plugins?.['stoic-angular']).toBe(plugin);
  });

  it('treats an empty object and true like no override', () => {
    expect(cssDefaults({})).toEqual(cssDefaults());
    expect(
      cssDefaults({
        'no-hardcoded-color': true,
        'no-hardcoded-length': true,
        'css/use-layers': true,
        'css/no-important': true,
      }),
    ).toEqual(cssDefaults());
  });

  it('leaves a rule out of rules for false, without writing off', () => {
    expect(cssDefaults({ 'no-hardcoded-color': false }).rules).toEqual({
      'stoic-angular/no-hardcoded-length': 'error',
      ...eslintCssDefaults,
    });
    expect(cssDefaults({ 'no-hardcoded-length': false }).rules).toEqual({
      'stoic-angular/no-hardcoded-color': 'error',
      ...eslintCssDefaults,
    });
    expect(cssDefaults({ 'css/use-layers': false }).rules).not.toHaveProperty(['css/use-layers']);
    expect(cssDefaults({ 'css/no-important': false }).rules).not.toHaveProperty(['css/no-important']);
    const config = cssDefaults({
      'no-hardcoded-color': false,
      'no-hardcoded-length': false,
      'css/use-layers': false,
      'css/no-important': false,
    });
    expect(config.plugins?.['stoic-angular']).toBe(plugin);
    expect(config.rules).toEqual({});
  });

  it('passes the options of css/use-layers', () => {
    const config = cssDefaults({ 'css/use-layers': { allowUnnamedLayers: true, layerNamePattern: '^app-' } });
    expect(config.rules?.['css/use-layers']).toEqual(['error', { allowUnnamedLayers: true, layerNamePattern: '^app-' }]);
    expect(config.rules?.['css/no-important']).toBe('error');
  });

  it('does not add CSS rules to defaults, configure or templateDefaults', () => {
    for (const config of [defaults(), templateDefaults()]) {
      expect(config.rules).not.toHaveProperty(['stoic-angular/no-hardcoded-color']);
      expect(config.rules).not.toHaveProperty(['stoic-angular/no-hardcoded-length']);
      expect(config.rules).not.toHaveProperty(['css/use-layers']);
      expect(config.rules).not.toHaveProperty(['css/no-important']);
    }
  });

  it('registers CSS rules in the plugin rules', () => {
    expect(plugin.rules['no-hardcoded-color']).toBe(cssRules['no-hardcoded-color']);
    expect(plugin.rules['no-hardcoded-length']).toBe(cssRules['no-hardcoded-length']);
  });
});

describe('cssDefaults overrides types', () => {
  it('accepts true, false and the options of css/use-layers', () => {
    cssDefaults();
    cssDefaults({});
    cssDefaults({ 'no-hardcoded-color': true, 'no-hardcoded-length': true });
    cssDefaults({ 'no-hardcoded-color': false, 'no-hardcoded-length': false });
    cssDefaults({ 'css/use-layers': true, 'css/no-important': true });
    cssDefaults({ 'css/use-layers': false, 'css/no-important': false });
    cssDefaults({ 'css/use-layers': {} });
    cssDefaults({
      'css/use-layers': { allowUnnamedLayers: true, requireImportLayers: false, layerNamePattern: '^app-' },
    });
  });

  it('rejects unknown names and options', () => {
    // @ts-expect-error no-hardcoded-color has no options
    cssDefaults({ 'no-hardcoded-color': {} });
    // @ts-expect-error no-hardcoded-length has no options
    cssDefaults({ 'no-hardcoded-length': {} });
    // @ts-expect-error the plugin rule is keyed without the stoic-angular prefix
    cssDefaults({ 'stoic-angular/no-hardcoded-color': false });
    // @ts-expect-error the plugin rule is keyed without the stoic-angular prefix
    cssDefaults({ 'stoic-angular/no-hardcoded-length': false });
    // @ts-expect-error a TypeScript rule is not a CSS rule
    cssDefaults({ 'no-else': false });
    // @ts-expect-error a template rule is not a CSS rule
    cssDefaults({ 'require-form-root': false });
    // @ts-expect-error an @eslint/css rule is keyed with the css/ prefix
    cssDefaults({ 'use-layers': false });
    // @ts-expect-error only the chosen @eslint/css rules are accepted
    cssDefaults({ 'css/no-empty-blocks': false });
    // @ts-expect-error css/no-important has no options
    cssDefaults({ 'css/no-important': {} });
    // @ts-expect-error css/use-layers has no option named allowUnlayered
    cssDefaults({ 'css/use-layers': { allowUnlayered: true } });
    // @ts-expect-error layerNamePattern is a string
    cssDefaults({ 'css/use-layers': { layerNamePattern: /^app-/ } });
  });

  it('keeps CSS rules and the @eslint/css rules out of configure, defaults and templateDefaults', () => {
    // @ts-expect-error no-hardcoded-color needs the css/css language and is enabled by cssDefaults
    configure({ 'no-hardcoded-color': true });
    // @ts-expect-error no-hardcoded-color needs the css/css language and is enabled by cssDefaults
    defaults({ 'no-hardcoded-color': false });
    // @ts-expect-error no-hardcoded-color needs the css/css language and is enabled by cssDefaults
    templateDefaults({ 'no-hardcoded-color': false });
    // @ts-expect-error no-hardcoded-length needs the css/css language and is enabled by cssDefaults
    configure({ 'no-hardcoded-length': true });
    // @ts-expect-error no-hardcoded-length needs the css/css language and is enabled by cssDefaults
    defaults({ 'no-hardcoded-length': false });
    // @ts-expect-error no-hardcoded-length needs the css/css language and is enabled by cssDefaults
    templateDefaults({ 'no-hardcoded-length': false });
    // @ts-expect-error css/use-layers needs the css/css language and is enabled by cssDefaults
    configure({ 'css/use-layers': true });
    // @ts-expect-error css/no-important needs the css/css language and is enabled by cssDefaults
    defaults({ 'css/no-important': false });
    // @ts-expect-error css/use-layers needs the css/css language and is enabled by cssDefaults
    templateDefaults({ 'css/use-layers': false });
  });

  it('returns a flat config object', () => {
    expectTypeOf(cssDefaults()).toEqualTypeOf<Linter.Config>();
  });

  it('derives the setting types of the plugin CSS rules from the rule definitions', () => {
    type Overrides = CssDefaultsOverrides<typeof cssRules>;
    expectTypeOf<Overrides['no-hardcoded-color']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<Overrides['no-hardcoded-length']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<keyof Overrides>().toEqualTypeOf<'no-hardcoded-color' | 'no-hardcoded-length'>();
  });

  it('keys the chosen @eslint/css rules by their full names', () => {
    type Overrides = CssDefaultsOverrides<typeof cssRules, EslintCssRuleName>;
    expectTypeOf<keyof Overrides>().toEqualTypeOf<
      'no-hardcoded-color' | 'no-hardcoded-length' | 'css/use-layers' | 'css/no-important'
    >();
    expectTypeOf<Overrides['css/no-important']>().toEqualTypeOf<boolean | undefined>();
  });

  it('keeps EslintCssRuleOptions in sync with the rule schemas of @eslint/css', () => {
    type SchemaValue<Property> = Property extends { type: 'boolean' }
      ? boolean
      : Property extends { type: 'string' }
        ? string
        : never;
    type SchemaOption<Rule> = Rule extends { meta: { schema: readonly (infer Item)[] } }
      ? Item extends { properties: infer Properties }
        ? { [Key in keyof Properties]?: SchemaValue<Properties[Key]> }
        : never
      : never;
    type CssPluginRules = (typeof css)['rules'];
    expectTypeOf<EslintCssRuleOptions>().toEqualTypeOf<{
      [Name in EslintCssRuleName]: SchemaOption<CssPluginRules[Name]>;
    }>();
  });
});
