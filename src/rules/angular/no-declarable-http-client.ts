import { ESLintUtils, type TSESTree } from '@typescript-eslint/utils';
import ts from 'typescript';
import { resolveAngularSymbols } from '../../support/angular-symbols.js';
import { createRule } from '../../support/create-rule.js';

type MessageIds = 'noDeclarableHttpClient';
type Options = [];
type Class = TSESTree.ClassDeclaration | TSESTree.ClassExpression;
type ClassKind = 'declarable' | 'service' | 'other';

const assignmentOperators = new Set([
  ts.SyntaxKind.EqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
]);
const alternativeOperators = new Set([
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.QuestionQuestionToken,
]);

// A member key of an object or an array; undefined stands for any member
type Key = string | undefined;
// An expression, and the member path to read from it
interface Source {
  value: ts.Expression;
  path: Key[];
}
interface ProgramIndex {
  assignments: Map<ts.Symbol, Source[]>;
  calls: Map<ts.Node, ts.CallLikeExpression[]>;
}
interface Trace {
  visited: Set<ts.Node>;
  selecting: Map<ts.Node, Set<Key>>;
}
const programIndexes = new WeakMap<ts.Program, ProgramIndex>();

function returnedExpressions(node: ts.Node): ts.Expression[] {
  if (!ts.isFunctionLike(node) || !('body' in node) || !node.body) {
    return [];
  }
  const body = node.body as ts.ConciseBody;
  if (!ts.isBlock(body)) {
    return [body];
  }
  const returned: ts.Expression[] = [];
  const visit = (child: ts.Node) => {
    if (ts.isReturnStatement(child) && child.expression) {
      returned.push(child.expression);
    }
    if (!ts.isFunctionLike(child) && !ts.isClassLike(child)) {
      ts.forEachChild(child, visit);
    }
  };
  ts.forEachChild(body, visit);
  return returned;
}

// The classes around a node, innermost first
function* enclosingClasses(node: TSESTree.Node): Generator<Class> {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === 'ClassBody') {
      yield parent.parent;
    }
  }
}

