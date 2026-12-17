# stoic-angular/max-directory-entries

📝 Limits the number of TypeScript source files and subdirectories in a directory under an Angular project sourceRoot.

<!-- end auto-generated rule header -->

Limits the number of TypeScript source files and subdirectories in a directory under an Angular project `sourceRoot` to seven by default.

## Rule details

When a directory holds too many source files and folders, the layout becomes hard to scan. Group related files into subdirectories so each directory stays within the limit.

### Scope

The rule checks a file only when its directory lies under (or equals) the `sourceRoot` of at least one project in the nearest `angular.json` found by walking up from the file's directory. Each `sourceRoot` is resolved relative to the directory that holds `angular.json`.

- In multi-project workspaces (for example `projects.a.sourceRoot = "projects/a/src"` and `projects.b.sourceRoot = "projects/b/src"`), each file is checked against the `sourceRoot` entries of that `angular.json`.
- Files with no `angular.json` above them, files outside every project's `sourceRoot`, and files under projects that omit `sourceRoot` are not checked.

### How entries are counted

The rule reads the directory that contains the linted file and counts:

- `.ts` files other than `.spec.ts` files
- subdirectories

`.spec.ts` files, `.css` files, `.html` files, and other non-`.ts` files are not counted.

When the count exceeds `maxEntries`, the rule reports at line 1, column 0 of the linted file with both the actual count and the configured limit.

The rule also walks up from the file's parent directory through and including the containing `sourceRoot`. For each ancestor directory that holds no counted `.ts` file directly (only subdirectories or non-counted files), the rule counts its entries the same way and reports at line 1, column 0 of the linted file with the ancestor's path relative to `sourceRoot`, the count, and the limit. Ancestors that contain at least one counted `.ts` file directly are skipped, because their own `.ts` files already check them. Ancestors above `sourceRoot` are never checked.

### Examples

Examples of incorrect directory layouts for this rule (8 counted entries under `sourceRoot`, or an ancestor directory with 8 subdirectories and no counted `.ts` files):

```text
src/app/
  a.ts
  b.ts
  c.ts
  d.ts
  e.ts
  f.ts
  sub-a/
  sub-b/
```

```text
src/app/features/
  feature-a/
  feature-b/
  feature-c/
  feature-d/
  feature-e/
  feature-f/
  feature-g/
  feature-h/
    feature-h.ts
```

Examples of correct directory layouts for this rule (7 counted entries, `.spec.ts` and `.css` are excluded):

```text
src/app/
  a.ts
  a.spec.ts
  a.css
  b.ts
  c.ts
  d.ts
  e.ts
  sub-a/
  sub-b/
```

## Options

<!-- begin auto-generated rule options list -->

| Name         | Type    |
| :----------- | :------ |
| `maxEntries` | Integer |

<!-- end auto-generated rule options list -->

`maxEntries` is the largest number of counted entries allowed in a directory. It defaults to `7` and must be an integer of at least `1`.

```js
// eslint.config.js
export default [
  {
    rules: {
      'stoic-angular/max-directory-entries': ['error', { maxEntries: 9 }],
    },
  },
];
```
