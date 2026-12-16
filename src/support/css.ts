import type { CSSSourceCode } from '@eslint/css';

export type CssNode = Parameters<CSSSourceCode['getParent']>[0];
export type CssLexer = CSSSourceCode['lexer'];
export type CssMatchResult = ReturnType<CssLexer['matchProperty']>;
export type CssSyntaxDescriptor = NonNullable<ReturnType<CssLexer['getProperty']>>;
export type CssSyntaxNode = NonNullable<CssSyntaxDescriptor['syntax']>;
export type CssDeclaration = Extract<CssNode, { type: 'Declaration' }>;
export type CssAtrule = Extract<CssNode, { type: 'Atrule' }>;
export type CssRaw = Extract<CssNode, { type: 'Raw' }>;
export type CssFunctionNode = Extract<CssNode, { type: 'Function' }>;

/** CSSTree token types of `:` (16), `;` (17), `{` (23) and `}` (24), which separate the parts of a `{}` block */
const BLOCK_TOKEN_TYPES: ReadonlySet<number> = new Set([16, 17, 23, 24]);

export function childrenOf(node: CssNode): readonly CssNode[] {
  return 'children' in node && Array.isArray(node.children) ? (node.children as CssNode[]) : [];
}

export function forEachSyntaxChild(syntax: CssSyntaxNode, callback: (child: CssSyntaxNode) => void): void {
  if (syntax.type === 'Group') syntax.terms.forEach(callback);
  if (syntax.type === 'Multiplier') callback(syntax.term);
}

/** Collects every keyword name reachable from a named CSSTree type descriptor, lowercased */
export function collectTypeKeywords(lexer: CssLexer, typeName: string): ReadonlySet<string> {
  const keywords = new Set<string>();
  const visitedTypes = new Set<string>();
  const collect = (syntax: CssSyntaxNode): void => {
    if (syntax.type === 'Keyword') keywords.add(syntax.name.toLowerCase());
    if (syntax.type === 'Type') visitType(syntax.name);
    forEachSyntaxChild(syntax, collect);
  };
  const visitType = (name: string): void => {
    const descriptor = lexer.getType(name);
    if (visitedTypes.has(name) || !descriptor?.syntax) return;
    visitedTypes.add(name);
    collect(descriptor.syntax);
  };
  visitType(typeName);
  return keywords;
}

/** Whether a syntax refers to `targetType`, directly or through the types and properties it references */
export function syntaxAcceptsType(
  lexer: CssLexer,
  targetType: string,
  cache: Map<string, boolean>,
  syntax: CssSyntaxNode | null,
): boolean {
  if (!syntax) return false;
  if (syntax.type === 'Type' || syntax.type === 'Property') {
    if (syntax.type === 'Type' && syntax.name === targetType) return true;
    const key = `${syntax.type}:${syntax.name}`;
    const known = cache.get(key);
    if (known !== undefined) return known;
    // Cut cycles: a reference under evaluation counts as not accepting until it resolves
    cache.set(key, false);
    const descriptor = syntax.type === 'Type' ? lexer.getType(syntax.name) : lexer.getProperty(syntax.name);
    const result = syntaxAcceptsType(lexer, targetType, cache, descriptor?.syntax ?? null);
    cache.set(key, result);
    return result;
  }
  let accepts = false;
  forEachSyntaxChild(syntax, (child) => {
    accepts ||= syntaxAcceptsType(lexer, targetType, cache, child);
  });
  return accepts;
}

/**
 * Builds a parser for `Raw` nodes (custom property values and `var()` fallbacks) using the parser `@eslint/css` built
 * the lexer from, keeping reported locations aligned with the original source.
 */
export function createRawParser(lexer: CssLexer, ruleName: string): (raw: CssRaw) => readonly CssNode[] {
  // The parser that @eslint/css built this lexer from, so that a var() fallback is parsed with the same syntax
  const parser = lexer.syntax;
  if (!parser) throw new Error(`${ruleName} needs a CSSTree lexer created from a syntax, as @eslint/css provides`);

  /**
   * Replaces the `{`, `}`, `:` and `;` tokens of raw text with spaces of the same length. A custom property value or a
   * var() fallback may hold a `{}` block, which the value parser rejects; blanking these tokens keeps the identifiers,
   * hashes, dimensions and functions inside the block at their original offsets.
   */
  const blankBlockTokens = (text: string): string => {
    const characters = text.split('');
    parser.tokenize(text, (type: number, startOffset: number, endOffset: number) => {
      if (!BLOCK_TOKEN_TYPES.has(type)) return;
      for (let index = startOffset; index < endOffset; index += 1) characters[index] = ' ';
    });
    return characters.join('');
  };

  return (raw: CssRaw): readonly CssNode[] => {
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
}

export function isVarFunction(node: CssNode): boolean {
  return node.type === 'Function' && node.name.toLowerCase() === 'var';
}

export function expandVarChildren(
  node: CssNode,
  parseRaw: (raw: CssRaw) => readonly CssNode[],
): readonly CssNode[] {
  return childrenOf(node).flatMap((child) => (child.type === 'Raw' ? parseRaw(child) : [child]));
}

export interface DeclarationContext {
  readonly atrule: CssAtrule | undefined;
  readonly isVariableDeclaration: boolean;
}

/**
 * Returns the enclosing at-rule (if any) and whether a declaration defines a CSS variable (`--*` or `@property`
 * `initial-value`), or `null` when the declaration is in an at-rule prelude condition rather than a `{}` block.
 */
export function getDeclarationContext(
  sourceCode: CSSSourceCode,
  node: CssDeclaration,
): DeclarationContext | null {
  const block = sourceCode.getParent(node);
  // A declaration in an at-rule prelude, such as `@supports (color: red)`, is a condition, not a style
  if (block?.type !== 'Block') return null;
  const owner = sourceCode.getParent(block);
  const atrule = owner?.type === 'Atrule' ? owner : undefined;
  const initialValue =
    atrule?.name.toLowerCase() === 'property' && node.property.toLowerCase() === 'initial-value';
  return { atrule, isVariableDeclaration: node.property.startsWith('--') || initialValue };
}

export function matchDeclarationValue(
  lexer: CssLexer,
  declaration: CssDeclaration,
  atrule: CssAtrule | undefined,
): { readonly match: CssMatchResult; readonly syntax: CssSyntaxNode | null } {
  const descriptor = atrule ? lexer.getAtruleDescriptor(atrule.name, declaration.property) : null;
  const match =
    atrule && descriptor
      ? lexer.matchAtruleDescriptor(atrule.name, declaration.property, declaration.value)
      : lexer.matchProperty(declaration.property, declaration.value);
  const syntax = (descriptor ?? lexer.getProperty(declaration.property))?.syntax ?? null;
  return { match, syntax };
}

/** Reports every identifier matching `keywords` in a variable declaration value, descending into `Raw` nodes and blocks */
export function checkForbiddenKeywordsInVariable(
  nodes: readonly CssNode[],
  keywords: ReadonlySet<string>,
  parseRaw: (raw: CssRaw) => readonly CssNode[],
  onMatch: (node: CssNode) => void,
): void {
  for (const node of nodes) {
    if (node.type === 'Identifier' && keywords.has(node.name.toLowerCase())) onMatch(node);
    else if (node.type === 'Raw') checkForbiddenKeywordsInVariable(parseRaw(node), keywords, parseRaw, onMatch);
    else checkForbiddenKeywordsInVariable(childrenOf(node), keywords, parseRaw, onMatch);
  }
}
