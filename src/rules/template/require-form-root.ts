import { createRule } from '../../support/create-rule.js';

type MessageIds = 'requireFormRoot';
type Options = [];

interface SourceLocation {
  readonly line: number;
  readonly col: number;
}

interface TemplateAttribute {
  readonly name: string;
  readonly __originalType?: number;
}

interface TemplateNode {
  readonly type: string;
  readonly parent?: TemplateNode | null;
}

/** The parts of an `Element` node from `@angular-eslint/template-parser` that this rule reads */
interface TemplateElement extends TemplateNode {
  readonly type: 'Element';
  readonly name: string;
  readonly attributes: readonly TemplateAttribute[];
  readonly inputs: readonly TemplateAttribute[];
  readonly startSourceSpan: { readonly start: SourceLocation; readonly end: SourceLocation };
}

/** `BindingType.Property` of the Angular compiler: `[name]` and `bind-name`, unlike `[attr.name]` or `[class.name]` */
const PROPERTY_BINDING = 0;

function hasDirectiveAttribute(element: TemplateElement, name: string): boolean {
  return (
    element.attributes.some((attribute) => attribute.name === name) ||
    element.inputs.some((input) => input.name === name && input.__originalType === PROPERTY_BINDING)
  );
}

function isForm(node: TemplateNode): node is TemplateElement {
  return node.type === 'Element' && (node as TemplateElement).name === 'form';
}

/** Requires `[formRoot]` on a `<form>` element that contains an element with the `formField` directive */
export const requireFormRoot = createRule<Options, MessageIds>({
  name: 'require-form-root',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Requires the formRoot directive on a form element that contains formField fields in Angular templates.',
    },
    messages: {
      requireFormRoot:
        'Bind [formRoot] on this <form>, which contains [formField] fields, so that the form submits through FormRoot',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    const reported = new Set<TemplateElement>();
    return {
      Element(node: unknown) {
        const element = node as TemplateElement;
        if (!hasDirectiveAttribute(element, 'formField')) return;
        for (let ancestor = element.parent; ancestor; ancestor = ancestor.parent) {
          if (!isForm(ancestor) || hasDirectiveAttribute(ancestor, 'formRoot') || reported.has(ancestor)) continue;
          reported.add(ancestor);
          const { start, end } = ancestor.startSourceSpan;
          context.report({
            loc: { start: { line: start.line + 1, column: start.col }, end: { line: end.line + 1, column: end.col } },
            messageId: 'requireFormRoot',
          });
        }
      },
    };
  },
});
