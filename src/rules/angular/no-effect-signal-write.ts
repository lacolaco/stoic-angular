import { ESLintUtils, type TSESTree } from '@typescript-eslint/utils';
import ts from 'typescript';
import { createRule } from '../../support/create-rule.js';

const renderPhases = ['earlyRead', 'write', 'mixedReadWrite', 'read'];

type CallableDeclaration = (
  | ts.ArrowFunction
  | ts.FunctionExpression
  | ts.FunctionDeclaration
  | ts.MethodDeclaration
  | ts.ConstructorDeclaration
  | ts.GetAccessorDeclaration
  | ts.SetAccessorDeclaration
) & { body: ts.ConciseBody };

// A class declaration stands for its implicit constructor: its instance field initializers.
type TracedDeclaration = CallableDeclaration | ts.ClassLikeDeclaration;

type CallLike = ts.CallExpression | ts.NewExpression | ts.TaggedTemplateExpression;

type MessageId = 'noEffectSignalWrite' | 'calledSignalWrite' | 'implicitSignalWrite';

function isFromAngularCore(declaration: ts.Node): boolean {
  const source = declaration.getSourceFile();
  return source.isDeclarationFile && /[/\\]node_modules[/\\]@angular[/\\]core[/\\]/.test(source.fileName);
}

function unwrap(expression: ts.Expression): ts.Expression {
  while (
    ts.isParenthesizedExpression(expression) ||
    ts.isAssertionExpression(expression) ||
    ts.isNonNullExpression(expression) ||
    ts.isSatisfiesExpression(expression)
  ) {
    expression = expression.expression;
  }
  return expression;
}

function outermost(node: ts.Node): ts.Node {
  while ((ts.isParenthesizedExpression(node.parent) || ts.isAssertionExpression(node.parent) ||
    ts.isNonNullExpression(node.parent) || ts.isSatisfiesExpression(node.parent)) &&
    node.parent.expression === node) {
    node = node.parent;
  }
  return node;
}

function stringKey(node: ts.Expression, checker: ts.TypeChecker): string | undefined {
  if (ts.isStringLiteralLike(node)) return node.text;
  const type = checker.getTypeAtLocation(node);
  return type.isStringLiteral() ? type.value : undefined;
}

// The key of a property: its name, or `@@name` for a well-known symbol such as `Symbol.iterator`.
function keyOfExpression(expression: ts.Expression, checker: ts.TypeChecker): string | undefined {
  const node = unwrap(expression);
  if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Symbol') {
    return `@@${node.name.text}`;
  }
  if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return node.text;
  const type = checker.getTypeAtLocation(node);
  if (type.isStringLiteral()) return type.value;
  if (type.isNumberLiteral()) return String(type.value);
  return undefined;
}

function memberKey(name: ts.PropertyName | undefined, checker: ts.TypeChecker): string | undefined {
  if (!name) return undefined;
  if (ts.isComputedPropertyName(name)) return keyOfExpression(name.expression, checker);
  return name.text;
}

function accessKey(access: ts.PropertyAccessExpression | ts.ElementAccessExpression,
  checker: ts.TypeChecker): string | undefined {
  return ts.isPropertyAccessExpression(access) ? access.name.text : keyOfExpression(access.argumentExpression, checker);
}

function propertyKey(symbol: ts.Symbol): string {
  const match = /^__@(\w+)@\d+$/.exec(symbol.escapedName as string);
  return match ? `@@${match[1]}` : symbol.name;
}

function displayKey(key: string): string {
  return key.startsWith('@@') ? `[Symbol.${key.slice(2)}]` : key;
}

// Whether a stored key matches the key of an access. The keys and values of a map, stored as `%key` and `%value`, match
// only themselves.
function keyMatches(stored: string, name: string | undefined): boolean {
  if (stored.startsWith('%')) return stored === name;
  if (stored === '*' || name === undefined) return true;
  if (stored === '#') return /^\d+$/.test(name);
  return stored === name;
}

function expressionSymbol(expression: ts.Expression, checker: ts.TypeChecker): ts.Symbol | undefined {
  if (ts.isElementAccessExpression(expression)) {
    const key = stringKey(expression.argumentExpression, checker);
    return key === undefined ? undefined : checker.getTypeAtLocation(expression.expression).getProperty(key);
  }
  return checker.getSymbolAtLocation(ts.isPropertyAccessExpression(expression) ? expression.name : expression);
}

function hasCallableBody(node: ts.Node): node is CallableDeclaration {
  return (ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node) ||
    ts.isMethodDeclaration(node) || ts.isConstructorDeclaration(node) || ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node)) && node.body !== undefined;
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node)?.some((modifier) => modifier.kind === kind) ?? false);
}

function isStatic(member: ts.Node): boolean {
  return hasModifier(member, ts.SyntaxKind.StaticKeyword);
}

function isAsync(node: ts.Node | undefined): boolean {
  return node !== undefined && hasModifier(node, ts.SyntaxKind.AsyncKeyword);
}

function returnedExpressions(body: ts.ConciseBody): ts.Expression[] {
  if (!ts.isBlock(body)) return [body];

  const expressions: ts.Expression[] = [];
  function visit(node: ts.Node): void {
    if (ts.isFunctionLike(node) || ts.isClassLike(node)) return;
    if (ts.isReturnStatement(node)) {
      if (node.expression) expressions.push(node.expression);
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(body);
  return expressions;
}

// The operands of the `yield` and `yield*` expressions of a generator body, outside nested functions and classes.
function yieldedExpressions(body: ts.ConciseBody): { yields: ts.Expression[]; delegates: ts.Expression[] } {
  const yields: ts.Expression[] = [];
  const delegates: ts.Expression[] = [];
  function visit(node: ts.Node): void {
    if (ts.isFunctionLike(node) || ts.isClassLike(node)) return;
    if (ts.isYieldExpression(node) && node.expression) (node.asteriskToken ? delegates : yields).push(node.expression);
    ts.forEachChild(node, visit);
  }
  visit(body);
  return { yields, delegates };
}

function isGenerator(node: ts.Node): boolean {
  return (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isMethodDeclaration(node)) &&
    node.asteriskToken !== undefined;
}

function isAssignmentOperator(kind: ts.SyntaxKind): boolean {
  return kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;
}

function resolveAlias(symbol: ts.Symbol | undefined, checker: ts.TypeChecker): ts.Symbol | undefined {
  return symbol && (symbol.flags & ts.SymbolFlags.Alias) ? checker.getAliasedSymbol(symbol) : symbol;
}

// The declarations of the variable or property that holds a receiver, under which the index records the members that
// the program stores in it.
function storageDeclarations(receiver: ts.Expression, checker: ts.TypeChecker): readonly ts.Declaration[] {
  const target = unwrap(receiver);
  if (!ts.isIdentifier(target) && !ts.isPropertyAccessExpression(target) && !ts.isElementAccessExpression(target)) {
    return [];
  }
  return resolveAlias(expressionSymbol(target, checker), checker)?.declarations ?? [];
}

function bindingKey(node: ts.BindingElement, checker: ts.TypeChecker): string | undefined {
  const key = node.propertyName ?? node.name;
  return ts.isObjectBindingPattern(key) || ts.isArrayBindingPattern(key) ? undefined : memberKey(key, checker);
}

function bindingProperty(node: ts.BindingElement, checker: ts.TypeChecker): ts.Symbol | undefined {
  const key = bindingKey(node, checker);
  return key === undefined ? undefined : checker.getPropertyOfType(checker.getTypeAtLocation(node.parent), key);
}

// Returns 'call', 'apply' or 'bind' when the callee is that method of Function from the default library.
function functionPrototypeMethod(callee: ts.Expression, program: ts.Program): string | undefined {
  if (!ts.isPropertyAccessExpression(callee)) return undefined;
  const name = callee.name.text;
  if (name !== 'call' && name !== 'apply' && name !== 'bind') return undefined;
  const declarations = expressionSymbol(callee, program.getTypeChecker())?.declarations ?? [];
  return declarations.some((declaration) => program.isSourceFileDefaultLibrary(declaration.getSourceFile()) &&
    ts.isInterfaceDeclaration(declaration.parent) &&
    ['Function', 'CallableFunction', 'NewableFunction'].includes(declaration.parent.name.text))
    ? name
    : undefined;
}

// Returns the arguments that a call passes to its target's parameters in order, or undefined when they cannot be
// matched to parameters, as with `f.apply()` and `Reflect.apply()`. A tagged template passes its strings array and then
// its substitutions.
function callArguments(call: CallLike, program: ts.Program): readonly ts.Expression[] | undefined {
  if (ts.isTaggedTemplateExpression(call)) {
    const template = call.template;
    return [template, ...(ts.isTemplateExpression(template) ? template.templateSpans.map((span) => span.expression) : [])];
  }
  const method = ts.isCallExpression(call) ? functionPrototypeMethod(unwrap(call.expression), program) : undefined;
  if (method === 'apply' || method === 'bind') return undefined;
  if (ts.isCallExpression(call) && isReflectApply(unwrap(call.expression), program)) return undefined;
  return (call.arguments ?? []).slice(method === 'call' ? 1 : 0);
}

// Whether a callee is `Reflect.apply` from the default library.
function isReflectApply(callee: ts.Expression, program: ts.Program): boolean {
  if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== 'apply' || !ts.isIdentifier(callee.expression) ||
    callee.expression.text !== 'Reflect') {
    return false;
  }
  const declarations = expressionSymbol(callee, program.getTypeChecker())?.declarations ?? [];
  return declarations.some((declaration) => program.isSourceFileDefaultLibrary(declaration.getSourceFile()));
}

// What a declaration of the default library that runs or binds a function is, wherever the program reaches it from:
// the `call()`, `apply()` and `bind()` methods of functions, and `Reflect.apply()`.
function functionMethod(declaration: ts.Node, program: ts.Program): 'call' | 'apply' | 'bind' | 'reflect' | undefined {
  if (!program.isSourceFileDefaultLibrary(declaration.getSourceFile())) return undefined;
  const parent = declaration.parent;
  if (ts.isMethodSignature(declaration) && ts.isIdentifier(declaration.name) && ts.isInterfaceDeclaration(parent) &&
    ['Function', 'CallableFunction', 'NewableFunction'].includes(parent.name.text)) {
    const name = declaration.name.text;
    return name === 'call' || name === 'apply' || name === 'bind' ? name : undefined;
  }
  return ts.isFunctionDeclaration(declaration) && declaration.name?.text === 'apply' && ts.isModuleBlock(parent) &&
    ts.isIdentifier(parent.parent.name) && parent.parent.name.text === 'Reflect'
    ? 'reflect'
    : undefined;
}

function passedArguments(args: readonly ts.Expression[], env: Env): Passed[] {
  return args.map((argument) => ts.isSpreadElement(argument)
    ? { expression: argument.expression, spread: true, env }
    : { expression: argument, spread: false, env });
}

// The arguments that an array passes as `apply()` spreads it: the elements of an array literal, or the array itself as
// a spread argument.
function appliedArguments(array: ts.Expression | undefined, env: Env): Passed[] {
  if (!array) return [];
  if (ts.isSpreadElement(array)) return [{ expression: array.expression, spread: true, env }];
  const literal = unwrap(array);
  return ts.isArrayLiteralExpression(literal)
    ? passedArguments(literal.elements, env)
    : [{ expression: array, spread: true, env }];
}

// The receiver and arguments of `f.call(receiver, ...args)` or `f.apply(receiver, args)`, whose own arguments start at
// a position. A spread argument at or before the receiver hides which argument is which,
// so every argument from it on may fill any position.
function shiftedShape(args: readonly ts.Expression[], at: number, applied: boolean, env: Env): CallShape {
  const spread = args.findIndex(ts.isSpreadElement);
  if (spread !== -1 && spread <= at) return { receiver: undefined, args: passedArguments(args.slice(spread), env) };
  const receiver = args[at];
  return {
    receiver: receiver ? { expression: receiver, spread: false, env } : undefined,
    args: applied ? appliedArguments(args[at + 1], env) : passedArguments(args.slice(at + 1), env),
  };
}

// The function that a call runs and what it passes to it. `f.call(r, a)`, `f.apply(r, [a])` and
// `Reflect.apply(f, r, [a])` run `f` with the receiver `r` and the argument `a`; a method call passes the object
// before the method as its receiver; a tagged template passes its strings array and then its substitutions.
function callShape(call: CallLike, env: Env, program: ts.Program): { target: ts.Expression; shape: CallShape } {
  if (ts.isTaggedTemplateExpression(call)) {
    const tag = unwrap(call.tag);
    const template = call.template;
    const substitutions = ts.isTemplateExpression(template) ? template.templateSpans.map((span) => span.expression) : [];
    const args = [template, ...substitutions];
    return { target: tag, shape: { receiver: methodReceiver(tag, env), args: passedArguments(args, env) } };
  }
  const callee = unwrap(call.expression);
  const args = call.arguments ?? [];
  if (ts.isCallExpression(call)) {
    const method = functionPrototypeMethod(callee, program);
    if (method === 'call' || method === 'apply') {
      return {
        target: (callee as ts.PropertyAccessExpression).expression,
        shape: shiftedShape(args, 0, method === 'apply', env),
      };
    }
    const target = args[0];
    if (isReflectApply(callee, program) && target && !ts.isSpreadElement(target)) {
      return { target, shape: shiftedShape(args.slice(1), 0, true, env) };
    }
  }
  return {
    target: callee,
    shape: {
      receiver: ts.isCallExpression(call) && call.expression.kind !== ts.SyntaxKind.SuperKeyword
        ? methodReceiver(callee, env)
        : undefined,
      args: passedArguments(args, env),
    },
  };
}

function methodReceiver(callee: ts.Expression, env: Env): Passed | undefined {
  return ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)
    ? { expression: callee.expression, spread: false, env }
    : undefined;
}

// Returns the arguments that a parameter receives, or undefined when a spread argument hides them.
function parameterArguments(
  parameter: ts.ParameterDeclaration,
  args: readonly ts.Expression[],
): readonly ts.Expression[] | undefined {
  const position = parameter.parent.parameters.indexOf(parameter);
  const spread = args.findIndex(ts.isSpreadElement);
  if (spread !== -1 && spread <= (parameter.dotDotDotToken ? args.length : position)) return undefined;
  if (parameter.dotDotDotToken) return args.slice(position);
  const argument = args[position];
  return argument ? [argument] : [];
}

function contains(ancestor: ts.Node, node: ts.Node): boolean {
  for (let current: ts.Node | undefined = node; current; current = current.parent) {
    if (current === ancestor) return true;
  }
  return false;
}

// The node that a `this` expression at a location refers to: the nearest non-arrow function, the class of an
// instance field initializer, or a static member.
function thisKey(node: ts.Node): ts.Node {
  let child = node;
  for (let current = node.parent; current; child = current, current = current.parent) {
    if (ts.isArrowFunction(current)) continue;
    if (ts.isFunctionLike(current) || ts.isClassStaticBlockDeclaration(current) || ts.isSourceFile(current)) return current;
    if (ts.isPropertyDeclaration(current) && current.initializer === child) {
      return isStatic(current) ? current : current.parent;
    }
  }
  return node.getSourceFile();
}

// The call sites of a declaration, given as the arguments they pass.
type CallSites = Map<ts.Node, (readonly ts.Expression[])[]>;

interface ProgramIndex {
  // The values assigned to each declaration after its declaration, such as `handler = () => {}` for a `let handler`
  // or `this.handler = () => {}` for a property.
  assignments: Map<ts.Node, ts.Expression[]>;
  // The values stored in a variable's members, keyed by the variable's declaration and the member's key: `*` for a
  // computed key, `#` for elements that a storing method such as `push()` or `Set.prototype.add()` adds, and `%key` and
  // `%value` for the entries that `Map.prototype.set()` adds.
  memberAssignments: Map<ts.Node, Map<string, ts.Expression[]>>;
  callSites: CallSites;
  // Declarations referenced other than as a callee, with the nodes that reference them. A function passed as an
  // argument is called where the callee calls its parameter; any other escape lets unseen code call it.
  escapes: Map<ts.Node, ts.Node[]>;
  // Maps a class or interface member to the members that override or implement it in a subtype: a class that extends
  // the type, a class or interface that names it in `implements` or `extends`, and a class instance or object literal
  // that the program passes to a location of the type.
  implementations: Map<ts.Node, Set<ts.Node>>;
  implemented: Map<ts.Node, Set<ts.Node>>;
  // Angular providers keyed by the declarations of their tokens: provider object literals, the options of
  // `@Injectable()`, and references to injectable classes listed as elements of an array, such as `providers: [Service]`.
  providers: Map<ts.Node, ts.Expression[]>;
}

const indexesByProgram = new WeakMap<ts.Program, ProgramIndex>();

function addTo<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const values = map.get(key);
  if (values) values.push(value);
  else map.set(key, [value]);
}

function addLink(map: Map<ts.Node, Set<ts.Node>>, key: ts.Node, value: ts.Node): void {
  const values = map.get(key);
  if (values) values.add(value);
  else map.set(key, new Set([value]));
}

function isTypePosition(node: ts.Node): boolean {
  for (let ancestor = node.parent; ancestor && !ts.isBlock(ancestor); ancestor = ancestor.parent) {
    if (ts.isTypeNode(ancestor) || ts.isHeritageClause(ancestor)) return true;
  }
  return false;
}

// Whether an identifier refers to a value, and not to a declaration's own name, a property name, a label, or a type.
// The object of a property access, such as `f` in `f.call()`, is a value.
function isValueReference(node: ts.Identifier): boolean {
  const parent = node.parent;
  if (ts.isPropertyAccessExpression(parent)) return parent.expression === node && !isTypePosition(node);
  if (ts.isQualifiedName(parent) || ts.isLabeledStatement(parent) ||
    ts.isBreakOrContinueStatement(parent) || ts.isExportAssignment(parent) || ts.isMetaProperty(parent)) {
    return false;
  }
  if ('name' in parent && parent.name === node) return false;
  if ('propertyName' in parent && parent.propertyName === node) return false;
  return !isTypePosition(node);
}

type ReferenceUse = readonly ts.Expression[] | 'escape' | 'ignore';

// Classifies how a reference to a function is used: called with the returned arguments, read as the receiver of a
// property access, or passed on to code that may call it with any arguments.
function referenceUse(reference: ts.Expression, program: ts.Program): ReferenceUse {
  const outer = outermost(reference);
  const parent = outer.parent;
  if ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.expression === outer) {
    return callArguments(parent, program) ?? 'escape';
  }
  if (ts.isTaggedTemplateExpression(parent) && parent.tag === outer) return callArguments(parent, program) ?? 'escape';
  if ((ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) && parent.expression === outer) {
    if (!functionPrototypeMethod(parent, program)) return 'ignore';
    const call = parent.parent;
    return ts.isCallExpression(call) && call.expression === parent ? callArguments(call, program) ?? 'escape' : 'escape';
  }
  return ts.isTypeOfExpression(parent) ? 'ignore' : 'escape';
}

function objectVariants(type: ts.Type): ts.Type[] {
  return (type.isUnion() ? type.types : [type]).filter((variant) => (variant.flags & ts.TypeFlags.Object) !== 0);
}

function isFromSource(type: ts.Type): boolean {
  return type.getSymbol()?.declarations?.some((declaration) => !declaration.getSourceFile().isDeclarationFile) ?? false;
}

// The classes in the program that `new` on an expression constructs.
function classesOf(expression: ts.Expression, checker: ts.TypeChecker): ts.ClassLikeDeclaration[] {
  const type = checker.getTypeAtLocation(expression);
  return (type.isUnion() ? type.types : [type]).flatMap((variant) => {
    const declaration = variant.getSymbol()?.declarations?.find(ts.isClassLike);
    return declaration && !declaration.getSourceFile().isDeclarationFile ? [declaration] : [];
  });
}

// The constructor implementation of a class, 'implicit' when it declares none, or undefined when it declares only
// constructors without a body.
function constructorOf(declaration: ts.ClassLikeDeclaration): CallableDeclaration | 'implicit' | undefined {
  const constructors = declaration.members.filter(ts.isConstructorDeclaration);
  if (constructors.length === 0) return 'implicit';
  return constructors.find((constructor) => constructor.body !== undefined) as CallableDeclaration | undefined;
}

