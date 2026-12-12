import type { CSSRuleDefinition, CSSSourceCode } from '@eslint/css';
import type { ESLint } from 'eslint';

type CssNode = Parameters<CSSSourceCode['getParent']>[0];
type Lexer = CSSSourceCode['lexer'];
type MatchResult = ReturnType<Lexer['matchProperty']>;
type SyntaxDescriptor = NonNullable<ReturnType<Lexer['getProperty']>>;
type SyntaxNode = NonNullable<SyntaxDescriptor['syntax']>;
type Declaration = Extract<CssNode, { type: 'Declaration' }>;
type Atrule = Extract<CssNode, { type: 'Atrule' }>;
type Raw = Extract<CssNode, { type: 'Raw' }>;

/** The color literals that the CSSTree lexer knows: the `<named-color>` keywords and the functions that produce a `<color>` */
interface ColorVocabulary {
  readonly namedColors: ReadonlySet<string>;
  readonly colorFunctions: ReadonlySet<string>;
  readonly acceptsColor: Map<string, boolean>;
}

const vocabularies = new WeakMap<Lexer, ColorVocabulary>();

/** CSSTree token types of `:` (16), `;` (17), `{` (23) and `}` (24), which separate the parts of a `{}` block */
const BLOCK_TOKEN_TYPES: ReadonlySet<number> = new Set([16, 17, 23, 24]);

/**
 * Functions that produce a `<color>` but are missing from the CSS syntax data of `@eslint/css`: `contrast-color()` from
 * CSS Color 5, and `color-contrast()`, its name in earlier drafts
 */
const COLOR_FUNCTIONS_MISSING_FROM_DATA = ['contrast-color', 'color-contrast'];

/**
 * Color functions that define a color by its channels, optionally relative to an origin color after `from`. The other
 * color functions (`color-mix()`, `light-dark()`, `contrast-color()`, ...) take whole colors as arguments.
 */
const CHANNEL_FUNCTIONS: ReadonlySet<string> = new Set([
  'rgb',
  'rgba',
  'hsl',
  'hsla',
  'hwb',
  'lab',
  'lch',
  'oklab',
  'oklch',
  'color',
  'alpha',
  'device-cmyk',
]);

/** Channel functions with a legacy comma syntax, whose fourth comma-separated argument is the alpha */
const LEGACY_ALPHA_FUNCTIONS: ReadonlySet<string> = new Set(['rgb', 'rgba', 'hsl', 'hsla']);

function forEachChild(syntax: SyntaxNode, callback: (child: SyntaxNode) => void): void {
  if (syntax.type === 'Group') syntax.terms.forEach(callback);
  if (syntax.type === 'Multiplier') callback(syntax.term);
}

/** Collects the keywords of `<named-color>` and the names of the functions reachable from `<color>` */
function buildVocabulary(lexer: Lexer): ColorVocabulary {
  const namedColors = new Set<string>();
  const colorFunctions = new Set<string>(COLOR_FUNCTIONS_MISSING_FROM_DATA);
  const visitedTypes = new Set<string>();
  const collect = (syntax: SyntaxNode, inNamedColor: boolean): void => {
    if (syntax.type === 'Keyword' && inNamedColor) namedColors.add(syntax.name.toLowerCase());
    if (syntax.type === 'Function') colorFunctions.add(syntax.name.toLowerCase());
    if (syntax.type === 'Type') visitType(syntax.name);
    forEachChild(syntax, (child) => collect(child, inNamedColor));
  };
  const visitType = (name: string): void => {
    const descriptor = lexer.getType(name);
    if (visitedTypes.has(name) || !descriptor?.syntax) return;
    visitedTypes.add(name);
    collect(descriptor.syntax, name === 'named-color');
  };
  visitType('color');
  return { namedColors, colorFunctions, acceptsColor: new Map() };
}

function vocabularyOf(lexer: Lexer): ColorVocabulary {
  const cached = vocabularies.get(lexer);
  if (cached) return cached;
  const vocabulary = buildVocabulary(lexer);
  vocabularies.set(lexer, vocabulary);
  return vocabulary;
}

