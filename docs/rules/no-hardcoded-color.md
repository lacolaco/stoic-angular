# stoic-angular/no-hardcoded-color

📝 Forbids hardcoded colors outside custom property declarations and named colors everywhere, and requires CSS variables referenced with var() instead.

<!-- end auto-generated rule header -->

A hardcoded color is a color that does not come from a CSS variable. Custom property declarations are where colors become variables, so a color is written as a literal only there, and there it is a hex code or a color function, never a named color such as `red`. Outside custom property declarations, every color comes from `var()`, and so does every part of a color function that defines the color: its channels and its color arguments. System colors, `currentColor`, the CSS-wide keywords, and `none` are not hardcoded colors.

This is a CSS rule. It runs on stylesheets parsed by the `css/css` language of [`@eslint/css`](https://github.com/eslint/css), so `cssDefaults()` enables it, not `defaults()`, `configure()` or `templateDefaults()`. See [`cssDefaults`](../../README.md#cssdefaults). It applies to every stylesheet: global stylesheets such as `src/styles.css` and the component stylesheets referenced by `styleUrl`. Inline `styles` are already forbidden by [`no-inline-styles`](no-inline-styles.md).

## Rule details

The rule reports each color literal in a declaration value:

- Hex colors: `#fff`, `#ffffff`, `#ffffff80`.
- Named colors: the `<named-color>` keywords of CSS Color 4 and `transparent`, in any letter case (`red`, `RED`, `RebeccaPurple`).
- Color functions: every function that produces a `<color>` in the CSS syntax data of `@eslint/css` (`rgb()`, `rgba()`, `hsl()`, `hsla()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`, `color()`, `color-mix()`, `light-dark()`, `alpha()`, and `device-cmyk()`), and `contrast-color()` and `color-contrast()`, which that data does not have yet, in any letter case. A color function without `var()` is reported once as a whole. A color function with `var()` is checked part by part, as described below.

Hex colors and color functions are allowed in two places, where a stylesheet declares a variable:

- The value of a custom property declaration: `--accent: #e40046;`, including the `var()` fallbacks in it.
- The `initial-value` descriptor of `@property`.

In those places the rule reports every `<named-color>` keyword instead, with a separate message (`Do not use the named color red. Declare the color with a hex code or a color function.`):

- A custom property value has no known syntax, so any identifier spelled like a named color counts, in any letter case, wherever it appears in the value: `--accent: red`, `--shadow: 0 0 2px black`, `--mix: color-mix(in srgb, red, #00f)`, `--accent: var(--brand, red)`, and `--animation: red 1s`.
- Strings and `url()` are not checked: `--label: "red"` and `--mask: url(#red)` are allowed.
- A `{}` block inside a custom property value or a `var()` fallback is checked like the rest of the value: `--a: { x: red }` reports `red`.
- `transparent` is not a `<named-color>` (CSS Color 4 defines `<color-base> = <hex-color> | <color-function> | <named-color> | transparent`), so `--clear: transparent` is allowed. `currentColor` and system colors are allowed too.

A token gets at most one report: outside variables a named color is reported as a hardcoded color, and inside variables as a named color.

The rule does not report:

- `var()` references. Their fallbacks are checked like any other value: `var(--accent, #f00)` reports `#f00`, and `var(--a, var(--b, red))` in `color` reports `red`. A fallback made of variables only, such as `var(--accent, var(--brand))`, is allowed. In a custom property declaration, a fallback follows the rules for variables above.
- A color function whose color-defining parts all come from `var()`, such as `color-mix(in oklch, var(--a) 40%, var(--b))`, `light-dark(var(--a), var(--b))`, `contrast-color(var(--bg))`, `oklch(var(--l) var(--c) var(--h) / 0.5)`, or `rgb(from var(--a) r g b / 50%)`. See [Color functions with `var()`](#color-functions-with-var).
- `currentColor`, the CSS-wide keywords (`inherit`, `initial`, `unset`, `revert`, `revert-layer`), system colors (`Canvas`, `CanvasText`, `ButtonBorder`, ...), and `none`.
- An identifier spelled like a color where the property does not take a color, such as `animation-name: red`, `grid-area: red`, `font-family: Red`, `view-transition-name: blue`, `container-name: tan`, `list-style-type: orange`, and `counter-reset: green`.
- Conditions in at-rule preludes, such as `@supports (color: oklch(0 0 0))`.

### Color functions with `var()`

Outside custom property declarations, a color function that contains `var()` is checked by the parts that define its color. The parts that do not define a color, such as the interpolation method and the percentages of `color-mix()`, the color space of `color()`, and the alpha, are not checked.

- A function that takes colors as arguments (`color-mix()`, `light-dark()`, `contrast-color()`, `color-contrast()`) defines its color by those arguments. Each argument is checked like any other color, and a literal one is reported on its own: `color-mix(in srgb, var(--a), white)` reports `white`, `light-dark(var(--a), #000)` reports `#000`, and `color-mix(in oklch, var(--a), rgb(var(--x) 0 0))` reports `rgb(var(--x) 0 0)`. A system color argument is allowed: `light-dark(Canvas, var(--dark))`.
- A function that defines a color by its channels (`rgb()`, `rgba()`, `hsl()`, `hsla()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`, `color()`, `alpha()`, and `device-cmyk()`) is reported once as a whole when a channel is a literal: a number, a percentage, a dimension, or a math function without a `var()` or a channel keyword (its constants `pi`, `e`, `infinity`, `-infinity` and `NaN` are literals). `rgb(var(--x) 0 0)`, `oklch(var(--l) 0.1 90)`, `rgb(0 0 0 / var(--a))`, `hsl(calc(var(--h) + 10) 50% 50%)`, `hsl(calc(pi * 2) var(--s) var(--l))`, and `rgb(from var(--a) 255 g b)` are reported. A channel that is a `var()`, a math function over a `var()` or a channel keyword (`calc(var(--h) + 10deg)`, `calc(r * 0.5)`), or a channel keyword of relative color syntax (`r`, `g`, `b`, ...) is allowed. The origin color after `from` is checked like any other color: `oklch(from #f00 var(--l) c h)` reports `#f00`.
- The alpha is what follows `/`, or the fourth argument of the legacy comma syntax of `rgb()`, `rgba()`, `hsl()`, and `hsla()`: `rgba(var(--r), var(--g), var(--b), 0.5)` is allowed. The fourth argument of `device-cmyk(c, m, y, k)` is a channel.

In a custom property declaration and in the `initial-value` of `@property`, every color function is allowed, with or without `var()`.

Declarations are checked wherever they appear: in style rules, `:host`, nested rules, `@media`, `@supports`, `@container`, `@layer`, and the descriptors of other at-rules such as `override-colors` in `@font-palette-values`. `!important` does not change the result.

The rule uses the CSSTree lexer of `@eslint/css` to tell colors from other identifiers. When the lexer matches the value, an identifier is a color when the lexer matches it as `<color>`. The lexer cannot match a value that contains `var()`, such as `border: var(--w) solid red`; for such a value, a named color identifier is reported when the property's syntax accepts `<color>`, and hex colors and color functions without `var()` are reported as usual.

The rule has no options and provides no autofix.

### Examples

Examples of incorrect code for this rule:

```css
.title {
  color: #333;
}
```

```css
.card {
  border: 1px solid black;
  box-shadow: 0 1px 2px rgb(0 0 0 / 20%);
}
```

```css
.banner {
  background: linear-gradient(to right, red, blue);
}
```

```css
.badge {
  color: color-mix(in srgb, var(--accent), white);
  background: rgb(var(--red) 0 0);
  border-color: oklch(var(--lightness) 0.1 90);
}
```

```css
.title {
  color: var(--text, #333);
}
```

```css
:root {
  --danger: red;
  --surface: var(--brand-surface, white);
}
```

Examples of correct code for this rule:

```css
/* src/styles.css */
:root {
  --text: #333;
  --accent: oklch(60% 0.15 50);
}
```

```css
:host {
  --border: #ccc;
  --clear: transparent;
}

.card {
  color: var(--text);
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--accent) 10%, var(--surface));
  outline-color: oklch(var(--l) var(--c) var(--h) / 0.5);
}
```

```css
@property --accent {
  syntax: '<color>';
  inherits: true;
  initial-value: #e40046;
}
```

## Why

A color literal scattered through stylesheets is a value that cannot change in one place. A theme change, a dark mode, or a brand update has to find and edit every copy, and copies that drift apart, such as `#333` and `#343434`, go unnoticed. A CSS variable gives each color a name, and the declaration is the one place where its value lives: global stylesheets declare the theme, components read it with `var()`, and a component that needs its own color declares it as a custom property in its own stylesheet.

A color function composed from variables is still a hardcoded color when one of the parts that define the color is a literal. `rgb(var(--red) 0 0)` and `oklch(var(--lightness) 0.1 90)` fix their other channels in the stylesheet, so a theme that changes the variables changes only part of the color. When every color-defining part is a `var()`, the function derives the color from the theme, as `color-mix(in oklch, var(--accent) 40%, var(--surface))` and `light-dark(var(--light), var(--dark))` do; its percentages, interpolation method, and alpha describe how to derive it, not a color.

System colors such as `Canvas` and `CanvasText` are not hardcoded: the user agent and the user's settings, such as forced colors, choose their values, and the stylesheet only names their role.

A named color is a poor value even for a variable. The keywords come from early browser palettes rather than a design: `red` is `#ff0000` and `darkgray` is lighter than `gray`, so a name reads as a choice while fixing an arbitrary value. A hex code or a color function states the exact color, and a color function such as `oklch()` also states how it relates to the others.

## Instead

Declare the color once as a custom property and read it with `var()`:

```css
/* src/styles.css */
:root {
  --danger: #d32f2f;
}
```

```css
/* alert.css */
.alert {
  color: var(--danger);
}
```

To derive a color, compose it from variables with a color function:

```css
.alert {
  background: color-mix(in srgb, var(--danger) 10%, var(--surface));
}
```

## Opting out

To allow one hardcoded color, disable the rule for that declaration with a CSS comment and write the reason after `--`:

```css
.logo {
  /* eslint-disable-next-line stoic-angular/no-hardcoded-color -- brand color from the logo guidelines */
  color: #e40046;
}
```
