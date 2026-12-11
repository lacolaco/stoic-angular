import path from 'node:path';
import tsParser from '@typescript-eslint/parser';
import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';

export const typedLanguageOptions = {
  parser: tsParser,
  parserOptions: {
    projectService: true,
    tsconfigRootDir: path.resolve(import.meta.dirname, '../..'),
  },
};

export function createTypedRuleTester(): RuleTester {
  RuleTester.afterAll = afterAll;
  RuleTester.describe = describe;
  RuleTester.it = it;
  return new RuleTester({ languageOptions: typedLanguageOptions });
}
