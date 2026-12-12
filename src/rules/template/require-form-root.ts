import { createRule } from '../../support/create-rule.js';

type MessageIds = 'requireFormRoot' | 'noSubmitBinding';
type Options = [];

interface SourceLocation {
  readonly line: number;
  readonly col: number;
}

interface TemplateAttribute {
  readonly name: string;
  readonly __originalType?: number;
}

interface SourceSpan {
  readonly start: SourceLocation;
  readonly end: SourceLocation;
}

/** The parts of a `BoundEvent` node (an output binding such as `(submit)`) that this rule reads */
interface TemplateEvent {
  readonly name: string;
  readonly sourceSpan: SourceSpan;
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
  readonly outputs: readonly TemplateEvent[];
  readonly startSourceSpan: SourceSpan;
}

/** `BindingType.Property` of the Angular compiler: `[name]` and `bind-name`, unlike `[attr.name]` or `[class.name]` */
const PROPERTY_BINDING = 0;

function hasDirectiveAttribute(element: TemplateElement, name: string): boolean {
  return (
    element.attributes.some((attribute) => attribute.name === name) ||
    element.inputs.some((input) => input.name === name && input.__originalType === PROPERTY_BINDING)
  );
}

/** Native and legacy submit events, whose handlers bypass FormRoot */
const SUBMIT_EVENTS: ReadonlySet<string> = new Set(['submit', 'ngSubmit']);

function locOf(span: SourceSpan) {
  const { start, end } = span;
  return { start: { line: start.line + 1, column: start.col }, end: { line: end.line + 1, column: end.col } };
}

function isForm(node: TemplateNode): node is TemplateElement {
  return node.type === 'Element' && (node as TemplateElement).name === 'form';
}

/**
 * Requires `[formRoot]` on a `<form>` element that contains an element with the `formField` directive,
 * and forbids `(submit)` and `(ngSubmit)` bindings on `<form>` elements
 */
export const requireFormRoot = createRule<Options, MessageIds>({
  name: 'require-form-root',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Requires the formRoot directive on a form element that contains formField fields and forbids submit bindings on form elements in Angular templates.',
    },
    messages: {
      requireFormRoot:
        'Bind [formRoot] on this <form>, which contains [formField] fields, so that the form submits through FormRoot',
      noSubmitBinding:
        'Do not bind ({{name}}) on a <form>. Bind [formRoot] and handle the submission in the submission option of form()',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    const reported = new Set<TemplateElement>();
    return {
      Element(node: unknown) {
        const element = node as TemplateElement;
        if (isForm(element)) {
          element.outputs
            .filter((output) => SUBMIT_EVENTS.has(output.name))
            .forEach((output) =>
              context.report({ loc: locOf(output.sourceSpan), messageId: 'noSubmitBinding', data: { name: output.name } }),
            );
        }
        if (!hasDirectiveAttribute(element, 'formField')) return;
        for (let ancestor = element.parent; ancestor; ancestor = ancestor.parent) {
          if (!isForm(ancestor) || hasDirectiveAttribute(ancestor, 'formRoot') || reported.has(ancestor)) continue;
          reported.add(ancestor);
          context.report({ loc: locOf(ancestor.startSourceSpan), messageId: 'requireFormRoot' });
        }
      },
    };
  },
});
