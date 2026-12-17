import { noChangeHooks } from './rules/angular/no-change-hooks.js';
import { noCustomPipe } from './rules/angular/no-custom-pipe.js';
import { noDeclarableAccessor } from './rules/angular/no-declarable-accessor.js';
import { noDeclarableHiddenMember } from './rules/angular/no-declarable-hidden-member.js';
import { noDeclarableHttpClient } from './rules/angular/no-declarable-http-client.js';
import { noDeclarableSuffix } from './rules/angular/no-declarable-suffix.js';
import { noExtraExports } from './rules/angular/no-extra-exports.js';
import { noInlineStyles } from './rules/angular/no-inline-styles.js';
import { noLegacyAnimations } from './rules/angular/no-legacy-animations.js';
import { noLegacyForms } from './rules/angular/no-legacy-forms.js';
import { noLegacyHttp } from './rules/angular/no-legacy-http.js';
import { noPipeInjection } from './rules/angular/no-pipe-injection.js';
import { noTemplateUrl } from './rules/angular/no-template-url.js';
import { readonlyFrameworkField } from './rules/angular/readonly-framework-field.js';
import { noClassInheritance } from './rules/classes/no-class-inheritance.js';
import { noHardcodedColor } from './rules/css/no-hardcoded-color.js';
import { noHardcodedLength } from './rules/css/no-hardcoded-length.js';
import { callOrPass } from './rules/functions/call-or-pass.js';
import { ifOnlyAtStart } from './rules/functions/if-only-at-start.js';
import { maxFunctionLines } from './rules/functions/max-function-lines.js';
import { noElse } from './rules/functions/no-else.js';
import { noSwitch } from './rules/functions/no-switch.js';
import { maxDirectoryEntries } from './rules/structure/max-directory-entries.js';
import { requireFormRoot } from './rules/template/require-form-root.js';
import { noInlineUnion } from './rules/types/no-inline-union.js';

/** Rules that lint TypeScript files, enabled by `configure` and `defaults` */
export const tsRules = {
  'call-or-pass': callOrPass,
  'if-only-at-start': ifOnlyAtStart,
  'max-directory-entries': maxDirectoryEntries,
  'max-function-lines': maxFunctionLines,
  'no-change-hooks': noChangeHooks,
  'no-class-inheritance': noClassInheritance,
  'no-custom-pipe': noCustomPipe,
  'no-declarable-accessor': noDeclarableAccessor,
  'no-declarable-hidden-member': noDeclarableHiddenMember,
  'no-declarable-http-client': noDeclarableHttpClient,
  'no-declarable-suffix': noDeclarableSuffix,
  'no-else': noElse,
  'no-extra-exports': noExtraExports,
  'no-inline-styles': noInlineStyles,
  'no-inline-union': noInlineUnion,
  'no-legacy-animations': noLegacyAnimations,
  'no-legacy-forms': noLegacyForms,
  'no-legacy-http': noLegacyHttp,
  'no-pipe-injection': noPipeInjection,
  'no-switch': noSwitch,
  'no-template-url': noTemplateUrl,
  'readonly-framework-field': readonlyFrameworkField,
};

/** Rules that lint Angular templates with `@angular-eslint/template-parser`, enabled by `templateDefaults` */
export const templateRules = {
  'require-form-root': requireFormRoot,
};

/** Rules that lint stylesheets with the `css/css` language from `@eslint/css`, enabled by `cssDefaults` */
export const cssRules = {
  'no-hardcoded-color': noHardcodedColor,
  'no-hardcoded-length': noHardcodedLength,
};