/** Whether a syntax refers to `<color>`, directly or through the types and properties it references */
function syntaxAcceptsColor(lexer: Lexer, cache: Map<string, boolean>, syntax: SyntaxNode | null): boolean {
  if (!syntax) return false;
  if (syntax.type === 'Type' || syntax.type === 'Property') {
    if (syntax.type === 'Type' && syntax.name === 'color') return true;
    const key = `${syntax.type}:${syntax.name}`;
    const known = cache.get(key);
    if (known !== undefined) return known;
    // Cut cycles: a reference under evaluation counts as not accepting until it resolves
    cache.set(key, false);
    const descriptor = syntax.type === 'Type' ? lexer.getType(syntax.name) : lexer.getProperty(syntax.name);
    const result = syntaxAcceptsColor(lexer, cache, descriptor?.syntax ?? null);
    cache.set(key, result);
    return result;
  }
  let accepts = false;
  forEachChild(syntax, (child) => {
    accepts ||= syntaxAcceptsColor(lexer, cache, child);
  });
  return accepts;
}

function containsVar(node: CssNode): boolean {
  if (node.type === 'Function' && node.name.toLowerCase() === 'var') return true;
  return childrenOf(node).some(containsVar);
}

/** The constants of math functions, which are literals although they are written as identifiers. */
const MATH_CONSTANTS = new Set(['pi', 'e', 'infinity', '-infinity', 'nan']);

function containsVariable(node: CssNode): boolean {
  if (node.type === 'Identifier') return !MATH_CONSTANTS.has(node.name.toLowerCase());
  return childrenOf(node).some(containsVariable);
}

/**
 * Whether a channel of a color function is a literal: a number, a percentage, a dimension, or a math function without
 * a variable, such as `calc(10 + 5)` or `calc(pi * 2)`. The variables in a math function are var() names and the channel
 * keywords of the origin color, as in `calc(var(--h) + 10deg)` and `calc(r * 0.5)`.
 */
function isLiteralChannel(node: CssNode): boolean {
  if (node.type === 'Number' || node.type === 'Percentage' || node.type === 'Dimension') return true;
  return node.type === 'Function' && !containsVariable(node);
}

function childrenOf(node: CssNode): readonly CssNode[] {
  return 'children' in node && Array.isArray(node.children) ? (node.children as CssNode[]) : [];
}