function baseClasses(declaration: ts.ClassLikeDeclaration, checker: ts.TypeChecker): ts.ClassLikeDeclaration[] {
  const base = declaration.heritageClauses
    ?.find((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword)?.types[0]?.expression;
  return base ? classesOf(base, checker) : [];
}

// The declarations that `new C()` or `super()` runs first: the constructor implementation, or the class itself when
// the constructor is implicit.
function construction(expression: ts.Expression, checker: ts.TypeChecker): TracedDeclaration[] {
  return classesOf(expression, checker).flatMap((declaration): TracedDeclaration[] => {
    const constructor = constructorOf(declaration);
    if (constructor === undefined) return [];
    return [constructor === 'implicit' ? declaration : constructor];
  });
}

function isAngularCoreFunction(declaration: ts.Node, names: readonly string[]): boolean {
  return (ts.isFunctionDeclaration(declaration) || ts.isMethodDeclaration(declaration) ||
    ts.isMethodSignature(declaration)) && declaration.name !== undefined && ts.isIdentifier(declaration.name) &&
    names.includes(declaration.name.text) && isFromAngularCore(declaration);
}

function calleeDeclarations(call: CallLike, checker: ts.TypeChecker): readonly ts.Declaration[] {
  const callee = unwrap(ts.isTaggedTemplateExpression(call) ? call.tag : call.expression);
  return resolveAlias(expressionSymbol(callee, checker), checker)?.declarations ?? [];
}

// Whether a call looks up a dependency: Angular's `inject()`, or the `inject()` or `get()` method of an injector or
// of TestBed.
function isInjection(call: ts.CallExpression, checker: ts.TypeChecker): boolean {
  return calleeDeclarations(call, checker).some((declaration) => {
    if (isAngularCoreFunction(declaration, ['inject'])) return true;
    if (!isAngularCoreFunction(declaration, ['get'])) return false;
    const owner = declaration.parent;
    return (ts.isClassLike(owner) || ts.isInterfaceDeclaration(owner)) && /Injector$/.test(owner.name?.text ?? '');
  });
}

function isInjectableDecorator(call: ts.CallExpression, checker: ts.TypeChecker): boolean {
  return calleeDeclarations(call, checker).some((declaration) => isAngularCoreFunction(declaration, ['Injectable']) ||
    (ts.isVariableDeclaration(declaration) && ts.isIdentifier(declaration.name) &&
      declaration.name.text === 'Injectable' && isFromAngularCore(declaration)));
}

function isInjectable(declaration: ts.ClassLikeDeclaration, checker: ts.TypeChecker): boolean {
  return (ts.getDecorators(declaration) ?? []).some((decorator) =>
    ts.isCallExpression(decorator.expression) && isInjectableDecorator(decorator.expression, checker));
}

function tokenDeclarations(expression: ts.Expression | undefined, checker: ts.TypeChecker): readonly ts.Node[] {
  if (!expression) return [];
  const node = unwrap(expression);
  return resolveAlias(ts.isIdentifier(node) || ts.isPropertyAccessExpression(node)
    ? checker.getSymbolAtLocation(ts.isPropertyAccessExpression(node) ? node.name : node)
    : undefined, checker)?.declarations ?? [];
}

function programIndex(program: ts.Program): ProgramIndex {
  const cached = indexesByProgram.get(program);
  if (cached) return cached;

  const checker = program.getTypeChecker();
  const index: ProgramIndex = {
    assignments: new Map(),
    memberAssignments: new Map(),
    callSites: new Map(),
    escapes: new Map(),
    implementations: new Map(),
    implemented: new Map(),
    providers: new Map(),
  };

  function recordReference(reference: ts.Expression, symbol: ts.Symbol | undefined): void {
    const declarations = resolveAlias(symbol, checker)?.declarations ?? [];
    if (declarations.length === 0) return;
    const use = referenceUse(reference, program);
    if (use === 'ignore') return;
    for (const declaration of declarations) {
      if (use === 'escape') addTo(index.escapes, declaration, reference);
      else addTo(index.callSites, declaration, use);
    }
  }

  function escape(symbol: ts.Symbol | undefined, node: ts.Node): void {
    for (const declaration of resolveAlias(symbol, checker)?.declarations ?? []) addTo(index.escapes, declaration, node);
  }

  function recordMember(receiver: ts.Expression, key: string, value: ts.Expression): void {
    for (const declaration of storageDeclarations(receiver, checker)) {
      let members = index.memberAssignments.get(declaration);
      if (!members) {
        members = new Map();
        index.memberAssignments.set(declaration, members);
      }
      addTo(members, key, value);
    }
  }

  function recordSubtype(base: ts.Type, derived: ts.Type): void {
    if (base === derived) return;
    for (const property of checker.getPropertiesOfType(base)) {
      const derivedProperty = checker.getPropertyOfType(derived, property.escapedName as string);
      if (!derivedProperty || derivedProperty === property) continue;
      for (const baseDeclaration of property.declarations ?? []) {
        for (const declaration of derivedProperty.declarations ?? []) {
          if (declaration === baseDeclaration || declaration.getSourceFile().isDeclarationFile) continue;
          addLink(index.implementations, baseDeclaration, declaration);
          addLink(index.implemented, declaration, baseDeclaration);
        }
      }
    }
  }

  function recordHeritage(node: ts.ClassLikeDeclaration | ts.InterfaceDeclaration): void {
    const symbol = node.name ? checker.getSymbolAtLocation(node.name) : undefined;
    const type = symbol
      ? checker.getDeclaredTypeOfSymbol(symbol)
      : checker.getTypeAtLocation(node).getConstructSignatures()[0]?.getReturnType();
    if (!type) return;
    if (type.isClassOrInterface()) {
      for (const base of checker.getBaseTypes(type)) recordSubtype(base, type);
    }
    for (const clause of node.heritageClauses ?? []) {
      if (clause.token !== ts.SyntaxKind.ImplementsKeyword) continue;
      for (const implemented of clause.types) recordSubtype(checker.getTypeAtLocation(implemented), type);
    }
  }

  // A value passed to a location of another type, such as `const logger: Logger = new ConsoleLogger()`, implements
  // that type's members.
  function recordFlow(expression: ts.Expression): void {
    const target = checker.getContextualType(expression);
    if (!target) return;
    const sources = objectVariants(checker.getTypeAtLocation(expression)).filter(isFromSource);
    if (sources.length === 0) return;
    for (const base of objectVariants(target)) {
      for (const source of sources) recordSubtype(base, source);
    }
  }

  function isFlowPosition(node: ts.Node): node is ts.Expression {
    const parent = node.parent;
    if (!parent || !ts.isExpression(node)) return false;
    return ((ts.isVariableDeclaration(parent) || ts.isPropertyDeclaration(parent) || ts.isParameter(parent) ||
      ts.isPropertyAssignment(parent)) && parent.initializer === node) ||
      (ts.isBinaryExpression(parent) && parent.right === node &&
        parent.operatorToken.kind === ts.SyntaxKind.EqualsToken) ||
      ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) && (parent.arguments?.includes(node) ?? false)) ||
      (ts.isReturnStatement(parent) && parent.expression === node) ||
      (ts.isArrowFunction(parent) && parent.body === node) ||
      ts.isArrayLiteralExpression(parent);
  }

  function recordProviders(node: ts.ObjectLiteralExpression): void {
    const provide = node.properties.find((property): property is ts.PropertyAssignment =>
      ts.isPropertyAssignment(property) && memberKey(property.name, checker) === 'provide');
    if (provide) {
      for (const declaration of tokenDeclarations(provide.initializer, checker)) {
        addTo(index.providers, declaration, node);
      }
    }
    // `@Injectable({ useClass: ... })` and `@Injectable({ providedIn: ... })` provide the decorated class.
    const call = node.parent;
    const decorator = call?.parent;
    if (ts.isCallExpression(call) && call.arguments[0] === node && decorator && ts.isDecorator(decorator) &&
      ts.isClassLike(decorator.parent) && isInjectableDecorator(call, checker)) {
      addTo(index.providers, decorator.parent, node);
    }
  }

  function visit(node: ts.Node): void {
    if (ts.isBinaryExpression(node) && isAssignmentOperator(node.operatorToken.kind)) {
      const target = unwrap(node.left);
      if (ts.isIdentifier(target) || ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target)) {
        for (const declaration of expressionSymbol(target, checker)?.declarations ?? []) {
          addTo(index.assignments, declaration, node.right);
        }
      }
      if (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target)) {
        recordMember(target.expression, accessKey(target, checker) ?? '*', node.right);
      }
    }
    if (ts.isCallExpression(node)) {
      const callee = unwrap(node.expression);
      if (ts.isPropertyAccessExpression(callee)) {
        const keys = new Set((expressionSymbol(callee, checker)?.declarations ?? [])
          .map((declaration) => libraryKey(declaration, program)));
        const key = keys.size === 1 ? [...keys][0] : undefined;
        for (const [position, stored] of key === undefined ? [] : libraryStores[key] ?? []) {
          const stores = typeof position === 'number'
            ? node.arguments.slice(position, position + 1)
            : node.arguments.slice(position.from);
          for (const argument of stores) {
            if (!ts.isSpreadElement(argument)) recordMember(callee.expression, stored, argument);
          }
        }
      }
    }
    if (ts.isObjectLiteralExpression(node)) recordProviders(node);
    if (ts.isIdentifier(node) && ts.isArrayLiteralExpression(node.parent)) {
      for (const declaration of resolveAlias(checker.getSymbolAtLocation(node), checker)?.declarations ?? []) {
        if (ts.isClassLike(declaration) && isInjectable(declaration, checker)) addTo(index.providers, declaration, node);
      }
    }

    if (ts.isIdentifier(node)) {
      if (isValueReference(node)) recordReference(node, checker.getSymbolAtLocation(node));
    } else if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      if (!isTypePosition(node)) recordReference(node, expressionSymbol(node, checker));
    } else if (ts.isShorthandPropertyAssignment(node)) {
      escape(checker.getShorthandAssignmentValueSymbol(node), node);
    } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      escape(bindingProperty(node, checker), node);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.SuperKeyword) {
      const args = callArguments(node, program);
      for (const target of construction(node.expression, checker)) {
        if (args) addTo(index.callSites, target, args);
        else addTo(index.escapes, target, node);
      }
    }

    if (ts.isClassLike(node) || ts.isInterfaceDeclaration(node)) recordHeritage(node);
    if (isFlowPosition(node)) recordFlow(node);
    ts.forEachChild(node, visit);
  }

  for (const source of program.getSourceFiles()) {
    if (!source.isDeclarationFile && !program.isSourceFileFromExternalLibrary(source)) visit(source);
  }

  indexesByProgram.set(program, index);
  return index;
}

function closure(declarations: Iterable<ts.Node>, links: Map<ts.Node, Set<ts.Node>>): Set<ts.Node> {
  const result = new Set(declarations);
  for (const declaration of result) {
    for (const linked of links.get(declaration) ?? []) result.add(linked);
  }
  return result;
}

// Returns the declarations that a member access can run: the member that the receiver's type declares and, unless the
// receiver is `super`, every member that overrides or implements it.
function memberDeclarations(symbol: ts.Symbol | undefined, access: ts.Node, program: ts.Program): ts.Node[] {
  const declarations = symbol?.declarations ?? [];
  if ((!ts.isPropertyAccessExpression(access) && !ts.isElementAccessExpression(access)) ||
    access.expression.kind === ts.SyntaxKind.SuperKeyword) {
    return declarations;
  }
  return [...closure(declarations, programIndex(program).implementations)];
}

// The declarations that hold a function, through which the program references and calls it. Undefined when the
// function is passed on directly, as an argument, a return value, or a member of an object literal.
function functionHolders(fn: ts.SignatureDeclaration, program: ts.Program): Set<ts.Node> | undefined {
  const index = programIndex(program);
  if (ts.isFunctionDeclaration(fn)) return new Set([fn]);
  if (ts.isConstructorDeclaration(fn)) return new Set([fn, fn.parent]);
  if (ts.isMethodDeclaration(fn) && !ts.isObjectLiteralExpression(fn.parent)) {
    return closure([fn], index.implemented);
  }
  if (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) {
    const parent = fn.parent;
    if (ts.isVariableDeclaration(parent) && parent.initializer === fn) return new Set([parent]);
    if (ts.isPropertyDeclaration(parent) && parent.initializer === fn) return closure([parent], index.implemented);
  }
  return undefined;
}

// Returns the call and the argument when a node is passed directly as an argument of a call.
function argumentPosition(node: ts.Node): { call: ts.CallExpression | ts.NewExpression; argument: ts.Expression } | undefined {
  const outer = outermost(node);
  const call = outer.parent;
  if (!(ts.isCallExpression(call) || ts.isNewExpression(call)) || !ts.isExpression(outer) ||
    !(call.arguments?.includes(outer) ?? false)) {
    return undefined;
  }
  return { call, argument: outer };
}

function implementation(declaration: ts.Node, checker: ts.TypeChecker): ts.Node {
  if (!(ts.isFunctionDeclaration(declaration) || ts.isMethodDeclaration(declaration)) || declaration.body ||
    !declaration.name) {
    return declaration;
  }
  return checker.getSymbolAtLocation(declaration.name)?.declarations?.find(hasCallableBody) ?? declaration;
}

// Angular's WritableSignal declaration when the type of a node has its brand: the computed property in the declaration
// is its unique-symbol brand.
function writableSignalInterface(node: ts.Node, checker: ts.TypeChecker): ts.InterfaceDeclaration | undefined {
  const type = checker.getTypeAtLocation(node).getNonNullableType();
  for (const property of checker.getPropertiesOfType(type)) {
    for (const declaration of property.declarations ?? []) {
      const parent = declaration.parent;
      if (ts.isPropertySignature(declaration) && ts.isComputedPropertyName(declaration.name) &&
        ts.isInterfaceDeclaration(parent) && parent.name.text === 'WritableSignal' && isFromAngularCore(parent)) {
        return parent;
      }
    }
  }
  return undefined;
}

function isWritableSignal(expression: ts.Expression, checker: ts.TypeChecker): boolean {
  return writableSignalInterface(expression, checker) !== undefined;
}

function isSignalWrite(callee: ts.Expression, checker: ts.TypeChecker): boolean {
  if (!ts.isPropertyAccessExpression(callee) && !ts.isElementAccessExpression(callee)) return false;

  const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : stringKey(callee.argumentExpression, checker);
  return (name === 'set' || name === 'update') && isWritableSignal(callee.expression, checker);
}

// The set() and update() members of Angular's WritableSignal, reached through a detached reference such as
// `const { set } = count` or `const write = count.set`.
function isSignalWriteDeclaration(node: ts.Node): boolean {
  const parent = node.parent;
  return ts.isMethodSignature(node) && ts.isIdentifier(node.name) &&
    (node.name.text === 'set' || node.name.text === 'update') && ts.isInterfaceDeclaration(parent) &&
    parent.name.text === 'WritableSignal' && isFromAngularCore(parent);
}

function instanceInitializers(declaration: ts.ClassLikeDeclaration): ts.Expression[] {
  return declaration.members.flatMap((member) =>
    ts.isPropertyDeclaration(member) && member.initializer && !isStatic(member) ? [member.initializer] : []);
}

// Calls to default library functions that call members of their arguments: the argument position and the protocol.
const libraryProtocols: Readonly<Record<string, readonly [number, Protocol]>> = {
  'String': [0, 'string'],
  'Number': [0, 'number'],
  'BigInt': [0, 'number'],
  'JSON.stringify': [0, 'toJSON'],
  'Array.from': [0, 'iterate'],
  'Object.fromEntries': [0, 'iterate'],
  'Promise.all': [0, 'iterate'],
  'Promise.allSettled': [0, 'iterate'],
  'Promise.any': [0, 'iterate'],
  'Promise.race': [0, 'iterate'],
  'Promise.resolve': [0, 'then'],
  'new Set': [0, 'iterate'],
  'new Map': [0, 'iterate'],
  'new WeakSet': [0, 'iterate'],
  'new WeakMap': [0, 'iterate'],
};

// Calls to default library functions that copy the own enumerable properties of their arguments from a position on.
const libraryCopies: Readonly<Record<string, number>> = {
  'Object.assign': 1,
  'Object.values': 0,
  'Object.entries': 0,
  'JSON.stringify': 0,
};

type Protocol = 'string' | 'number' | 'iterate' | 'asyncIterate' | 'then' | 'toJSON' | 'hasInstance' | 'dispose' |
  'asyncDispose';

// The containers of the default library whose members the rule models, keyed by the interfaces that declare them.
const libraryOwners: Readonly<Record<string, string>> = {
  Array: 'Array',
  ReadonlyArray: 'Array',
  ArrayConstructor: 'Array',
  Map: 'Map',
  ReadonlyMap: 'Map',
  WeakMap: 'Map',
  MapConstructor: 'Map',
  WeakMapConstructor: 'Map',
  Set: 'Set',
  ReadonlySet: 'Set',
  WeakSet: 'Set',
  SetConstructor: 'Set',
  WeakSetConstructor: 'Set',
  Promise: 'Promise',
  PromiseConstructor: 'Promise',
  ObjectConstructor: 'Object',
  Iterator: 'Iterator',
  IteratorObject: 'Iterator',
  IterableIterator: 'Iterator',
  ArrayIterator: 'Iterator',
  MapIterator: 'Iterator',
  SetIterator: 'Iterator',
  Generator: 'Iterator',
  AsyncIterator: 'Iterator',
  AsyncIterableIterator: 'Iterator',
  AsyncIteratorObject: 'Iterator',
  AsyncGenerator: 'Iterator',
  IteratorConstructor: 'Iterator',
};

// Whether a declaration in a declaration file declares a global, rather than a member of a module.
function isGlobalDeclaration(declaration: ts.Node): boolean {
  for (let current = declaration.parent; current; current = current.parent) {
    if (ts.isModuleDeclaration(current)) return current.name.text === 'global';
    if (ts.isSourceFile(current)) return !ts.isExternalModule(current);
  }
  return false;
}

// The name under which the rule models a function or member without a body: `Owner#name` for a member of a container
// of the default library, `Owner.name` for a static member, `new Owner` for a constructor, `name` for a global function
// of the default library or of the Node.js types, and `untracked` for Angular's `untracked()`.
function libraryKey(declaration: ts.Node, program: ts.Program): string | undefined {
  if (isAngularCoreFunction(declaration, ['untracked'])) return 'untracked';
  const file = declaration.getSourceFile();
  if (!program.isSourceFileDefaultLibrary(file) &&
    !(/[/\\]node_modules[/\\]@types[/\\]node[/\\]/.test(file.fileName) && isGlobalDeclaration(declaration))) {
    return undefined;
  }
  if (ts.isFunctionDeclaration(declaration)) return declaration.name?.text;
  const parent = declaration.parent;
  // The `Iterator` class of the iterator helpers declares `next()` as an abstract method.
  if (!ts.isInterfaceDeclaration(parent) && !(ts.isClassDeclaration(parent) && parent.name)) return undefined;
  const parentName = parent.name?.text ?? '';
  const owner = libraryOwners[parentName];
  if (!owner) return undefined;
  if (ts.isConstructSignatureDeclaration(declaration)) return `new ${owner}`;
  if (!ts.isMethodSignature(declaration) && !ts.isMethodDeclaration(declaration)) return undefined;
  const name = memberKey(declaration.name, program.getTypeChecker());
  if (name === undefined) return undefined;
  return `${owner}${parentName.endsWith('Constructor') ? '.' : '#'}${name}`;
}

// What a callback that a library function runs receives as an argument: an unknown value, the receiver, the elements of
// the receiver, the values or keys of a map receiver, the value that a promise receiver resolves to, the accumulator of
// `reduce()` (the initial value and the elements), the elements that the first argument iterates, or the argument at a
// position.
type ParameterSource = 'unknown' | 'receiver' | 'elements' | 'entryValues' | 'entryKeys' | 'resolved' |
  'accumulator' | 'iterated' | number;

// The arguments that a library function runs, by position, with what each parameter of the callback receives. A
// `from` position passes the call's arguments from that position on.
type LibraryRuns = readonly (readonly [number, readonly ParameterSource[] | { readonly from: number }])[];

const elementCallback: LibraryRuns = [[0, ['elements', 'unknown', 'receiver']]];
const accumulatorCallback: LibraryRuns = [[0, ['accumulator', 'elements', 'unknown', 'receiver']]];
const comparator: LibraryRuns = [[0, ['elements', 'elements']]];
const iteratorCallback: LibraryRuns = [[0, ['elements', 'unknown']]];

// The functions without a body that the rule models by what they do with their arguments. A callback method runs its
// callback; any other modelled function, such as a method that stores its arguments, runs none of them.
const libraryModels: Readonly<Record<string, LibraryRuns>> = {
  'Array#forEach': elementCallback,
  'Array#map': elementCallback,
  'Array#flatMap': elementCallback,
  'Array#filter': elementCallback,
  'Array#find': elementCallback,
  'Array#findIndex': elementCallback,
  'Array#findLast': elementCallback,
  'Array#findLastIndex': elementCallback,
  'Array#some': elementCallback,
  'Array#every': elementCallback,
  'Array#reduce': accumulatorCallback,
  'Array#reduceRight': accumulatorCallback,
  'Array#sort': comparator,
  'Array#toSorted': comparator,
  'Array.from': [[1, ['iterated', 'unknown']]],
  'Array.fromAsync': [[1, ['iterated', 'unknown']]],
  'Map#forEach': [[0, ['entryValues', 'entryKeys', 'receiver']]],
  'Set#forEach': [[0, ['elements', 'elements', 'receiver']]],
  'Promise#then': [[0, ['resolved']], [1, ['unknown']]],
  'Promise#catch': [[0, ['unknown']]],
  'Promise#finally': [[0, []]],
  'new Promise': [[0, ['unknown', 'unknown']]],
  'queueMicrotask': [[0, []]],
  'requestAnimationFrame': [[0, ['unknown']]],
  'requestIdleCallback': [[0, ['unknown']]],
  'setTimeout': [[0, { from: 2 }]],
  'setInterval': [[0, { from: 2 }]],
  'untracked': [[0, []]],
  'Array#push': [],
  'Array#unshift': [],
  'Array#splice': [],
  'Array#fill': [],
  'Array#concat': [],
  'Array#includes': [],
  'Array#indexOf': [],
  'Array#lastIndexOf': [],
  'Array#with': [],
  'Array#toSpliced': [],
  'Array.of': [],
  'Map#set': [],
  'Map#get': [],
  'Map#has': [],
  'Map#delete': [],
  'Set#add': [],
  'Set#has': [],
  'Set#delete': [],
  'new Map': [],
  'new Set': [],
  'Array#at': [],
  'Array#pop': [],
  'Array#shift': [],
  'Array#slice': [],
  'Array#reverse': [],
  'Array#toReversed': [],
  'Array#copyWithin': [],
  'Array#flat': [],
  'Array#values': [],
  'Array#keys': [],
  'Array#entries': [],
  'Map#values': [],
  'Map#keys': [],
  'Map#entries': [],
  'Set#values': [],
  'Set#keys': [],
  'Set#entries': [],
  'Set#union': [],
  'Set#intersection': [],
  'Set#difference': [],
  'Set#symmetricDifference': [],
  'Promise.resolve': [],
  'Promise.reject': [],
  'Promise.all': [],
  'Promise.allSettled': [],
  'Promise.any': [],
  'Promise.race': [],
  'Object.assign': [],
  'Object.freeze': [],
  'Object.seal': [],
  'Object.preventExtensions': [],
  'Object.keys': [],
  'Object.values': [],
  'Object.entries': [],
  'Object.fromEntries': [],
  'Array#@@iterator': [],
  'Map#@@iterator': [],
  'Set#@@iterator': [],
  'Iterator#@@iterator': [],
  'Iterator#@@asyncIterator': [],
  'Iterator#next': [],
  'Iterator#return': [],
  'Iterator#throw': [],
  'Iterator#map': iteratorCallback,
  'Iterator#filter': iteratorCallback,
  'Iterator#flatMap': iteratorCallback,
  'Iterator#forEach': iteratorCallback,
  'Iterator#some': iteratorCallback,
  'Iterator#every': iteratorCallback,
  'Iterator#find': iteratorCallback,
  'Iterator#reduce': [[0, ['accumulator', 'elements', 'unknown']]],
  'Iterator#take': [],
  'Iterator#drop': [],
  'Iterator#toArray': [],
  'Iterator.from': [],
};

// The members that store their arguments in the receiver: the argument positions, or every argument from a `from`
// position on, and the key under which the receiver stores them: `#` for elements, `%key` and `%value` for the keys and
// values of a map.
const libraryStores: Readonly<Record<string, readonly (readonly [number | { readonly from: number }, string])[]>> = {
  'Array#push': [[{ from: 0 }, '#']],
  'Array#unshift': [[{ from: 0 }, '#']],
  'Array#splice': [[{ from: 2 }, '#']],
  'Array#fill': [[0, '#']],
  'Set#add': [[0, '#']],
  'Map#set': [[0, '%key'], [1, '%value']],
};

interface Env {
  readonly key: string;
  readonly entries: ReadonlyMap<ts.Node, readonly Value[]>;
}

