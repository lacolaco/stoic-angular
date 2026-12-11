import type * as ts from 'typescript';

const ANGULAR_CORE_DECLARATION = /(?:^|[\\/])@angular[\\/]core[\\/]/;

function isFixtureType(checker: ts.TypeChecker, type: ts.Type): boolean {
  if (type.isUnion()) {
    return type.types.every((member) => isFixtureType(checker, member));
  }
  if (type.isIntersection()) {
    return type.types.some((member) => isFixtureType(checker, member));
  }
  const constraint = type.isTypeParameter() ? checker.getBaseConstraintOfType(type) : undefined;
  if (constraint !== undefined) {
    return isComponentFixture(checker, constraint);
  }

  const symbol = type.getSymbol();
  if (symbol === undefined || type.getConstructSignatures().length > 0) {
    return false;
  }
  if (
    symbol.name === 'ComponentFixture' &&
    symbol.declarations?.some((declaration) => {
      const source = declaration.getSourceFile();
      return source.isDeclarationFile && ANGULAR_CORE_DECLARATION.test(source.fileName);
    })
  ) {
    return true;
  }

  const declaredType = checker.getDeclaredTypeOfSymbol(symbol);
  return (
    declaredType.isClassOrInterface() &&
    checker.getBaseTypes(declaredType).some((base) => isFixtureType(checker, base))
  );
}

/** Checks the instance type through its declaration symbol, including aliases and base types. */
export function isComponentFixture(checker: ts.TypeChecker, type: ts.Type): boolean {
  return isFixtureType(checker, checker.getNonNullableType(type));
}
