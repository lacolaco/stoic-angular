import type { CSSRuleDefinition } from '@eslint/css';
import type { CssRuleModule } from '../../support/css-rule.js';
import {
  checkForbiddenKeywordsInVariable,
  childrenOf,
  collectTypeKeywords,
  createRawParser,
  expandVarChildren,
  getDeclarationContext,
  isVarFunction,
  matchDeclarationValue,
  syntaxAcceptsType,
  type CssAtrule,
  type CssDeclaration,
  type CssLexer,
  type CssMatchResult,
  type CssNode,
} from '../../support/css.js';

/**
 * Length units that scale with the viewport or a query container rather than defining a fixed size or spacing scale:
 * the viewport-percentage units of CSS Values 4 (`vw`, `vh`, `vi`, `vb`, `vmin`, `vmax` and their `sv*`, `lv*`, `dv*`
 * variants) and the container query units (`cqw`, `cqh`, `cqi`, `cqb`, `cqmin`, `cqmax`).
 */
const ALLOWED_LENGTH_UNITS: ReadonlySet<string> = new Set([
  'vw',
  'svw',
  'lvw',
  'dvw',
  'vh',
  'svh',
  'lvh',
  'dvh',
  'vi',
  'svi',
  'lvi',
  'dvi',
  'vb',
  'svb',
  'lvb',
  'dvb',
  'vmin',
  'svmin',
  'lvmin',
  'dvmin',
  'vmax',
  'svmax',
  'lvmax',
  'dvmax',
  'cqw',
  'cqh',
  'cqi',
  'cqb',
  'cqmin',
  'cqmax',
]);

const SIZE_KEYWORD_TYPES = ['line-width', 'absolute-size', 'relative-size'] as const;
type SizeKeywordType = (typeof SIZE_KEYWORD_TYPES)[number];

/** The length units and size keywords that the CSSTree lexer knows */
interface LengthVocabulary {
  readonly lengthUnits: ReadonlySet<string>;
  readonly sizeKeywords: ReadonlySet<string>;
  readonly keywordsByType: Readonly<Record<SizeKeywordType, ReadonlySet<string>>>;
  readonly acceptsType: Readonly<Record<SizeKeywordType, Map<string, boolean>>>;
}

const vocabularies = new WeakMap<CssLexer, LengthVocabulary>();

function buildVocabulary(lexer: CssLexer): LengthVocabulary {
  const lengthUnits = new Set(
    lexer.units.length.map((unit) => unit.toLowerCase()).filter((unit) => !ALLOWED_LENGTH_UNITS.has(unit)),
  );
  const keywordsByType: Record<SizeKeywordType, ReadonlySet<string>> = {
    'line-width': collectTypeKeywords(lexer, 'line-width'),
    'absolute-size': collectTypeKeywords(lexer, 'absolute-size'),
    'relative-size': collectTypeKeywords(lexer, 'relative-size'),
  };
  const sizeKeywords = new Set<string>();
  for (const keywords of Object.values(keywordsByType)) {
    for (const keyword of keywords) sizeKeywords.add(keyword);
  }
  return {
    lengthUnits,
    sizeKeywords,
    keywordsByType,
    acceptsType: {
      'line-width': new Map(),
      'absolute-size': new Map(),
      'relative-size': new Map(),
    },
  };
}

function vocabularyOf(lexer: CssLexer): LengthVocabulary {
  const cached = vocabularies.get(lexer);
  if (cached) return cached;
  const vocabulary = buildVocabulary(lexer);
  vocabularies.set(lexer, vocabulary);
  return vocabulary;
}

const rule: CSSRuleDefinition<{ RuleOptions: []; MessageIds: 'noHardcodedLength' | 'noNamedSize' }> = {
  meta: {
    type: 'problem',
    languages: ['css/css'],
    docs: {
      description:
        'Forbids hardcoded lengths outside custom property declarations and named size keywords everywhere, and requires CSS variables referenced with var() instead.',
      url: 'https://github.com/lacolaco/stoic-angular/blob/main/docs/rules/no-hardcoded-length.md',
    },
    schema: [],
    messages: {
      noHardcodedLength:
        'Do not hardcode the length {{value}}. Use a CSS variable with var(), or declare one as a custom property in this stylesheet.',
      noNamedSize: 'Do not use the named size {{value}}. Declare the length with a dimension.',
    },
  },
  create(context) {
    const { sourceCode } = context;
    const { lexer } = sourceCode;
    const vocabulary = vocabularyOf(lexer);
    const parseRaw = createRawParser(lexer, 'no-hardcoded-length');

    function report(node: CssNode, messageId: 'noHardcodedLength' | 'noNamedSize' = 'noHardcodedLength'): void {
      context.report({ loc: node.loc!, messageId, data: { value: sourceCode.getText(node) } });
    }

    /**
     * Builds the test for a size keyword identifier (`<line-width>`, `<absolute-size>`, `<relative-size>`). When the
     * lexer matches the value, it tells which identifiers have one of those types; otherwise (a value with var(), or
     * one the lexer does not know) a keyword counts when the property or descriptor accepts that keyword's type.
     */
    function sizeKeywordTest(
      declaration: CssDeclaration,
      atrule: CssAtrule | undefined,
    ): (node: Extract<CssNode, { type: 'Identifier' }>) => boolean {
      const { match, syntax } = matchDeclarationValue(lexer, declaration, atrule);
      if (match.matched) {
        return (node) =>
          SIZE_KEYWORD_TYPES.some((type) => match.isType(node as Parameters<CssMatchResult['isType']>[0], type));
      }
      const acceptedTypes = SIZE_KEYWORD_TYPES.filter((type) =>
        syntaxAcceptsType(lexer, type, vocabulary.acceptsType[type], syntax),
      );
      return (node) => {
        const name = node.name.toLowerCase();
        return acceptedTypes.some((type) => vocabulary.keywordsByType[type].has(name));
      };
    }

    function check(
      nodes: readonly CssNode[],
      isSizeKeyword: (node: Extract<CssNode, { type: 'Identifier' }>) => boolean,
    ): void {
      for (const node of nodes) {
        if (node.type === 'Dimension') {
          if (Number(node.value) !== 0 && vocabulary.lengthUnits.has(node.unit.toLowerCase())) report(node);
        } else if (node.type === 'Identifier') {
          if (vocabulary.sizeKeywords.has(node.name.toLowerCase()) && isSizeKeyword(node)) report(node);
        } else if (isVarFunction(node)) {
          check(expandVarChildren(node, parseRaw), isSizeKeyword);
        } else {
          check(childrenOf(node), isSizeKeyword);
        }
      }
    }

    return {
      Declaration(node) {
        const declarationContext = getDeclarationContext(sourceCode, node);
        if (!declarationContext) return;
        if (declarationContext.isVariableDeclaration) {
          checkForbiddenKeywordsInVariable([node.value], vocabulary.sizeKeywords, parseRaw, (matched) =>
            report(matched, 'noNamedSize'),
          );
        } else if (node.value.type === 'Value') {
          check(node.value.children, sizeKeywordTest(node, declarationContext.atrule));
        }
      },
    };
  },
};

export const noHardcodedLength: CssRuleModule = rule;
