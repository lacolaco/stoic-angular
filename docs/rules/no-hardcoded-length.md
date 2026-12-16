# stoic-angular/no-hardcoded-length

📝 Forbids hardcoded lengths outside custom property declarations and named size keywords everywhere, and requires CSS variables referenced with var() instead.

<!-- end auto-generated rule header -->

A hardcoded length is a length literal that does not come from a CSS variable. Custom property declarations are where lengths become variables, so a length dimension is written as a literal only there, and never as a named size keyword such as `small` or `thin`. Outside custom property declarations, every length comes from `var()`, including inside `var()` fallbacks and math functions (`calc()`, `min()`, `max()`, `clamp()`, ...). Zero lengths, viewport units, container query units, percentages, `<time>`, `<angle>`, `<resolution>`, `fr`, and unitless numbers are not hardcoded lengths.

This is a CSS rule. It runs on stylesheets parsed by the `css/css` language of [`@eslint/css`](https://github.com/eslint/css), so `cssDefaults()` enables it, not `defaults()`, `configure()` or `templateDefaults()`. See [`cssDefaults`](../../README.md#cssdefaults). It applies to every stylesheet: global stylesheets such as `src/styles.css` and the component stylesheets referenced by `styleUrl`. Inline `styles` are already forbidden by [`no-inline-styles`](no-inline-styles.md).

## Rule details

The rule reports each length literal in a declaration value:

- `<length>` dimensions: positive and negative non-zero dimension tokens whose unit is a CSS length unit other than viewport and container units (`px`, `rem`, `em`, `ex`, `rex`, `cap`, `rcap`, `ch`, `rch`, `ic`, `ric`, `lh`, `rlh`, `cm`, `mm`, `q`, `in`, `pt`, `pc`), in any letter case (`16px`, `10PX`, `-8px`, `1.5rem`).
- `<line-width>` keywords: `thin`, `medium`, and `thick`, in any letter case (`thin`, `THIN`).
- `<absolute-size>` keywords: `xx-small`, `x-small`, `small`, `medium`, `large`, `x-large`, `xx-large`, and `xxx-large`, in any letter case.
- `<relative-size>` keywords: `larger` and `smaller`, in any letter case.

`<length>` dimensions are allowed in two places, where a stylesheet declares a variable:

- The value of a custom property declaration: `--space-md: 16px;`, including the `var()` fallbacks in it.
- The `initial-value` descriptor of `@property`.

In those places the rule reports every `<line-width>`, `<absolute-size>`, and `<relative-size>` keyword instead, with a separate message (`Do not use the named size small. Declare the length with a dimension.`):

- A custom property value has no known syntax, so any identifier spelled like one of those size keywords counts, in any letter case, wherever it appears in the value: `--size: small`, `--border: medium solid #000`, `--size: var(--fallback, large)`, and `--a: { x: thin }`.
- Strings and `url()` are not checked: `--label: "small"` and `--icon: url(thin.svg)` are allowed.
- A `{}` block inside a custom property value or a `var()` fallback is checked like the rest of the value: `--a: { x: thick }` reports `thick`.

A token gets at most one report: outside variables a size keyword is reported as a hardcoded length, and inside variables as a named size.

The rule does not report:

- `var()` references. Their fallbacks are checked like any other value: `margin: var(--space, 8px)` reports `8px`, and `font-size: var(--size, small)` reports `small`. A fallback made of variables only, such as `var(--space, var(--fallback))`, is allowed. In a custom property declaration, a fallback follows the rules for variables above.
- Viewport and container query units, in any letter case: the viewport-percentage units of CSS Values 4 (`vw`, `vh`, `vi`, `vb`, `vmin`, `vmax` and their `sv*`, `lv*`, `dv*` variants) and container query units (`cqw`, `cqh`, `cqi`, `cqb`, `cqmin`, `cqmax`).
- Zero lengths, with or without a unit: `0`, `0px`, `0.0rem`, `-0px`.
- Non-length dimensions and unitless numbers: percentages (`50%`), `<time>` (`200ms`, `1s`), `<angle>` (`45deg`), `<resolution>` (`2dppx`), `fr` (`1fr`), and unitless numbers (`1.5`, `10`, `calc(var(--s) * 2)`).
- Intrinsic sizing keywords (`auto`, `fit-content`, `max-content`, `min-content`) and CSS-wide keywords (`inherit`, `initial`, `unset`, `revert`, `revert-layer`).
- An identifier spelled like a size keyword where the property does not take that type, such as `animation-name: small`, `grid-area: medium`, `font-family: Small`, and `font: 14px/1.5 Small, sans-serif` (for `Small`, though `14px` is reported).
- Conditions in at-rule preludes, such as `@media (min-width: 768px)`, `@container (width > 400px)`, and `@supports (width: 10px)`.

Math functions (`calc()`, `min()`, `max()`, `clamp()`, `round()`, ...) are checked token by token: `calc(var(--header) + 4px)` reports `4px`, `calc(100vh - 64px)` reports `64px`, and `calc(var(--s) * 2)` and `calc(100vw - var(--nav))` are allowed.

Declarations are checked wherever they appear: in style rules, `:host`, nested rules, `@media`, `@supports`, `@container`, `@layer`, `@page`, `@keyframes`, and the descriptors of other at-rules. `!important` does not change the result.

The rule uses the CSSTree lexer of `@eslint/css` to read the length units and size keyword types and to tell size keywords from other identifiers. When the lexer matches the value, an identifier is a size keyword when the lexer types it as `<line-width>`, `<absolute-size>`, or `<relative-size>`. The lexer cannot match a value that contains `var()`, such as `border: var(--w, thin) solid var(--c)` or `font: var(--fs, small) sans-serif`; for such a value, an identifier is reported when the property's syntax accepts that keyword's type, and `<length>` dimensions are reported as usual.

The rule has no options and provides no autofix.

### Examples

Examples of incorrect code for this rule:

```css
.card {
  padding: 16px;
  border: 1px solid var(--border-color);
  font: 14px/1.5 sans-serif;
}
```

```css
.title {
  font-size: small;
  border-width: thin;
}
```

```css
.panel {
  width: calc(var(--sidebar) + 24px);
  padding: var(--space-md, 12px);
}
```

```css
:root {
  --font-size-sm: small;
  --border-width-thin: thin;
}
```

Examples of correct code for this rule:

```css
/* src/styles.css */
:root {
  --space-sm: 8px;
  --space-md: 16px;
  --border-thin: 1px;
  --font-size-md: 1rem;
}
```

```css
:host {
  --card-gap: 12px;
}

.card {
  padding: var(--space-md);
  margin: 0 var(--space-sm);
  border: var(--border-thin) solid var(--border-color);
  width: calc(var(--sidebar) * 2);
  min-height: 100svh;
  container-type: inline-size;
}

.card-body {
  font-size: clamp(var(--font-size-md), 2.5cqi, var(--font-size-lg));
}
```

```css
@property --gap {
  syntax: '<length>';
  inherits: false;
  initial-value: 8px;
}
```

## Why

A length literal scattered through stylesheets is a value that cannot change in one place. When a spacing step, a border thickness, or a type size needs to change across the application, every raw `16px` or `1.5rem` has to be hunted down and edited separately, and copies that drift apart go unnoticed. Spacing and sizing scales belong in CSS variables so that global stylesheets declare the scale, components read it with `var()`, and a component that needs a local length declares it as a custom property in its own stylesheet.

Math functions such as `calc(var(--header) + 4px)` or `clamp(1rem, 2vw, 3rem)` still hardcode a length when one of their operands is a length literal instead of a variable, a unitless multiplier, a percentage, or a viewport or container unit. Zero lengths (`0`, `0px`) carry no scale choice, and viewport (`vw`, `dvh`, ...) and container (`cqw`, `cqi`, ...) units scale relative to the viewport or container rather than fixing a design token.

Named size keywords (`small`, `medium`, `large`, `larger`, `smaller`) and line-width keywords (`thin`, `medium`, `thick`) fix arbitrary user-agent values under a name that reads like a choice. CSS Backgrounds 3 defines `thin`, `medium`, and `thick` as `1px`, `3px`, and `5px`, and font size keywords map to browser-defined steps rather than your design scale. Declaring lengths with explicit dimensions in custom properties states the exact value and keeps sizing consistent.

## Instead

Declare the spacing or sizing scale once as custom properties and read them with `var()`:

```css
/* src/styles.css */
:root {
  --space-md: 16px;
  --border-thin: 1px;
}
```

```css
/* card.css */
.card {
  padding: var(--space-md);
  border: var(--border-thin) solid var(--border-color);
}
```

To derive a length from a scale variable, combine variables with unitless factors or viewport/container units:

```css
.layout {
  padding: calc(var(--space-md) * 2);
  min-height: calc(100svh - var(--header-height));
}
```

## Opting out

To allow one hardcoded length, disable the rule for that declaration with a CSS comment and write the reason after `--`:

```css
.divider {
  /* eslint-disable-next-line stoic-angular/no-hardcoded-length -- hairline separator fixed at 1px */
  border-bottom-width: 1px;
}
```
