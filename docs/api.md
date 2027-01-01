# Public API and package contracts

The core is an ESM package with generated TypeScript declarations. Import public exports from `@krema/lintfuse`. TypeScript should use a module-resolution mode compatible with Node.js package exports, such as `NodeNext` for Node.js applications. The package does not expose a CommonJS entry point or internal module paths.

## Run both linters programmatically

Call the API with an absolute project root and local compatible ESLint and Stylelint installations. The same native configuration and file discovery used by the CLI applies.

```ts
import { resolve } from 'node:path';
import { exitCode, formatReport, runLint } from '@krema/lintfuse';
import type { LintOptions } from '@krema/lintfuse';

const options: LintOptions = { root: resolve('packages/app') };
const result = await runLint(options);
console.log(await formatReport(result, 'pretty'));
process.exitCode = exitCode(result);
```

Use `renderOutput` for CLI-style rendering, optional report files and GitHub Actions output. `legacyFormatter` loads an available ESLint formatter from the specified root. `githubActionsReport` supplies annotations and summary text, and `sanitizeDiagnostic` is available for single-line diagnostics.

The public types include `LintOptions`, `LinterRun`, and `LintRunResult`. The result has separate `eslint` and `stylelint` runs, counts, duration, success and operational failure status. Each linter run contains its files and status (`passed`, `issues`, `skipped`, or `error`). The optional `eslintFilePatterns`/`stylelintFilePatterns` settings narrow or skip a linter; omitted arrays mean automatic discovery and empty arrays mean an intentional skip. The source definitions identify the remaining options and their types in [`types.ts`](../packages/lintfuse/src/types.ts).

For Angular, the adapter exports `builder`, type `BuilderOptions` and the default Angular builder. Existing projects access the adapter through the stable builder identifier `@krema/angular-eslint-stylelint-builder:lint`. See the [Angular guide](frameworks/angular.md).

## Compatibility and versions

The core and adapter use independent semantic versions (SemVer). A documented incompatible change to a public import, TypeScript result, CLI option, exit-code contract, machine-readable report structure or Angular builder setting requires a major version increment. Compatible new functionality uses a minor increment; compatible fixes use patch increments. Deprecated public options remain usable during the documented transition window.

Human-readable terminal layouts, timestamps, file counts and linter-provided messages can change. Integrations should depend on exit codes and structured reports. JSON follows the existing combined ESLint result-array contract, including linter-prefixed rule identifiers. JUnit and SARIF output are designed for machine consumption and validated in tests. See [CLI exit codes and reports](cli.md#exit-codes) and [migration rules](../MIGRATION.md).

See the [compatibility policy and evidence](../README.md#requirements-and-compatibility) for the currently tested peer and engine combinations.