export const noDeclarableHttpClient = createRule<Options, MessageIds>({
  name: 'no-declarable-http-client',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Forbids injecting HttpClient in Angular components and directives.',
      requiresTypeChecking: true,
    },
    messages: {
      noDeclarableHttpClient: 'Move HttpClient calls into a service, or use httpResource for reads.',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    const services = ESLintUtils.getParserServices(context);
    const checker = services.program.getTypeChecker();
    const isAngularExport = resolveAngularSymbols(services.program);
    const classKinds = new WeakMap<Class, ClassKind>();

    function classKind(cls: Class): ClassKind {
      const cached = classKinds.get(cls);
      if (cached) {
        return cached;
      }
      const decorators = cls.decorators.flatMap(({ expression }) =>
        expression.type === 'CallExpression' ? [services.getTypeAtLocation(expression.callee)] : []);
      const kind = decorators.some((type) => isAngularExport(type, 'Component') || isAngularExport(type, 'Directive'))
        ? 'declarable'
        : decorators.some((type) => isAngularExport(type, 'Injectable') || isAngularExport(type, 'Service'))
          ? 'service'
          : 'other';
      classKinds.set(cls, kind);
      return kind;
    }

    // An inject() call runs in the injection context of the nearest component, directive, or service
    // around it, so classes without those decorators in between are passed over
    function injectsIntoDeclarable(node: TSESTree.Node): boolean {
      for (const cls of enclosingClasses(node)) {
        const kind = classKind(cls);
        if (kind !== 'other') {
          return kind === 'declarable';
        }
      }
      return false;
    }

    function symbolAt(node: ts.Node): ts.Symbol | undefined {
      const symbol = ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(ts.isPropertyAccessExpression(node) ? node.name : node);
      return symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    }

    function literalKey(expression: ts.Expression): Key {
      const type = checker.getTypeAtLocation(expression);
      return type.isStringLiteral() || type.isNumberLiteral() ? String(type.value) : undefined;
    }

    function propertyKey(name: ts.PropertyName): Key {
      return ts.isComputedPropertyName(name) ? literalKey(name.expression) : name.text;
    }

    // Every assignment in the program by its target, and every call by the declaration it resolves to
    function programIndex(): ProgramIndex {
      const cached = programIndexes.get(services.program);
      if (cached) {
        return cached;
      }
      const assignments = new Map<ts.Symbol, Source[]>();
      const calls = new Map<ts.Node, ts.CallLikeExpression[]>();
      const assign = (target: ts.Expression, value: ts.Expression, path: Key[]): void => {
        if (ts.isParenthesizedExpression(target)) {
          assign(target.expression, value, path);
        } else if (ts.isObjectLiteralExpression(target)) {
          for (const property of target.properties) {
            if (ts.isPropertyAssignment(property)) {
              assign(property.initializer, value, [...path, propertyKey(property.name)]);
            } else if (ts.isShorthandPropertyAssignment(property)) {
              assign(property.name, value, [...path, property.name.text]);
            } else if (ts.isSpreadAssignment(property)) {
              assign(property.expression, value, path);
            }
          }
        } else if (ts.isArrayLiteralExpression(target)) {
          let spread = false;
          target.elements.forEach((element, index) => {
            spread ||= ts.isSpreadElement(element);
            if (ts.isSpreadElement(element)) {
              assign(element.expression, value, path);
            } else if (ts.isBinaryExpression(element) && element.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
              assign(element.left, value, [...path, spread ? undefined : String(index)]);
            } else if (!ts.isOmittedExpression(element)) {
              assign(element, value, [...path, spread ? undefined : String(index)]);
            }
          });
        } else {
          const symbol = symbolAt(target);
          if (symbol) {
            assignments.set(symbol, [...(assignments.get(symbol) ?? []), { value, path }]);
          }
        }
      };
      const visit = (node: ts.Node) => {
        if (ts.isBinaryExpression(node) && assignmentOperators.has(node.operatorToken.kind)) {
          assign(node.left, node.right, []);
        }
        if (ts.isForOfStatement(node) && !ts.isVariableDeclarationList(node.initializer)) {
          assign(node.initializer, node.expression, [undefined]);
        }
        if (ts.isShorthandPropertyAssignment(node) && node.objectAssignmentInitializer) {
          assign(node.name, node.objectAssignmentInitializer, []);
        }
        if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
          const declaration = checker.getResolvedSignature(node)?.declaration;
          if (declaration && !ts.isJSDocSignature(declaration)) {
            calls.set(declaration, [...(calls.get(declaration) ?? []), node]);
          }
        }
        ts.forEachChild(node, visit);
      };
      for (const sourceFile of services.program.getSourceFiles()) {
        if (!sourceFile.isDeclarationFile) {
          visit(sourceFile);
        }
      }
      const index = { assignments, calls };
      programIndexes.set(services.program, index);
      return index;
    }

    // The arguments that the calls in the program pass to a parameter
    function argumentSources(parameter: ts.ParameterDeclaration): Source[] {
      const position = parameter.parent.parameters.indexOf(parameter);
      return (programIndex().calls.get(parameter.parent) ?? []).flatMap((call) => {
        const args = ts.isCallExpression(call) || ts.isNewExpression(call) ? call.arguments ?? [] : [];
        const firstSpread = args.findIndex(ts.isSpreadElement);
        const reachable = parameter.dotDotDotToken || (firstSpread !== -1 && firstSpread <= position)
          ? args.slice(firstSpread !== -1 ? Math.min(firstSpread, position) : position)
          : args.slice(position, position + 1);
        return reachable.map((arg) => ts.isSpreadElement(arg)
          ? { value: arg.expression, path: [undefined] }
          : { value: arg, path: [] });
      });
    }

    // The values a declaration holds: initializers, defaults, call-site arguments, and getter results
    function declarationSources(declaration: ts.Declaration): Source[] {
      const own = (value: ts.Expression | undefined): Source[] => (value ? [{ value, path: [] }] : []);
      if (ts.isVariableDeclaration(declaration)) {
        const statement = declaration.parent.parent;
        return ts.isForOfStatement(statement)
          ? [{ value: statement.expression, path: [undefined] }]
          : own(declaration.initializer);
      }
      if (ts.isParameter(declaration)) {
        return [...own(declaration.initializer), ...argumentSources(declaration)];
      }
      if (ts.isBindingElement(declaration)) {
        const pattern = declaration.parent;
        const key: Key | null = declaration.dotDotDotToken
          ? null
          : ts.isObjectBindingPattern(pattern)
            ? declaration.propertyName
              ? propertyKey(declaration.propertyName)
              : (declaration.name as ts.Identifier).text
            : String(pattern.elements.indexOf(declaration));
        const parentSources = declarationSources(pattern.parent);
        return [
          ...own(declaration.initializer),
          ...parentSources.map(({ value, path }) => ({ value, path: key === null ? path : [...path, key] })),
        ];
      }
      if (ts.isPropertyDeclaration(declaration) || ts.isPropertyAssignment(declaration)) {
        return own(declaration.initializer);
      }
      if (ts.isShorthandPropertyAssignment(declaration)) {
        return own(declaration.name);
      }
      return ts.isGetAccessorDeclaration(declaration)
        ? returnedExpressions(declaration).map((value) => ({ value, path: [] }))
        : [];
    }

    function symbolValues(symbol: ts.Symbol | undefined, trace: Trace): ts.Expression[] {
      if (!symbol) {
        return [];
      }
      const sources = [
        ...(symbol.declarations ?? []).flatMap(declarationSources),
        ...(programIndex().assignments.get(symbol) ?? []),
      ];
      return sources.flatMap(({ value, path }) =>
        path.reduce<ts.Expression[]>((values, key) => values.flatMap((base) => members(base, key, trace)), [value]),
      );
    }

    // The member expressions that an object or array value holds under a key
    function members(base: ts.Expression, key: Key, trace: Trace): ts.Expression[] {
      const keys = trace.selecting.get(base) ?? new Set<Key>();
      if (keys.has(key)) {
        return [];
      }
      trace.selecting.set(base, keys.add(key));
      const matches = (name: ts.PropertyName) => {
        const property = propertyKey(name);
        return key === undefined || property === undefined || property === key;
      };
      return traced(base, { visited: new Set(), selecting: trace.selecting }).flatMap((value) => {
        if (ts.isObjectLiteralExpression(value)) {
          return value.properties.flatMap((property) => {
            if (ts.isSpreadAssignment(property)) {
              return members(property.expression, key, trace);
            }
            if (!property.name || !matches(property.name)) {
              return [];
            }
            if (ts.isPropertyAssignment(property)) {
              return [property.initializer];
            }
            if (ts.isShorthandPropertyAssignment(property)) {
              return [property.name];
            }
            return ts.isGetAccessorDeclaration(property) ? returnedExpressions(property) : [];
          });
        }
        if (ts.isArrayLiteralExpression(value)) {
          let spread = false;
          return value.elements.flatMap((element, index) => {
            spread ||= ts.isSpreadElement(element);
            if (ts.isSpreadElement(element)) {
              return members(element.expression, undefined, trace);
            }
            return spread || key === undefined || key === String(index) ? [element] : [];
          });
        }
        return [];
      });
    }

    // The expressions a call to a function returns
    function callResults(callee: ts.Expression, trace: Trace): ts.Expression[] {
      return traced(callee, { visited: new Set(), selecting: trace.selecting }).flatMap((value) => {
        const declarations = ts.isFunctionLike(value) ? [value] : (symbolAt(value)?.declarations ?? []);
        return declarations.flatMap(returnedExpressions);
      });
    }

    function isForwardRef(expression: ts.Expression): expression is ts.CallExpression {
      return ts.isCallExpression(expression) &&
        isAngularExport(checker.getTypeAtLocation(expression.expression), 'forwardRef');
    }

    // The expressions an expression can take its value from, one step back
    function sourcesOf(expression: ts.Expression, trace: Trace): ts.Expression[] {
      if (
        ts.isParenthesizedExpression(expression) ||
        ts.isSatisfiesExpression(expression) ||
        ts.isAsExpression(expression) ||
        ts.isTypeAssertionExpression(expression) ||
        ts.isNonNullExpression(expression)
      ) {
        return [expression.expression];
      }
      if (ts.isConditionalExpression(expression)) {
        return [expression.whenTrue, expression.whenFalse];
      }
      if (ts.isBinaryExpression(expression)) {
        const operator = expression.operatorToken.kind;
        if (operator === ts.SyntaxKind.CommaToken || operator === ts.SyntaxKind.EqualsToken) {
          return [expression.right];
        }
        return alternativeOperators.has(operator) || assignmentOperators.has(operator)
          ? [expression.left, expression.right]
          : [];
      }
      if (ts.isCallExpression(expression)) {
        if (isForwardRef(expression)) {
          const [callback] = expression.arguments;
          return callback ? callResults(callback, trace) : [];
        }
        const declaration = checker.getResolvedSignature(expression)?.declaration;
        return declaration && !ts.isJSDocSignature(declaration) ? returnedExpressions(declaration) : [];
      }
      if (ts.isPropertyAccessExpression(expression)) {
        return [...symbolValues(symbolAt(expression), trace), ...members(expression.expression, expression.name.text, trace)];
      }
      if (ts.isElementAccessExpression(expression)) {
        const key = literalKey(expression.argumentExpression);
        const property = key === undefined
          ? undefined
          : checker.getTypeAtLocation(expression.expression).getProperty(key);
        return [...symbolValues(property, trace), ...members(expression.expression, key, trace)];
      }
      return ts.isIdentifier(expression) ? symbolValues(symbolAt(expression), trace) : [];
    }

    // The expression and every expression its value can come from, across the program.
    // A value whose declarations have no source in the program ends the trace, so its declared type decides.
    function traced(expression: ts.Expression, trace: Trace): ts.Expression[] {
      if (trace.visited.has(expression)) {
        return [];
      }
      trace.visited.add(expression);
      return [expression, ...sourcesOf(expression, trace).flatMap((value) => traced(value, trace))];
    }

    // Whether a type is a token for HttpClient: the class, a Type or AbstractType of it, or an InjectionToken of it
    function isHttpClientTokenType(type: ts.Type): boolean {
      if (type.isUnionOrIntersection()) {
        return type.types.some(isHttpClientTokenType);
      }
      if (type.getConstructSignatures().some((signature) => hasHttpClient(signature.getReturnType()))) {
        return true;
      }
      const prototype = type.getProperty('prototype');
      if (prototype && hasHttpClient(checker.getTypeOfSymbol(prototype))) {
        return true;
      }
      return isAngularExport(type, 'InjectionToken') &&
        !!(type.flags & ts.TypeFlags.Object) &&
        !!((type as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference) &&
        checker.getTypeArguments(type as ts.TypeReference).some((argument) => hasHttpClient(argument));
    }

    // Whether any layer of the token, or any value it can hold, is typed as an HttpClient token.
    // Angular's forwardRef erases the type of the class returned by its callback, so its callback is followed too.
    function isHttpClientToken(token: ts.Expression): boolean {
      const trace: Trace = { visited: new Set(), selecting: new Map() };
      const tokens = ts.isSpreadElement(token) ? members(token.expression, '0', trace) : [token];
      return tokens.flatMap((value) => traced(value, trace)).some((value) => {
        if (isHttpClientTokenType(checker.getTypeAtLocation(value))) {
          return true;
        }
        const [callback] = isForwardRef(value) ? value.arguments : [];
        return callback !== undefined && checker.getTypeAtLocation(callback).getCallSignatures()
          .some((signature) => isHttpClientTokenType(signature.getReturnType()));
      });
    }

    // Whether an HttpClient instance is reachable in the type: directly, in a union or an
    // intersection, or as the source of a mapped type such as Readonly<HttpClient>
    function hasHttpClient(type: ts.Type, seen = new Set<ts.Type>()): boolean {
      if (seen.has(type)) {
        return false;
      }
      seen.add(type);
      if (type.isUnionOrIntersection()) {
        return type.types.some((member) => hasHttpClient(member, seen));
      }
      if (isAngularExport(type, 'HttpClient') && type.getConstructSignatures().length === 0) {
        return true;
      }
      if (!(type.flags & ts.TypeFlags.Object) || !((type as ts.ObjectType).objectFlags & ts.ObjectFlags.Mapped)) {
        return false;
      }
      const sources = [...(type.aliasTypeArguments ?? [])];
      const declaration = type.getSymbol()?.declarations?.[0];
      const constraint = declaration && ts.isMappedTypeNode(declaration)
        ? declaration.typeParameter.constraint
        : undefined;
      if (constraint && ts.isTypeOperatorNode(constraint) && constraint.operator === ts.SyntaxKind.KeyOfKeyword) {
        sources.push(checker.getTypeFromTypeNode(constraint.type));
      }
      return sources.some((source) => hasHttpClient(source, seen));
    }

    return {
      CallExpression(node) {
        if (
          !injectsIntoDeclarable(node) ||
          !isAngularExport(services.getTypeAtLocation(node.callee), 'inject')
        ) {
          return;
        }

        const [token] = services.esTreeNodeToTSNodeMap.get(node).arguments;
        if (hasHttpClient(services.getTypeAtLocation(node)) || (token && isHttpClientToken(token))) {
          context.report({ node, messageId: 'noDeclarableHttpClient' });
        }
      },
      MethodDefinition(node) {
        const [cls] = enclosingClasses(node);
        if (node.kind !== 'constructor' || !cls || classKind(cls) !== 'declarable') {
          return;
        }

        for (const parameter of node.value.params) {
          const binding = parameter.type === 'TSParameterProperty' ? parameter.parameter : parameter;
          const mapped = services.esTreeNodeToTSNodeMap.get(parameter);
          const declaration = ts.isParameter(mapped) ? mapped : (mapped.parent as ts.ParameterDeclaration);
          const injected = (ts.getDecorators(declaration) ?? []).some(({ expression }) => {
            if (!ts.isCallExpression(expression) || !isAngularExport(checker.getTypeAtLocation(expression.expression), 'Inject')) {
              return false;
            }
            const [token] = expression.arguments;
            return token !== undefined && isHttpClientToken(token);
          });
          if (injected || hasHttpClient(services.getTypeAtLocation(binding))) {
            context.report({ node: parameter, messageId: 'noDeclarableHttpClient' });
          }
        }
      },
    };
  },
});
