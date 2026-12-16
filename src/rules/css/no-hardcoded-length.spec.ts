import css from '@eslint/css';
import { RuleTester } from 'eslint';
import { describe, it } from 'vitest';
import { noHardcodedLength } from './no-hardcoded-length';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({ plugins: { css }, language: 'css/css' });

function errorsFor(...values: string[]) {
  return values.map((value) => ({ messageId: 'noHardcodedLength', data: { value } }));
}

function namedSizeErrorsFor(...values: string[]) {
  return values.map((value) => ({ messageId: 'noNamedSize', data: { value } }));
}

tester.run('no-hardcoded-length', noHardcodedLength, {
  valid: [
    { name: 'A var() reference', code: 'a { margin: var(--space-md); }' },
    { name: 'A var() reference with a var() fallback', code: 'a { margin: var(--space-md, var(--fallback)); }' },
    { name: 'Length literals in custom property declarations', code: ':root { --space: 8px; --radius: 0.5rem; --neg: -4px; }' },
    { name: 'A length literal in a var() fallback inside a custom property declaration', code: ':root { --space: var(--override, 8px); }' },
    { name: 'A nested var() fallback inside a custom property declaration', code: ':root { --space: var(--a, var(--b, 1rem)); }' },
    { name: 'A {} block in a custom property with length literals', code: ':root { --a: { margin: 8px; padding: 1rem }; }' },
    { name: 'An empty {} block in a custom property', code: ':root { --a: {}; }' },
    {
      name: 'The initial-value descriptor of @property with a length literal',
      code: '@property --gap { syntax: "<length>"; inherits: false; initial-value: 8px; }',
    },
    { name: 'Zero without a unit', code: 'a { margin: 0; padding: 0 0 0 0; border-width: 0; }' },
    { name: 'Zero with a length unit', code: 'a { margin: 0px; padding: 0.0rem; top: -0px; left: +0em; right: .0ch; }' },
    {
      name: 'Percentages, time, angle, resolution, flex, and unitless numbers',
      code: 'a { width: 50%; transition-duration: 200ms; animation-delay: 1.5s; transform: rotate(45deg); grid-template-columns: 1fr 2fr; line-height: 1.5; z-index: 10; opacity: 0.5; }',
    },
    {
      name: '@media resolution query and unitless font weights',
      code: '@media (min-resolution: 2dppx) { a { font-weight: 700; } }',
    },
    {
      name: 'Viewport-percentage units of CSS Values 4',
      code: 'a { width: 100vw; height: 100vh; inline-size: 50vi; block-size: 50vb; min-width: 10vmin; max-width: 90vmax; }',
    },
    {
      name: 'Small, large, and dynamic viewport units',
      code: 'a { height: 100svh; width: 100svw; inline-size: 50svi; block-size: 50svb; min-height: 10svmin; max-height: 90svmax; }',
    },
    {
      name: 'Large and dynamic viewport variants',
      code: 'a { height: 100lvh; width: 100lvw; inline-size: 50lvi; block-size: 50lvb; min-height: 10lvmin; max-height: 90lvmax; padding-top: 5dvh; padding-left: 5dvw; margin-inline: 2dvi; margin-block: 2dvb; font-size: 4dvmin; max-inline-size: 80dvmax; }',
    },
    {
      name: 'Container query units',
      code: 'a { width: 50cqw; height: 50cqh; inline-size: 80cqi; block-size: 40cqb; font-size: 4cqmin; max-width: 90cqmax; }',
    },
    {
      name: 'Viewport and container units in uppercase',
      code: 'a { width: 100VW; height: 100DVH; inline-size: 50CQW; }',
    },
    {
      name: 'Math functions with var(), unitless numbers, percentages, viewport units, and zero lengths',
      code: 'a { width: calc(var(--s) * 2); height: calc(100vh - var(--header)); margin: calc(var(--a) + 50%); padding: clamp(0px, var(--fluid), 100vw); }',
    },
    { name: 'A var() shorthand with no hardcoded lengths', code: 'a { border: var(--w) solid var(--c); font: var(--fs)/1.5 serif; margin: 0 var(--space); }' },
    {
      name: 'CSS-wide keywords and intrinsic sizing keywords',
      code: 'a { width: auto; height: fit-content; max-width: max-content; min-width: min-content; margin: inherit; padding: initial; gap: unset; border-width: revert; font-size: revert-layer; }',
    },
    { name: 'A string named like a size keyword in a custom property declaration', code: ':root { --label: "small"; --size: \'thin\'; }' },
    { name: 'A url() named like a size keyword in a custom property declaration', code: ':root { --icon: url(small.svg); --border: url(#thick); }' },
    { name: 'A string that looks like a length', code: 'a::before { content: "16px small"; }' },
    { name: 'A url() with digits and units', code: 'a { background-image: url(16px-small.svg); }' },
    { name: 'animation-name named like a size keyword', code: 'a { animation-name: small; }' },
    { name: 'grid-area named like a size keyword', code: 'a { grid-area: medium; }' },
    { name: 'font-family named like a size keyword', code: 'a { font-family: Small, sans-serif; }' },
    { name: 'font shorthand with a font-family named like a size keyword', code: 'a { font: var(--fs)/1.5 Thin, sans-serif; }' },
    { name: 'An identifier named like a size keyword next to var() in a property without size keywords', code: 'a { animation-name: var(--a), small; grid-area: var(--area, medium); }' },
    { name: 'A media query length condition in the prelude is not checked', code: '@media (min-width: 768px) { a { width: var(--w); } }' },
    { name: 'A container query length condition in the prelude is not checked', code: '@container (width > 400px) { a { padding: var(--p); } }' },
    { name: 'A container style query in the prelude is not checked', code: '@container style(--gap: small) { a { gap: var(--gap); } }' },
    { name: 'A feature query in the prelude is not checked', code: '@supports (width: 10px) { a { width: var(--w); } }' },
    {
      name: 'An inline disable comment with a reason',
      code: [
        'a {',
        '  /* eslint-disable-next-line rule-to-test/no-hardcoded-length -- hairline border for print media */',
        '  border-width: 1px;',
        '}',
      ].join('\n'),
    },
  ],
  invalid: [
    { name: 'px unit', code: 'a { margin: 16px; }', errors: errorsFor('16px') },
    { name: 'rem and em units', code: 'a { padding: 1.5rem 2em; }', errors: errorsFor('1.5rem', '2em') },
    {
      name: 'Other font-relative and absolute length units',
      code: 'a { width: 10ex; height: 2rex; inline-size: 3cap; block-size: 4rcap; max-width: 5ch; min-width: 6rch; font-size: 1ic; line-height: 2ric; margin: 1lh; padding: 2rlh; left: 1cm; top: 2mm; right: 3q; bottom: 1in; letter-spacing: 1pt; word-spacing: 1pc; }',
      errors: errorsFor(
        '10ex',
        '2rex',
        '3cap',
        '4rcap',
        '5ch',
        '6rch',
        '1ic',
        '2ric',
        '1lh',
        '2rlh',
        '1cm',
        '2mm',
        '3q',
        '1in',
        '1pt',
        '1pc',
      ),
    },
    { name: 'Length units in uppercase and mixed case', code: 'a { width: 10PX; height: 2Rem; }', errors: errorsFor('10PX', '2Rem') },
    { name: 'Negative lengths', code: 'a { margin: -8px; text-indent: -1.5rem; }', errors: errorsFor('-8px', '-1.5rem') },
    { name: 'Positive signed length', code: 'a { top: +4px; }', errors: errorsFor('+4px') },
    { name: 'Mixed zero and non-zero lengths in a shorthand', code: 'a { margin: 0 8px; padding: 0px 1rem; }', errors: errorsFor('8px', '1rem') },
    { name: 'Border shorthand with hardcoded length and var() color', code: 'a { border: 1px solid var(--c); }', errors: errorsFor('1px') },
    { name: 'Font shorthand with hardcoded length', code: 'a { font: 14px/1.5 serif; }', errors: errorsFor('14px') },
    { name: 'Box-shadow with zero and non-zero lengths', code: 'a { box-shadow: 0 2px 4px var(--shadow); }', errors: errorsFor('2px', '4px') },
    { name: 'Grid-template-columns mixing fr, px, and percentage', code: 'a { grid-template-columns: 1fr 200px 50%; }', errors: errorsFor('200px') },
    { name: 'Length inside transform function', code: 'a { transform: translateX(10px); }', errors: errorsFor('10px') },
    { name: 'Length inside var() fallback of an ordinary property', code: 'a { margin: var(--s, 8px); }', errors: [{ messageId: 'noHardcodedLength', data: { value: '8px' }, line: 1, column: 22, endColumn: 25 }] },
    { name: 'Length inside nested var() fallback of an ordinary property', code: 'a { margin: var(--a, var(--b, 1.5rem)); }', errors: errorsFor('1.5rem') },
    { name: 'Length inside var() fallback in a shorthand', code: 'a { border: var(--b, 2px solid var(--c)); }', errors: errorsFor('2px') },
    { name: 'Length inside a {} block of a var() fallback', code: 'a { margin: var(--a, { x: 8px }); }', errors: [{ messageId: 'noHardcodedLength', data: { value: '8px' }, line: 1, column: 27, endColumn: 30 }] },
    {
      name: 'A var() fallback on a later line keeps its location',
      code: 'a {\n  margin:\n    var(--space,\n      12px);\n}',
      errors: [{ messageId: 'noHardcodedLength', data: { value: '12px' }, line: 4, column: 7, endLine: 4, endColumn: 11 }],
    },
    { name: 'Length inside calc() with var()', code: 'a { width: calc(var(--header) + 4px); }', errors: errorsFor('4px') },
    { name: 'Length inside calc() with viewport unit', code: 'a { height: calc(100vh - 64px); }', errors: errorsFor('64px') },
    { name: 'Lengths inside min(), max(), and clamp()', code: 'a { width: min(10px, 2rem); max-width: max(var(--a), 8px); font-size: clamp(1rem, 2vw, 3rem); }', errors: errorsFor('10px', '2rem', '8px', '1rem', '3rem') },
    { name: 'Length inside nested parentheses and math functions', code: 'a { width: calc((var(--a) + 4px) * 2); height: round(nearest, var(--h), 8px); }', errors: errorsFor('4px', '8px') },
    { name: 'Length inside var() fallback inside calc()', code: 'a { width: calc(var(--a) + var(--b, 4px)); }', errors: errorsFor('4px') },
    { name: 'Line-width keywords', code: 'a { border-width: thin; outline-width: medium; column-rule-width: thick; }', errors: errorsFor('thin', 'medium', 'thick') },
    { name: 'Line-width keyword in border shorthand and uppercase', code: 'a { border: THIN solid var(--c); outline: thick dotted var(--c); }', errors: errorsFor('THIN', 'thick') },
    {
      name: 'Absolute-size keywords',
      code: 'a { font-size: xx-small; } b { font-size: x-small; } c { font-size: small; } d { font-size: medium; } e { font-size: large; } f { font-size: x-large; } g { font-size: xx-large; } h { font-size: xxx-large; }',
      errors: errorsFor('xx-small', 'x-small', 'small', 'medium', 'large', 'x-large', 'xx-large', 'xxx-large'),
    },
    { name: 'Relative-size keywords', code: 'a { font-size: larger; } b { font-size: smaller; }', errors: errorsFor('larger', 'smaller') },
    { name: 'Size keyword in font shorthand', code: 'a { font: small/1.5 serif; }', errors: errorsFor('small') },
    { name: 'Size keyword next to var() when lexer cannot match', code: 'a { border: var(--w, thin) solid var(--c); font: var(--fs, small) sans-serif; font-size: var(--s, larger); }', errors: errorsFor('thin', 'small', 'larger') },
    { name: 'Size keyword in custom property declaration', code: ':root { --border-w: thin; --font-s: SMALL; --rel: larger; }', errors: namedSizeErrorsFor('thin', 'SMALL', 'larger') },
    { name: 'Size keyword in a shorthand custom property declaration', code: ':root { --border: medium solid #000; }', errors: namedSizeErrorsFor('medium') },
    { name: 'Size keyword in var() fallback inside a custom property declaration', code: ':root { --size: var(--fallback, xx-large); }', errors: namedSizeErrorsFor('xx-large') },
    {
      name: 'Size keyword in a {} block inside a custom property declaration and var() fallback',
      code: ':root { --a: { x: thick }; --b: var(--c, { y: smaller }); }',
      errors: [
        { messageId: 'noNamedSize', data: { value: 'thick' }, line: 1, column: 19, endColumn: 24 },
        { messageId: 'noNamedSize', data: { value: 'smaller' }, line: 1, column: 47, endColumn: 54 },
      ],
    },
    {
      name: 'Size keyword in @property initial-value',
      code: '@property --size { syntax: "<length>"; inherits: false; initial-value: medium; }',
      errors: namedSizeErrorsFor('medium'),
    },
    {
      name: 'Size keyword in custom property and ordinary property get one report each',
      code: 'a { --size: small; font-size: small; border-width: thin; }',
      errors: [...namedSizeErrorsFor('small'), ...errorsFor('small', 'thin')],
    },
    { name: 'With !important', code: 'a { margin: 8px !important; font-size: small !important; }', errors: errorsFor('8px', 'small') },
    { name: 'Inside @media', code: '@media (min-width: 768px) { a { padding: 16px; } }', errors: errorsFor('16px') },
    { name: 'Inside @container', code: '@container (width > 400px) { a { gap: 12px; } }', errors: errorsFor('12px') },
    { name: 'Inside @supports', code: '@supports (width: 10px) { a { width: 10px; } }', errors: errorsFor('10px') },
    { name: 'Inside @layer', code: '@layer components { a { margin: 8px; } }', errors: errorsFor('8px') },
    { name: 'In a nested rule', code: '.card { & .title { margin-top: 8px; } }', errors: errorsFor('8px') },
    { name: 'On :host', code: ':host { display: block; padding: 12px; }', errors: errorsFor('12px') },
    { name: 'Inside @page and @position-try', code: '@page { margin: 1in; } @position-try --pt { top: 10px; }', errors: errorsFor('1in', '10px') },
    { name: 'Inside @keyframes', code: '@keyframes slide { from { transform: translateX(10px); } to { transform: translateX(0); } }', errors: errorsFor('10px') },
  ],
});