const rule: CSSRuleDefinition<{ RuleOptions: []; MessageIds: 'noHardcodedColor' | 'noNamedColor' }> = {
  meta: {
    type: 'problem',
    languages: ['css/css'],
    docs: {
      description:
        'Forbids hardcoded colors outside custom property declarations and named colors everywhere, and requires CSS variables referenced with var() instead.',
      url: 'https://github.com/lacolaco/stoic-angular/blob/main/docs/rules/no-hardcoded-color.md',
    },
    schema: [],
    messages: {
      noHardcodedColor:
        'Do not hardcode the color {{value}}. Use a CSS variable with var(), or declare one as a custom property in this stylesheet.',
      noNamedColor: 'Do not use the named color {{value}}. Declare the color with a hex code or a color function.',
    },
  },
  create(context) {
    const { sourceCode } = context;
    const { lexer } = sourceCode;
    const vocabulary = vocabularyOf(lexer);
    // The parser that @eslint/css built this lexer from, so that a var() fallback is parsed with the same syntax
    const parser = lexer.syntax;
    if (!parser) throw new Error('no-hardcoded-color needs a CSSTree lexer created from a syntax, as @eslint/css provides');

    /**
     * Replaces the `{`, `}`, `:` and `;` tokens of raw text with spaces of the same length. A custom property value or a
     * var() fallback may hold a `{}` block, which the value parser rejects; blanking these tokens keeps the identifiers,
     * hashes and functions inside the block at their original offsets.
     */
    const blankBlockTokens = (text: string): string => {
      const characters = text.split('');
      parser.tokenize(text, (type: number, startOffset: number, endOffset: number) => {
        if (!BLOCK_TOKEN_TYPES.has(type)) return;
        for (let index = startOffset; index < endOffset; index += 1) characters[index] = ' ';
      });
      return characters.join('');
    };

    /** Parses a custom property value or a var() fallback, which @eslint/css keeps as raw text, into value nodes located in the original source */
    const parseRaw = (raw: Raw): readonly CssNode[] => {
      const { start } = raw.loc!;
      const value = parser.parse(blankBlockTokens(raw.value), {
        context: 'value',
        positions: true,
        offset: start.offset,
        line: start.line,
        column: start.column,
      });
      return childrenOf(parser.toPlainObject(value) as CssNode);
    };

    function report(node: CssNode, messageId: 'noHardcodedColor' | 'noNamedColor' = 'noHardcodedColor'): void {
      context.report({ loc: node.loc!, messageId, data: { value: sourceCode.getText(node) } });
    }

    /** Reports every `<named-color>` keyword in a value that declares a variable, where hex colors and color functions are allowed */
    function checkVariable(nodes: readonly CssNode[]): void {
      for (const node of nodes) {
        if (node.type === 'Identifier' && vocabulary.namedColors.has(node.name.toLowerCase())) report(node, 'noNamedColor');
        else if (node.type === 'Raw') checkVariable(parseRaw(node));
        else checkVariable(childrenOf(node));
      }
    }

    /**
     * Builds the test for a named color identifier. When the lexer matches the value, it tells which identifiers are
     * `<color>`; otherwise (a value with var(), or one the lexer does not know) any named color counts when the
     * property or descriptor accepts `<color>` somewhere in its syntax.
     */
    function colorIdentifierTest(declaration: Declaration, atrule: Atrule | undefined): (node: CssNode) => boolean {
      const descriptor = atrule ? lexer.getAtruleDescriptor(atrule.name, declaration.property) : null;
      const match: MatchResult =
        atrule && descriptor
          ? lexer.matchAtruleDescriptor(atrule.name, declaration.property, declaration.value)
          : lexer.matchProperty(declaration.property, declaration.value);
      if (match.matched) {
        return (node) => match.isType(node as Parameters<MatchResult['isType']>[0], 'color');
      }
      const syntax = (descriptor ?? lexer.getProperty(declaration.property))?.syntax ?? null;
      const accepts = syntaxAcceptsColor(lexer, vocabulary.acceptsColor, syntax);
      return () => accepts;
    }

    /**
     * Checks a channel function that contains var(). The function is reported as a whole when one of its channels is a
     * literal; otherwise its origin color and the fallbacks of its var() channels are checked. The alpha (after `/`, or
     * the fourth argument of the legacy comma syntax) does not define the color and is not checked.
     */
    function checkChannels(node: Extract<CssNode, { type: 'Function' }>, isColorIdentifier: (node: CssNode) => boolean) {
      const isOperator = (child: CssNode, value: string) => child.type === 'Operator' && child.value === value;
      const legacy = LEGACY_ALPHA_FUNCTIONS.has(node.name.toLowerCase()) && node.children.some((c) => isOperator(c, ','));
      const parts: CssNode[] = [];
      let commas = 0;
      let alpha = false;
      for (const child of node.children) {
        if (isOperator(child, ',')) commas += 1;
        alpha ||= isOperator(child, '/') || (legacy && commas >= 3);
        if (!alpha && child.type !== 'Operator') parts.push(child);
      }
      if (parts.some(isLiteralChannel)) report(node);
      else check(parts, isColorIdentifier, true);
    }

    function check(nodes: readonly CssNode[], isColorIdentifier: (node: CssNode) => boolean, inColorFunction: boolean) {
      for (const node of nodes) {
        if (node.type === 'Hash') {
          report(node);
        } else if (node.type === 'Identifier') {
          const name = node.name.toLowerCase();
          const literal = name === 'transparent' || vocabulary.namedColors.has(name);
          if (literal && (inColorFunction || isColorIdentifier(node))) report(node);
        } else if (node.type === 'Function' && node.name.toLowerCase() === 'var') {
          const fallback = node.children.flatMap((child) => (child.type === 'Raw' ? parseRaw(child) : [child]));
          check(fallback, isColorIdentifier, false);
        } else if (node.type === 'Function' && vocabulary.colorFunctions.has(node.name.toLowerCase())) {
          // A color function is allowed when every part that defines the color comes from var(): its channels, or its
          // color arguments, which are checked like any other color
          if (!containsVar(node)) report(node);
          else if (CHANNEL_FUNCTIONS.has(node.name.toLowerCase())) checkChannels(node, isColorIdentifier);
          else check(node.children, isColorIdentifier, true);
        } else {
          check(childrenOf(node), isColorIdentifier, false);
        }
      }
    }

    return {
      Declaration(node) {
        const block = sourceCode.getParent(node);
        // A declaration in an at-rule prelude, such as `@supports (color: red)`, is a condition, not a style
        if (block?.type !== 'Block') return;
        const owner = sourceCode.getParent(block);
        const atrule = owner?.type === 'Atrule' ? owner : undefined;
        const initialValue =
          atrule?.name.toLowerCase() === 'property' && node.property.toLowerCase() === 'initial-value';
        if (node.property.startsWith('--') || initialValue) {
          checkVariable([node.value]);
        } else if (node.value.type === 'Value') {
          check(node.value.children, colorIdentifierTest(node, atrule), false);
        }
      },
    };
  },
};

type PluginRule = NonNullable<ESLint.Plugin['rules']>[string];

/** ESLint's plugin rule type under a local name, so that the published declarations do not require `@eslint/css`, an optional peer dependency */
export interface CssRuleModule extends PluginRule {}

export const noHardcodedColor: CssRuleModule = rule;