// A function together with the parameter values and `this` values of the activations that enclose it. A function that
// `bind()` returns also has the `bind()` calls that made it, in the order they ran; its environment holds the values
// of their arguments, keyed by the argument nodes. A `bind()` call that binds its own result again, as a recursion may,
// marks the binding as repeated: its arguments may then fill any number of positions.
interface FnValue {
  readonly kind: 'fn';
  readonly node: ts.SignatureDeclaration;
  readonly env: Env;
  readonly bound?: Binding;
  readonly key: string;
}
interface Binding { readonly calls: readonly ts.CallExpression[]; readonly repeated: boolean }
// An argument that a call passes to the function it runs, traced in an environment, or, for an argument that `bind()`
// fixed, given by its values. A spread argument passes what its operand iterates, which `values` then holds.
interface Passed {
  readonly expression: ts.Expression;
  readonly spread: boolean;
  readonly env: Env;
  readonly values?: readonly Value[];
}
// What a call passes to the function it runs: the receiver and the arguments in order.
interface CallShape { readonly receiver: Passed | undefined; readonly args: readonly Passed[] }
interface ObjectValue {
  readonly kind: 'object';
  readonly node: ts.ObjectLiteralExpression | ts.ArrayLiteralExpression;
  readonly env: Env;
  readonly key: string;
}
// An instance of a class in the program, with the arguments bound to its constructor parameters.
interface InstanceValue { readonly kind: 'instance'; readonly cls: ts.ClassLikeDeclaration; readonly env: Env; readonly key: string }
// A container that the program builds without a literal, such as the array that a rest parameter receives or the
// result of a built-in method: its elements, the elements at each position of a tuple such as a map entry, and whether
// every property key, not only an index, reads its elements, as for the object that `Object.fromEntries()` returns.
interface ElementsValue {
  readonly kind: 'elements';
  readonly items: readonly Value[];
  readonly positions?: readonly (readonly Value[])[];
  readonly record?: boolean;
  // The values that the last result of `next()` holds, such as what the `return` statements of a generator return.
  readonly completion?: readonly Value[];
  // For the generator objects of program generators and the iterator helpers over them, the runs of the generator's
  // body with its bound arguments, which iterating the object or calling its `next()`, `return()` or `throw()` starts.
  readonly runs?: readonly Invocation[];
  // A generator object: besides `items` and `completion`, it iterates what its runs yield and completes with what they
  // return. These are read from the runs when needed, so the object is identified by its runs alone.
  readonly generator?: boolean;
  readonly key: string;
}
// A value that the program does not show, such as an argument from code outside the program. Its type stands for it.
interface UnknownValue { readonly kind: 'unknown'; readonly location: ts.Node; readonly key: string }
// The functions bound to a parameter that the program only calls without arguments and whose results it does not
// use, represented by what calling them writes and runs. Functions that do the same share one value.
interface ThunkValue { readonly kind: 'thunk'; readonly effect: Effect; readonly key: string }
// The functions bound to a parameter whose call results the program does not use, when each of their parameters is a
// thunk parameter: what calling them writes and runs by themselves, and the positions of the arguments they call.
// Functions that do the same share one value, and the first of them stands for the others where an argument has no
// thunk.
interface SummaryValue {
  readonly kind: 'summary';
  readonly effect: Effect;
  readonly called: readonly number[];
  readonly representative: FnValue;
  readonly key: string;
}
type Value = FnValue | ObjectValue | InstanceValue | ElementsValue | UnknownValue | ThunkValue | SummaryValue;

type Tracer = (node: ts.Node, env: Env) => readonly Value[];

// A function run with its parameters, its `this`, and the values of the activations that enclose it.
interface Invocation { readonly fn: TracedDeclaration; readonly env: Env; readonly key: string }

// What evaluating a node runs: a signal write at the node itself, and the invocations it starts.
interface Operation {
  readonly kind: 'direct' | 'call' | 'implicit';
  readonly label: string;
  readonly local: boolean;
  readonly successors: readonly Invocation[];
  // What calling thunk values runs.
  readonly effects: readonly Effect[];
}

interface Region {
  readonly candidates: ReadonlyMap<ts.Node, readonly Operation[]>;
  // Functions and classes defined in the region, which run only when something calls or constructs them.
  readonly nested: readonly TracedDeclaration[];
}

interface Effect {
  // The nodes that write to a signal.
  readonly writes: ReadonlySet<ts.Node>;
  // The functions and classes defined inside effect callbacks that run.
  readonly invoked: ReadonlySet<ts.Node>;
}

interface Report { readonly messageId: MessageId; readonly data?: Record<string, string> }

interface TraceState {
  previous: Map<string, readonly Value[]>;
  current: Map<string, readonly Value[]>;
  stack: Set<string>;
  seeds: Map<string, number>;
  // The environments of the calls of each function that the trace is inside, outermost first.
  active: Map<ts.Node, readonly Env[]>;
}

const reportsByProgram = new WeakMap<ts.Program, ReadonlyMap<ts.Node, Report>>();
const nodeIds = new WeakMap<ts.Node, number>();
let nextNodeId = 0;

function nodeId(node: ts.Node): number {
  let id = nodeIds.get(node);
  if (id === undefined) {
    id = nextNodeId++;
    nodeIds.set(node, id);
  }
  return id;
}

// The node whose activation an environment entry belongs to: the function of a parameter, or of a parameter whose
// default runs, which the default's own entry records.
function entryOwner(key: ts.Node): ts.Node {
  if (ts.isParameter(key)) return key.parent;
  return ts.isParameter(key.parent) && key.parent.initializer === key ? key.parent.parent : key;
}

// The state that the rounds of an analysis share: interned keys, and the bindings of the widened contexts of
// recursions that build new arguments on every round. Each binding is a set that only grows; a round that grows one
// leaves the analysis to run again with the larger sets, until a round adds nothing, so that the bindings reach their
// least fixpoint.
interface SharedState {
  readonly interned: Map<string, string>;
  // The growing sets, each with the key that stands for it whatever it holds.
  readonly growing: WeakMap<readonly Value[], string>;
  readonly contexts: Map<string, Map<ts.Node, Value[]>>;
  // The folded generator objects and containers, by the path from their context.
  readonly elements: Map<string, ElementsValue>;
  // The context that each growing environment and set belongs to: the widened context entered from outside every
  // widened context.
  readonly roots: Map<string, string>;
  readonly setRoots: WeakMap<readonly Value[], string>;
  grown: boolean;
}

// Analyzes the effect callbacks of a program and returns the nodes to report, each at the outermost node of its
// effect callback that runs the write.
function analyzeProgram(program: ts.Program): ReadonlyMap<ts.Node, Report> {
  const cached = reportsByProgram.get(program);
  if (cached) return cached;
  const shared: SharedState = {
    interned: new Map(), growing: new WeakMap(), contexts: new Map(), elements: new Map(), roots: new Map(),
    setRoots: new WeakMap(), grown: false,
  };
  for (;;) {
    shared.grown = false;
    const reports = analyzeRound(program, shared);
    if (!shared.grown) {
      reportsByProgram.set(program, reports);
      return reports;
    }
  }
}

