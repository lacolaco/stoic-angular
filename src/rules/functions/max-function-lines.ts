import { ESLintUtils, type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { maxLinesOption } from '../../support/options.js';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'tooLong';
type Options = [{ maxLines?: number }?];

const LINE_LIMIT = 5;

/** Lines without logic (blank lines and lines of only { } ( ) [ ] ; ,) are not counted */
const PUNCTUATION_ONLY = /^[{}()[\];,]*$/;

function logicCount(sourceCode: TSESLint.SourceCode, body: TSESTree.Node): number {
  const lines = sourceCode.getText(body).split('\n');
  const labels = caseLabelLines(sourceCode, body);
  return lines.filter((line, index) => isLogic(line, labels.has(body.loc.start.line + index))).length;
}

function isLogic(line: string, caseLabel: boolean): boolean {
  return !caseLabel && !PUNCTUATION_ONLY.test(line.trim());
}

/** Lines that hold only a case label (`case 'a':` or `case 'a': {`), like a closing brace, carry no logic */
function caseLabelLines(sourceCode: TSESLint.SourceCode, body: TSESTree.Node): Set<number> {
  const keywords = sourceCode.getTokens(body).filter((token) => isCaseKeyword(sourceCode, token));
  const labels = keywords.filter((keyword) => isAloneOnLine(sourceCode, keyword));
  return new Set(labels.map((keyword) => keyword.loc.start.line));
}

function isCaseKeyword(sourceCode: TSESLint.SourceCode, token: TSESTree.Token): boolean {
  const node = sourceCode.getNodeByRangeIndex(token.range[0]);
  return node?.type === 'SwitchCase' && node.range[0] === token.range[0];
}

/** The label starts its line, and nothing but an opening brace follows its colon on that line */
function isAloneOnLine(sourceCode: TSESLint.SourceCode, keyword: TSESTree.Token): boolean {
  const line = keyword.loc.start.line;
  const label = sourceCode.getNodeByRangeIndex(keyword.range[0]) as TSESTree.SwitchCase;
  const colon = sourceCode.getTokenAfter(label.test ?? keyword)!;
  return startsLine(sourceCode, keyword) && colon.loc.end.line === line && endsLine(sourceCode, colon);
}

function startsLine(sourceCode: TSESLint.SourceCode, token: TSESTree.Token): boolean {
  return (sourceCode.getTokenBefore(token)?.loc.end.line ?? 0) < token.loc.start.line;
}

function endsLine(sourceCode: TSESLint.SourceCode, colon: TSESTree.Token): boolean {
  const next = sourceCode.getTokenAfter(colon);
  const brace = next?.value === '{' && next.loc.start.line === colon.loc.end.line;
  const last = brace ? next : colon;
  return (sourceCode.getTokenAfter(last)?.loc.start.line ?? Infinity) > last.loc.end.line;
}

type FunctionNode =
  TSESTree.FunctionDeclaration | TSESTree.FunctionExpression | TSESTree.ArrowFunctionExpression;

type Context = TSESLint.RuleContext<MessageIds, Options>;

function reportIfTooLong(
  context: Context,
  maxLines: number,
  node: FunctionNode,
  lines: number,
): void {
  if (lines > maxLines) {
    context.report({
      node,
      messageId: 'tooLong',
      data: { lines: String(lines), max: String(maxLines) },
    });
  }
}

function makeListener(context: Context, maxLines: number, sourceCode: TSESLint.SourceCode) {
  return (node: FunctionNode): void => {
    const { body } = node;
    reportIfTooLong(context, maxLines, node, logicCount(sourceCode, body));
  };
}

function visitorFor(listener: (node: FunctionNode) => void): TSESLint.RuleListener {
  return {
    FunctionDeclaration: listener,
    FunctionExpression: listener,
    ArrowFunctionExpression: listener,
  } as TSESLint.RuleListener;
}

/** Five lines rule: the body of a function or method has at most maxLines lines of logic (default 5) */
export const maxFunctionLines = createRule<Options, MessageIds>({
  name: 'max-function-lines',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Limits the number of logic lines in a function body.',
    },
    messages: {
      tooLong:
        'The function body has {{lines}} lines of logic. Split it so that it has at most {{max}} lines (five lines rule)',
    },
    schema: [
      {
        type: 'object',
        properties: { maxLines: { type: 'integer', minimum: 1 } },
        additionalProperties: false,
      },
    ],
  },
  defaultOptions: [{}],
  create(context) {
    const { sourceCode } = context;
    const maxLines = maxLinesOption(context, LINE_LIMIT);
    return visitorFor(makeListener(context, maxLines, sourceCode));
  },
});
