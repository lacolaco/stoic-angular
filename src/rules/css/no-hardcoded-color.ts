import type { CSSRuleDefinition } from '@eslint/css';
import type { CssRuleModule } from '../../support/css-rule.js';
import {
  checkForbiddenKeywordsInVariable,
  childrenOf,
  createRawParser,
  expandVarChildren,
  forEachSyntaxChild,
  getDeclarationContext,
  isVarFunction,
  matchDeclarationValue,
  syntaxAcceptsType,
  type CssAtrule,
  type CssDeclaration,
  type CssFunctionNode,
  type CssLexer,
  type CssMatchResult,
  type CssNode,
  type CssSyntaxNode,
} from '../../support/css.js';

/** The color literals that the CSSTree lexer knows: the `<named-color>` keywords and the functions that produce a `<color>` */
interface ColorVocabulary {
  readonly namedColors: ReadonlySet<string>;
  readonly colorFunctions: ReadonlySet<string>;
  readonly acceptsColor: Map<string, boolean>;
}

const vocabularies = new WeakMap<CssLexer, ColorVocabulary>();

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

/** Collects the keywords of `<named-color>` and the names of the functions reachable from `<color>` */
function buildVocabulary(lexer: CssLexer): ColorVocabulary {
  const namedColors = new Set<string>();
  const colorFunctions = new Set<string>(COLOR_FUNCTIONS_MISSING_FROM_DATA);
  const visitedTypes = new Set<string>();
  const collect = (syntax: CssSyntaxNode, inNamedColor: boolean): void => {
    if (syntax.type === 'Keyword' && inNamedColor) namedColors.add(syntax.name.toLowerCase());
    if (syntax.type === 'Function') colorFunctions.add(syntax.name.toLowerCase());
    if (syntax.type === 'Type') visitType(syntax.name);
    forEachSyntaxChild(syntax, (child) => collect(child, inNamedColor));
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

function vocabularyOf(lexer: CssLexer): ColorVocabulary {
  const cached = vocabularies.get(lexer);
  if (cached) return cached;
  const vocabulary = buildVocabulary(lexer);
  vocabularies.set(lexer, vocabulary);
  return vocabulary;
}

function containsVar(node: CssNode): boolean {
  if (isVarFunction(node)) return true;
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
    const parseRaw = createRawParser(lexer, 'no-hardcoded-color');

    function report(node: CssNode, messageId: 'noHardcodedColor' | 'noNamedColor' = 'noHardcodedColor'): void {
      context.report({ loc: node.loc!, messageId, data: { value: sourceCode.getText(node) } });
    }

    /**
     * Builds the test for a named color identifier. When the lexer matches the value, it tells which identifiers are
     * `<color>`; otherwise (a value with var(), or one the lexer does not know) any named color counts when the
     * property or descriptor accepts `<color>` somewhere in its syntax.
     */
    function colorIdentifierTest(declaration: CssDeclaration, atrule: CssAtrule | undefined): (node: CssNode) => boolean {
      const { match, syntax } = matchDeclarationValue(lexer, declaration, atrule);
      if (match.matched) {
        return (node) => match.isType(node as Parameters<CssMatchResult['isType']>[0], 'color');
      }
      const accepts = syntaxAcceptsType(lexer, 'color', vocabulary.acceptsColor, syntax);
      return () => accepts;
    }

    /**
     * Checks a channel function that contains var(). The function is reported as a whole when one of its channels is a
     * literal; otherwise its origin color and the fallbacks of its var() channels are checked. The alpha (after `/`, or
     * the fourth argument of the legacy comma syntax) does not define the color and is not checked.
     */
    function checkChannels(node: CssFunctionNode, isColorIdentifier: (node: CssNode) => boolean) {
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
        } else if (isVarFunction(node)) {
          check(expandVarChildren(node, parseRaw), isColorIdentifier, false);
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
        const declarationContext = getDeclarationContext(sourceCode, node);
        if (!declarationContext) return;
        if (declarationContext.isVariableDeclaration) {
          checkForbiddenKeywordsInVariable([node.value], vocabulary.namedColors, parseRaw, (matched) =>
            report(matched, 'noNamedColor'),
          );
        } else if (node.value.type === 'Value') {
          check(node.value.children, colorIdentifierTest(node, declarationContext.atrule), false);
        }
      },
    };
  },
};

export type { CssRuleModule };
export const noHardcodedColor: CssRuleModule = rule;