function analyzeRound(program: ts.Program, shared: SharedState): ReadonlyMap<ts.Node, Report> {
  const checker = program.getTypeChecker();
  const index = programIndex(program);
  const interned = shared.interned;
  const intern = (text: string): string => {
    let key = interned.get(text);
    if (key === undefined) {
      key = `#${interned.size}`;
      interned.set(text, key);
    }
    return key;
  };
  const EMPTY: Env = { key: '', entries: new Map() };
  function dedupe(values: Iterable<Value>): Value[] {
    const map = new Map<string, Value>();
    for (const value of values) map.set(value.key, value);
    return [...map.values()];
  }

  const setKeys = new WeakMap<readonly Value[], string>();

  function setKey(values: readonly Value[]): string {
    let key = shared.growing.get(values) ?? setKeys.get(values);
    if (key === undefined) {
      key = intern([...new Set(values.map((value) => value.key))].sort().join(','));
      setKeys.set(values, key);
    }
    return key;
  }

  function makeEnv(entries: Map<ts.Node, readonly Value[]>): Env {
    if (entries.size === 0) return EMPTY;
    const parts = [...entries]
      .map(([node, values]) => [nodeId(node), setKey(values)] as const)
      .sort((left, right) => left[0] - right[0])
      .map(([id, key]) => `${id}=${key}`);
    return { key: intern(parts.join(';')), entries };
  }

  function withEntries(env: Env, entries: Iterable<readonly [ts.Node, readonly Value[]]>): Env {
    const map = new Map(env.entries);
    for (const [key, values] of entries) map.set(key, dedupe([...map.get(key) ?? [], ...values]));
    return makeEnv(map);
  }

  // Keeps the entries of the activations that enclose a location, other than those of `exclude`.
  function scope(env: Env, location: ts.Node, exclude?: ts.Node): Env {
    if (env.entries.size === 0) return env;
    const entries = new Map<ts.Node, readonly Value[]>();
    for (const [key, values] of env.entries) {
      const owner = entryOwner(key);
      if (owner !== exclude && contains(owner, location)) entries.set(key, values);
    }
    return entries.size === env.entries.size ? env : makeEnv(entries);
  }

  const captures = new Map<ts.Node, Set<ts.Node>>();

  // The parameters and `this` bindings of enclosing activations that a function refers to, directly or through the
  // functions nested in it.
  function capturedKeys(fn: ts.Node): Set<ts.Node> {
    let keys = captures.get(fn);
    if (keys) return keys;
    keys = new Set();
    const found = keys;
    const addDeclarations = (symbol: ts.Symbol | undefined): void => {
      for (const declaration of symbol?.declarations ?? []) {
        let parameter: ts.Node | undefined = declaration;
        while (parameter && ts.isBindingElement(parameter)) parameter = parameter.parent.parent;
        if (parameter && ts.isParameter(parameter) && !contains(fn, parameter)) {
          found.add(parameter);
          if (parameter.initializer) found.add(parameter.initializer);
        }
      }
    };
    const visit = (node: ts.Node): void => {
      if (ts.isIdentifier(node)) {
        addDeclarations(ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node
          ? checker.getShorthandAssignmentValueSymbol(node.parent)
          : checker.getSymbolAtLocation(node));
      } else if (node.kind === ts.SyntaxKind.ThisKeyword || node.kind === ts.SyntaxKind.SuperKeyword) {
        const key = thisKey(node);
        if (!contains(fn, key)) found.add(key);
      }
      ts.forEachChild(node, visit);
    };
    ts.forEachChild(fn, visit);
    return keys;
  }

  // The environment that a function value keeps: the entries of enclosing activations that the function refers to.
  function closureEnv(env: Env, fn: ts.Node): Env {
    if (env.entries.size === 0) return env;
    const keys = capturedKeys(fn);
    const entries = new Map<ts.Node, readonly Value[]>();
    for (const [key, values] of env.entries) {
      if (keys.has(key)) entries.set(key, values);
    }
    return entries.size === env.entries.size ? env : makeEnv(entries);
  }

  // Whether every value that an environment binds is also bound by another environment.
  function within(inner: Env, outer: Env): boolean {
    for (const [key, values] of inner.entries) {
      const bound = outer.entries.get(key);
      if (!bound) return false;
      const keys = new Set(bound.map((value) => value.key));
      if (values.some((value) => !keys.has(value.key))) return false;
    }
    return true;
  }

  function fnValue(node: ts.SignatureDeclaration, env: Env, bound?: Binding): FnValue {
    const suffix = bound ? `^${bound.calls.map(nodeId).join(',')}${bound.repeated ? '*' : ''}` : '';
    return { kind: 'fn', node, env, ...bound ? { bound } : {}, key: intern(`f${nodeId(node)}@${env.key}${suffix}`) };
  }

  function objectValue(node: ts.ObjectLiteralExpression | ts.ArrayLiteralExpression, env: Env): ObjectValue {
    return { kind: 'object', node, env, key: intern(`o${nodeId(node)}@${env.key}`) };
  }

  function elementsValue(items: readonly Value[], record = false, completion: readonly Value[] = [],
    runs: readonly Invocation[] = []): ElementsValue {
    const unique = dedupe(items);
    const returned = dedupe(completion);
    const started = [...new Map(runs.map((run) => [run.key, run])).values()];
    const suffix = (returned.length > 0 ? `>${setKey(returned)}` : '') +
      (started.length > 0 ? `!${started.map((run) => run.key).sort().join(',')}` : '');
    return {
      kind: 'elements',
      items: unique,
      record,
      completion: returned,
      ...started.length > 0 ? { runs: started } : {},
      key: intern(`e${record ? 'r' : ''}[${setKey(unique)}]${suffix}`),
    };
  }

  // The values that calling a function with a body gives: what it returns, or for a generator, a generator object
  // that iterates what it yields, including the values that its `yield*` operands iterate, and that runs the body when
  // something iterates it.
  function callResult(fn: CallableDeclaration, env: Env, t: Tracer): Value[] {
    const returned = returnedExpressions(fn.body).flatMap((expression) => [...t(expression, env)]);
    if (!isGenerator(fn)) return returned;
    const run = invocation(fn, env);
    return [{ kind: 'elements', items: [], completion: [], runs: [run], generator: true, key: intern(`g!${run.key}`) }];
  }

  // The values that the elements of a container value hold, with what the runs of a generator object yield.
  function itemsOf(value: ElementsValue, t: Tracer): Value[] {
    if (!value.generator) return [...value.items];
    return [...value.items, ...(value.runs ?? []).flatMap((run) => {
      const { yields, delegates } = yieldedExpressions((run.fn as CallableDeclaration).body);
      return [
        ...yields.flatMap((expression) => [...t(expression, run.env)]),
        ...delegates.flatMap((expression) => contentsOf(expression, run.env, t)),
      ];
    })];
  }

  // The values that the last result of `next()` on a container value holds.
  function completionOf(value: ElementsValue, t: Tracer): Value[] {
    if (!value.generator) return [...value.completion ?? []];
    return [...value.completion ?? [], ...(value.runs ?? []).flatMap((run) =>
      returnedExpressions((run.fn as CallableDeclaration).body).flatMap((expression) => [...t(expression, run.env)]))];
  }

  // The runs of generator bodies that iterating values starts.
  function generatorRuns(found: readonly Value[]): Invocation[] {
    return found.flatMap((value) => value.kind === 'elements' ? value.runs ?? [] : []);
  }

  function tupleValue(positions: readonly (readonly Value[])[]): ElementsValue {
    const unique = positions.map((position) => dedupe(position));
    const parts = unique.map((position) => setKey(position)).join('|');
    return { kind: 'elements', items: dedupe(unique.flat()), positions: unique, key: intern(`t[${parts}]`) };
  }

  function unknown(location: ts.Node): UnknownValue {
    return { kind: 'unknown', location, key: intern(`u${nodeId(location)}`) };
  }

  function invocation(fn: TracedDeclaration, env: Env): Invocation {
    return { fn, env, key: `${nodeId(fn)}@${env.key}` };
  }

  // ---- Widened contexts of recursions ----

  // A recursion that builds new arguments on every round, such as `f(o, d) { f({ a: () => o.a() }, d - 1); }`, binds
  // its parameters to values that nest without end: each round's object captures the previous round's binding. The
  // rule analyzes such a recursion in a widened context of its own, keyed by the function and the call that entered
  // the recursion, whose bindings are growing sets: the union of the bindings of every round. A value that enters the
  // context and nests a value of its own function, object literal, class or kind of container is folded: the nested
  // value shares the bindings of the value that encloses it, which are growing sets of their own, one for each such
  // value along the path from the context's binding to the value. A value that nests no value of its own tag keeps
  // its bindings. The values of a context are then finite, and the rounds of the analysis grow the sets to their least
  // fixpoint. Contexts entered by different calls never share bindings.

  interface Shape { readonly tags: ReadonlySet<string>; readonly unfolded: boolean }
  const shapes = new Map<string, Shape>();

  function tagOf(value: Value): string | undefined {
    switch (value.kind) {
      case 'fn':
        return `f${nodeId(value.node)}`;
      case 'object':
        return `o${nodeId(value.node)}`;
      case 'instance':
        return `i${nodeId(value.cls)}`;
      case 'elements':
        return value.generator ? 'g' : `e${value.record ? 'r' : ''}`;
      default:
        return undefined;
    }
  }

  // The sets that a value refers to directly, with the runs of a generator object, each with its tag.
  function parts(value: Value): { found: readonly Value[]; tag?: string }[] {
    const envParts = (env: Env, tag?: string): { found: readonly Value[]; tag?: string }[] =>
      [...env.entries.values()].map((found) => ({ found, tag }));
    if (value.kind === 'fn' || value.kind === 'object' || value.kind === 'instance') return envParts(value.env);
    if (value.kind !== 'elements') return [];
    return [value.items, value.completion ?? [], ...value.positions ?? []].map((found) => ({ found }))
      .concat((value.runs ?? []).flatMap((run) => envParts(run.env, `r${nodeId(run.fn)}`)));
  }

  // The tags of the values nested in a value, and whether it needs folding: it nests, through sets that are not
  // growing, a value of its own function, object literal, class or kind of container. Without such nesting a value has
  // a depth bounded by the number of tags, so the values that need no folding are finite.
  function shapeOf(value: Value): Shape {
    const known = shapes.get(value.key);
    if (known) return known;
    const tags = new Set<string>();
    let unfolded = false;
    for (const { found, tag } of parts(value)) {
      if (shared.growing.has(found)) continue;
      if (tag) tags.add(tag);
      for (const inner of found) {
        const shape = shapeOf(inner);
        if (shape.unfolded) unfolded = true;
        shape.tags.forEach((nested) => tags.add(nested));
        const innerTag = tagOf(inner);
        if (innerTag) tags.add(innerTag);
      }
    }
    const own = tagOf(value);
    if (own && tags.has(own)) unfolded = true;
    const shape = { tags, unfolded };
    shapes.set(value.key, shape);
    return shape;
  }

  function growingEnv(key: string): Env {
    let entries = shared.contexts.get(key);
    if (!entries) {
      entries = new Map();
      shared.contexts.set(key, entries);
    }
    return { key, entries };
  }

  function grow(target: Value[], added: Iterable<Value>): void {
    const keys = new Set(target.map((value) => value.key));
    for (const value of added) {
      if (keys.has(value.key)) continue;
      keys.add(value.key);
      target.push(value);
      shared.grown = true;
    }
  }

  function growingSet(owner: string, entries: Map<ts.Node, Value[]>, node: ts.Node): Value[] {
    let found = entries.get(node);
    if (!found) {
      found = [];
      entries.set(node, found);
      shared.growing.set(found, intern(`${owner}=${nodeId(node)}`));
      shared.setRoots.set(found, shared.roots.get(owner) ?? owner);
      shared.grown = true;
    }
    return found;
  }

  // Adds values, folded, to a growing set. The values of a growing set are folded already.
  function addFolded(set: Value[], found: readonly Value[], path: string, ancestors: ReadonlyMap<string, string>): void {
    if (found === set) return;
    grow(set, shared.growing.has(found) ? found : found.map((value) => fold(value, path, ancestors)));
  }

  // Adds the bindings of an environment, folded, to the growing environment of a path.
  function foldEnv(env: Env, tag: string, path: string, ancestors: ReadonlyMap<string, string>): Env {
    const key = ancestors.get(tag) ?? intern(`${path}/${tag}`);
    const inner = new Map(ancestors).set(tag, key);
    if (!shared.roots.has(key)) shared.roots.set(key, foldRoot);
    const target = growingEnv(key);
    const entries = shared.contexts.get(key) as Map<ts.Node, Value[]>;
    for (const [node, found] of env.entries) {
      addFolded(growingSet(key, entries, node), found, `${key}/${nodeId(node)}`, inner);
    }
    return target;
  }

  // Folds a value that enters a widened context: a value of a tag that a value enclosing it along the path has is
  // folded into that value, and a value that nests a value of its own tag into a value of the path.
  function fold(value: Value, path: string, ancestors: ReadonlyMap<string, string>): Value {
    const tag = tagOf(value);
    if (!tag) return value;
    if (!ancestors.has(tag) && !shapeOf(value).unfolded) return value;
    if (value.kind === 'fn' || value.kind === 'object' || value.kind === 'instance') {
      const env = foldEnv(value.env, tag, path, ancestors);
      if (value.kind === 'fn') return fnValue(value.node, env, value.bound);
      if (value.kind === 'object') return objectValue(value.node, env);
      return { kind: 'instance', cls: value.cls, env, key: intern(`i${nodeId(value.cls)}@${env.key}`) };
    }
    if (value.kind !== 'elements') return value;
    if (shared.growing.has(value.items)) return value;
    // The generator objects of a widened context fold into one per root context, whose runs are one context for each
    // generator, so that iterating a folded object starts at most one run of each generator.
    const key = ancestors.get(tag) ?? intern(value.generator ? `${foldRoot}/${tag}` : `${path}/${tag}`);
    const inner = new Map(ancestors).set(tag, key);
    let folded = shared.elements.get(key);
    if (!folded) {
      const items: Value[] = [];
      const completion: Value[] = [];
      shared.growing.set(items, intern(`${key}=items`));
      shared.growing.set(completion, intern(`${key}=completion`));
      shared.setRoots.set(items, foldRoot);
      shared.setRoots.set(completion, foldRoot);
      folded = { kind: 'elements', items, completion, record: value.record ?? false, runs: [],
        ...value.generator ? { generator: true } : {}, key };
      shared.elements.set(key, folded);
      shared.grown = true;
    }
    grow(folded.items as Value[], [...value.items, ...(value.positions ?? []).flat()]
      .map((item) => fold(item, `${key}/i`, inner)));
    grow(folded.completion as Value[], (value.completion ?? []).map((item) => fold(item, `${key}/c`, inner)));
    const runs = folded.runs as Invocation[];
    for (const run of value.runs ?? []) {
      const started = invocation(run.fn, foldEnv(run.env, `r${nodeId(run.fn)}`, `${key}/r`, inner));
      if (runs.some((known) => known.key === started.key)) continue;
      runs.push(started);
      shared.grown = true;
    }
    return folded;
  }

  const rootMemo = new Map<string, string | null>();
  const widened = new Set<string>();

  // The widened context that a value belongs to: the root of a growing set that it refers to.
  function rootOfValue(value: Value): string | undefined {
    let known = rootMemo.get(value.key);
    if (known === undefined) {
      rootMemo.set(value.key, null);
      known = null;
      for (const { found } of parts(value)) {
        known = rootOfSet(found) ?? null;
        if (known !== null) break;
      }
      rootMemo.set(value.key, known);
    }
    return known ?? undefined;
  }

  function rootOfSet(found: readonly Value[]): string | undefined {
    const root = shared.setRoots.get(found);
    if (root !== undefined) return root;
    for (const value of found) {
      const inner = rootOfValue(value);
      if (inner !== undefined) return inner;
    }
    return undefined;
  }

  function rootOfEnv(env: Env): string | undefined {
    const root = shared.roots.get(env.key);
    if (root !== undefined) return root;
    for (const found of env.entries.values()) {
      const inner = rootOfSet(found);
      if (inner !== undefined) return inner;
    }
    return undefined;
  }

  let foldRoot = '';

  // The widened context of a recursion of a function entered by a call: the union of the bindings of its rounds. A
  // recursion entered from inside a widened context, whose entry refers to that context's sets, belongs to the context
  // entered from outside every widened context, so that the rounds of nested recursions share one context for each
  // function instead of one for each round of the enclosing recursion. So does a recursion whose later rounds refer to
  // such a context.
  function widen(fn: ts.Node, entry: Env, rounds: readonly Env[]): Env {
    let root = rootOfEnv(entry);
    for (const env of rounds) root ??= rootOfEnv(env);
    const key = intern(`w${nodeId(fn)}@${root ?? entry.key}`);
    if (!shared.roots.has(key)) shared.roots.set(key, root ?? key);
    foldRoot = shared.roots.get(key) as string;
    const target = growingEnv(key);
    const entries = shared.contexts.get(key) as Map<ts.Node, Value[]>;
    for (const env of [entry, ...rounds]) {
      // An environment folded once in this round adds nothing new until a growing set grows, which starts another
      // round.
      const pair = `${key}|${env.key}`;
      if (widened.has(pair)) continue;
      widened.add(pair);
      for (const [node, found] of env.entries) {
        addFolded(growingSet(key, entries, node), found, `${key}/${nodeId(node)}`, new Map());
      }
    }
    return target;
  }

  // ---- Value tracing ----

  const valueMemo = new Map<string, readonly Value[]>();

  // Returns the values that a node evaluates to in an environment. Cycles are resolved by iterating to a fixpoint.
  function values(node: ts.Node, env: Env): readonly Value[] {
    const scoped = scope(env, node);
    const key = `${nodeId(node)}|${scoped.key}`;
    const memo = valueMemo.get(key);
    if (memo) return memo;
    let previous = new Map<string, readonly Value[]>();
    for (;;) {
      const state: TraceState = { previous, current: new Map(), stack: new Set(), seeds: new Map(), active: new Map() };
      const result = trace(node, scoped, state);
      let stable = true;
      for (const [seed, size] of state.seeds) {
        if ((state.current.get(seed)?.length ?? 0) > size) stable = false;
      }
      if (stable) {
        for (const [entry, entryValues] of state.current) valueMemo.set(entry, entryValues);
        return result;
      }
      previous = state.current;
    }
  }

  function trace(node: ts.Node, env: Env, state: TraceState): readonly Value[] {
    const scoped = scope(env, node);
    const key = `${nodeId(node)}|${scoped.key}`;
    const memo = valueMemo.get(key) ?? state.current.get(key);
    if (memo) return memo;
    if (state.stack.has(key)) {
      const seed = state.previous.get(key) ?? [];
      if (!state.seeds.has(key)) state.seeds.set(key, seed.length);
      return seed;
    }
    state.stack.add(key);
    const out = new Map<string, Value>();
    compute(node, scoped, state, out);
    state.stack.delete(key);
    const result = [...out.values()];
    state.current.set(key, result);
    return result;
  }

  function signatureDeclarations(location: ts.Node): ts.Node[] {
    const type = checker.getTypeAtLocation(location);
    return (type.isUnion() ? type.types : [type]).flatMap((variant) => variant.getCallSignatures()
      .flatMap((signature) => signature.declaration ? [implementation(signature.declaration, checker)] : []));
  }

  // The functions among values, with the call signatures of the types of unknown values.
  function callables(found: readonly Value[]): FnValue[] {
    const result: FnValue[] = [];
    for (const value of found) {
      if (value.kind === 'fn') result.push(value);
      else if (value.kind === 'unknown') {
        for (const declaration of signatureDeclarations(value.location)) {
          if (ts.isFunctionLike(declaration)) result.push(fnValue(declaration, EMPTY));
        }
      }
    }
    return result;
  }

  function compute(node: ts.Node, env: Env, state: TraceState, out: Map<string, Value>): void {
    const t: Tracer = (next, nextEnv) => trace(next, nextEnv, state);
    const add = (found: Iterable<Value>): void => {
      for (const value of found) out.set(value.key, value);
    };
    const sub = (next: ts.Node, nextEnv = env): void => add(t(next, nextEnv));

    const assigned = index.assignments.get(node) ?? [];
    for (const value of assigned) sub(value);

    if (ts.isGetAccessorDeclaration(node)) {
      // Reading the property evaluates to what the getter returns.
      if (node.body) {
        for (const returned of returnedExpressions(node.body)) sub(returned);
      }
    } else if (ts.isSetAccessorDeclaration(node)) {
      return;
    } else if (ts.isFunctionLike(node)) {
      const target = implementation(node, checker);
      if (ts.isFunctionLike(target)) add([fnValue(target, hasCallableBody(target) ? closureEnv(env, target) : EMPTY)]);
    } else if (ts.isShorthandPropertyAssignment(node)) {
      for (const declaration of resolveAlias(checker.getShorthandAssignmentValueSymbol(node), checker)?.declarations ??
        []) {
        sub(declaration);
      }
    } else if (ts.isParameter(node)) {
      const bound = env.entries.get(node);
      if (node.initializer && (!bound || env.entries.has(node.initializer))) sub(node.initializer);
      if (bound) add(bound);
      else add(unboundParameterValues(node, t));
    } else if (ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node) || ts.isPropertyDeclaration(node)) {
      if (node.initializer) {
        sub(node.initializer);
      } else if (ts.isVariableDeclaration(node) && ts.isVariableDeclarationList(node.parent) &&
        ts.isForOfStatement(node.parent.parent) && node.parent.parent.initializer === node.parent) {
        add(iteratedValues(node.parent.parent.expression, env, t));
      } else if (assigned.length === 0 && !hasModifier(node, ts.SyntaxKind.AbstractKeyword)) {
        add([unknown(node.name)]);
      }
    } else if (ts.isPropertySignature(node)) {
      if (assigned.length === 0 && !index.implementations.has(node)) add([unknown(node.name)]);
    } else if (ts.isBindingElement(node)) {
      if (node.initializer) sub(node.initializer);
      add(bindingValues(node, env, t));
    } else if (ts.isExpression(node)) {
      computeExpression(node, env, state, t, add);
    }
  }

  function computeExpression(node: ts.Expression, env: Env, state: TraceState, t: Tracer,
    add: (found: Iterable<Value>) => void): void {
    const sub = (next: ts.Node, nextEnv = env): void => add(t(next, nextEnv));
    const expression = unwrap(node);
    if (expression !== node) {
      sub(expression);
    } else if (ts.isConditionalExpression(expression)) {
      sub(expression.whenTrue);
      sub(expression.whenFalse);
    } else if (ts.isBinaryExpression(expression)) {
      const operator = expression.operatorToken.kind;
      if (operator === ts.SyntaxKind.BarBarToken || operator === ts.SyntaxKind.QuestionQuestionToken ||
        operator === ts.SyntaxKind.BarBarEqualsToken || operator === ts.SyntaxKind.QuestionQuestionEqualsToken ||
        operator === ts.SyntaxKind.AmpersandAmpersandEqualsToken) {
        sub(expression.left);
      }
      if (operator === ts.SyntaxKind.BarBarToken || operator === ts.SyntaxKind.QuestionQuestionToken ||
        operator === ts.SyntaxKind.AmpersandAmpersandToken || operator === ts.SyntaxKind.CommaToken ||
        isAssignmentOperator(operator)) {
        sub(expression.right);
      }
    } else if (ts.isCallExpression(expression) || ts.isTaggedTemplateExpression(expression)) {
      const callee = unwrap(ts.isCallExpression(expression) ? expression.expression : expression.tag);
      if (ts.isCallExpression(expression) && functionPrototypeMethod(callee, program) === 'bind') {
        // `bind()` returns its target functions with the receiver and arguments bound; a value that shows no function
        // stays as it is.
        add(t((callee as ts.PropertyAccessExpression).expression, env).flatMap((value) => {
          const functions = value.kind === 'fn' || value.kind === 'unknown' ? callables([value]) : [];
          return functions.length > 0 ? functions.map((fn) => boundFunction(fn, expression, env, t)) : [value];
        }));
        return;
      }
      if (ts.isCallExpression(expression) && isInjection(expression, checker)) {
        add(injectedValues(tokenDeclarations(expression.arguments[0], checker), expression, t));
        return;
      }
      const resolution = resolveCallee(expression, env, t);
      for (const target of resolution.targets) {
        const fn = target.node as CallableDeclaration;
        const rounds = state.active.get(fn) ?? [];
        const bound = bindParameters(fn, boundShape(target, resolution.shape).args, t, target.env);
        // A recursive call that builds new arguments on each round is traced in the widened context of the recursion.
        const [entry, ...later] = rounds;
        const callEnv = entry && later.length > 0 ? widen(fn, entry, [...later, bound]) : bound;
        state.active.set(fn, [...rounds, callEnv]);
        add(callResult(fn, callEnv, t));
        state.active.set(fn, rounds);
      }
      if (resolution.opaque) {
        for (const group of bodylessGroups(resolution.bodyless, resolution.shape)) {
          const keys = modelledKeys(group.declarations);
          add((keys && ts.isCallExpression(expression) && libraryResult(expression, keys, group.shape, t)) ||
            [unknown(expression)]);
        }
      }
    } else if (ts.isNewExpression(expression)) {
      const classes = classesOf(expression.expression, checker)
        .filter((declaration) => !hasModifier(declaration, ts.SyntaxKind.AbstractKeyword));
      if (classes.length === 0) {
        // `new Map(entries)` and `new Set(values)` hold the values that their argument iterates.
        const keys = modelledKeys(constructSignatures(expression));
        if (keys?.every((key) => key === 'new Map' || key === 'new Set')) {
          add([elementsValue(passedContents(newShape(expression, env), 0, t))]);
        } else {
          add([unknown(expression)]);
        }
      }
      for (const declaration of classes) {
        add([instanceValue(declaration, newShape(expression, env).args, env, t)]);
      }
    } else if (ts.isObjectLiteralExpression(expression) || ts.isArrayLiteralExpression(expression)) {
      add([objectValue(expression, env)]);
    } else if (expression.kind === ts.SyntaxKind.ThisKeyword) {
      add(env.entries.get(thisKey(expression)) ?? [unknown(expression)]);
    } else if (ts.isIdentifier(expression)) {
      const declarations = resolveAlias(checker.getSymbolAtLocation(expression), checker)?.declarations ?? [];
      if (declarations.length === 0) add([unknown(expression)]);
      for (const declaration of declarations) sub(declaration);
    } else if (ts.isPropertyAccessExpression(expression) || ts.isElementAccessExpression(expression)) {
      add(accessValues(expression, env, t));
    } else if (ts.isAwaitExpression(expression)) {
      sub(expression.expression);
    } else if (!ts.isFunctionLike(expression) && !ts.isClassLike(expression)) {
      add([unknown(expression)]);
    }
    if (ts.isFunctionLike(expression)) {
      add([fnValue(expression, closureEnv(env, expression))]);
    }
  }

  // ---- Library functions ----

  // The library keys of functions without a body, or undefined when one of them is not modelled.
  function modelledKeys(declarations: readonly ts.Node[]): string[] | undefined {
    const keys: string[] = [];
    for (const declaration of declarations) {
      const key = libraryKey(declaration, program);
      if (key === undefined || !Object.hasOwn(libraryModels, key)) return undefined;
      keys.push(key);
    }
    return keys.length > 0 ? [...new Set(keys)] : undefined;
  }

  function constructSignatures(expression: ts.NewExpression): ts.Node[] {
    const declaration = checker.getResolvedSignature(expression)?.declaration;
    return declaration ? [declaration] : [];
  }

  // The values that a container shows, without the unknown value that stands for the container itself.
  function traced(found: readonly Value[], container: ts.Node): Value[] {
    return found.filter((value) => value.kind !== 'unknown' || value.location !== container);
  }

  function isArrayLike(value: Value): boolean {
    return (value.kind === 'elements' && !value.record) ||
      (value.kind === 'object' && ts.isArrayLiteralExpression(value.node));
  }

  // The values of the own enumerable properties of a value: the members of an object literal, including those of the
  // objects that it spreads, the fields of a class instance, and the elements of an array. Methods and accessors that a
  // class declares belong to its prototype.
  function ownValuesOf(value: Value, t: Tracer): Value[] {
    if (value.kind === 'elements') return itemsOf(value, t);
    if (value.kind === 'object') {
      if (ts.isArrayLiteralExpression(value.node)) return elementsOf([value], t);
      return value.node.properties.flatMap((property) => {
        if (ts.isSpreadAssignment(property)) {
          return t(property.expression, value.env).flatMap((inner) => ownValuesOf(inner, t));
        }
        const env = ts.isMethodDeclaration(property) || ts.isAccessor(property)
          ? withEntries(closureEnv(value.env, property), [[property, [value]]])
          : value.env;
        return memberValuesOf(property, env, value, t);
      });
    }
    if (value.kind !== 'instance') return [];
    return classChain(value.cls).flatMap((declaration) => declaration.members.flatMap((member) => {
      if (ts.isConstructorDeclaration(member)) {
        return member.parameters.filter((parameter) => ts.isParameterPropertyDeclaration(parameter, member))
          .flatMap((parameter) => memberValuesOf(parameter, value.env, value, t));
      }
      if (!ts.isPropertyDeclaration(member) || isStatic(member)) return [];
      return memberValuesOf(member, withEntries(closureEnv(value.env, member), [[declaration, [value]]]), value, t);
    }));
  }

  // The values of the own enumerable properties of the value of an expression, with those that the program stores in
  // the variable or property that holds it.
  function ownValues(expression: ts.Expression, env: Env, t: Tracer): Value[] {
    return [
      ...t(expression, env).flatMap((value) => ownValuesOf(value, t)),
      ...storedMembers(expression, undefined, env, t),
    ];
  }

  // The values that a call to modelled library functions returns, or undefined when the rule does not model them.
  // Retrieving methods return the values that their container holds, transforming methods return a container of them,
  // and callback methods such as `map()` and `then()` return what their callback returns. A result that no value in
  // the program determines is an unknown value, which the declared type of the call stands for.
  function libraryResult(call: ts.CallExpression, keys: readonly string[], shape: CallShape, t: Tracer): Value[] |
    undefined {
    const args = shape.args;
    const receiver = shape.receiver;
    const contents = (): Value[] => receiver ? passedArgumentContents(receiver, t) : [];
    const receiverFound = (): Value[] => receiverValues(shape, t);
    const has = (position: number): boolean => argumentsAt(shape, position).length > 0;
    const argument = (position: number): Value[] => passedValues(shape, position, t);
    const argumentContents = (position: number): Value[] => passedContents(shape, position, t);
    const ownValuesAt = (position: number): Value[] => argumentsAt(shape, position).flatMap((passed) =>
      passed.spread || passed.values
        ? passedArgumentValues(passed, t).flatMap((value) => ownValuesOf(value, t))
        : traced(ownValues(passed.expression, passed.env, t), passed.expression));
    // The values that the callback at a position returns, with each parameter taking the values of its source.
    const returnsOf = (position: number, sources: readonly ParameterSource[]): Value[] => {
      if (!has(position)) return [];
      const parameters = sources.map((source) => parameterSource(source, shape, t));
      return callables(argument(position)).flatMap((fn) => hasCallableBody(fn.node)
        ? callResult(fn.node, callbackEnv(fn, parameters), t)
        : []);
    };
    // Spreads the arrays among values into their elements, as `concat()` and `flat()` do.
    const flatten = (found: readonly Value[]): Value[] =>
      found.flatMap((value) => isArrayLike(value) ? elementsOf([value], t) : [value]);
    const flat = (found: Value[], depth: number): Value[] => {
      const seen = new Set<string>();
      for (let level = 0; level < depth && found.some((value) => isArrayLike(value) && !seen.has(value.key)); level++) {
        for (const value of found) if (isArrayLike(value)) seen.add(value.key);
        found = flatten(found);
      }
      return found;
    };
    const plain = (found: readonly Value[]): Value[] => found.length > 0 ? [...found] : [unknown(call)];
    const container = (found: readonly Value[]): Value[] => found.length > 0 ? [elementsValue(found)] : [unknown(call)];
    const tuples = (positions: readonly (readonly Value[])[]): Value[] =>
      positions.some((position) => position.length > 0) ? [elementsValue([tupleValue(positions)])] : [unknown(call)];
    // An iterator that a lazy iterator helper returns iterates its source when something iterates it, and so starts
    // the runs of the generator objects that it wraps.
    const lazy = (found: readonly Value[], sources = receiver ? passedArgumentValues(receiver, t) : []): Value[] => {
      const runs = generatorRuns(sources);
      return runs.length > 0 ? [elementsValue(found, false, [], runs)] : container(found);
    };

    const result: Value[] = [];
    for (const key of keys) {
      switch (key) {
        case 'Array.of':
          result.push(elementsValue(args.flatMap((passed) => passedArgumentValues(passed, t))));
          break;
        case 'Array#at':
        case 'Array#find':
        case 'Array#findLast':
        case 'Array#pop':
        case 'Array#shift':
          result.push(...plain(contents()));
          break;
        case 'Array#slice':
        case 'Array#filter':
        case 'Array#reverse':
        case 'Array#toReversed':
        case 'Array#sort':
        case 'Array#toSorted':
        case 'Array#copyWithin':
        case 'Array#splice':
        case 'Array#values':
        case 'Array#@@iterator':
        case 'Set#@@iterator':
        case 'Iterator#toArray':
        case 'Set#values':
        case 'Set#keys':
        case 'Set#intersection':
        case 'Set#difference':
          result.push(...container(contents()));
          break;
        case 'Iterator#filter':
        case 'Iterator#take':
        case 'Iterator#drop':
          result.push(...lazy(contents()));
          break;
        case 'Array#fill':
          result.push(...container([...contents(), ...argument(0)]));
          break;
        case 'Array#with':
          result.push(...container([...contents(), ...argument(1)]));
          break;
        case 'Array#toSpliced':
          result.push(...container([
            ...contents(),
            ...args.slice(2).flatMap((passed) => passedArgumentValues(passed, t)),
          ]));
          break;
        case 'Array#concat':
          result.push(...container([
            ...contents(),
            ...args.flatMap((passed) => {
              const found = passedArgumentValues(passed, t);
              return [
                ...passed.spread ? found.flatMap((value) => isArrayLike(value) ? elementsOf([value], t) : [])
                : found.some(isArrayLike) ? passedArgumentContents(passed, t) : [],
                ...found.filter((value) => !isArrayLike(value) && value.kind !== 'unknown'),
              ];
            }),
          ]));
          break;
        case 'Array#flat': {
          const depth = args[0] && !args[0].spread ? args[0].expression : undefined;
          const literal = depth && ts.isNumericLiteral(unwrap(depth)) ? Number((unwrap(depth) as ts.NumericLiteral).text)
            : undefined;
          result.push(...container(flat(contents(), depth ? literal ?? Infinity : has(0) ? Infinity : 1)));
          break;
        }
        case 'Array#map':
          result.push(...container(returnsOf(0, ['elements', 'unknown', 'receiver'])));
          break;
        case 'Array#flatMap':
          result.push(...container(flatten(returnsOf(0, ['elements', 'unknown', 'receiver']))));
          break;
        case 'Array#reduce':
        case 'Array#reduceRight':
          result.push(...plain([
            ...returnsOf(0, ['accumulator', 'elements', 'unknown', 'receiver']),
            ...has(1) ? argument(1) : contents(),
          ]));
          break;
        case 'Array#entries':
          result.push(...tuples([[], contents()]));
          break;
        case 'Array#keys':
        case 'Object.keys':
        case 'Promise.reject':
          result.push(unknown(call));
          break;
        case 'Set#entries': {
          const found = contents();
          result.push(...tuples([found, found]));
          break;
        }
        case 'Set#union':
        case 'Set#symmetricDifference':
          result.push(...container([...contents(), ...argumentContents(0)]));
          break;
        case 'Map#get':
          result.push(...plain(receiver ? entryValues(receiver, '1', t) : []));
          break;
        case 'Map#values':
          result.push(...container(receiver ? entryValues(receiver, '1', t) : []));
          break;
        case 'Map#keys':
          result.push(...container(receiver ? entryValues(receiver, '0', t) : []));
          break;
        case 'Map#entries':
        case 'Map#@@iterator':
          result.push(...container(contents()));
          break;
        case 'Iterator#@@iterator':
        case 'Iterator#@@asyncIterator':
          result.push(...plain(receiverFound()));
          break;
        case 'Iterator#next':
        case 'Iterator#throw':
        case 'Iterator#return': {
          // The result of a step is an object whose `value` holds what the iterator yields or returns. A promise of
          // it, from an async iterator, resolves to the same values.
          const found = [
            ...key === 'Iterator#return' ? argument(0) : contents(),
            ...(receiver ? passedArgumentValues(receiver, t) : []).flatMap((value) =>
              value.kind === 'elements' ? completionOf(value, t) : []),
          ];
          result.push(...found.length > 0 ? [elementsValue(found, true)] : [unknown(call)]);
          break;
        }
        case 'Iterator#map':
          result.push(...lazy(returnsOf(0, ['elements', 'unknown'])));
          break;
        case 'Iterator#flatMap':
          result.push(...lazy(flatten(returnsOf(0, ['elements', 'unknown']))));
          break;
        case 'Iterator#find':
          result.push(...plain(contents()));
          break;
        case 'Iterator#reduce':
          result.push(...plain([
            ...returnsOf(0, ['accumulator', 'elements', 'unknown']),
            ...has(1) ? argument(1) : contents(),
          ]));
          break;
        case 'Iterator.from':
          result.push(...lazy(argumentContents(0), argument(0)));
          break;
        case 'Array.from':
        case 'Array.fromAsync': {
          // Without a map function among the values passed at its position, the iterated values themselves.
          const unmapped = callables(argument(1)).length === 0 || argumentsAt(shape, 1).some(({ spread }) => spread);
          result.push(...container([
            ...returnsOf(1, ['iterated', 'unknown']),
            ...unmapped ? argumentContents(0) : [],
          ]));
          break;
        }
        case 'Object.values':
          result.push(...container(ownValuesAt(0)));
          break;
        case 'Object.entries':
          result.push(...tuples([[], ownValuesAt(0)]));
          break;
        case 'Object.fromEntries': {
          const found = memberValues(argumentContents(0), '1', () => [], t);
          result.push(...found.length > 0 ? [elementsValue(found, true)] : [unknown(call)]);
          break;
        }
        case 'Object.assign':
          for (const position of args.keys()) result.push(...argument(position));
          break;
        case 'Object.freeze':
        case 'Object.seal':
        case 'Object.preventExtensions':
        case 'Promise.resolve':
          result.push(...plain(argument(0)));
          break;
        case 'Promise.all':
          result.push(...container(argumentContents(0)));
          break;
        case 'Promise.allSettled': {
          // Each outcome is an object whose `value` is the resolved value.
          const found = argumentContents(0);
          result.push(...found.length > 0 ? [elementsValue([elementsValue(found, true)])] : [unknown(call)]);
          break;
        }
        case 'Promise.race':
        case 'Promise.any':
          result.push(...plain(argumentContents(0)));
          break;
        case 'Promise#then': {
          const resolved = receiverFound();
          const fulfilled = callables(argument(0));
          result.push(...plain([
            ...returnsOf(0, ['resolved']),
            ...returnsOf(1, ['unknown']),
            ...fulfilled.length === 0 ? resolved : [],
          ]));
          break;
        }
        case 'Promise#catch':
          result.push(...plain([...receiverFound(), ...returnsOf(0, ['unknown'])]));
          break;
        case 'Promise#finally':
          result.push(...plain(receiverFound()));
          break;
        default:
          return undefined;
      }
    }
    return result;
  }

  // The arguments that a call can pass at a position: the argument there, or, with a spread argument at or before the
  // position, every argument from the first spread on.
  function argumentsAt(shape: CallShape, position: number): readonly Passed[] {
    const args = shape.args;
    const first = args.findIndex((passed) => passed.spread);
    return first === -1 || position < first ? args.slice(position, position + 1) : args.slice(first);
  }

  // The values that a call can pass at a position, including the elements of spread arguments.
  function passedValues(shape: CallShape, position: number, t: Tracer): Value[] {
    return argumentsAt(shape, position).flatMap((passed) => passedArgumentValues(passed, t));
  }

  // The values that the arguments that a call can pass at a position hold.
  function passedContents(shape: CallShape, position: number, t: Tracer): Value[] {
    return argumentsAt(shape, position).flatMap((passed) => passedArgumentContents(passed, t));
  }

  // The values that a container holds: what iterating it gives, without the unknown value that stands for the container
  // itself.
  function contentsOf(container: ts.Expression, env: Env, t: Tracer): Value[] {
    return traced(iteratedValues(container, env, t), container);
  }

  // The values at a position of the entries that a map receiver holds: 0 for the keys and 1 for the values.
  function entryValues(receiver: Passed, position: '0' | '1', t: Tracer): Value[] {
    return memberValues(passedArgumentContents(receiver, t), position, () => [], t);
  }

  // The values that a library function passes to a parameter of a callback.
  function parameterSource(source: ParameterSource, shape: CallShape, t: Tracer): Value[] {
    if (typeof source === 'number') return passedValues(shape, source, t);
    const receiver = shape.receiver;
    const elements = (): Value[] => receiver ? passedArgumentContents(receiver, t) : [];
    switch (source) {
      case 'unknown':
        return [];
      case 'receiver':
      case 'resolved':
        return receiverValues(shape, t);
      case 'elements':
        return elements();
      case 'entryValues':
        return receiver ? entryValues(receiver, '1', t) : [];
      case 'entryKeys':
        return receiver ? entryValues(receiver, '0', t) : [];
      case 'accumulator':
        return [...elements(), ...passedValues(shape, 1, t)];
      case 'iterated':
        return passedContents(shape, 0, t);
    }
  }

  // The environment in which a library function runs a callback: each parameter takes the values passed to it, or an
  // unknown value, which its declared type stands for, when the program shows none. A callback that `bind()` made
  // takes its bound arguments first. A default may run, as the library may pass undefined.
  function callbackEnv(fn: FnValue, parameters: readonly (readonly Value[])[]): Env {
    if (!hasCallableBody(fn.node)) return fn.env;
    const bound = boundShape(fn, { receiver: undefined, args: [] }).args;
    const spread = bound.findIndex((passed) => passed.spread);
    const fixed = bound.slice(0, spread === -1 ? bound.length : spread).map((passed) => passed.values ?? []);
    const loose = spread === -1 ? undefined
      : dedupe([...bound.slice(spread).flatMap((passed) => passed.values ?? []), ...parameters.flat()]);
    const given = (position: number): readonly Value[] => position < fixed.length ? fixed[position] ?? []
      : loose ?? parameters[position - fixed.length] ?? [];
    const entries = new Map(fn.env.entries);
    fn.node.parameters.forEach((parameter, position) => {
      const passed = parameter.dotDotDotToken
        ? [elementsValue(Array.from({ length: Math.max(fixed.length + parameters.length, position) - position },
          (_, offset) => given(position + offset)).flat().concat(loose ?? []))]
        : dedupe(given(position));
      entries.set(parameter, passed.length > 0 ? passed : [unknown(parameter.name)]);
      if (parameter.initializer) entries.set(parameter.initializer, [unknown(parameter.initializer)]);
    });
    return makeEnv(entries);
  }

  interface CalleeResolution {
    direct: boolean;
    // The expression of the function that the call runs, and what the call passes to it.
    target: ts.Expression;
    shape: CallShape;
    targets: FnValue[];
    effects: Effect[];
    summaries: SummaryValue[];
    opaque: boolean;
    bodyless: FnValue[];
  }

  function resolveCallee(call: ts.CallExpression | ts.TaggedTemplateExpression, env: Env, t: Tracer): CalleeResolution {
    const callee = unwrap(ts.isCallExpression(call) ? call.expression : call.tag);
    const method = ts.isCallExpression(call) ? functionPrototypeMethod(callee, program) : undefined;
    const { target, shape } = callShape(call, env, program);
    const resolution: CalleeResolution = {
      direct: ts.isCallExpression(call) && isSignalWrite(callee, checker),
      target,
      shape,
      targets: [],
      effects: [],
      summaries: [],
      opaque: false,
      bodyless: [],
    };
    // `f.bind()` only creates a function; `f.call()`, `f.apply()` and `Reflect.apply(f)` run `f`.
    if (method === 'bind') return resolution;
    const found = t(target, env);
    for (const value of found) {
      if (value.kind === 'thunk') resolution.effects.push(value.effect);
      if (value.kind === 'summary') resolution.summaries.push(value);
    }
    for (const value of callables(found)) {
      if (isSignalWriteDeclaration(value.node)) resolution.direct = true;
      else if (hasCallableBody(value.node)) resolution.targets.push(value);
      else {
        resolution.opaque = true;
        resolution.bodyless.push(value);
      }
    }
    if (!resolution.direct && resolution.targets.length === 0 && resolution.effects.length === 0 &&
      resolution.summaries.length === 0) {
      resolution.opaque = true;
    }
    return resolution;
  }

  // The body-less functions that a call runs, grouped by what the call passes to them. A call that resolves to no
  // function forms one group without declarations. The group of the functions that `bind()` did not make is `unbound`.
  function bodylessGroups(fns: readonly FnValue[],
    shape: CallShape): { declarations: ts.Node[]; shape: CallShape; unbound: boolean }[] {
    if (fns.length === 0) return [{ declarations: [], shape, unbound: true }];
    const groups = new Map<string, { declarations: ts.Node[]; shape: CallShape; unbound: boolean }>();
    for (const fn of fns) {
      const key = fn.bound ? `${fn.bound.calls.map(nodeId).join(',')}${fn.bound.repeated ? '*' : ''}@${fn.env.key}` : '';
      const group = groups.get(key);
      if (group) group.declarations.push(fn.node);
      else groups.set(key, { declarations: [fn.node], shape: boundShape(fn, shape), unbound: !fn.bound });
    }
    return [...groups.values()];
  }

  function newShape(call: ts.NewExpression | ts.CallExpression, env: Env): CallShape {
    return callShape(call, env, program).shape;
  }

  // What a call passes to a function value: a function that `bind()` made receives its bound receiver, and its bound
  // arguments before those of the call.
  function boundShape(fn: FnValue, shape: CallShape): CallShape {
    const bound = fn.bound;
    if (!bound) return shape;
    let receiver: Passed | undefined;
    const args: Passed[] = [];
    bound.calls.forEach((call, position) => {
      const own = call.arguments.map((argument): Passed => {
        const spread = ts.isSpreadElement(argument);
        return {
          expression: spread ? argument.expression : argument,
          spread: spread || bound.repeated,
          env: EMPTY,
          values: fn.env.entries.get(argument) ?? [],
        };
      });
      const hidden = call.arguments.length > 0 && ts.isSpreadElement(call.arguments[0] as ts.Expression);
      if (position === 0 && !hidden) receiver = own[0];
      args.push(...hidden ? own : own.slice(1));
    });
    return { receiver, args: [...args, ...shape.args] };
  }

  // The function that `bind()` returns for a function value. The values of the call's receiver and arguments are kept
  // in the function's environment, keyed by the argument nodes; a call that binds its own result again adds to them.
  function boundFunction(fn: FnValue, call: ts.CallExpression, env: Env, t: Tracer): FnValue {
    const calls = fn.bound?.calls ?? [];
    const repeated = calls.includes(call);
    const entries = call.arguments.map((argument): readonly [ts.Node, readonly Value[]] => [argument,
      ts.isSpreadElement(argument) ? contentsOf(argument.expression, env, t) : t(argument, env)]);
    return fnValue(fn.node, withEntries(fn.env, entries), {
      calls: repeated ? calls : [...calls, call],
      repeated: repeated || (fn.bound?.repeated ?? false),
    });
  }

  // The values that an argument passes: for a spread argument, what its operand iterates.
  function passedArgumentValues(passed: Passed, t: Tracer): Value[] {
    if (passed.values) return [...passed.values];
    return passed.spread ? contentsOf(passed.expression, passed.env, t) : [...t(passed.expression, passed.env)];
  }

  // The values that iterating what an argument passes gives.
  function passedArgumentContents(passed: Passed, t: Tracer): Value[] {
    if (!passed.spread && !passed.values) return contentsOf(passed.expression, passed.env, t);
    return passedArgumentValues(passed, t).flatMap((value) => isArrayLike(value) ? elementsOf([value], t)
      : customIteration(value, t) ?? []);
  }

  // The values of the receiver that a call passes, without the unknown value that stands for the receiver itself.
  function receiverValues(shape: CallShape, t: Tracer): Value[] {
    const receiver = shape.receiver;
    if (!receiver) return [];
    return receiver.values ? [...receiver.values] : traced(t(receiver.expression, receiver.env), receiver.expression);
  }

  // The arguments that a parameter can receive: the argument at its position, or, with a spread argument at or before
  // it, or with arguments that the call does not show (`open`), every argument from there on.
  function parameterPassed(parameter: ts.ParameterDeclaration, args: readonly Passed[],
    open: boolean): { passed: readonly Passed[]; hidden: boolean } {
    const position = parameter.parent.parameters.indexOf(parameter);
    const spread = args.findIndex((passed) => passed.spread);
    if (parameter.dotDotDotToken) {
      return { passed: args.slice(spread === -1 ? position : Math.min(position, spread)), hidden: spread !== -1 || open };
    }
    if (spread !== -1 && spread <= position) return { passed: args.slice(spread), hidden: true };
    const argument = args[position];
    return { passed: argument ? [argument] : [], hidden: !argument && open };
  }

  // Whether a parameter's default runs: the argument at its position may be undefined because the call does not pass
  // one, a spread argument of undetermined length hides it, or its type includes undefined.
  function defaultRuns(parameter: ts.ParameterDeclaration, args: readonly Passed[] | undefined): boolean {
    if (!args) return true;
    const position = parameter.parent.parameters.indexOf(parameter);
    let index = 0;
    for (const passed of args) {
      if (passed.spread) {
        const elements = passed.values ? undefined : fixedElements(passed.expression);
        if (!elements) return true;
        if (position < index + elements.length) return mayBeUndefined(elements[position - index]);
        index += elements.length;
        continue;
      }
      if (index === position) return mayBeUndefined(checker.getTypeAtLocation(passed.expression));
      index++;
    }
    return true;
  }

  // The types of the elements that spreading an expression passes, when their number is fixed: an array literal without
  // spread elements or a tuple without optional or rest elements. A hole stands as undefined.
  function fixedElements(expression: ts.Expression): readonly (ts.Type | undefined)[] | undefined {
    const literal = unwrap(expression);
    if (ts.isArrayLiteralExpression(literal)) {
      if (literal.elements.some(ts.isSpreadElement)) return undefined;
      return literal.elements.map((element) => ts.isOmittedExpression(element) ? undefined
        : checker.getTypeAtLocation(element));
    }
    const type = checker.getTypeAtLocation(expression);
    if (!checker.isTupleType(type)) return undefined;
    const target = (type as ts.TypeReference).target as ts.TupleType;
    if (target.elementFlags.some((flags) => (flags & ts.ElementFlags.Required) === 0)) return undefined;
    return checker.getTypeArguments(type as ts.TypeReference);
  }

  function mayBeUndefined(type: ts.Type | undefined): boolean {
    if (!type) return true;
    if (type.isUnion()) return type.types.some(mayBeUndefined);
    if (type.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void | ts.TypeFlags.Any | ts.TypeFlags.Unknown)) return true;
    if (type.flags & ts.TypeFlags.Instantiable) {
      const constraint = checker.getBaseConstraintOfType(type);
      return !constraint || constraint === type || mayBeUndefined(constraint);
    }
    return false;
  }

  // Binds the parameters of a function to the values of a call's arguments. A parameter that a spread argument or
  // arguments the call does not show (`open`) hide also takes an unknown value; `args` undefined hides every
  // parameter. A parameter's default runs only where `defaultRuns()` allows it, which the environment records with an
  // entry keyed by the default.
  function bindParameters(fn: CallableDeclaration, args: readonly Passed[] | undefined, t: Tracer, base: Env,
    extra: Iterable<readonly [ts.Node, readonly Value[]]> = [], abstract = false, open = false): Env {
    const entries = new Map(base.entries);
    for (const parameter of fn.parameters) {
      if (parameter.initializer && defaultRuns(parameter, args)) {
        entries.set(parameter.initializer, [unknown(parameter.initializer)]);
      }
      if (!args) {
        entries.set(parameter, [unknown(parameter.name)]);
        continue;
      }
      const { passed, hidden } = parameterPassed(parameter, args, open);
      const given = dedupe(passed.flatMap((argument) => passedArgumentValues(argument, t)));
      const hiddenValues = hidden ? [unknown(parameter.name)] : [];
      if (parameter.dotDotDotToken) {
        entries.set(parameter, [elementsValue(given), ...hiddenValues]);
        continue;
      }
      const found = dedupe([...given, ...hiddenValues]);
      const abstraction = !abstract ? undefined
        : isThunkParameter(parameter) ? thunkOf(found)
        : isCalledParameter(parameter) ? summaryOf(found)
        : undefined;
      entries.set(parameter, abstraction ? [abstraction] : found);
    }
    for (const [key, entryValues] of extra) entries.set(key, entryValues);
    return makeEnv(entries);
  }

  // The environment of a call of a function value whose arguments the program does not show, after the arguments that
  // `bind()` fixed.
  function withUnknownParameters(target: FnValue): Env {
    if (!hasCallableBody(target.node)) return target.env;
    return target.bound
      ? bindParameters(target.node, boundShape(target, { receiver: undefined, args: [] }).args, values, target.env, [],
        false, true)
      : bindParameters(target.node, undefined, values, target.env);
  }


  function instanceValue(declaration: ts.ClassLikeDeclaration, args: readonly Passed[] | undefined,
    callerEnv: Env, t: Tracer): InstanceValue {
    const entries = new Map(scope(callerEnv, declaration).entries);
    // The constructor that receives the arguments: the first explicit one in the base class chain.
    for (let current: ts.ClassLikeDeclaration | undefined = declaration; current && args;) {
      const constructor = constructorOf(current);
      if (constructor === undefined) break;
      if (constructor !== 'implicit') {
        for (const [key, entryValues] of bindParameters(constructor, args, t, EMPTY).entries) {
          entries.set(key, entryValues);
        }
        break;
      }
      current = baseClasses(current, checker)[0];
    }
    const env = makeEnv(entries);
    return { kind: 'instance', cls: declaration, env, key: intern(`i${nodeId(declaration)}@${env.key}`) };
  }

  // The invocations that constructing a class runs, with `this` bound to the instances.
  function constructionInvocations(declaration: ts.ClassLikeDeclaration, args: readonly Passed[] | undefined,
    callerEnv: Env, t: Tracer, instances: readonly Value[]): Invocation[] {
    const constructor = constructorOf(declaration);
    if (constructor === undefined) return [];
    const outer = scope(callerEnv, declaration);
    if (constructor === 'implicit') {
      return [
        invocation(declaration, withEntries(outer, [[declaration, instances]])),
        ...baseClasses(declaration, checker).flatMap((base) =>
          constructionInvocations(base, args, callerEnv, t, instances)),
      ];
    }
    return [invocation(constructor, bindParameters(constructor, args, t, outer,
      [[constructor, instances], [declaration, instances]]))];
  }

  function classChain(declaration: ts.ClassLikeDeclaration): ts.ClassLikeDeclaration[] {
    const chain: ts.ClassLikeDeclaration[] = [];
    for (let current: ts.ClassLikeDeclaration | undefined = declaration; current && !chain.includes(current);
      current = baseClasses(current, checker)[0]) {
      chain.push(current);
    }
    return chain;
  }

  // The members of an object literal or a class instance that a key selects, with the environment in which each runs.
  // Undefined when the value has no such member of its own, so that it comes from a prototype or the type.
  function findMembers(value: ObjectValue | InstanceValue, key: string | undefined, t: Tracer):
    { member: ts.Node; env: Env }[] | undefined {
    if (value.kind === 'instance') {
      for (const declaration of classChain(value.cls)) {
        const found: { member: ts.Node; env: Env }[] = [];
        for (const member of declaration.members) {
          if (isStatic(member)) continue;
          if (ts.isConstructorDeclaration(member)) {
            for (const parameter of member.parameters) {
              if (ts.isParameterPropertyDeclaration(parameter, member) &&
                keyMatches(memberKey(parameter.name as ts.Identifier, checker) ?? '*', key)) {
                found.push({ member: parameter, env: value.env });
              }
            }
            continue;
          }
          if (!member.name || !keyMatches(memberKey(member.name, checker) ?? '*', key)) continue;
          if (ts.isMethodDeclaration(member) && !member.body &&
            declaration.members.some((other) => other !== member && hasCallableBody(other) && other.name &&
              memberKey(other.name, checker) === memberKey(member.name, checker))) {
            continue;
          }
          const thisEntry = ts.isPropertyDeclaration(member) ? declaration : member;
          found.push({ member, env: withEntries(closureEnv(value.env, member), [[thisEntry, [value]]]) });
        }
        if (found.length > 0) return found;
      }
      return undefined;
    }
    if (ts.isArrayLiteralExpression(value.node)) return undefined;
    const found: { member: ts.Node; env: Env }[] = [];
    let complete = true;
    for (const property of value.node.properties) {
      if (ts.isSpreadAssignment(property)) {
        for (const spread of t(property.expression, value.env)) {
          if (spread.kind !== 'object' && spread.kind !== 'instance') {
            complete = false;
            continue;
          }
          const inner = findMembers(spread, key, t);
          if (inner) found.push(...inner);
        }
        continue;
      }
      const propertyKey = memberKey(property.name, checker);
      if (propertyKey !== undefined && !keyMatches(propertyKey, key)) continue;
      const env = ts.isMethodDeclaration(property) || ts.isAccessor(property)
        ? withEntries(closureEnv(value.env, property), [[property, [value]]])
        : value.env;
      found.push({ member: property, env });
    }
    return found.length > 0 || !complete ? found : undefined;
  }

  // The values that reading a member gives.
  function memberValuesOf(member: ts.Node, env: Env, owner: InstanceValue | ObjectValue | undefined,
    t: Tracer): Value[] {
    if (ts.isPropertyAssignment(member)) return [...t(member.initializer, env)];
    if (ts.isShorthandPropertyAssignment(member)) return [...t(member, env)];
    if (ts.isMethodDeclaration(member)) {
      const target = implementation(member, checker);
      return ts.isFunctionLike(target) ? [fnValue(target, hasCallableBody(target) ? env : EMPTY)] : [];
    }
    if (ts.isGetAccessorDeclaration(member)) {
      return member.body ? returnedExpressions(member.body).flatMap((returned) => [...t(returned, env)]) : [];
    }
    if (ts.isParameter(member)) return [...(env.entries.get(member) ?? t(member, EMPTY))];
    if (ts.isPropertyDeclaration(member)) {
      const result: Value[] = [];
      if (member.initializer) result.push(...t(member.initializer, env));
      const assigned = index.assignments.get(member) ?? [];
      for (const value of assigned) {
        // An assignment inside the class, such as `this.handler = handler` in the constructor, sees the instance.
        const local = owner && contains(member.parent, value)
          ? withEntries(owner.env, [[thisKey(value), [owner]]])
          : EMPTY;
        result.push(...t(value, local));
      }
      if (!member.initializer && assigned.length === 0) result.push(unknown(member.name));
      return result;
    }
    return [];
  }

  function lookupMember(value: Value, key: string | undefined, t: Tracer): Value[] | undefined {
    if (value.kind === 'elements') {
      if (value.record || key === undefined) return itemsOf(value, t);
      if (!/^\d+$/.test(key)) return undefined;
      return value.positions ? [...value.positions[Number(key)] ?? []] : itemsOf(value, t);
    }
    if (value.kind === 'object' && ts.isArrayLiteralExpression(value.node)) {
      if (key !== undefined && !/^\d+$/.test(key)) return undefined;
      const elements = value.node.elements;
      const position = key === undefined ? -1 : Number(key);
      const spread = elements.findIndex(ts.isSpreadElement);
      if (position !== -1 && (spread === -1 || spread > position)) {
        const element = elements[position];
        return element ? [...t(element, value.env)] : [];
      }
      return elementsOf([value], t);
    }
    if (value.kind === 'unknown') return signalWriteMembers(value.location, key);
    if (value.kind !== 'object' && value.kind !== 'instance') return undefined;
    const members = findMembers(value, key, t);
    return members?.flatMap(({ member, env }) => memberValuesOf(member, env, value, t));
  }

  // The set() or update() of Angular's WritableSignal for a value that the program does not show and whose type is a
  // writable signal, whatever the static type of the expression that reaches it, as in `const w: { set(v: number):
  // void } = count`. Undefined for other values and keys, whose members come from the declarations and the type.
  function signalWriteMembers(location: ts.Node, key: string | undefined): Value[] | undefined {
    if (key !== 'set' && key !== 'update') return undefined;
    const declaration = writableSignalInterface(location, checker)?.members
      .find((member) => isSignalWriteDeclaration(member) && (member.name as ts.Identifier).text === key);
    return declaration && ts.isMethodSignature(declaration) ? [fnValue(declaration, EMPTY)] : undefined;
  }

  // Values of a member of receivers. The fallback gives the member's values from its declarations and type, for
  // receivers that the program does not show and for members inherited from a prototype.
  function memberValues(receivers: readonly Value[], key: string | undefined, fallback: () => readonly Value[],
    t: Tracer): Value[] {
    const result: Value[] = [];
    let useFallback = receivers.length === 0;
    for (const receiver of receivers) {
      const found = lookupMember(receiver, key, t);
      if (found) result.push(...found);
      else useFallback = true;
    }
    if (useFallback) result.push(...fallback());
    return result;
  }

  // An array literal that spreads itself, as in `list = [...list, item]`, adds its elements once.
  function elementsOf(receivers: readonly Value[], t: Tracer, visited = new Set<string>()): Value[] {
    const result: Value[] = [];
    for (const receiver of receivers) {
      if (visited.has(receiver.key)) continue;
      visited.add(receiver.key);
      if (receiver.kind === 'elements') result.push(...itemsOf(receiver, t));
      if (receiver.kind !== 'object' || !ts.isArrayLiteralExpression(receiver.node)) continue;
      for (const element of receiver.node.elements) {
        if (ts.isSpreadElement(element)) result.push(...elementsOf(t(element.expression, receiver.env), t, visited));
        else result.push(...t(element, receiver.env));
      }
    }
    return result;
  }

  function storedMembers(receiver: ts.Expression, key: string | undefined, env: Env, t: Tracer): Value[] {
    const result: Value[] = [];
    for (const declaration of storageDeclarations(receiver, checker)) {
      for (const [stored, expressions] of index.memberAssignments.get(declaration) ?? []) {
        if (!keyMatches(stored, key)) continue;
        for (const expression of expressions) result.push(...t(expression, env));
      }
    }
    return result;
  }

  // The values that iterating an expression gives: the elements of arrays, sets and other containers, the entries of
  // maps as key and value tuples, and the values that storing methods add to the variable or property that holds it.
  function iteratedValues(expression: ts.Expression, env: Env, t: Tracer): Value[] {
    const found = t(expression, env);
    const result = [...elementsOf(found, t), ...storedMembers(expression, undefined, env, t)];
    const keys = storedMembers(expression, '%key', env, t);
    const entryValues = storedMembers(expression, '%value', env, t);
    if (keys.length > 0 || entryValues.length > 0) result.push(tupleValue([keys, entryValues]));
    let opaque = false;
    for (const value of found) {
      if (isArrayLike(value)) continue;
      const iterated = customIteration(value, t);
      if (iterated) result.push(...iterated);
      else opaque = true;
    }
    if (opaque) result.push(unknown(expression));
    return result;
  }

  // The values that a call of a function value gives, with the parameters that the call does not show unbound.
  function callValues(found: readonly Value[], t: Tracer): Value[] {
    return callables(found).flatMap((fn) => hasCallableBody(fn.node) ? callResult(fn.node, withUnknownParameters(fn), t)
      : []);
  }

  // The values that iterating an object literal or a class instance of the program gives: the iterators that its
  // `[Symbol.iterator]()` or `[Symbol.asyncIterator]()` returns, and what they iterate. Undefined for other values and
  // for an object without either member.
  function customIteration(value: Value, t: Tracer): Value[] | undefined {
    if (value.kind !== 'object' && value.kind !== 'instance') return undefined;
    const members = [...findMembers(value, '@@iterator', t) ?? [], ...findMembers(value, '@@asyncIterator', t) ?? []];
    if (members.length === 0) return undefined;
    const iterators = callValues(members.flatMap(({ member, env }) => memberValuesOf(member, env, value, t)), t);
    return iterators.length > 0 ? iteratorItems(iterators, t) : undefined;
  }

  // The values that iterators give: the elements of generator objects and built-in iterators, and the `value` of the
  // results that the `next()` of an iterator object of the program returns.
  function iteratorItems(iterators: readonly Value[], t: Tracer): Value[] {
    return iterators.flatMap((iterator) => {
      if (isArrayLike(iterator)) return elementsOf([iterator], t);
      if (iterator.kind !== 'object' && iterator.kind !== 'instance') return [];
      const next = findMembers(iterator, 'next', t) ?? [];
      const results = callValues(next.flatMap(({ member, env }) => memberValuesOf(member, env, iterator, t)), t);
      return memberValues(results, 'value', () => [], t);
    });
  }

  function symbolMemberValues(access: ts.PropertyAccessExpression | ts.ElementAccessExpression, env: Env,
    t: Tracer): Value[] {
    const declarations = memberDeclarations(resolveAlias(expressionSymbol(access, checker), checker), access, program);
    if (declarations.length === 0) return [unknown(access)];
    return declarations.flatMap((declaration) => [...t(declaration, scope(env, declaration))]);
  }

  function accessValues(access: ts.PropertyAccessExpression | ts.ElementAccessExpression, env: Env,
    t: Tracer): Value[] {
    if (access.expression.kind === ts.SyntaxKind.SuperKeyword) return symbolMemberValues(access, env, t);
    const key = accessKey(access, checker);
    return [
      ...memberValues(t(access.expression, env), key, () => symbolMemberValues(access, env, t), t),
      ...storedMembers(access.expression, key, env, t),
    ];
  }

  // The values that a destructuring pattern takes apart.
  function patternSource(pattern: ts.BindingPattern, env: Env, t: Tracer): Value[] {
    const parent = pattern.parent;
    if (ts.isVariableDeclaration(parent)) {
      if (parent.initializer) return [...t(parent.initializer, env)];
      if (ts.isVariableDeclarationList(parent.parent) && ts.isForOfStatement(parent.parent.parent)) {
        return iteratedValues(parent.parent.parent.expression, env, t);
      }
      return [unknown(pattern)];
    }
    return [...t(parent, env)];
  }

  function bindingValues(node: ts.BindingElement, env: Env, t: Tracer): Value[] {
    const pattern = node.parent;
    const source = patternSource(pattern, env, t);
    if (ts.isArrayBindingPattern(pattern)) {
      if (node.dotDotDotToken) return [elementsValue(elementsOf(source, t))];
      const key = String(pattern.elements.indexOf(node));
      return memberValues(source, key, () => [unknown(node.name)], t);
    }
    if (node.dotDotDotToken) return [unknown(node.name)];
    return memberValues(source, bindingKey(node, checker), () => {
      const declarations = bindingProperty(node, checker)?.declarations ?? [];
      return declarations.length > 0
        ? declarations.flatMap((declaration) => [...t(declaration, scope(env, declaration))])
        : [unknown(node.name)];
    }, t);
  }

  // ---- Parameters without a call context ----

  function calleeTargets(call: ts.CallExpression | ts.NewExpression, t: Tracer): CallableDeclaration[] | undefined {
    if (ts.isNewExpression(call)) {
      const constructors = classesOf(call.expression, checker).map(constructorOf);
      return constructors.length > 0 && constructors.every((constructor) => constructor !== undefined &&
        constructor !== 'implicit')
        ? constructors as CallableDeclaration[]
        : undefined;
    }
    const resolution = resolveCallee(call, EMPTY, t);
    return resolution.opaque || resolution.targets.length === 0 || resolution.targets.some((target) => target.bound)
      ? undefined
      : resolution.targets.map((target) => target.node as CallableDeclaration);
  }

  // Returns the argument lists with which the program calls a function value: at the call sites of its holders, and,
  // where the value is passed as an argument, wherever the callee calls the receiving parameter. Undefined when some
  // call cannot be seen, such as a callback passed to a function without a body.
  function flowCallSites(holders: Iterable<ts.Node>, passed: readonly ts.Node[], t: Tracer,
    visited: Set<ts.Node>): (readonly ts.Expression[])[] | undefined {
    const sites: (readonly ts.Expression[])[] = [];
    const references = [...passed];
    for (const holder of holders) {
      if (visited.has(holder)) continue;
      visited.add(holder);
      sites.push(...index.callSites.get(holder) ?? []);
      references.push(...index.escapes.get(holder) ?? []);
    }
    for (const reference of references) {
      const position = argumentPosition(reference);
      if (!position) return undefined;
      const args = callArguments(position.call, program);
      const argumentIndex = args?.indexOf(position.argument) ?? -1;
      const targets = calleeTargets(position.call, t);
      if (argumentIndex === -1 || !targets) return undefined;
      for (const target of targets) {
        const parameter = target.parameters[argumentIndex];
        if (!parameter || parameter.dotDotDotToken || !ts.isIdentifier(parameter.name)) return undefined;
        const parameterSites = flowCallSites([parameter], [], t, visited);
        if (!parameterSites) return undefined;
        sites.push(...parameterSites);
      }
    }
    return sites;
  }

  // The values of a parameter outside a call that binds it: the arguments of every call of its function, or unknown
  // values where some call cannot be seen. A constructor parameter also takes the values that Angular injects.
  function unboundParameterValues(parameter: ts.ParameterDeclaration, t: Tracer): Value[] {
    const fn = parameter.parent;
    if (ts.isSetAccessorDeclaration(fn)) {
      return (index.assignments.get(fn) ?? []).flatMap((value) => [...t(value, EMPTY)]);
    }
    const result: Value[] = [];
    const holders = functionHolders(fn, program);
    let sites: (readonly ts.Expression[])[] | undefined;
    if (!holders || [...holders].some((holder) => index.escapes.has(holder))) {
      sites = holders ? flowCallSites(holders, [], t, new Set())
        : ts.isArrowFunction(fn) || ts.isFunctionExpression(fn) ? flowCallSites([], [fn], t, new Set()) : undefined;
    } else {
      sites = [...holders].flatMap((holder) => index.callSites.get(holder) ?? []);
    }
    const injected = ts.isConstructorDeclaration(fn) &&
      (sites?.length === 0 || (ts.getDecorators(fn.parent)?.length ?? 0) > 0);
    if (injected) result.push(...injectedValues(injectionToken(parameter), parameter.name, t));
    if (!sites || (sites.length === 0 && !injected)) {
      result.push(unknown(parameter.name));
      return result;
    }
    for (const args of sites) {
      const passed = parameterArguments(parameter, args);
      if (!passed) result.push(unknown(parameter.name));
      for (const value of passed ?? []) result.push(...t(value, EMPTY));
    }
    return result;
  }

  // ---- Angular dependency injection ----

  function injectionToken(parameter: ts.ParameterDeclaration): readonly ts.Node[] {
    for (const decorator of ts.getDecorators(parameter) ?? []) {
      const call = decorator.expression;
      if (ts.isCallExpression(call) && calleeDeclarations(call, checker).some((declaration) =>
        isFromAngularCore(declaration)) && unwrap(call.expression).getText().endsWith('Inject')) {
        return tokenDeclarations(call.arguments[0], checker);
      }
    }
    const type = parameter.type;
    if (type && ts.isTypeReferenceNode(type)) {
      return resolveAlias(checker.getSymbolAtLocation(type.typeName), checker)?.declarations ?? [];
    }
    return [];
  }

  // The values that Angular injects for a token: those of every provider of the token in the program, or, when no
  // provider in the program provides it, an unknown value, which the token's type stands for.
  function injectedValues(tokens: readonly ts.Node[], location: ts.Node, t: Tracer): Value[] {
    return tokenValues(tokens, location, t, new Set()) ?? [unknown(location)];
  }

  function factoryValues(expression: ts.Expression, t: Tracer): Value[] {
    return callables(t(expression, EMPTY)).flatMap((factory) => hasCallableBody(factory.node)
      ? callResult(factory.node, withUnknownParameters(factory), t)
      : []);
  }

  // The values of the providers of tokens in the program, or undefined when no provider in the program provides them.
  function tokenValues(tokens: readonly ts.Node[], location: ts.Node, t: Tracer,
    visited: Set<ts.Node>): Value[] | undefined {
    const result: Value[] = [];
    let provided = false;
    for (const token of tokens) {
      if (visited.has(token)) continue;
      visited.add(token);
      for (const provider of index.providers.get(token) ?? []) {
        // A class listed as a provider, or `@Injectable({ providedIn })` without another provider, provides the class.
        const keys = ts.isObjectLiteralExpression(provider)
          ? provider.properties.map((property) => memberKey(property.name, checker))
          : ['providedIn'];
        if (!keys.some((key) => key === 'useClass' || key === 'useValue' || key === 'useFactory' ||
          key === 'useExisting')) {
          if (keys.includes('providedIn') && ts.isClassLike(token) &&
            !hasModifier(token, ts.SyntaxKind.AbstractKeyword)) {
            provided = true;
            result.push(instanceValue(token, undefined, EMPTY, t));
          }
          continue;
        }
        if (!ts.isObjectLiteralExpression(provider)) continue;
        provided = true;
        for (const property of provider.properties) {
          if (!ts.isPropertyAssignment(property)) continue;
          const value = property.initializer;
          switch (memberKey(property.name, checker)) {
            case 'useClass':
              for (const declaration of classesOf(value, checker)) {
                if (!hasModifier(declaration, ts.SyntaxKind.AbstractKeyword)) {
                  result.push(instanceValue(declaration, undefined, EMPTY, t));
                }
              }
              break;
            case 'useExisting':
              result.push(...tokenValues(tokenDeclarations(value, checker), location, t, visited) ??
                [unknown(location)]);
              break;
            case 'useValue':
              result.push(...t(value, EMPTY));
              break;
            case 'useFactory':
              result.push(...factoryValues(value, t));
              break;
          }
        }
      }
      // `new InjectionToken('description', { factory: () => ... })`
      if (ts.isVariableDeclaration(token) && token.initializer && ts.isNewExpression(unwrap(token.initializer))) {
        const options = (unwrap(token.initializer) as ts.NewExpression).arguments?.[1];
        if (options && ts.isObjectLiteralExpression(unwrap(options))) {
          for (const property of (unwrap(options) as ts.ObjectLiteralExpression).properties) {
            if (ts.isPropertyAssignment(property) && memberKey(property.name, checker) === 'factory') {
              provided = true;
              result.push(...factoryValues(property.initializer, t));
            }
          }
        }
      }
    }
    return provided ? result : undefined;
  }

  // ---- Members called implicitly ----

  function findProperty(type: ts.Type, key: string): ts.Symbol | undefined {
    if (!key.startsWith('@@')) return checker.getPropertyOfType(type, key);
    return checker.getPropertiesOfType(type).find((property) => propertyKey(property) === key);
  }

  function isCustom(symbol: ts.Symbol | undefined): boolean {
    return symbol?.declarations?.some((declaration) => !declaration.getSourceFile().isDeclarationFile) ?? false;
  }

  // The functions that a protocol member of receivers resolves to, falling back to the members of their types.
  function protocolFunctions(receivers: readonly Value[] | undefined, types: readonly ts.Type[], key: string,
    t: Tracer): FnValue[] {
    const fallback = (): Value[] => types.flatMap((type) => objectVariants(type).flatMap((variant) => {
      const property = findProperty(variant, key);
      if (!property) return [];
      return [...closure(property.declarations ?? [], index.implementations)]
        .filter((declaration) => !declaration.getSourceFile().isDeclarationFile)
        .flatMap((declaration) => [...t(declaration, EMPTY)]);
    }));
    const found = receivers ? memberValues(receivers, key, fallback, t) : fallback();
    return callables(found).filter((value) => hasCallableBody(value.node) || isSignalWriteDeclaration(value.node));
  }

  function primitiveKeys(types: readonly ts.Type[], hint: 'string' | 'number'): string[] {
    const variants = types.flatMap((type) => objectVariants(type));
    if (variants.length === 0) return [];
    if (variants.some((variant) => findProperty(variant, '@@toPrimitive'))) return ['@@toPrimitive'];
    if (hint === 'string') return ['toString'];
    return variants.some((variant) => isCustom(findProperty(variant, 'valueOf'))) ? ['valueOf'] : ['toString'];
  }

  function returnTypes(fn: FnValue): ts.Type[] {
    const signature = checker.getSignatureFromDeclaration(fn.node);
    return signature ? [signature.getReturnType()] : [];
  }

  // The functions that a protocol runs on a value: the protocol members, and for iteration, the `next()` and
  // `return()` of the iterators they return.
  function protocolOperations(receivers: readonly Value[] | undefined, types: readonly ts.Type[], protocol: Protocol,
    t: Tracer): { key: string; functions: FnValue[]; envs: Env[] }[] {
    const run = (key: string): { key: string; functions: FnValue[]; envs: Env[] } => {
      const functions = protocolFunctions(receivers, types, key, t);
      return { key, functions, envs: functions.map(withUnknownParameters) };
    };
    switch (protocol) {
      case 'string':
      case 'number':
        return primitiveKeys(types, protocol).map(run);
      case 'then':
        return [run('then')];
      case 'toJSON':
        return [run('toJSON')];
      case 'hasInstance':
        return [run('@@hasInstance')];
      case 'dispose':
        return [run('@@dispose')];
      case 'asyncDispose':
        return [run('@@asyncDispose')];
      case 'iterate':
      case 'asyncIterate': {
        const key = protocol === 'asyncIterate' && types.flatMap((type) => objectVariants(type)).some((variant) =>
          findProperty(variant, '@@asyncIterator'))
          ? '@@asyncIterator'
          : '@@iterator';
        const iterator = run(key);
        const iterators: Value[] = [];
        const iteratorTypes: ts.Type[] = types.flatMap((type) => objectVariants(type)).flatMap((variant) => {
          const property = findProperty(variant, key);
          return property ? checker.getTypeOfSymbol(property).getCallSignatures().map((signature) =>
            signature.getReturnType()) : [];
        });
        iterator.functions.forEach((fn, position) => {
          if (!hasCallableBody(fn.node)) return;
          const fnEnv = iterator.envs[position] ?? EMPTY;
          iterators.push(...callResult(fn.node, fnEnv, t));
          iteratorTypes.push(...returnTypes(fn));
        });
        const step = (name: string): { key: string; functions: FnValue[]; envs: Env[] } => {
          const functions = protocolFunctions(iterators.length > 0 ? iterators : undefined, iteratorTypes, name, t);
          return { key: name, functions, envs: functions.map(withUnknownParameters) };
        };
        return [iterator, step('next'), step('return')];
      }
    }
  }

  // ---- Regions and operations ----

  function regionRoots(fn: TracedDeclaration): ts.Node[] {
    if (ts.isClassLike(fn)) return instanceInitializers(fn);
    const roots: ts.Node[] = [...fn.parameters, fn.body];
    if (ts.isConstructorDeclaration(fn)) roots.push(...instanceInitializers(fn.parent));
    return roots;
  }

  function classParts(node: ts.ClassLikeDeclaration): { parts: ts.Node[]; nested: TracedDeclaration[] } {
    // Defining a class runs its decorators, heritage expressions, computed names and static members. Instance members
    // run at construction.
    const parts: ts.Node[] = [...(ts.canHaveDecorators(node) ? ts.getDecorators(node) ?? [] : []),
      ...(node.heritageClauses ?? []).flatMap((clause) => clause.types.map((type) => type.expression))];
    const nested: TracedDeclaration[] = [];
    if (instanceInitializers(node).length > 0) nested.push(node);
    for (const member of node.members) {
      if (member.name && ts.isComputedPropertyName(member.name)) parts.push(member.name);
      if (ts.isClassStaticBlockDeclaration(member)) parts.push(member.body);
      if (ts.isPropertyDeclaration(member) && member.initializer && isStatic(member)) parts.push(member.initializer);
      if (hasCallableBody(member)) nested.push(member);
      if (ts.canHaveDecorators(member)) parts.push(...ts.getDecorators(member) ?? []);
    }
    return { parts, nested };
  }

  const regions = new Map<string, Region>();

  function region(inv: Invocation): Region {
    const cachedRegion = regions.get(inv.key);
    if (cachedRegion) return cachedRegion;
    const building = !active.has(inv.key);
    if (building) active.add(inv.key);
    try {
      return buildRegion(inv);
    } finally {
      if (building) active.delete(inv.key);
    }
  }

  function buildRegion(inv: Invocation): Region {
    const candidates = new Map<ts.Node, Operation[]>();
    const nested: TracedDeclaration[] = [];
    const env = inv.env;
    const fnNode = inv.fn;

    function addOperation(node: ts.Node, operation: Operation): void {
      if (!operation.local && operation.successors.length === 0 &&
        !operation.effects.some((effect) => effect.writes.size > 0 || effect.invoked.size > 0)) {
        return;
      }
      const list = candidates.get(node);
      if (list) list.push(operation);
      else candidates.set(node, [operation]);
    }

    function visit(node: ts.Node): void {
      if (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) return;
      if (ts.isFunctionLike(node)) {
        if (hasCallableBody(node)) nested.push(node);
        return;
      }
      if (ts.isClassLike(node)) {
        const parts = classParts(node);
        nested.push(...parts.nested);
        parts.parts.forEach(visit);
        return;
      }
      operations(node, env, fnNode, addOperation);
      // A parameter's default runs only where the call may pass undefined, which `bindParameters()` records.
      const skipped = ts.isParameter(node) && node.initializer && env.entries.has(node) &&
        !env.entries.has(node.initializer) ? node.initializer : undefined;
      ts.forEachChild(node, (child) => {
        if (child !== skipped) visit(child);
      });
    }

    regionRoots(inv.fn).forEach(visit);
    // A concise body of an async arrow function returns its value through `then()`.
    if (!ts.isClassLike(fnNode) && isAsync(fnNode) && !ts.isBlock(fnNode.body)) {
      const body = fnNode.body;
      addProtocol(body, body, checker.getTypeAtLocation(body), 'then', env, addOperation);
    }
    const result = { candidates, nested };
    regions.set(inv.key, result);
    return result;
  }

  function addProtocol(node: ts.Node, expression: ts.Expression | undefined, type: ts.Type, protocol: Protocol,
    env: Env, addOperation: (node: ts.Node, operation: Operation) => void): void {
    runProtocol(node, expression ? values(expression, env) : undefined, [type], protocol, expression?.getText(),
      addOperation);
  }

  // Runs a protocol on receivers, whose members fall back to those that their types declare. Iterating receivers that
  // `label` names also runs the bodies of their generator objects.
  function runProtocol(node: ts.Node, receivers: readonly Value[] | undefined, types: readonly ts.Type[],
    protocol: Protocol, label: string | undefined, addOperation: (node: ts.Node, operation: Operation) => void): void {
    const iterates = protocol === 'iterate' || protocol === 'asyncIterate';
    for (const { key, functions, envs } of protocolOperations(receivers, types, protocol, values)) {
      const successors: Invocation[] = [];
      let local = false;
      functions.forEach((fn, position) => {
        if (isSignalWriteDeclaration(fn.node)) local = true;
        // Calling a generator member runs its body only when the iteration that follows calls `next()`.
        else if (hasCallableBody(fn.node) && (!isGenerator(fn.node) || iterates)) {
          successors.push(invocation(fn.node, envs[position] ?? EMPTY));
        }
      });
      addOperation(node, { kind: 'implicit', label: displayKey(key), local, successors, effects: [] });
    }
    // Iterating a generator object runs the generator's body.
    if (iterates && receivers && label !== undefined) {
      const runs = generatorRuns(receivers);
      if (runs.length > 0) {
        addOperation(node, { kind: 'call', label, local: false, successors: runs, effects: [] });
      }
    }
  }

  // The types of the values that the program shows, which stand for them where a protocol member is not found on them.
  function valueTypes(found: readonly Value[]): ts.Type[] {
    return found.flatMap((value): ts.Type[] => {
      switch (value.kind) {
        case 'object':
          return [checker.getTypeAtLocation(value.node)];
        case 'unknown':
          return [checker.getTypeAtLocation(value.location)];
        case 'instance': {
          const symbol = value.cls.name ? checker.getSymbolAtLocation(value.cls.name) : undefined;
          const type = symbol ? checker.getDeclaredTypeOfSymbol(symbol)
            : checker.getTypeAtLocation(value.cls).getConstructSignatures()[0]?.getReturnType();
          return type ? [type] : [];
        }
        default:
          return [];
      }
    });
  }

  // Runs the functions that an argument evaluates to. A modelled callback method passes `parameters(fn)` to them, by
  // position; a function that the rule does not model passes arguments that the program does not show.
  // A spread argument passes the values that its operand holds.
  // A modelled callback method discards what its callback returns, so a generator callback runs nothing; a function that
  // the rule does not model may iterate what it is passed or what its callbacks return.
  // A function without a body among them runs what it receives as it does where the program calls it.
  function runArgument(call: CallLike, callee: ts.Expression, passed: Passed,
    parameters: ((fn: FnValue) => readonly (readonly Value[])[]) | undefined,
    addOperation: (node: ts.Node, operation: Operation) => void, seen: Set<string>): void {
    const modelled = parameters !== undefined;
    const found = passedArgumentValues(passed, values);
    const successors: Invocation[] = modelled ? [] : generatorRuns(found);
    const effects = found.flatMap((value) => value.kind === 'thunk' ? [value.effect] : []);
    const bodyless: FnValue[] = [];
    let local = false;
    for (const fn of callables(found)) {
      if (isSignalWriteDeclaration(fn.node)) local = true;
      else if (!hasCallableBody(fn.node)) bodyless.push(fn);
      else if (!(modelled && isGenerator(fn.node))) {
        successors.push(invocation(fn.node, parameters ? callbackEnv(fn, parameters(fn)) : withUnknownParameters(fn)));
      }
    }
    const label = ts.isFunctionLike(unwrap(passed.expression)) ? callee.getText() : passed.expression.getText();
    addOperation(call, { kind: local ? 'direct' : 'call', label, local, successors, effects });
    if (bodyless.length === 0) return;
    // The arguments that the library passes, which the functions that `bind()` made receive after their bound ones.
    const passedTo = (fn: FnValue): CallShape => ({
      receiver: undefined,
      args: (parameters?.(fn) ?? []).map((given) => ({ expression: passed.expression, spread: false, env: EMPTY,
        values: given })),
    });
    const groups = new Map<string, FnValue[]>();
    for (const fn of bodyless) {
      const key = passedTo(fn).args.map((given) => given.values?.map((value) => value.key).join(',')).join('|');
      groups.set(key, [...groups.get(key) ?? [], fn]);
    }
    for (const fns of groups.values()) {
      bodylessOperations(call, passed.expression, fns, passedTo(fns[0] as FnValue), undefined, addOperation, seen);
    }
  }

  // What calling functions without a body runs, as each of them is modelled or conservatively: the callbacks that a
  // modelled function runs, every function passed to one that is not modelled, the getters that a copying function runs
  // and the protocol members that a converting function calls. `name` is the library name of the callee expression.
  // A configuration of a call, its functions and what they receive is run once, which ends the runs of library
  // functions that pass themselves to each other.
  function bodylessOperations(call: CallLike, callee: ts.Expression,
    fns: readonly FnValue[], shape: CallShape, name: string | undefined,
    addOperation: (node: ts.Node, operation: Operation) => void, seen: Set<string>): void {
    // Effects registered inside an effect are effect callbacks of their own.
    const registersEffect = fns.some((fn) => isAngularCoreFunction(fn.node, ['effect', 'afterRenderEffect']));
    const passedKey = (passed: Passed): string =>
      `${passed.spread ? '...' : ''}${passedArgumentValues(passed, values).map((value) => value.key).join(',')}`;
    const unseen = (declarations: readonly ts.Node[], given: CallShape): boolean => {
      const key = [nodeId(call), declarations.map(nodeId).join(','), given.receiver ? passedKey(given.receiver) : '',
        ...given.args.map(passedKey)].join('|');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    };
    // `call()`, `apply()` and `Reflect.apply()` that the program reaches as values run their target as they do where
    // the program calls them by name; `bind()` runs nothing.
    const forwarders = fns.filter((fn) => functionMethod(fn.node, program) !== undefined);
    for (const group of forwarders.length > 0 ? bodylessGroups(forwarders, shape) : []) {
      if (!unseen(group.declarations, group.shape)) continue;
      for (const method of new Set(group.declarations.map((declaration) => functionMethod(declaration, program)))) {
        if (method && method !== 'bind') forwardOperations(call, callee, method, group.shape, addOperation, seen);
      }
    }
    const others = fns.filter((fn) => functionMethod(fn.node, program) === undefined);
    if (forwarders.length > 0 && others.length === 0) return;
    for (const group of bodylessGroups(others, shape)) {
      if (!unseen(group.declarations, group.shape)) continue;
      const keys = modelledKeys(group.declarations);
      if (group.shape.receiver && keys?.some((modelled) => iteratingMethods.has(modelled))) {
        const runs = generatorRuns(passedArgumentValues(group.shape.receiver, values));
        if (runs.length > 0) {
          addOperation(call, { kind: 'call', label: callee.getText(), local: false, successors: runs, effects: [] });
        }
      }
      // A tag receives the template strings and the values of its substitutions, which the rule does not model.
      if (ts.isTaggedTemplateExpression(call)) continue;
      if (keys) modelOperations(call, callee, keys, group.shape, addOperation, seen);
      else if (!registersEffect) argumentOperations(call, callee, group.shape, addOperation, seen);
      const names = new Set(group.declarations.flatMap((declaration) => {
        const declared = declarationName(declaration);
        return declared === undefined ? [] : [declared];
      }));
      if (name !== undefined && group.unbound) names.add(name);
      for (const each of names) libraryOperations(call, each, group.shape, addOperation);
    }
  }

  // Runs the functions that `call()` and `apply()` receive as their receiver, or `Reflect.apply()` as its first
  // argument, with the receiver and arguments that they pass on.
  function forwardOperations(call: CallLike, callee: ts.Expression,
    method: 'call' | 'apply' | 'reflect', shape: CallShape, addOperation: (node: ts.Node, operation: Operation) => void,
    seen: Set<string>): void {
    const args = shape.args;
    const spread = args.findIndex((passed) => passed.spread);
    const target = method === 'reflect' ? args[0] : shape.receiver;
    const at = method === 'reflect' ? 1 : 0;
    if (!target) return;
    let forwarded: CallShape;
    if (spread !== -1 && spread <= at) {
      // A spread argument hides which argument is which, so every argument from it on may fill any position.
      forwarded = { receiver: undefined, args: args.slice(spread) };
    } else if (method === 'call') {
      forwarded = { receiver: args[at], args: args.slice(at + 1) };
    } else {
      // The arguments that the array passes, also where a spread argument passes the array.
      const array = args[at + 1];
      forwarded = {
        receiver: args[at],
        args: array
          ? [{ expression: array.expression, spread: true, env: EMPTY, values: passedArgumentContents(array, values) }]
          : [],
      };
    }
    const found = passedArgumentValues(target, values);
    const effects: Effect[] = found.flatMap((value) => value.kind === 'thunk' ? [value.effect] : []);
    const successors: Invocation[] = [];
    const bodyless: FnValue[] = [];
    let local = false;
    const run = (fn: FnValue): void => {
      if (isSignalWriteDeclaration(fn.node)) local = true;
      else if (!hasCallableBody(fn.node)) bodyless.push(fn);
      // Calling a generator function only creates a generator object.
      else if (!isGenerator(fn.node)) {
        successors.push(invocation(fn.node as CallableDeclaration, bindParameters(fn.node as CallableDeclaration,
          boundShape(fn, forwarded).args, values, fn.env, [], true)));
      }
    };
    for (const value of found) {
      if (value.kind !== 'summary') continue;
      const effect = summaryCall(value, forwarded);
      if (effect) effects.push(effect);
      else run(value.representative);
    }
    callables(found).forEach(run);
    const label = ts.isFunctionLike(unwrap(target.expression)) ? callee.getText() : target.expression.getText();
    addOperation(call, { kind: local ? 'direct' : 'call', label, local, successors, effects });
    if (bodyless.length > 0) bodylessOperations(call, callee, bodyless, forwarded, undefined, addOperation, seen);
  }

  // A function without a body that the rule does not model runs every function passed to it as an argument.
  function argumentOperations(call: CallLike, callee: ts.Expression, shape: CallShape,
    addOperation: (node: ts.Node, operation: Operation) => void, seen: Set<string>): void {
    if (ts.isTaggedTemplateExpression(call)) return;
    for (const passed of shape.args) runArgument(call, callee, passed, undefined, addOperation, seen);
  }

  // A modelled library function runs only its callbacks, with the values that it passes to their parameters.
  function modelOperations(call: ts.CallExpression | ts.NewExpression, callee: ts.Expression, keys: readonly string[],
    shape: CallShape, addOperation: (node: ts.Node, operation: Operation) => void, seen: Set<string>): void {
    for (const key of keys) {
      for (const [position, sources] of libraryModels[key] ?? []) {
        const parameters = (fn: FnValue): Value[][] => 'from' in sources
          ? Array.from({ length: Math.max(fn.node.parameters.length, shape.args.length - sources.from) },
            (_, index) => passedValues(shape, sources.from + index, values))
          : sources.map((source) => parameterSource(source, shape, values));
        for (const passed of argumentsAt(shape, position)) {
          runArgument(call, callee, passed, parameters, addOperation, seen);
        }
      }
    }
  }

  // The name of a default library function that an expression refers to, such as `Object.assign` or `new Map`.
  function libraryName(callee: ts.Expression, construct: boolean): string | undefined {
    const name = ts.isIdentifier(callee) ? callee.text
      : ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)
        ? `${callee.expression.text}.${callee.name.text}`
        : undefined;
    if (!name) return undefined;
    const symbol = resolveAlias(expressionSymbol(callee, checker), checker);
    if (!symbol?.declarations?.some((declaration) =>
      program.isSourceFileDefaultLibrary(declaration.getSourceFile()))) {
      return undefined;
    }
    return construct ? `new ${name}` : name;
  }

  // The name of a default library function by its declaration, wherever the program reaches it from: a call or construct
  // signature of a constructor interface, such as `String` or `new Map`, or a method of a constructor interface or of
  // `JSON`, such as `Object.assign` or `JSON.stringify`.
  function declarationName(declaration: ts.Node): string | undefined {
    const parent = declaration.parent;
    if (!ts.isInterfaceDeclaration(parent) || !program.isSourceFileDefaultLibrary(declaration.getSourceFile())) {
      return undefined;
    }
    const owner = parent.name.text === 'JSON' ? 'JSON'
      : parent.name.text.endsWith('Constructor') ? parent.name.text.slice(0, -'Constructor'.length) : undefined;
    if (owner === undefined) return undefined;
    if (ts.isCallSignatureDeclaration(declaration)) return owner === 'JSON' ? undefined : owner;
    if (ts.isConstructSignatureDeclaration(declaration)) return owner === 'JSON' ? undefined : `new ${owner}`;
    if (!ts.isMethodSignature(declaration)) return undefined;
    const member = memberKey(declaration.name, checker);
    return member === undefined ? undefined : `${owner}.${member}`;
  }

  // The iterator methods that advance their receiver: they run the body of a generator object.
  const iteratingMethods = new Set(['Iterator#next', 'Iterator#return', 'Iterator#throw', 'Iterator#forEach',
    'Iterator#some', 'Iterator#every', 'Iterator#find', 'Iterator#reduce', 'Iterator#toArray']);

  function callOperations(call: CallLike, env: Env, addOperation: (node: ts.Node, operation: Operation) => void): void {
    if (ts.isNewExpression(call) || (ts.isCallExpression(call) && call.expression.kind === ts.SyntaxKind.SuperKeyword)) {
      const label = unwrap(call.expression).getText();
      const shape = newShape(call, env);
      const classes = classesOf(call.expression, checker);
      const successors = classes.flatMap((declaration) => {
        const instances = ts.isNewExpression(call)
          ? [instanceValue(declaration, shape.args, env, values)]
          : env.entries.get(thisKey(call)) ?? [unknown(call)];
        return constructionInvocations(declaration, shape.args, env, values, instances);
      });
      addOperation(call, { kind: 'call', label, local: false, successors, effects: [] });
      if (ts.isNewExpression(call) && classes.length === 0) {
        const seen = new Set<string>();
        const keys = modelledKeys(constructSignatures(call));
        if (keys) modelOperations(call, call.expression, keys, shape, addOperation, seen);
        else argumentOperations(call, call.expression, shape, addOperation, seen);
        const names = new Set(constructSignatures(call).flatMap((declaration) => {
          const declared = declarationName(declaration);
          return declared === undefined ? [] : [declared];
        }));
        const name = libraryName(unwrap(call.expression), true);
        if (name !== undefined) names.add(name);
        for (const each of names) libraryOperations(call, each, shape, addOperation);
      }
      return;
    }
    const callee = unwrap(ts.isCallExpression(call) ? call.expression : call.tag);
    const resolution = resolveCallee(call, env, values);
    if (resolution.direct) {
      addOperation(call, { kind: 'direct', label: '', local: true, successors: [], effects: [] });
    }
    const effects = [...resolution.effects];
    const targets = [...resolution.targets];
    for (const summary of resolution.summaries) {
      const effect = summaryCall(summary, resolution.shape);
      if (effect) effects.push(effect);
      else targets.push(summary.representative);
    }
    // Calling a generator function only creates a generator object; its body runs where the object is iterated.
    const successors = targets.filter((target) => !isGenerator(target.node)).map((target) =>
      invocation(target.node as CallableDeclaration, bindParameters(target.node as CallableDeclaration,
        boundShape(target, resolution.shape).args, values, target.env, [], true)));
    addOperation(call, { kind: 'call', label: callee.getText(), local: false, successors, effects });
    if (!resolution.opaque) return;
    bodylessOperations(call, callee, resolution.bodyless, resolution.shape,
      libraryName(resolution.target, false), addOperation, new Set());
  }

  function libraryOperations(call: ts.CallExpression | ts.NewExpression, name: string, shape: CallShape,
    addOperation: (node: ts.Node, operation: Operation) => void): void {
    const copied = libraryCopies[name];
    if (copied !== undefined) {
      for (const passed of shape.args.slice(copied)) {
        if (passed.spread) continue;
        if (!passed.values) {
          copyOperation(call, passedArgumentValues(passed, values), passed.expression, passed.env, addOperation);
          continue;
        }
        // The values that a library or `bind()` passes stand for themselves; an unknown one, for its own type.
        for (const value of passed.values) {
          copyOperation(call, [value], value.kind === 'unknown' ? value.location : passed.expression, passed.env,
            addOperation);
        }
      }
    }
    const protocol = libraryProtocols[name];
    const argument = protocol && shape.args[protocol[0]];
    if (!protocol || !argument || argument.spread) return;
    if (argument.values) {
      runProtocol(call, argument.values, valueTypes(argument.values), protocol[1], argument.expression.getText(),
        addOperation);
    } else {
      addProtocol(call, argument.expression, checker.getTypeAtLocation(argument.expression), protocol[1], argument.env,
        addOperation);
    }
  }

  function accessorOperation(node: ts.Node, env: Env, addOperation: (node: ts.Node, operation: Operation) => void):
    void {
    let declared: ts.Node[] = [];
    let receivers: readonly Value[] = [];
    let key: string | undefined;
    let reads = true;
    let writes = false;
    let assignedValue: ts.Expression | undefined;
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      if (isTypePosition(node)) return;
      declared = memberDeclarations(expressionSymbol(node, checker), node, program);
      if (!declared.some(ts.isAccessor)) return;
      key = accessKey(node, checker);
      if (node.expression.kind !== ts.SyntaxKind.SuperKeyword) receivers = values(node.expression, env);
      const parent = outermost(node).parent;
      if (ts.isBinaryExpression(parent) && outermost(node) === parent.left &&
        isAssignmentOperator(parent.operatorToken.kind)) {
        writes = true;
        reads = parent.operatorToken.kind !== ts.SyntaxKind.EqualsToken;
        if (!reads) assignedValue = parent.right;
      } else if ((ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent)) &&
        (parent.operator === ts.SyntaxKind.PlusPlusToken || parent.operator === ts.SyntaxKind.MinusMinusToken)) {
        writes = true;
      } else if (ts.isDeleteExpression(parent)) {
        reads = false;
      }
    } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      if (node.dotDotDotToken) {
        copyOperation(node, patternSource(node.parent, env, values), node.parent, env, addOperation);
        return;
      }
      declared = bindingProperty(node, checker)?.declarations ?? [];
      if (!declared.some(ts.isAccessor)) return;
      key = bindingKey(node, checker);
      receivers = patternSource(node.parent, env, values);
    } else if (ts.isSpreadAssignment(node)) {
      copyOperation(node, values(node.expression, env), node.expression, env, addOperation);
      return;
    } else {
      return;
    }

    const accessors: { member: ts.Node; env: Env }[] = [];
    let useDeclared = receivers.length === 0;
    for (const receiver of receivers) {
      const members = receiver.kind === 'object' || receiver.kind === 'instance'
        ? findMembers(receiver, key, values)
        : undefined;
      if (members) accessors.push(...members);
      else useDeclared = true;
    }
    if (useDeclared) accessors.push(...declared.map((member) => ({ member, env: scope(env, member) })));

    const successors: Invocation[] = [];
    for (const { member, env: memberEnv } of accessors) {
      if (!hasCallableBody(member)) continue;
      if (reads && ts.isGetAccessorDeclaration(member)) successors.push(invocation(member, memberEnv));
      if (writes && ts.isSetAccessorDeclaration(member)) {
        successors.push(invocation(member, bindParameters(member,
          assignedValue ? [{ expression: assignedValue, spread: false, env }] : undefined, values, memberEnv)));
      }
    }
    addOperation(node, { kind: 'call', label: node.getText(), local: false, successors, effects: [] });
  }

  // The getters of the own enumerable properties of a value, which copying its properties runs: those that an object
  // literal defines. Undefined for a value that the program does not show. The accessors that a class declares belong
  // to its prototype, and the properties that an object literal spreads are copied as plain values.
  function ownGetters(value: Value): { member: ts.Node; env: Env }[] | undefined {
    if (value.kind === 'object') {
      if (ts.isArrayLiteralExpression(value.node)) return [];
      return value.node.properties.filter(ts.isGetAccessorDeclaration).map((property) =>
        ({ member: property, env: withEntries(closureEnv(value.env, property), [[property, [value]]]) }));
    }
    return value.kind === 'unknown' || value.kind === 'thunk' || value.kind === 'summary' ? undefined : [];
  }

  // Copying the own enumerable properties of values, as object spread, object rest, `Object.assign()`,
  // `Object.values()`, `Object.entries()` and `JSON.stringify()` do, runs their own getters. For a value that the
  // program does not show, the getters come from the getters that its type declares outside a class, and from the
  // object literals that implement the type.
  function copyOperation(node: ts.Node, receivers: readonly Value[], location: ts.Node, env: Env,
    addOperation: (node: ts.Node, operation: Operation) => void): void {
    const accessors: { member: ts.Node; env: Env }[] = [];
    let useDeclared = receivers.length === 0;
    for (const receiver of receivers) {
      const getters = ownGetters(receiver);
      if (getters) accessors.push(...getters);
      else useDeclared = true;
    }
    if (useDeclared) {
      const declared = checker.getPropertiesOfType(checker.getTypeAtLocation(location))
        .flatMap((symbol) => symbol.declarations ?? []);
      for (const member of closure(declared, index.implementations)) {
        if (ts.isGetAccessorDeclaration(member) && !ts.isClassLike(member.parent)) {
          accessors.push({ member, env: scope(env, member) });
        }
      }
    }
    const successors = accessors.flatMap(({ member, env: memberEnv }) =>
      hasCallableBody(member) ? [invocation(member, memberEnv)] : []);
    if (successors.length > 0) {
      addOperation(node, { kind: 'call', label: node.getText(), local: false, successors, effects: [] });
    }
  }

  const numericOperators = new Set([
    ts.SyntaxKind.MinusToken, ts.SyntaxKind.AsteriskToken, ts.SyntaxKind.SlashToken, ts.SyntaxKind.PercentToken,
    ts.SyntaxKind.AsteriskAsteriskToken, ts.SyntaxKind.AmpersandToken, ts.SyntaxKind.BarToken,
    ts.SyntaxKind.CaretToken, ts.SyntaxKind.LessThanLessThanToken, ts.SyntaxKind.GreaterThanGreaterThanToken,
    ts.SyntaxKind.GreaterThanGreaterThanGreaterThanToken, ts.SyntaxKind.LessThanToken, ts.SyntaxKind.GreaterThanToken,
    ts.SyntaxKind.LessThanEqualsToken, ts.SyntaxKind.GreaterThanEqualsToken, ts.SyntaxKind.MinusEqualsToken,
    ts.SyntaxKind.AsteriskEqualsToken, ts.SyntaxKind.SlashEqualsToken, ts.SyntaxKind.PercentEqualsToken,
    ts.SyntaxKind.AsteriskAsteriskEqualsToken, ts.SyntaxKind.AmpersandEqualsToken, ts.SyntaxKind.BarEqualsToken,
    ts.SyntaxKind.CaretEqualsToken, ts.SyntaxKind.LessThanLessThanEqualsToken,
    ts.SyntaxKind.GreaterThanGreaterThanEqualsToken, ts.SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken,
    ts.SyntaxKind.PlusToken, ts.SyntaxKind.PlusEqualsToken,
  ]);

  function isObjectTyped(expression: ts.Expression): boolean {
    return objectVariants(checker.getTypeAtLocation(unwrap(expression))).length > 0;
  }

  function implicitOperations(node: ts.Node, env: Env, fn: TracedDeclaration,
    addOperation: (node: ts.Node, operation: Operation) => void): void {
    const protocol = (target: ts.Node, expression: ts.Expression | undefined, type: ts.Type, kind: Protocol): void =>
      addProtocol(target, expression, type, kind, env, addOperation);
    // The conversion applies to the runtime value, which type assertions do not change.
    const typeOf = (location: ts.Node): ts.Type =>
      checker.getTypeAtLocation(ts.isExpression(location) ? unwrap(location) : location);
    const owner = ts.findAncestor(node.parent, ts.isFunctionLike);

    if (ts.isForOfStatement(node)) {
      protocol(node.expression, node.expression, typeOf(node.expression), node.awaitModifier ? 'asyncIterate' : 'iterate');
    } else if (ts.isSpreadElement(node)) {
      protocol(node, node.expression, typeOf(node.expression), 'iterate');
    } else if (ts.isArrayBindingPattern(node)) {
      const parent = node.parent;
      const source = ts.isVariableDeclaration(parent) && parent.initializer ? parent.initializer : undefined;
      protocol(node, source, typeOf(source ?? parent), 'iterate');
    } else if (ts.isBinaryExpression(node)) {
      const operator = node.operatorToken.kind;
      const left = unwrap(node.left);
      if (operator === ts.SyntaxKind.EqualsToken && ts.isArrayLiteralExpression(left)) {
        protocol(left, node.right, typeOf(node.right), 'iterate');
      } else if (operator === ts.SyntaxKind.InstanceOfKeyword) {
        protocol(node, node.right, typeOf(node.right), 'hasInstance');
      } else if (numericOperators.has(operator)) {
        // `+` converts with the default hint, which runs the same members as the number hint.
        for (const operand of [node.left, node.right]) {
          if (isObjectTyped(operand)) protocol(node, operand, typeOf(operand), 'number');
        }
      } else if (operator === ts.SyntaxKind.EqualsEqualsToken || operator === ts.SyntaxKind.ExclamationEqualsToken) {
        // Loose equality converts an object compared with a primitive.
        const objects = [node.left, node.right].filter(isObjectTyped);
        if (objects.length === 1 && objects[0]) protocol(node, objects[0], typeOf(objects[0]), 'number');
      }
    } else if (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) {
      if (node.operator !== ts.SyntaxKind.ExclamationToken && isObjectTyped(node.operand)) {
        protocol(node, node.operand, typeOf(node.operand), 'number');
      }
    } else if (ts.isTemplateExpression(node) && !ts.isTaggedTemplateExpression(node.parent)) {
      for (const span of node.templateSpans) {
        if (isObjectTyped(span.expression)) protocol(node, span.expression, typeOf(span.expression), 'string');
      }
    } else if (ts.isElementAccessExpression(node) && isObjectTyped(node.argumentExpression)) {
      protocol(node.argumentExpression, node.argumentExpression, typeOf(node.argumentExpression), 'string');
    } else if (ts.isYieldExpression(node) && node.asteriskToken && node.expression) {
      protocol(node, node.expression, typeOf(node.expression), isAsync(owner) ? 'asyncIterate' : 'iterate');
    } else if (ts.isAwaitExpression(node)) {
      protocol(node, node.expression, typeOf(node.expression), 'then');
    } else if (ts.isReturnStatement(node) && node.expression && owner && owner === fn && isAsync(owner)) {
      protocol(node.expression, node.expression, typeOf(node.expression), 'then');
    } else if (ts.isVariableDeclarationList(node) && (node.flags & ts.NodeFlags.Using) !== 0) {
      const awaited = (node.flags & ts.NodeFlags.AwaitUsing) === ts.NodeFlags.AwaitUsing;
      for (const declaration of node.declarations) {
        if (!declaration.initializer) continue;
        protocol(declaration, declaration.initializer, typeOf(declaration.initializer),
          awaited ? 'asyncDispose' : 'dispose');
      }
    }
  }

  function operations(node: ts.Node, env: Env, fn: TracedDeclaration,
    addOperation: (node: ts.Node, operation: Operation) => void): void {
    if (ts.isCallExpression(node) || ts.isNewExpression(node) || ts.isTaggedTemplateExpression(node)) {
      callOperations(node, env, addOperation);
    }
    accessorOperation(node, env, addOperation);
    implicitOperations(node, env, fn, addOperation);
  }

  // ---- Invocation analysis ----

  const effects = new Map<string, Effect>();
  const rootFunctions = new Set<ts.Node>();
  const insideRoot = new Map<ts.Node, boolean>();

  function isInsideRoot(fn: ts.Node): boolean {
    let inside = insideRoot.get(fn);
    if (inside === undefined) {
      inside = false;
      for (let current: ts.Node | undefined = fn.parent; current; current = current.parent) {
        if (rootFunctions.has(current)) {
          inside = true;
          break;
        }
      }
      insideRoot.set(fn, inside);
    }
    return inside;
  }

  function successorsOf(inv: Invocation): { writes: Set<ts.Node>; invoked: Set<ts.Node>; successors: Invocation[] } {
    const writes = new Set<ts.Node>();
    const invoked = new Set<ts.Node>();
    if (isInsideRoot(inv.fn)) invoked.add(inv.fn);
    const successors: Invocation[] = [];
    for (const [node, list] of region(inv).candidates) {
      for (const operation of list) {
        if (operation.local) writes.add(node);
        successors.push(...operation.successors);
        for (const effect of operation.effects) {
          effect.writes.forEach((write) => writes.add(write));
          effect.invoked.forEach((fn) => invoked.add(fn));
        }
      }
    }
    return { writes, invoked, successors };
  }

  // ---- Parameters that the program only calls ----

  let abstractParameters: { thunks: Set<ts.Node>; unused: Set<ts.Node> } | undefined;

  function isThunkParameter(parameter: ts.ParameterDeclaration): boolean {
    abstractParameters ??= findThunkParameters();
    return abstractParameters.thunks.has(parameter);
  }

  // Whether the program only calls a parameter without using the results, or passes it to such parameters.
  function isCalledParameter(parameter: ts.ParameterDeclaration): boolean {
    abstractParameters ??= findThunkParameters();
    return abstractParameters.unused.has(parameter);
  }

  // Finds the parameters whose references only call them without arguments, discarding the result, or pass them to
  // parameters of the same kind. Calling such a parameter can only write and run code, so the rule binds it to that
  // effect instead of to the functions themselves.
  function findThunkParameters(): { thunks: Set<ts.Node>; unused: Set<ts.Node> } {
    const references = new Map<ts.Node, ts.Identifier[]>();
    const candidates = new Set<ts.ParameterDeclaration>();
    const visit = (node: ts.Node): void => {
      if (ts.isParameter(node) && ts.isIdentifier(node.name) && !node.dotDotDotToken && !node.initializer &&
        !ts.isParameterPropertyDeclaration(node, node.parent) && hasCallableBody(node.parent)) {
        candidates.add(node);
      }
      if (ts.isIdentifier(node) && isValueReference(node)) {
        const declaration = checker.getSymbolAtLocation(node)?.valueDeclaration;
        if (declaration && ts.isParameter(declaration) && declaration.name !== node) addTo(references, declaration, node);
      }
      if (ts.isShorthandPropertyAssignment(node)) {
        // A parameter stored in an object literal escapes.
        const declaration = checker.getShorthandAssignmentValueSymbol(node)?.valueDeclaration;
        if (declaration && ts.isParameter(declaration)) addTo(references, declaration, node.name);
      }
      ts.forEachChild(node, visit);
    };
    for (const source of program.getSourceFiles()) {
      if (!source.isDeclarationFile && !program.isSourceFileFromExternalLibrary(source)) visit(source);
    }

    // The parameters at an argument position of a call, or undefined when a callee has no body to show.
    const receivers = (reference: ts.Node): ts.ParameterDeclaration[] | undefined => {
      const position = argumentPosition(reference);
      if (!position || !ts.isCallExpression(position.call)) return undefined;
      const call = position.call;
      const args = callArguments(call, program);
      const index = args?.indexOf(position.argument) ?? -1;
      if (index === -1 || args?.slice(0, index).some(ts.isSpreadElement)) return undefined;
      const resolution = resolveCallee(call, EMPTY, values);
      if (resolution.direct || resolution.opaque || resolution.effects.length > 0 || resolution.summaries.length > 0) {
        return undefined;
      }
      const parameters: ts.ParameterDeclaration[] = [];
      for (const target of resolution.targets) {
        if (target.bound) return undefined;
        const parameter = target.node.parameters[index];
        if (!parameter || !candidates.has(parameter)) return undefined;
        parameters.push(parameter);
      }
      return parameters;
    };

    // Whether a function's results are unused: it is passed directly to parameters whose call results are unused.
    const resultsUnused = (fn: ts.Node, unused: Set<ts.Node>): boolean => {
      if (!(ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) || isAsync(fn) || fn.asteriskToken) return false;
      const parameters = receivers(fn);
      return parameters !== undefined && parameters.every((parameter) => unused.has(parameter));
    };

    // Whether the value of a call is unused: a statement, or the result of a function whose results are unused.
    const valueUnused = (call: ts.CallExpression, unused: Set<ts.Node>): boolean => {
      const outer = outermost(call);
      const parent = outer.parent;
      if (ts.isExpressionStatement(parent) || ts.isVoidExpression(parent)) return true;
      if (ts.isArrowFunction(parent) && parent.body === outer) return resultsUnused(parent, unused);
      if (ts.isReturnStatement(parent)) {
        const fn = ts.findAncestor(parent, ts.isFunctionLike);
        return fn !== undefined && resultsUnused(fn, unused);
      }
      return false;
    };

    const calledAt = (reference: ts.Node): ts.CallExpression | undefined => {
      const outer = outermost(reference);
      const parent = outer.parent;
      return ts.isCallExpression(parent) && parent.expression === outer ? parent : undefined;
    };

    // The greatest set of parameters whose call results are unused.
    const unused = new Set<ts.Node>(candidates);
    for (let changed = true; changed;) {
      changed = false;
      for (const parameter of unused) {
        const ok = (references.get(parameter) ?? []).every((reference) => {
          const call = calledAt(reference);
          if (call) return valueUnused(call, unused);
          const parameters = receivers(reference);
          return parameters !== undefined && parameters.every((receiver) => unused.has(receiver));
        });
        if (!ok) {
          unused.delete(parameter);
          changed = true;
        }
      }
    }

    // The greatest set of those parameters that are only called without arguments or passed on to each other.
    const thunks = new Set<ts.Node>(unused);
    for (let changed = true; changed;) {
      changed = false;
      for (const parameter of thunks) {
        const ok = (references.get(parameter) ?? []).every((reference) => {
          const call = calledAt(reference);
          if (call) return call.arguments.length === 0 && valueUnused(call, unused);
          const parameters = receivers(reference);
          return parameters !== undefined && parameters.every((receiver) => thunks.has(receiver));
        });
        if (!ok) {
          thunks.delete(parameter);
          changed = true;
        }
      }
    }
    return { thunks, unused };
  }

  // Thrown when evaluating a thunk needs an invocation whose analysis is still in progress. The parameter then keeps
  // its functions instead.
  const pending = Symbol('pending');
  // Invocations whose region is being built or that an analysis has on its stack.
  const active = new Set<string>();

  // Returns the thunk that stands for calling functions without arguments, or undefined when some value is not a
  // function with a body or its effect depends on an analysis in progress.
  // The results of thunkOf and summaryOf for each value set. A result that an analysis in progress kept from being
  // computed is not kept.
  const thunks = new WeakMap<readonly Value[], ThunkValue | null>();
  const summaryResults = new WeakMap<readonly Value[], SummaryValue | null>();

  function remember<T>(cache: WeakMap<readonly Value[], T | null>, found: readonly Value[],
    compute: () => T | undefined | typeof pending): T | undefined {
    const known = cache.get(found);
    if (known !== undefined) return known ?? undefined;
    const result = compute();
    if (result === pending) return undefined;
    cache.set(found, result ?? null);
    return result;
  }

  function thunkOf(found: readonly Value[]): ThunkValue | undefined {
    return remember(thunks, found, () => computeThunk(found));
  }

  function computeThunk(found: readonly Value[]): ThunkValue | undefined | typeof pending {
    // A function that `bind()` made runs with its bound arguments, which a thunk does not keep.
    if (!found.every((value) => value.kind === 'thunk' ||
      (value.kind === 'fn' && hasCallableBody(value.node) && !value.bound))) {
      return undefined;
    }
    const writes = new Set<ts.Node>();
    const invoked = new Set<ts.Node>();
    try {
      for (const value of found) {
        let effect: Effect;
        if (value.kind === 'thunk') {
          effect = value.effect;
        } else if (isGenerator((value as FnValue).node)) {
          // Calling a generator function whose result is unused runs nothing.
          continue;
        } else {
          const target = value as FnValue;
          const fn = target.node as CallableDeclaration;
          effect = analyze(invocation(fn, bindParameters(fn, [], values, target.env, [], true)));
        }
        effect.writes.forEach((write) => writes.add(write));
        effect.invoked.forEach((fn) => invoked.add(fn));
      }
    } catch (error) {
      if (error === pending) return pending;
      throw error;
    }
    return { kind: 'thunk', effect: { writes, invoked }, key: intern(`t${effectKey(writes, invoked)}`) };
  }

  function effectKey(writes: Set<ts.Node>, invoked: Set<ts.Node>): string {
    const ids = (nodes: Set<ts.Node>): string => [...nodes].map(nodeId).sort((left, right) => left - right).join(',');
    return `${ids(writes)}|${ids(invoked)}`;
  }

  const summaries = new Map<string, SummaryValue>();

  // Returns the summary of calling functions whose parameters are thunk parameters, or undefined when some value is
  // not such a function or its effect depends on an analysis in progress. Each parameter is bound to a marker thunk,
  // which runs the parameter itself, so that the result shows whether the function calls it.
  function summaryOf(found: readonly Value[]): SummaryValue | undefined {
    return remember(summaryResults, found, () => computeSummary(found));
  }

  function computeSummary(found: readonly Value[]): SummaryValue | undefined | typeof pending {
    const writes = new Set<ts.Node>();
    const invoked = new Set<ts.Node>();
    const called = new Set<number>();
    let representative: FnValue | undefined;
    try {
      for (const value of found) {
        if (value.kind === 'summary') {
          value.effect.writes.forEach((write) => writes.add(write));
          value.effect.invoked.forEach((fn) => invoked.add(fn));
          value.called.forEach((position) => called.add(position));
          representative ??= value.representative;
          continue;
        }
        if (value.kind !== 'fn' || !hasCallableBody(value.node) || value.bound) return undefined;
        const fn = value.node;
        if (!fn.parameters.every((parameter) => isThunkParameter(parameter))) return undefined;
        representative ??= value;
        // Calling a generator function whose result is unused runs nothing.
        if (isGenerator(fn)) continue;
        const markers = fn.parameters.map((parameter): readonly [ts.Node, readonly Value[]] => [parameter, [{
          kind: 'thunk',
          effect: { writes: new Set(), invoked: new Set([parameter]) },
          key: intern(`m${nodeId(parameter)}`),
        }]]);
        const effect = analyze(invocation(fn, bindParameters(fn, [], values, value.env, markers, true)));
        effect.writes.forEach((write) => writes.add(write));
        effect.invoked.forEach((node) => {
          const position = fn.parameters.indexOf(node as ts.ParameterDeclaration);
          if (position === -1) invoked.add(node);
          else called.add(position);
        });
      }
    } catch (error) {
      if (error === pending) return pending;
      throw error;
    }
    if (!representative) return undefined;
    const positions = [...called].sort((left, right) => left - right);
    const key = intern(`s${effectKey(writes, invoked)}|${positions.join(',')}`);
    let summary = summaries.get(key);
    if (!summary) {
      summary = { kind: 'summary', effect: { writes, invoked }, called: positions, representative, key };
      summaries.set(key, summary);
    }
    return summary;
  }

  // What calling a summary runs: its own effect and the thunks of the arguments it calls, or undefined when an argument
  // has no thunk.
  function summaryCall(summary: SummaryValue, shape: CallShape): Effect | undefined {
    const args = shape.args;
    if (args.some((passed) => passed.spread)) return undefined;
    const writes = new Set(summary.effect.writes);
    const invoked = new Set(summary.effect.invoked);
    for (const position of summary.called) {
      const argument = args[position];
      if (!argument) continue;
      const thunk = thunkOf(passedArgumentValues(argument, values));
      if (!thunk) return undefined;
      thunk.effect.writes.forEach((write) => writes.add(write));
      thunk.effect.invoked.forEach((fn) => invoked.add(fn));
    }
    return { writes, invoked };
  }

  interface Frame {
    inv: Invocation;
    index: number;
    low: number;
    successors: Invocation[];
    next: number;
    writes: Set<ts.Node>;
    invoked: Set<ts.Node>;
  }

  function merge(target: Frame, effect: Effect): void {
    for (const write of effect.writes) target.writes.add(write);
    for (const fn of effect.invoked) target.invoked.add(fn);
  }

  // Computes what an invocation writes and runs, through the strongly connected components of the invocation graph.
  function analyze(root: Invocation): Effect {
    const memo = effects.get(root.key);
    if (memo) return memo;
    const frames = new Map<string, Frame>();
    const stack: Frame[] = [];
    const path: Frame[] = [];
    const pathFrames = new Map<ts.Node, Frame[]>();
    const added: string[] = [];
    let counter = 0;

    const push = (inv: Invocation): Frame => {
      if (active.has(inv.key)) throw pending;
      active.add(inv.key);
      added.push(inv.key);
      const { writes, invoked, successors } = successorsOf(inv);
      const frame: Frame = { inv, index: counter, low: counter, successors, next: 0, writes, invoked };
      counter++;
      frames.set(inv.key, frame);
      stack.push(frame);
      path.push(frame);
      const onPath = pathFrames.get(inv.fn);
      if (onPath) onPath.push(frame);
      else pathFrames.set(inv.fn, [frame]);
      return frame;
    };

    try {
      run();
    } finally {
      for (const key of added) active.delete(key);
    }
    return effects.get(root.key) ?? { writes: new Set(), invoked: new Set() };

    function run(): void {
    push(root);
    while (path.length > 0) {
      const frame = path[path.length - 1] as Frame;
      if (frame.next < frame.successors.length) {
        let successor = frame.successors[frame.next++] as Invocation;
        const recursion = effects.has(successor.key) || frames.has(successor.key)
          ? undefined
          : pathFrames.get(successor.fn);
        if (recursion && recursion.length > 0) {
          // A recursive call whose arguments the context already on the stack binds adds nothing to that context's
          // result, so it reuses the context.
          const reused = recursion.find((candidate) => within(successor.env, candidate.inv.env));
          if (reused) {
            frame.low = Math.min(frame.low, reused.index);
            continue;
          }
          // A recursion that builds new arguments on each round is analyzed in its widened context.
          const [entry, ...later] = recursion;
          if (entry && later.length > 0) {
            successor = invocation(successor.fn, widen(successor.fn, entry.inv.env,
              [...later.map((round) => round.inv.env), successor.env]));
          }
        }
        const done = effects.get(successor.key);
        if (done) {
          merge(frame, done);
          continue;
        }
        const existing = frames.get(successor.key);
        if (existing) {
          frame.low = Math.min(frame.low, existing.index);
          continue;
        }
        push(successor);
        continue;
      }
      path.pop();
      pathFrames.get(frame.inv.fn)?.pop();
      if (frame.low === frame.index) {
        const writes = new Set<ts.Node>();
        const invoked = new Set<ts.Node>();
        const members: Frame[] = [];
        for (let member = stack.pop(); member; member = stack.pop()) {
          members.push(member);
          member.writes.forEach((write) => writes.add(write));
          member.invoked.forEach((fn) => invoked.add(fn));
          if (member === frame) break;
        }
        const effect: Effect = { writes, invoked };
        for (const member of members) effects.set(member.inv.key, effect);
      }
      const parent = path[path.length - 1];
      if (parent) {
        parent.low = Math.min(parent.low, frame.low);
        merge(parent, effects.get(frame.inv.key) ?? frame);
      }
    }
    }
  }

  // ---- Effect callbacks ----

  // Angular calls an effect callback and discards what it returns, so the body of a generator callback never runs.
  function rootInvocation(fn: FnValue): Invocation | undefined {
    if (!hasCallableBody(fn.node) || isGenerator(fn.node)) return undefined;
    return invocation(fn.node, withUnknownParameters(fn));
  }

  function effectRoots(): Invocation[] {
    const roots = new Map<string, Invocation>();
    const addRoots = (found: readonly Value[]): void => {
      for (const fn of callables(found)) {
        const root = rootInvocation(fn);
        if (root) roots.set(root.key, root);
      }
    };

    function visit(node: ts.Node): void {
      if (ts.isCallExpression(node) && node.arguments[0]) {
        const callback = node.arguments[0];
        for (const fn of callables(values(node.expression, EMPTY))) {
          if (!isAngularCoreFunction(fn.node, ['effect', 'afterRenderEffect']) || !ts.isFunctionDeclaration(fn.node)) {
            continue;
          }
          const callbackValues = values(callback, EMPTY);
          addRoots(callbackValues);
          if (fn.node.name?.text !== 'afterRenderEffect') continue;
          for (const phase of renderPhases) {
            addRoots(memberValues(callbackValues.filter((value) => value.kind !== 'fn'), phase, () => {
              const type = checker.getTypeAtLocation(callback);
              return (type.isUnion() ? type.types : [type])
                .filter((variant) => variant.getCallSignatures().length === 0)
                .flatMap((variant) => checker.getPropertyOfType(variant, phase)?.declarations ?? [])
                .flatMap((declaration) => [...values(declaration, EMPTY)]);
            }, values));
          }
        }
      }
      ts.forEachChild(node, visit);
    }

    for (const source of program.getSourceFiles()) {
      if (!source.isDeclarationFile && !program.isSourceFileFromExternalLibrary(source)) visit(source);
    }
    return [...roots.values()];
  }

  const reports = new Map<ts.Node, Report>();
  const processed = new Set<string>();

  function nestedOf(fn: TracedDeclaration): TracedDeclaration[] {
    const nested: TracedDeclaration[] = [];
    function visit(node: ts.Node): void {
      if (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) return;
      if (ts.isFunctionLike(node)) {
        if (hasCallableBody(node)) nested.push(node);
        return;
      }
      if (ts.isClassLike(node)) {
        const parts = classParts(node);
        nested.push(...parts.nested);
        parts.parts.forEach(visit);
        return;
      }
      ts.forEachChild(node, visit);
    }
    regionRoots(fn).forEach(visit);
    return nested;
  }

  function report(node: ts.Node, operation: Operation): void {
    if (reports.has(node)) return;
    if (operation.kind === 'direct') reports.set(node, { messageId: 'noEffectSignalWrite' });
    else if (operation.kind === 'call') {
      reports.set(node, { messageId: 'calledSignalWrite', data: { functionName: operation.label } });
    } else {
      reports.set(node, { messageId: 'implicitSignalWrite', data: { memberName: operation.label } });
    }
  }

  // Reports the writes that an effect callback runs, each once, at the outermost node of the callback that runs it.
  // A function or class defined in the callback that nothing in the callback runs is checked as a callback itself.
  function processRoot(root: Invocation): void {
    if (processed.has(root.key)) return;
    processed.add(root.key);
    const found: { node: ts.Node; writes: Set<ts.Node>; operation: Operation }[] = [];
    const invoked = new Set<ts.Node>();
    for (const [node, list] of region(root).candidates) {
      const writes = new Set<ts.Node>();
      let first: Operation | undefined;
      for (const operation of list) {
        const before = writes.size;
        if (operation.local) writes.add(node);
        for (const effect of operation.effects) {
          effect.writes.forEach((write) => writes.add(write));
          effect.invoked.forEach((fn) => invoked.add(fn));
        }
        for (const successor of operation.successors) {
          if (isInsideRoot(successor.fn)) invoked.add(successor.fn);
          const effect = analyze(successor);
          effect.writes.forEach((write) => writes.add(write));
          effect.invoked.forEach((fn) => invoked.add(fn));
        }
        const priority = (kind: Operation['kind']): number => ['direct', 'call', 'implicit'].indexOf(kind);
        if (writes.size > before && (!first || priority(operation.kind) < priority(first.kind))) first = operation;
      }
      if (first) found.push({ node, writes, operation: first });
    }
    for (const candidate of found) {
      const covered = found.some((other) => other !== candidate && contains(other.node, candidate.node) &&
        [...candidate.writes].every((write) => other.writes.has(write)));
      if (!covered) report(candidate.node, candidate.operation);
    }

    const pending = [...region(root).nested];
    for (let item = pending.pop(); item; item = pending.pop()) {
      const constructor = ts.isClassLike(item) ? constructorOf(item) : undefined;
      const ran = invoked.has(item) || (constructor !== undefined && constructor !== 'implicit' &&
        invoked.has(constructor));
      if (ran) {
        pending.push(...nestedOf(item));
        continue;
      }
      // Calling a generator function runs nothing until something iterates the generator object.
      if (isGenerator(item)) continue;
      const env = ts.isClassLike(item) ? scope(root.env, item) : closureEnv(root.env, item);
      processRoot(invocation(item, ts.isClassLike(item) ? env : bindParameters(item, undefined, values, env)));
    }
  }

  const roots = effectRoots();
  for (const root of roots) rootFunctions.add(root.fn);
  for (const root of roots) processRoot(root);
  return reports;
}

