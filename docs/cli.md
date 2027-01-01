# LintFuse CLI reference

Run `pnpm exec lintfuse` from your project directory, or use `npx lintfuse` with npm after installing the CLI. You can use the same flags in a `package.json` script. The [installation guide](getting-started.md) covers the release candidate and prerequisites.

## File discovery

ESLint receives the project directory by default and uses the file selections and ignores in its native flat configuration. Stylelint receives conventional stylesheet files (`.css`, `.scss`, `.sass`, `.less`, `.pcss`, `.sss`) and files whose effective Stylelint configuration provides a distinct `customSyntax`, such as a Vue or Svelte component with embedded styles. Stylelint parses and lints these files using its native syntax packages, rules and ignores. Default discovery skips dependency, version-control, cache and common build-output directories.

A global custom syntax that applies to many possible container formats may not identify which arbitrary files should be linted. LintFuse reports this ambiguity. Set `overrides` with native Stylelint file patterns or use explicit CLI patterns to select additional files or narrow a run.

```sh
pnpm exec lintfuse --stylelint-files 'src/**/*.{css,scss,vue,html}'
pnpm exec lintfuse --eslint-files 'src/**/*.ts' --stylelint-files 'src/**/*.css'
```

Quote globs to pass them to the linters instead of expanding them in your shell. Repeating an explicit pattern option supplies multiple patterns. Paths and patterns are relative to the project root.

## Options

| Option                                                 | Behavior                                                                     |
| ------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `--root <path>`                                        | Project root (defaults to the current directory)                             |
| `--eslint-files <glob>` / `--stylelint-files <glob>`   | Repeatable explicit file patterns                                            |
| `--eslint-config <path>` / `--stylelint-config <path>` | Use existing configuration at the given path                                 |
| `--fix`                                                | Apply native autofixes sequentially and inspect the resulting files          |
| `--cache`                                              | Enable the native caches                                                     |
| `--quiet`                                              | Hide warning findings; warning thresholds still apply                        |
| `--silent`                                             | Hide auxiliary human output                                                  |
| `--max-warnings <number>`                              | Fail if warnings exceed this integer limit (`-1` means unlimited)            |
| `--force`                                              | Return success for lint findings; operational errors still fail              |
| `--format <name>`                                      | `pretty`, `text`, `json`, `junit`, `sarif`, or an available ESLint formatter |
| `--output-file <path>`                                 | Write the report to a file instead of stdout                                 |
| `--github-actions`                                     | Emit GitHub Actions annotations and a job summary                            |
| `--help` / `--version`                                 | Show help or installed version                                               |

The default human-readable format is `pretty` in a terminal and `text` when stdout is not a terminal. Select `--format pretty` to make the visible output explicit in logs.

The Angular builder exposes the corresponding camel-case settings and per-linter cache/ignore options. Explicit empty pattern arrays intentionally skip a linter in the Angular configuration or public API. The CLI's pattern flags accept actual glob strings. See the [Angular guide](frameworks/angular.md) and [migration options](../MIGRATION.md#option-migration).

## Exit codes

| Code | Meaning                                                                                |
| ---- | -------------------------------------------------------------------------------------- |
| `0`  | Success according to the configured lint policy                                        |
| `1`  | Errors or warnings beyond the configured threshold                                     |
| `2`  | CLI/configuration/operational error, including when neither linter processes any files |

Angular `ng lint` reports builder success or failure through Angular CLI. `--force` allows lint findings to pass but cannot suppress an operational failure. `--quiet` affects which findings are printed, while warning thresholds count all warnings.

## Reports and GitHub Actions

```sh
pnpm exec lintfuse --format json --output-file reports/lint.json
pnpm exec lintfuse --format junit --output-file reports/lint.xml
pnpm exec lintfuse --format sarif --output-file reports/lint.sarif
```

JSON follows the combined ESLint result-array contract, including linter-prefixed rule identifiers. External ESLint formatters must be installed and supported by the installed ESLint major. The output files contain the report, and write failures fail the lint task. Machine reports are free of terminal decoration.

When `GITHUB_ACTIONS=true`, LintFuse emits file annotations and appends a Markdown report to `GITHUB_STEP_SUMMARY`. You can enable the feature explicitly with `--github-actions`. A GitHub Actions job with an installed project can retain the report even if linting fails. The example uses a pinned artifact-upload action compatible with the repository's workflow. Keep its commit pin updated through your normal reviewed dependency updates.

```yaml
- name: Lint
  run: pnpm exec lintfuse --format sarif --output-file reports/lint.sarif
- name: Retain lint report
  if: always()
  uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
  with:
    name: lint-report
    path: reports/lint.sarif
```

## Troubleshooting

| Observation                                            | Check and next step                                                                                                                                                                                      |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ESLint or Stylelint configuration cannot be loaded     | Run the native linter in the project using its usual arguments. Ensure the local package and flat ESLint configuration are present, as are the plugins and syntax packages they reference.               |
| Dependency installation fails on an incompatible peer  | Inspect the chosen linter and plugin peer ranges. Select a mutually compatible stable version. Avoid forcing incompatible dependencies.                                                                  |
| Vue, Svelte, Astro or CSS-in-JS styles are missing     | Verify that Stylelint resolves your custom syntax for that component and the file is within the intended native override. If the reported syntax is ambiguous, add an explicit `--stylelint-files` glob. |
| A linter checks unexpected files or reports no matches | Inspect its native config and ignores. Run from the intended root or select explicit patterns. Check that the selected files exist and that the configured parser handles their extension.               |
| The report shows a different project or configuration  | In a monorepo, run from the project directory or use `pnpm exec lintfuse --root packages/app` from the workspace. LintFuse resolves local dependencies and configuration from the selected root.         |
| Warnings are hidden but the command fails              | `--quiet` hides findings in the output; verify `--max-warnings` and the unfiltered warning count.                                                                                                        |

If the native lint commands work but LintFuse still fails, collect the versions (`pnpm exec lintfuse --version`, `pnpm exec eslint --version`, `pnpm exec stylelint --version`, `node --version`), a minimal reproduction and the exit code. For ordinary bugs, report them in [GitHub Issues](https://github.com/krema/lintfuse/issues); for vulnerabilities, use the [security policy](../SECURITY.md).
