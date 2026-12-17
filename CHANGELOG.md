# Changelog

## [5.2.0](https://github.com/lacolaco/stoic-angular/compare/v5.1.0...v5.2.0) (2026-12-17)


### Features

* add the max-directory-entries rule ([#83](https://github.com/lacolaco/stoic-angular/issues/83)) ([af65753](https://github.com/lacolaco/stoic-angular/commit/af65753bde5b36dfe8cd23cd164de2fc5614f81e))

## [5.1.0](https://github.com/lacolaco/stoic-angular/compare/v5.0.1...v5.1.0) (2026-12-16)


### Features

* add the no-hardcoded-length CSS rule ([#80](https://github.com/lacolaco/stoic-angular/issues/80)) ([24d3400](https://github.com/lacolaco/stoic-angular/commit/24d340018b842683be4acff2172b22b0ffe3b8e7))

## [5.0.1](https://github.com/lacolaco/stoic-angular/compare/v5.0.0...v5.0.1) (2026-12-15)


### Bug Fixes

* **max-function-lines:** do not count lines that hold only a case label ([#78](https://github.com/lacolaco/stoic-angular/issues/78)) ([f0eefce](https://github.com/lacolaco/stoic-angular/commit/f0eefcef5ac74bd9bf7f8a2c5c0c8f4159a37d13))

## [5.0.0](https://github.com/lacolaco/stoic-angular/compare/v4.0.0...v5.0.0) (2026-12-12)


### ⚠ BREAKING CHANGES

* no-hardcoded-color reports color functions outside custom property declarations whose color-defining parts mix var() with literals, and contrast-color() and color-contrast() without var().

### Features

* report color functions with literal color-defining parts in no-hardcoded-color ([8e03b19](https://github.com/lacolaco/stoic-angular/commit/8e03b19b2fe1dda0b52b5e6b64b7b4bbc3599619))

## [4.0.0](https://github.com/lacolaco/stoic-angular/compare/v3.0.0...v4.0.0) (2026-12-12)


### ⚠ BREAKING CHANGES

* no-declarable-private-method is removed. Use no-declarable-hidden-member, which takes the same allowComponent, allowDirective and allowPipe options and also reports private, protected and #private fields, protected methods and constructor parameter properties.

### Features

* add the no-hardcoded-color CSS rule and cssDefaults() ([#73](https://github.com/lacolaco/stoic-angular/issues/73)) ([da0cf92](https://github.com/lacolaco/stoic-angular/commit/da0cf92adab12cef1841ee94391c75a1bed69173))
* add the readonly-framework-field rule ([#70](https://github.com/lacolaco/stoic-angular/issues/70)) ([2245a54](https://github.com/lacolaco/stoic-angular/commit/2245a542f247b869ed078ff90694e9137f443b88))
* add the require-form-root template rule ([#72](https://github.com/lacolaco/stoic-angular/issues/72)) ([523ba00](https://github.com/lacolaco/stoic-angular/commit/523ba00f7af5968a354f24fe4f3b951d9f4f1a97))
* allow type exports next to an Angular class in no-extra-exports ([#71](https://github.com/lacolaco/stoic-angular/issues/71)) ([dc1290f](https://github.com/lacolaco/stoic-angular/commit/dc1290f85e80835e129aabd87e5316b801f2a0df))
* enable css/use-layers and css/no-important in cssDefaults() ([#74](https://github.com/lacolaco/stoic-angular/issues/74)) ([d9e0792](https://github.com/lacolaco/stoic-angular/commit/d9e07924cdea460964a7588bd64f7d3b48a4b302))
* replace no-declarable-private-method with no-declarable-hidden-member ([#68](https://github.com/lacolaco/stoic-angular/issues/68)) ([4a4dd3a](https://github.com/lacolaco/stoic-angular/commit/4a4dd3a8ac4cb03a2f67ea6887ad7d44b4907329))

## [3.0.0](https://github.com/lacolaco/stoic-angular/compare/v2.0.0...v3.0.0) (2026-12-11)


### ⚠ BREAKING CHANGES

* @angular-eslint/eslint-plugin-template is now a required peer dependency.

### Features

* add the no-custom-pipe rule ([#56](https://github.com/lacolaco/stoic-angular/issues/56)) ([1b77c60](https://github.com/lacolaco/stoic-angular/commit/1b77c60e85cc0a55b220a255c10bc087766ee050))
* add the no-declarable-http-client rule ([b89c7fc](https://github.com/lacolaco/stoic-angular/commit/b89c7fc3e62d9109d16530b5901397c3e568df44))
* add the no-declarable-suffix rule ([#52](https://github.com/lacolaco/stoic-angular/issues/52)) ([7007630](https://github.com/lacolaco/stoic-angular/commit/7007630f71747a2782f2f13aaf058eaf5fab7ff8))
* add the no-legacy-animations rule ([#53](https://github.com/lacolaco/stoic-angular/issues/53)) ([6f52e4c](https://github.com/lacolaco/stoic-angular/commit/6f52e4c12a1a47382bd99d4b24c2134194ca1199))
* add the no-legacy-http rule ([#54](https://github.com/lacolaco/stoic-angular/issues/54)) ([8d993b5](https://github.com/lacolaco/stoic-angular/commit/8d993b570bc0e8608cc8dc4f5a6192b6e66523d0))
* add the no-pipe-injection rule ([#59](https://github.com/lacolaco/stoic-angular/issues/59)) ([46ecd7c](https://github.com/lacolaco/stoic-angular/commit/46ecd7c3b0ab7e477b1970c9ecfa61cb6e9b036e))
* enable @angular-eslint/template/prefer-self-closing-tags for templates ([#55](https://github.com/lacolaco/stoic-angular/issues/55)) ([0b1691b](https://github.com/lacolaco/stoic-angular/commit/0b1691b47ba124373a338a149c3bdfd37054d8de))
* enable four more [@angular-eslint](https://github.com/angular-eslint) rules through defaults ([#51](https://github.com/lacolaco/stoic-angular/issues/51)) ([96a18dc](https://github.com/lacolaco/stoic-angular/commit/96a18dca363f2bf913169717142d9d4bcec2e80c))


### Bug Fixes

* decide no-declarable-http-client from imports without type information ([#64](https://github.com/lacolaco/stoic-angular/issues/64)) ([00c3363](https://github.com/lacolaco/stoic-angular/commit/00c33639a6f0a646b80a96b126950966fd347242))

## [2.0.0](https://github.com/lacolaco/stoic-angular/compare/v1.0.0...v2.0.0) (2026-12-10)


### ⚠ BREAKING CHANGES

* @angular-eslint/eslint-plugin is now a required peer dependency.
* prefer-inline-template is removed in favor of no-template-url.

### Features

* add the no-change-hooks rule ([#45](https://github.com/lacolaco/stoic-angular/issues/45)) ([ccfdcc5](https://github.com/lacolaco/stoic-angular/commit/ccfdcc5176bc6e5427c6e2a000054c79ce968bb0))
* add the no-legacy-forms rule ([#50](https://github.com/lacolaco/stoic-angular/issues/50)) ([d273556](https://github.com/lacolaco/stoic-angular/commit/d2735563274cddb160a8ed4f2abb08f8ae82984d))
* enable @angular-eslint/prefer-signals through defaults and configure ([#46](https://github.com/lacolaco/stoic-angular/issues/46)) ([f8847b0](https://github.com/lacolaco/stoic-angular/commit/f8847b0efe3c5faf0aea33e15f499e8a0f27ebcf))
* replace prefer-inline-template with no-template-url and no-inline-styles ([#44](https://github.com/lacolaco/stoic-angular/issues/44)) ([3d3cb78](https://github.com/lacolaco/stoic-angular/commit/3d3cb78b378045de240cf0c4924bf71005b10260))


### Bug Fixes

* **prefer-inline-template:** identify @Component through the @angular/core import ([#31](https://github.com/lacolaco/stoic-angular/issues/31)) ([39302f9](https://github.com/lacolaco/stoic-angular/commit/39302f99eb17a483946e3c4782d271f77f541969))
* **prefer-inline-template:** indent the inlined template by the line indent, not the property column ([#33](https://github.com/lacolaco/stoic-angular/issues/33)) ([a6182a4](https://github.com/lacolaco/stoic-angular/commit/a6182a4e2e90f180a2c86549974d7f93b0034c45))

## 1.0.0 (2026-10-04)


### ⚠ BREAKING CHANGES

* remove the preset configs so that each rule is enabled explicitly ([#5](https://github.com/lacolaco/stoic-angular/issues/5))

### Features

* add a typed configure function to enable rules one by one ([#6](https://github.com/lacolaco/stoic-angular/issues/6)) ([a229eb0](https://github.com/lacolaco/stoic-angular/commit/a229eb0df51c045478d1c20a9214cc365ade24d4))
* add defaults to enable every rule with per-rule overrides and exclusions ([#18](https://github.com/lacolaco/stoic-angular/issues/18)) ([e693279](https://github.com/lacolaco/stoic-angular/commit/e693279912b1d7bcffca724a53efe72cdb218d9e))
* add no-declarable-accessor to forbid getters and setters in components, directives and pipes ([#16](https://github.com/lacolaco/stoic-angular/issues/16)) ([12c1ee9](https://github.com/lacolaco/stoic-angular/commit/12c1ee9f863bf7ffc4de5c0891473c4b7af4c972))
* add no-declarable-private-method to forbid private methods in components, directives and pipes ([#15](https://github.com/lacolaco/stoic-angular/issues/15)) ([2624009](https://github.com/lacolaco/stoic-angular/commit/26240090280fc64a73e4255dc31c5fa690b01a5e))
* add no-extra-exports to require a file that exports an Angular class to export nothing else ([#20](https://github.com/lacolaco/stoic-angular/issues/20)) ([0d953ea](https://github.com/lacolaco/stoic-angular/commit/0d953ea6cd3af5766b5d1f89a09935f0e1bbcfd5))
* add no-inline-union to require union types to be written only inside type aliases ([#19](https://github.com/lacolaco/stoic-angular/issues/19)) ([d1f6c9d](https://github.com/lacolaco/stoic-angular/commit/d1f6c9d159466fc052cb62f9030a7e8bc7618ee9))
* add the call-or-pass rule ([#14](https://github.com/lacolaco/stoic-angular/issues/14)) ([dffab76](https://github.com/lacolaco/stoic-angular/commit/dffab767779cde21c7216aa3f23ed2e23745da01))
* add the if-only-at-start rule ([#7](https://github.com/lacolaco/stoic-angular/issues/7)) ([f733942](https://github.com/lacolaco/stoic-angular/commit/f7339426b44307bc6acb1459b17c8622b734ad22))
* add the max-function-lines rule as the first rule of eslint-plugin-stoic-angular ([#2](https://github.com/lacolaco/stoic-angular/issues/2)) ([f3a0e57](https://github.com/lacolaco/stoic-angular/commit/f3a0e572bf76f9ba5c84646e933f43556a6c9c5f))
* add the no-class-inheritance rule ([#13](https://github.com/lacolaco/stoic-angular/issues/13)) ([05b73d2](https://github.com/lacolaco/stoic-angular/commit/05b73d2525245c5a63491edf65d85a6622bd7b28))
* add the no-else rule ([#8](https://github.com/lacolaco/stoic-angular/issues/8)) ([d33e93c](https://github.com/lacolaco/stoic-angular/commit/d33e93cb834ed7ca6429536262c6a7c0e19fa497))
* add the no-switch rule ([#11](https://github.com/lacolaco/stoic-angular/issues/11)) ([0ff61de](https://github.com/lacolaco/stoic-angular/commit/0ff61de0db37f37e8494ac58c863703923fc66d7))
* add the prefer-inline-template rule ([#10](https://github.com/lacolaco/stoic-angular/issues/10)) ([b044071](https://github.com/lacolaco/stoic-angular/commit/b044071b864f45bb245952d4e69713ea8328c37d))
* let configure enable chosen ESLint core rules, starting with no-nested-ternary ([#12](https://github.com/lacolaco/stoic-angular/issues/12)) ([f845736](https://github.com/lacolaco/stoic-angular/commit/f8457362c8d888d8e15d55caa7f8ce5976534984))
* let configure enable the complexity and no-sequences core rules ([#17](https://github.com/lacolaco/stoic-angular/issues/17)) ([150d3a3](https://github.com/lacolaco/stoic-angular/commit/150d3a3e20d75f0df83d129df0d82f69578ef06d))
* remove the preset configs so that each rule is enabled explicitly ([#5](https://github.com/lacolaco/stoic-angular/issues/5)) ([d166c8a](https://github.com/lacolaco/stoic-angular/commit/d166c8a5e2d2e50390554fb8d6c3ff1e40590802))


### Bug Fixes

* rename the docs script to docs:generate ([#9](https://github.com/lacolaco/stoic-angular/issues/9)) ([b359687](https://github.com/lacolaco/stoic-angular/commit/b3596871664799175574af178fcdb74ad1233cc6))
