import css from '@eslint/css';
import { RuleTester } from 'eslint';
import { describe, it } from 'vitest';
import { noHardcodedColor } from './no-hardcoded-color';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({ plugins: { css }, language: 'css/css' });

function errorsFor(...values: string[]) {
  return values.map((value) => ({ messageId: 'noHardcodedColor', data: { value } }));
}

function namedErrorsFor(...values: string[]) {
  return values.map((value) => ({ messageId: 'noNamedColor', data: { value } }));
}

tester.run('no-hardcoded-color', noHardcodedColor, {
  valid: [
    { name: 'A {} block in a custom property with hex and function values', code: ':root { --a: { color: #fff; background: rgb(0 0 0) }; }' },
    { name: 'An empty {} block in a custom property', code: ':root { --a: {}; }' },
    { name: 'A var() reference', code: 'a { color: var(--accent); }' },
    { name: 'A var() reference with a var() fallback', code: 'a { color: var(--accent, var(--fallback)); }' },
    { name: 'A hex color in a custom property declaration', code: ':root { --accent: #f00; }' },
    { name: 'A color function in a custom property declaration', code: 'a { --shadow: 0 1px 2px rgb(0 0 0 / 20%); }' },
    {
      name: 'The initial-value descriptor of @property',
      code: '@property --accent { syntax: "<color>"; inherits: true; initial-value: #f00; }',
    },
    {
      name: 'color-mix() composed from var()',
      code: 'a { color: color-mix(in srgb, var(--a) 50%, var(--b)); }',
    },
    { name: 'Relative color syntax from var()', code: 'a { color: rgb(from var(--a) r g b / 50%); }' },
    { name: 'alpha() composed from var()', code: 'a { color: alpha(from var(--a) / 50%); }' },
    { name: 'light-dark() composed from var()', code: 'a { color: light-dark(var(--light), var(--dark)); }' },
    { name: 'contrast-color() of var()', code: 'a { color: contrast-color(var(--bg)); }' },
    {
      name: 'color-contrast() of var(), its earlier draft name',
      code: 'a { color: color-contrast(var(--bg) vs var(--a), var(--b)); }',
    },
    {
      name: 'color-mix() with var() colors, percentages and a hue interpolation method',
      code: 'a { color: color-mix(in oklch longer hue, var(--a) 40%, var(--b) 60%); }',
    },
    {
      name: 'Channel functions whose channels all come from var()',
      code: 'a { color: rgb(var(--r) var(--g) var(--b)); background: oklch(var(--l) var(--c) var(--h)); border-color: hsl(var(--h) var(--s) var(--l)); }',
    },
    {
      name: 'A literal alpha after / in a channel function from var()',
      code: 'a { color: oklch(var(--l) var(--c) var(--h) / 0.5); background: rgb(var(--r) var(--g) var(--b) / 50%); }',
    },
    { name: 'A var() alpha after / in a channel function from var()', code: 'a { color: rgb(var(--r) var(--g) var(--b) / var(--a)); }' },
    {
      name: 'A literal alpha in the legacy comma syntax',
      code: 'a { color: rgba(var(--r), var(--g), var(--b), 0.5); background: hsla(var(--h), var(--s), var(--l), 50%); }',
    },
    { name: 'A color space in color() with var() channels', code: 'a { color: color(display-p3 var(--r) var(--g) var(--b)); }' },
    {
      name: 'Math functions over var() or channel keywords as channels',
      code: 'a { color: hsl(calc(var(--h) + 10deg) var(--s) var(--l)); background: rgb(from var(--a) calc(r * 0.5) g b); }',
    },
    { name: 'Relative color syntax from var() in color()', code: 'a { color: color(from var(--a) srgb r g b); }' },
    { name: 'A system color as a color argument', code: 'a { color: light-dark(Canvas, var(--dark)); }' },
    {
      name: 'A channel function with literal channels in a custom property declaration',
      code: 'a { --accent: rgb(var(--x) 0 0); --mix: light-dark(var(--a), #000); }',
    },
    { name: 'A var() width with a var() color in a shorthand', code: 'a { border: var(--w) solid var(--c); }' },
    { name: 'currentColor', code: 'a { border: 1px solid currentColor; color: CURRENTCOLOR; }' },
    {
      name: 'CSS-wide keywords',
      code: 'a { color: inherit; background-color: initial; border-color: unset; outline-color: revert; fill: revert-layer; }',
    },
    { name: 'System colors', code: 'a { color: CanvasText; background-color: Canvas; border-color: ButtonBorder; }' },
    { name: 'none', code: 'a { background: none; text-shadow: none; }' },
    { name: 'transparent in a custom property declaration', code: ':root { --clear: transparent; --clear-upper: TRANSPARENT; }' },
    { name: 'currentColor in a custom property declaration', code: ':root { --ink: currentColor; }' },
    { name: 'A system color in a custom property declaration', code: ':root { --surface: Canvas; --text: CanvasText; }' },
    {
      name: 'A color function of hex colors in a custom property declaration',
      code: ':root { --mix: color-mix(in srgb, #f00 50%, #00f); --dark: light-dark(#fff, #000); }',
    },
    { name: 'A hex var() fallback inside a custom property declaration', code: ':root { --accent: var(--brand, var(--base, #f00)); }' },
    { name: 'A string named like a color in a custom property declaration', code: ':root { --label: "red"; --quote: \'blue\'; }' },
    { name: 'A url() named like a color in a custom property declaration', code: ':root { --mask: url(#red); --image: url("red.svg"); --icon: url(blue.svg); }' },
    {
      name: 'transparent and currentColor in the initial-value descriptor of @property',
      code: '@property --a { syntax: "<color>"; inherits: true; initial-value: transparent; } @property --b { syntax: "<color>"; inherits: true; initial-value: currentColor; }',
    },
    { name: 'A custom property in a container style query', code: '@container style(--theme: red) { a { color: var(--a); } }' },
    { name: 'animation-name named like a color', code: 'a { animation-name: red; }' },
    { name: 'animation shorthand with a keyframes name like a color', code: 'a { animation: red 1s ease-in; }' },
    { name: 'grid-area named like a color', code: 'a { grid-area: red; }' },
    { name: 'font-family named like a color', code: 'a { font-family: Red, sans-serif; }' },
    { name: 'view-transition-name named like a color', code: 'a { view-transition-name: blue; }' },
    { name: 'container-name named like a color', code: 'a { container-name: tan; }' },
    { name: 'list-style-type named like a color', code: 'a { list-style-type: orange; }' },
    { name: 'counter-reset named like a color', code: 'a { counter-reset: green 1; }' },
    {
      name: 'An identifier named like a color next to var() in a property without <color>',
      code: 'a { animation-name: var(--a), red; }',
    },
    { name: 'A var() fallback with only variables', code: 'a { color: var(--accent, var(--fallback, var(--last))); }' },
    {
      name: 'A var() fallback with only variables in a shorthand',
      code: 'a { border: var(--border, 1px solid var(--border-color)); }',
    },
    { name: 'A literal var() fallback inside a custom property declaration', code: 'a { --accent: var(--brand, #f00); }' },
    { name: 'A url() fallback with a fragment named like a color', code: 'a { mask: var(--mask, url(#red)); }' },
    { name: 'A string fallback that looks like colors', code: 'a::before { content: var(--label, "#fff red rgb(0 0 0)"); }' },
    {
      name: 'An identifier named like a color in the fallback of a property without <color>',
      code: 'a { animation-name: var(--name, red); grid-area: var(--area, blue); }',
    },
    { name: 'A url() with a fragment', code: 'a { mask: url(#mask); }' },
    { name: 'A string that looks like a color', code: 'a::before { content: "#fff red"; }' },
    { name: 'A feature query that tests a color', code: '@supports (color: oklch(0 0 0)) { a { color: var(--a); } }' },
    { name: 'A media query on the color scheme', code: '@media (prefers-color-scheme: dark) { a { color: var(--a); } }' },
    {
      name: 'An inline disable comment with a reason',
      code: [
        'a {',
        '  /* eslint-disable-next-line rule-to-test/no-hardcoded-color -- brand color required by the logo guidelines */',
        '  color: #e40046;',
        '}',
      ].join('\n'),
    },
  ],
  invalid: [
    {
      name: 'A named color in a {} block of a custom property',
      code: ':root { --a: { x: red }; }',
      errors: [{ messageId: 'noNamedColor', data: { value: 'red' }, line: 1, column: 19, endColumn: 22 }],
    },
    {
      name: 'A named color in a {} block of a var() fallback in a custom property',
      code: ':root { --a: var(--b, { x: red }); }',
      errors: [{ messageId: 'noNamedColor', data: { value: 'red' }, line: 1, column: 28, endColumn: 31 }],
    },
    {
      name: 'A hex color in a {} block of a var() fallback',
      code: 'a { color: var(--a, { x: #fff }); }',
      errors: [{ messageId: 'noHardcodedColor', data: { value: '#fff' }, line: 1, column: 26, endColumn: 30 }],
    },
    { name: 'A three-digit hex color', code: 'a { color: #fff; }', errors: errorsFor('#fff') },
    { name: 'A six-digit hex color', code: 'a { color: #ffffff; }', errors: errorsFor('#ffffff') },
    { name: 'An eight-digit hex color with alpha', code: 'a { color: #ffffff80; }', errors: errorsFor('#ffffff80') },
    {
      name: 'A hex color in a border shorthand',
      code: 'a { border: 1px solid #000; }',
      errors: [{ messageId: 'noHardcodedColor', data: { value: '#000' }, line: 1, column: 23, endColumn: 27 }],
    },
    {
      name: 'A hex color in a box-shadow',
      code: 'a { box-shadow: 0 1px 2px #0003, inset 0 0 0 1px #fff; }',
      errors: errorsFor('#0003', '#fff'),
    },
    { name: 'A hex color in a background shorthand', code: 'a { background: #fafafa url(bg.png); }', errors: errorsFor('#fafafa') },
    {
      name: 'Named colors in a gradient',
      code: 'a { background-image: linear-gradient(red, blue); }',
      errors: errorsFor('red', 'blue'),
    },
    { name: 'A named color', code: 'a { color: red; }', errors: errorsFor('red') },
    { name: 'A named color in uppercase', code: 'a { color: RED; }', errors: errorsFor('RED') },
    { name: 'A named color in mixed case', code: 'a { color: RebeccaPurple; }', errors: errorsFor('RebeccaPurple') },
    { name: 'transparent', code: 'a { background-color: transparent; }', errors: errorsFor('transparent') },
    { name: 'A named color in a border shorthand', code: 'a { border: 1px solid black; }', errors: errorsFor('black') },
    { name: 'A named color in an outline shorthand', code: 'a { outline: 2px dashed Tan; }', errors: errorsFor('Tan') },
    { name: 'A named color in a text-decoration shorthand', code: 'a { text-decoration: underline red; }', errors: errorsFor('red') },
    { name: 'A named color in fill', code: 'svg { fill: green; }', errors: errorsFor('green') },
    { name: 'rgb()', code: 'a { color: rgb(255 0 0); }', errors: errorsFor('rgb(255 0 0)') },
    { name: 'rgba()', code: 'a { color: rgba(0, 0, 0, 0.5); }', errors: errorsFor('rgba(0, 0, 0, 0.5)') },
    { name: 'hsl()', code: 'a { color: hsl(120deg 100% 50%); }', errors: errorsFor('hsl(120deg 100% 50%)') },
    { name: 'hsla()', code: 'a { color: hsla(120, 100%, 50%, 0.3); }', errors: errorsFor('hsla(120, 100%, 50%, 0.3)') },
    { name: 'hwb()', code: 'a { color: hwb(12 50% 0%); }', errors: errorsFor('hwb(12 50% 0%)') },
    { name: 'lab()', code: 'a { color: lab(50% 40 59.5); }', errors: errorsFor('lab(50% 40 59.5)') },
    { name: 'lch()', code: 'a { color: lch(52.2% 72.2 50); }', errors: errorsFor('lch(52.2% 72.2 50)') },
    { name: 'oklab()', code: 'a { color: oklab(59% 0.1 0.1); }', errors: errorsFor('oklab(59% 0.1 0.1)') },
    { name: 'oklch()', code: 'a { color: oklch(60% 0.15 50); }', errors: errorsFor('oklch(60% 0.15 50)') },
    { name: 'color()', code: 'a { color: color(display-p3 1 0 0); }', errors: errorsFor('color(display-p3 1 0 0)') },
    { name: 'A color function name in uppercase', code: 'a { color: RGB(0 0 0); }', errors: errorsFor('RGB(0 0 0)') },
    {
      name: 'color-mix() of literals is reported once as a whole',
      code: 'a { color: color-mix(in srgb, red 50%, blue); }',
      errors: errorsFor('color-mix(in srgb, red 50%, blue)'),
    },
    {
      name: 'light-dark() of literals',
      code: 'a { color: light-dark(white, black); }',
      errors: errorsFor('light-dark(white, black)'),
    },
    {
      name: 'alpha()',
      code: 'a { color: alpha(from red / 50%); }',
      errors: errorsFor('alpha(from red / 50%)'),
    },
    {
      name: 'device-cmyk()',
      code: 'a { color: device-cmyk(0 81% 81% 30%); }',
      errors: errorsFor('device-cmyk(0 81% 81% 30%)'),
    },
    {
      name: 'A color function in a box-shadow',
      code: 'a { box-shadow: 0 1px 2px rgb(0 0 0 / 20%); }',
      errors: errorsFor('rgb(0 0 0 / 20%)'),
    },
    {
      name: 'A color function in a gradient',
      code: 'a { background: linear-gradient(to right, rgb(0 0 0), #fff); }',
      errors: errorsFor('rgb(0 0 0)', '#fff'),
    },
    {
      name: 'A named color nested in a color function composed from var()',
      code: 'a { color: color-mix(in srgb, var(--a), white); }',
      errors: errorsFor('white'),
    },
    {
      name: 'A hex color nested in light-dark() composed from var()',
      code: 'a { color: light-dark(var(--light), #000); }',
      errors: errorsFor('#000'),
    },
    {
      name: 'A literal color function nested in a color function composed from var()',
      code: 'a { color: color-mix(in oklch, var(--a), rgb(0 0 0)); }',
      errors: errorsFor('rgb(0 0 0)'),
    },
    {
      name: 'rgb() with literal channels next to a var() channel is reported once as a whole',
      code: 'a { color: rgb(var(--x) 0 0); }',
      errors: [{ messageId: 'noHardcodedColor', data: { value: 'rgb(var(--x) 0 0)' }, line: 1, column: 12, endColumn: 29 }],
    },
    {
      name: 'Literal channels in other channel functions with var()',
      code: 'a { color: oklch(var(--l) 0.1 90); background: hsl(calc(var(--h) + 10) 50% 50%); border-color: device-cmyk(var(--c) 1 1 0); outline-color: color(display-p3 var(--r) 0 0); caret-color: lch(var(--l) var(--c) 90deg); }',
      errors: errorsFor(
        'oklch(var(--l) 0.1 90)',
        'hsl(calc(var(--h) + 10) 50% 50%)',
        'device-cmyk(var(--c) 1 1 0)',
        'color(display-p3 var(--r) 0 0)',
        'lch(var(--l) var(--c) 90deg)',
      ),
    },
    {
      name: 'A math function built only from constants is a literal channel',
      code: 'a { color: hsl(calc(pi * 2) var(--s) var(--l)); background: oklch(var(--l) var(--c) calc(E * 1deg)); }',
      errors: errorsFor('hsl(calc(pi * 2) var(--s) var(--l))', 'oklch(var(--l) var(--c) calc(E * 1deg))'),
    },
    {
      name: 'Literal channels with a var() alpha',
      code: 'a { color: rgb(0 0 0 / var(--a)); }',
      errors: errorsFor('rgb(0 0 0 / var(--a))'),
    },
    {
      name: 'A literal channel before the alpha in the legacy comma syntax',
      code: 'a { color: rgba(var(--r), var(--g), 0, 0.5); }',
      errors: errorsFor('rgba(var(--r), var(--g), 0, 0.5)'),
    },
    {
      name: 'The fourth argument of the legacy comma syntax of device-cmyk() is a channel, not the alpha',
      code: 'a { color: device-cmyk(var(--c), var(--m), var(--y), 0); }',
      errors: errorsFor('device-cmyk(var(--c), var(--m), var(--y), 0)'),
    },
    {
      name: 'A literal channel in relative color syntax from var()',
      code: 'a { color: rgb(from var(--a) 255 g b); background: rgb(from var(--a) calc(10 + 5) g b); }',
      errors: errorsFor('rgb(from var(--a) 255 g b)', 'rgb(from var(--a) calc(10 + 5) g b)'),
    },
    {
      name: 'A literal origin color in relative color syntax with var()',
      code: 'a { color: rgb(from color-mix(in srgb, var(--a), white) r g b); background: oklch(from #f00 var(--l) c h); }',
      errors: errorsFor('white', '#f00'),
    },
    {
      name: 'A channel function with literal channels as a color argument of a function from var()',
      code: 'a { color: color-mix(in oklch, var(--a), rgb(var(--x) 0 0)); }',
      errors: errorsFor('rgb(var(--x) 0 0)'),
    },
    {
      name: 'Literal color arguments of contrast-color() and color-contrast()',
      code: 'a { color: contrast-color(white); background: contrast-color(light-dark(var(--a), #fff)); border-color: color-contrast(var(--bg) vs red, var(--b)); outline-color: color-contrast(white vs red); }',
      errors: errorsFor('contrast-color(white)', '#fff', 'red', 'color-contrast(white vs red)'),
    },
    {
      name: 'A hex color next to a var() width in a shorthand',
      code: 'a { border: var(--w) solid #000; }',
      errors: errorsFor('#000'),
    },
    {
      name: 'A named color next to var() in a property that accepts <color>',
      code: 'a { border: var(--w) solid red; }',
      errors: errorsFor('red'),
    },
    {
      name: 'A named color next to var() in a gradient',
      code: 'a { background-image: linear-gradient(var(--a), red); }',
      errors: errorsFor('red'),
    },
    {
      name: 'A color function next to var() in a shorthand',
      code: 'a { box-shadow: var(--offset) rgb(0 0 0 / 20%); }',
      errors: errorsFor('rgb(0 0 0 / 20%)'),
    },
    {
      name: 'A hex color as a var() fallback',
      code: 'a { color: var(--accent, #f00); }',
      errors: [{ messageId: 'noHardcodedColor', data: { value: '#f00' }, line: 1, column: 26, endColumn: 30 }],
    },
    { name: 'A named color as a var() fallback', code: 'a { color: var(--accent, red); }', errors: errorsFor('red') },
    { name: 'A named color in uppercase as a var() fallback', code: 'a { color: var(--accent, RED); }', errors: errorsFor('RED') },
    {
      name: 'A color function as a var() fallback',
      code: 'a { color: var(--accent, rgb(0 0 0 / 50%)); }',
      errors: errorsFor('rgb(0 0 0 / 50%)'),
    },
    {
      name: 'A literal in a nested var() fallback',
      code: 'a { color: var(--a, var(--b, #000)); }',
      errors: errorsFor('#000'),
    },
    {
      name: 'Literals at every level of nested var() fallbacks',
      code: 'a { color: var(--a, var(--b, var(--c, red))); background: var(--a, var(--b, hsl(0 0% 0%))); }',
      errors: errorsFor('red', 'hsl(0 0% 0%)'),
    },
    {
      name: 'Literals in a var() fallback of a shorthand',
      code: 'a { border: var(--border, 1px solid red); box-shadow: var(--shadow, 0 1px 2px #0003); }',
      errors: errorsFor('red', '#0003'),
    },
    {
      name: 'A var() fallback inside a color function composed from var()',
      code: 'a { color: color-mix(in srgb, var(--a, white), var(--b)); }',
      errors: errorsFor('white'),
    },
    {
      name: 'A var() fallback on a later line keeps its location',
      code: 'a {\n  color:\n    var(--accent,\n      #abcdef);\n}',
      errors: [{ messageId: 'noHardcodedColor', data: { value: '#abcdef' }, line: 4, column: 7, endLine: 4, endColumn: 14 }],
    },
    {
      name: 'A named color in a custom property declaration',
      code: ':root { --accent: red; }',
      errors: [{ messageId: 'noNamedColor', data: { value: 'red' }, line: 1, column: 19, endColumn: 22 }],
    },
    {
      name: 'A named color in uppercase and mixed case in custom property declarations',
      code: ':root { --a: RED; --b: RebeccaPurple; }',
      errors: namedErrorsFor('RED', 'RebeccaPurple'),
    },
    { name: 'A named color in a shorthand custom property value', code: ':root { --shadow: 0 0 2px black; }', errors: namedErrorsFor('black') },
    {
      name: 'Named colors in a color function in a custom property declaration',
      code: ':root { --mix: color-mix(in srgb, red 50%, #00f); --gradient: linear-gradient(white, #000); }',
      errors: namedErrorsFor('red', 'white'),
    },
    { name: 'A named color in a var() fallback inside a custom property declaration', code: ':root { --accent: var(--brand, red); }', errors: namedErrorsFor('red') },
    {
      name: 'A named color in a nested var() fallback inside a custom property declaration',
      code: ':root {\n  --accent: var(--brand, var(--base, blue));\n}',
      errors: [{ messageId: 'noNamedColor', data: { value: 'blue' }, line: 2, column: 38, endColumn: 42 }],
    },
    {
      name: 'An identifier named like a color in a custom property declaration counts as a named color',
      code: ':root { --animation: red 1s; }',
      errors: namedErrorsFor('red'),
    },
    {
      name: 'A named color in the initial-value descriptor of @property',
      code: '@property --accent { syntax: "<color>"; inherits: true; initial-value: rebeccapurple; }',
      errors: namedErrorsFor('rebeccapurple'),
    },
    {
      name: 'A named color in a custom property and in a property gets one report each',
      code: 'a { --accent: red; color: red; background: transparent; }',
      errors: [...namedErrorsFor('red'), ...errorsFor('red', 'transparent')],
    },
    { name: 'A hex color with !important', code: 'a { color: #fff !important; }', errors: errorsFor('#fff') },
    { name: 'A named color with !important', code: 'a { color: red !important; }', errors: errorsFor('red') },
    { name: 'Inside @media', code: '@media (width > 600px) { a { color: #fff; } }', errors: errorsFor('#fff') },
    {
      name: 'Inside @supports',
      code: '@supports (color: oklch(0 0 0)) { a { color: oklch(0 0 0); } }',
      errors: errorsFor('oklch(0 0 0)'),
    },
    {
      name: 'Inside @container',
      code: '@container card (width > 400px) { a { color: red; } }',
      errors: errorsFor('red'),
    },
    { name: 'Inside @layer', code: '@layer base { a { background: #000; } }', errors: errorsFor('#000') },
    { name: 'In a nested rule', code: '.card { & .title { color: navy; } }', errors: errorsFor('navy') },
    { name: 'A declaration nested in @media inside a rule', code: '.card { @media (width > 600px) { color: #111; } }', errors: errorsFor('#111') },
    { name: 'On :host', code: ':host { display: block; color: #333; }', errors: errorsFor('#333') },
    {
      name: 'A descriptor of another at-rule',
      code: '@font-palette-values --brand { font-family: Bixa; override-colors: 0 red, 1 #00f; }',
      errors: errorsFor('red', '#00f'),
    },
    {
      name: 'Several declarations in one rule',
      code: 'a { color: #fff; --accent: #000; background: var(--accent); border-color: red; }',
      errors: errorsFor('#fff', 'red'),
    },
  ],
});
