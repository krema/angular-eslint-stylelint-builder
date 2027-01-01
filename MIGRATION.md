# Migrating to LintFuse

The existing Angular package `@krema/angular-eslint-stylelint-builder` continues to provide the `:lint` builder. LintFuse 1.x is the new standalone core and CLI. Angular adapter 4.x delegates to it. The initial core and 4.x adapter releases are pending. Use the [local candidate instructions](docs/frameworks/angular.md#try-the-adapter-before-publication) for testing before publication. Earlier published versions remain available under their original version numbers.

## Existing Angular applications

Verify the installed Angular, ESLint, Stylelint and Node.js versions against the [compatibility policy and matrix](README.md#requirements-and-compatibility). The new adapter targets Angular 21–22, ESLint 9–10 and Stylelint 17–18. Projects using older upstream versions can remain pinned to their compatible published adapter major while preparing an upgrade.

For compatible projects, update the adapter and the locally installed linters as needed. Keep this builder identifier:

```json
{
  "builder": "@krema/angular-eslint-stylelint-builder:lint",
  "options": {
    "eslintFilePatterns": ["src/**/*.ts", "src/**/*.html"],
    "stylelintFilePatterns": ["src/**/*.scss"]
  }
}
```

Existing explicit patterns and workspace-relative config paths continue to work. Removing both pattern settings enables automatic discovery. Explicit empty arrays mean skip that linter. Do not remove patterns if your existing target intentionally limits the lint scope.

## Option migration

| Previous option                                                            | LintFuse adapter 4.x                                                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eslintFilePatterns`, `stylelintFilePatterns`                              | Retained; optional, explicit empty array skips.                                                                                                                                                                                                                                    |
| `eslintConfig`, `stylelintConfig`                                          | Retained; use current native configurations.                                                                                                                                                                                                                                       |
| `eslintIgnorePatterns`, `stylelintIgnorePatterns`                          | Retained, in addition to native ignores.                                                                                                                                                                                                                                           |
| `fix`                                                                      | Retained; sequential fixes and final-state check.                                                                                                                                                                                                                                  |
| `eslintCache`, `stylelintCache`, cache locations and `eslintCacheStrategy` | Retained.                                                                                                                                                                                                                                                                          |
| `quiet`, `maxWarnings`                                                     | Retained; warning threshold uses all warnings, regardless of quiet filtering.                                                                                                                                                                                                      |
| `silent`                                                                   | Retained; suppresses auxiliary human output.                                                                                                                                                                                                                                       |
| `force`                                                                    | Retained for lint findings; operational failures still fail.                                                                                                                                                                                                                       |
| `format`, `outputFile`                                                     | Retained; JSON uses the combined ESLint-style array. Existing ESLint formatters require availability in the installed version or an external formatter package. Pretty/text is now the default depending on terminal context. Use `format: "stylish"` to keep ESLint-style output. |
| `noEslintrc`                                                               | Deprecated, accepted as a no-op for compatibility. Remove the setting and migrate to ESLint flat configuration.                                                                                                                                                                    |

Existing output-file writes now fail the task if they cannot be completed. A run with neither linter processing any file is an operational failure. CI scripts should rely on exit codes and structured reports instead of matching human-readable summaries.

## Switching to the standalone command

For Angular or Vite projects wanting the shared CLI, [install `@krema/lintfuse`](docs/getting-started.md#install-and-run) alongside the locally configured ESLint and Stylelint packages, then use:

```sh
pnpm exec lintfuse
```

The Angular package is only required for `ng lint`. No new LintFuse configuration file is needed. Optional command flags let you retain your previous file selection, e.g. `--eslint-files 'src/**/*.ts' --stylelint-files 'src/**/*.scss'`.

## Rollback

If an update cannot be used with your existing upstream versions or configuration, restore your previous known-good adapter version and lockfile, plus the corresponding `angular.json` options. Keep the older package version pinned until you can upgrade; do not rely on an npm version being unpublished.
