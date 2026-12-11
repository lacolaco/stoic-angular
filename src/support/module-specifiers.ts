import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

/** Extracts the static string value from a literal or expressionless template-literal module specifier. */
export function moduleSpecifierValue(node: TSESTree.Node | null): string | undefined {
  if (node === null) {
    return undefined;
  }
  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0 && node.quasis.length === 1) {
    return node.quasis[0]?.value.cooked ?? undefined;
  }
  return undefined;
}

/**
 * Returns rule listeners that report module specifiers matching `matches` across static imports,
 * re-exports, dynamic `import()` calls, and `import()` type queries (`TSImportType`).
 */
export function reportForbiddenModules<MessageIds extends string, Options extends readonly unknown[]>(
  context: TSESLint.RuleContext<MessageIds, Options>,
  messageId: MessageIds,
  matches: (specifier: string) => boolean,
): TSESLint.RuleListener {
  const check = (source: TSESTree.Node | null): void => {
    const value = moduleSpecifierValue(source);
    if (source !== null && value !== undefined && matches(value)) {
      context.report({ node: source, messageId });
    }
  };

  return {
    ImportDeclaration: (node) => check(node.source),
    ExportNamedDeclaration: (node) => check(node.source),
    ExportAllDeclaration: (node) => check(node.source),
    ImportExpression: (node) => check(node.source),
    TSImportType: (node) => check(node.source),
  };
}
