# LintFuse

[![npm](https://img.shields.io/npm/v/@krema/lintfuse)](https://www.npmjs.com/package/@krema/lintfuse)
[![Angular adapter](https://img.shields.io/npm/v/@krema/angular-eslint-stylelint-builder)](https://www.npmjs.com/package/@krema/angular-eslint-stylelint-builder)
[![Integration tests](https://github.com/krema/lintfuse/actions/workflows/integration-test.yml/badge.svg)](https://github.com/krema/lintfuse/actions/workflows/integration-test.yml)

Run ESLint and Stylelint together using the tools and configurations already installed in your project. LintFuse provides a framework-independent CLI, a small shared core, and a compatible Angular CLI adapter.

## Quick start

### Angular or Vite (or any JavaScript project)

Install compatible ESLint and Stylelint versions with the configuration your project needs, then add LintFuse:

```sh
pnpm add -D @krema/lintfuse
pnpm exec lintfuse
```

You can also install with `npm install -D @krema/lintfuse` and use `npx lintfuse`. From the project root, LintFuse uses the current ESLint and Stylelint configurations and reports their combined findings.

```text
🔎 LintFuse

✅ ESLint     passed      128 files    2.40s
❌ Stylelint  issues       46 files    1.10s

  src/components/Button.vue
    24:3    error   Stylelint  color-no-invalid-hex  Unexpected invalid hex color

────────────────────────────────────────
174 files · 1 errors · 0 warnings
Linting failed in 3.50s
```

### Angular CLI

Existing users can keep `@krema/angular-eslint-stylelint-builder` and the existing `:lint` target. The package now delegates to the LintFuse core. New targets can use automatic discovery by omitting the file patterns:

```json
{
  "lint": {
    "builder": "@krema/angular-eslint-stylelint-builder:lint",
    "options": {}
  }
}
```

Run `pnpm exec ng lint`. For version 3 and earlier, see the [migration guide](https://github.com/krema/lintfuse/blob/main/MIGRATION.md) before upgrading to version 4.

## File discovery

ESLint uses its own file selection and ignore configuration. LintFuse supplies Stylelint with conventional stylesheet paths and discovers embedded styles where the effective Stylelint configuration provides a distinct custom syntax. Stylelint itself performs parsing and respects its native ignores. Default discovery skips dependency, version-control, cache and common build-output directories.

A global custom syntax, such as a configuration that supports many container types, may provide no way to infer which arbitrary files should be linted. LintFuse reports this ambiguity. Specify optional file patterns for these cases, or to narrow a run:

```sh
pnpm exec lintfuse --stylelint-files 'src/**/*.{css,scss,vue,html}'
pnpm exec lintfuse --eslint-files 'src/**/*.ts' --stylelint-files 'src/**/*.css'
```

Explicit Angular pattern arrays retain their workspace-relative scope. Empty arrays intentionally skip that linter; omitted arrays use automatic file discovery. LintFuse reports a failure if neither linter processes files.

## CLI options

| Option                                                 | Behavior                                                                     |
| ------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `--root <path>`                                        | Project root (defaults to the current directory)                             |
| `--eslint-files <glob>` / `--stylelint-files <glob>`   | Repeatable explicit file patterns                                            |
| `--eslint-config <path>` / `--stylelint-config <path>` | Use existing configuration at the given path                                 |
| `--fix`                                                | Apply native autofixes sequentially and inspect the resulting files          |
| `--cache`                                              | Enable the native caches                                                     |
| `--quiet`                                              | Hide warning findings; warning thresholds still apply                        |
| `--silent`                                             | Hide auxiliary human output                                                  |
| `--max-warnings <number>`                              | Fail if warnings exceed this limit (`-1` means unlimited)                    |
| `--force`                                              | Return success for lint findings; operational errors still fail              |
| `--format <name>`                                      | `pretty`, `text`, `json`, `junit`, `sarif`, or an available ESLint formatter |
| `--output-file <path>`                                 | Write the report to a file instead of stdout                                 |
| `--github-actions`                                     | Emit GitHub Actions annotations and a job summary                            |
| `--help` / `--version`                                 | Show help or installed version                                               |

CLI exit codes: `0` success, `1` policy-violating lint findings, `2` operational/configuration error or no files to lint. `ng lint` uses Angular's standard success/failure result. JSON follows the existing combined ESLint result-array contract, including linter-prefixed rule identifiers. External ESLint formatters must be installed and supported by the installed ESLint major.

## Reports and GitHub Actions

```sh
pnpm exec lintfuse --format json --output-file reports/lint.json
pnpm exec lintfuse --format junit --output-file reports/lint.xml
pnpm exec lintfuse --format sarif --output-file reports/lint.sarif
```

When `GITHUB_ACTIONS=true`, LintFuse emits file annotations and appends a Markdown report to `GITHUB_STEP_SUMMARY`. Machine reports remain free of terminal decoration. A CI workflow can retain report files even if linting fails:

```yaml
- name: Lint
  run: pnpm exec lintfuse --format sarif --output-file reports/lint.sarif
- name: Upload lint report
  if: always()
  uses: actions/upload-artifact@v4
  with:
    name: lint-report
    path: reports/lint.sarif
```

## Compatibility

The support policy covers the current and previous stable major for Angular, Vite, ESLint and Stylelint, subject to their own Node.js engine and peer requirements. For every supported major, the newest stable minor and patch release is tested. Angular CLI/DevKit and framework versions are paired within each Angular major; Node.js is tested with the latest compatible stable release of the lowest and highest compatible even-numbered runtime majors. The initial LintFuse target ranges are shown below. New upstream releases trigger fresh compatibility discovery and verification; support is only confirmed by the full successful compatibility run.

| Technology           | Target major ranges                                |
| -------------------- | -------------------------------------------------- |
| ESLint               | 9, 10                                              |
| Stylelint            | 17, 18                                             |
| Angular CLI / DevKit | 21, 22                                             |
| Vite                 | 7, 8                                               |
| Node.js              | 20.19+; exact upstream engine intersection applies |

[Compatibility workflow](https://github.com/krema/lintfuse/actions/workflows/integration-test.yml) generates exact latest stable major combinations, tests packed packages in external npm and pnpm projects, and uploads a time-stamped `compatibility-verified` report only when the complete matrix succeeds. This report is the evidence for the tested versions; incompatible combinations are recorded separately.

## Development and releases

The pnpm workspace contains `packages/lintfuse` (core + executable) and `packages/angular-adapter` (Angular adapter). Use Node.js 22.24 or newer and pnpm 10 for local development.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm lint
pnpm format:check
node --test scripts/compatibility/*.test.mjs
pnpm test:release
```

Generate the proposed compatibility matrix with `node scripts/compatibility/matrix.mjs compatibility-report.json`. It queries current registry metadata, so network access is required. The full integration workflow tests external tarball installations.

Releases are independently versioned using Changesets, and the publish workflow requires all mandatory checks and verified artifacts. See [release setup](https://github.com/krema/lintfuse/blob/main/.changeset/README.md) and the [migration guide](https://github.com/krema/lintfuse/blob/main/MIGRATION.md).

MIT