export const noEffectSignalWrite = createRule<[], MessageId>({
  name: 'no-effect-signal-write',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Disallows writing to Angular writable signals inside effects and render effects.',
      requiresTypeChecking: true,
    },
    messages: {
      noEffectSignalWrite: 'Do not write to signals inside effects. Derive state with computed() or linkedSignal().',
      calledSignalWrite: "'{{functionName}}' writes to a signal. Do not call it inside an effect.",
      implicitSignalWrite: "'{{memberName}}' runs implicitly here and writes to a signal. Do not run it inside an effect.",
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    const { program, esTreeNodeToTSNodeMap, tsNodeToESTreeNodeMap } = ESLintUtils.getParserServices(context);

    return {
      Program(node: TSESTree.Program) {
        const source = esTreeNodeToTSNodeMap.get(node);
        const found = [...analyzeProgram(program)]
          .filter(([target]) => target.getSourceFile() === source)
          .sort(([left], [right]) => left.getStart() - right.getStart());
        for (const [target, { messageId, data }] of found) {
          const estree = tsNodeToESTreeNodeMap.get(target) as TSESTree.Node | undefined;
          if (estree) {
            context.report({ node: estree, messageId, data });
            continue;
          }
          const start = source.getLineAndCharacterOfPosition(target.getStart());
          const end = source.getLineAndCharacterOfPosition(target.getEnd());
          context.report({
            loc: { start: { line: start.line + 1, column: start.character }, end: { line: end.line + 1, column: end.character } },
            messageId,
            data,
          });
        }
      },
    };
  },
});
