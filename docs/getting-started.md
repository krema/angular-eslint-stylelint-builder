# Get started with LintFuse

Use the standalone CLI in an existing JavaScript or TypeScript project. By the end, one command reports the findings from your local ESLint and Stylelint configurations.

## Prerequisites

- Run commands from the consumer project directory, with its `package.json` and source files.
- Install ESLint 9 or 10 and Stylelint 17 or 18. Use versions compatible with your project's plugins, syntax packages and Node.js version. LintFuse requires Node.js 20.19 or later, but some combinations require a newer runtime.
- Configure both native linters. ESLint uses flat configuration, such as `eslint.config.mjs`. Stylelint resolves its own configuration, such as `stylelint.config.mjs`. A matching parser or custom syntax is necessary for non-standard source or style files.

Use the [framework quickstarts](../README.md#framework-quickstarts) if you need help with existing framework-specific configuration. To check a working project, run the two native linters with your usual arguments first.

## Install and run

The initial `@krema/lintfuse` 1.0.0 and Angular adapter 4.0.0 versions are not yet published. Until the release is available on npm, use the local release candidate procedure below.

After publication, add the CLI to the project as a development dependency.

```sh
pnpm add -D @krema/lintfuse
pnpm exec lintfuse --version
pnpm exec lintfuse
```

For npm projects, the corresponding commands are `npm install -D @krema/lintfuse`, `npx lintfuse --version` and `npx lintfuse`. Keep your existing linter dependencies and configuration. If desired, put `"lint": "lintfuse"` in the `scripts` section of your project's `package.json`, then use `pnpm lint` or `npm run lint`.

## Try a release candidate locally

Download the tested `lintfuse-packages` artifact from a successful [integration workflow run](https://github.com/krema/lintfuse/actions/workflows/integration-test.yml). Unpack the artifact archive while leaving the package files (`.tgz`) intact. From the consumer project, replace `/absolute/path/to/` with the directory containing the package file.

```sh
pnpm add -D /absolute/path/to/krema-lintfuse-1.0.0.tgz
pnpm exec lintfuse --version
pnpm exec lintfuse
```

With npm, use `npm install -D /absolute/path/to/krema-lintfuse-1.0.0.tgz` and `npx lintfuse`.

To create your own local package from a checkout, use the [build and pack commands for contributors](../CONTRIBUTING.md#build-and-pack-local-artifacts). These commands generate files for local testing. For the dependent Angular adapter, use the [Angular instructions](frameworks/angular.md#try-the-adapter-before-publication).

## Understand the result

The report shows how many files each linter checked, whether it passed and any findings grouped by file. A successful clean run has exit code `0`. A run with errors or too many warnings has exit code `1`. Configuration failures, missing dependencies and runs where neither linter processes any files return exit code `2` from the standalone CLI. `ng lint` uses Angular's success/failure result.

If the run fails, follow the file, line, column, rule ID and message of each finding. Correct the source or try native automatic fixes with `pnpm exec lintfuse --fix`, then check the resulting changes. Use [CLI troubleshooting](cli.md#troubleshooting) if the report indicates a configuration or discovery problem.

For CI, [choose a machine-readable report and annotations](cli.md#reports-and-github-actions).
