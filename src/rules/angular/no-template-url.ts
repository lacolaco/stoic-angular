import * as fs from 'node:fs';
import * as path from 'node:path';
import { type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { decoratorPropertySelector, isComponentProperty } from '../../support/angular-imports.js';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'noTemplateUrl';
type Options = [];
type Context = TSESLint.RuleContext<MessageIds, Options>;

function safeRead(file: string): string | null {
  try {
    return fs.readFileSync(file, 'utf-8').replace(/\n$/, '');
  } catch {
    return null;
  }
}

function loadReferenced(context: Context, templateUrl: string): string | null {
  const file = path.resolve(path.dirname(context.filename), templateUrl);
  return safeRead(file);
}

function escapeForBacktick(content: string): string {
  return content.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${');
}

/** Re-lays the body one level deeper (2 spaces) than the indent of the line holding templateUrl */
function buildBody(content: string, escaped: string, indent: string): string {
  const inner = `${indent}  `;
  const body = `\n${inner}${escaped.split('\n').join(`\n${inner}`)}\n${indent}`;
  return content.trim() === '' ? '' : body;
}

/** The leading whitespace of the line, as written (spaces or tabs), not the column of the property */
function lineIndent(context: Context, node: TSESTree.Node): string {
  const line = context.sourceCode.lines[node.loc.start.line - 1] ?? '';
  return /^[ \t]*/.exec(line)?.[0] ?? '';
}

function toReplacement(
  context: Context,
  fixer: TSESLint.RuleFixer,
  node: TSESTree.Node,
  content: string,
): TSESLint.RuleFix {
  const indent = lineIndent(context, node);
  const escaped = escapeForBacktick(content);
  const body = buildBody(content, escaped, indent);
  return fixer.replaceText(node, `template: \`${body}\``);
}

function urlOf(node: TSESTree.Property): string | null {
  const { value } = node;
  return value.type === 'Literal' && typeof value.value === 'string' ? value.value : null;
}

function resolveContent(context: Context, node: TSESTree.Property): string | null {
  const templateUrl = urlOf(node);
  return templateUrl === null ? null : loadReferenced(context, templateUrl);
}

function reportViolation(context: Context, node: TSESTree.Property): void {
  const content = resolveContent(context, node);
  if (content === null) {
    context.report({ node, messageId: 'noTemplateUrl' });
    return;
  }
  context.report({
    node,
    messageId: 'noTemplateUrl',
    fix: (fixer) => toReplacement(context, fixer, node, content),
  });
}

function checkNode(context: Context, node: TSESTree.Node): void {
  if (isComponentProperty(context.sourceCode.ast, node)) {
    reportViolation(context, node);
  }
}

/**
 * Forbids `templateUrl` in `@Component` decorators imported from `@angular/core`
 * and autofixes string-literal paths whose referenced file can be read to an inline `template`.
 */
export const noTemplateUrl = createRule<Options, MessageIds>({
  name: 'no-template-url',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbids templateUrl in Angular components and requires an inline template instead.',
    },
    fixable: 'code',
    messages: {
      noTemplateUrl: 'Do not use templateUrl in a component. Use an inline template instead',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    return {
      [decoratorPropertySelector('templateUrl')]: (node: TSESTree.Node) => checkNode(context, node),
    };
  },
});
