# LintFuse Angular adapter

The Angular CLI builder for [LintFuse](https://github.com/krema/lintfuse) uses the same framework-independent ESLint and Stylelint core as the standalone CLI.

## Get started

Use compatible local Angular CLI/DevKit, ESLint and Stylelint packages and configurations, then install the adapter:

```sh
pnpm add -D @krema/angular-eslint-stylelint-builder@^4
```

Keep the existing builder identifier in your project's `angular.json` lint target:

```json
{
  "lint": {
    "builder": "@krema/angular-eslint-stylelint-builder:lint",
    "options": {}
  }
}
```

Run `pnpm exec ng lint` from the workspace. Omit file pattern options to use automatic discovery, or keep existing `eslintFilePatterns` and `stylelintFilePatterns` for explicit scope. The builder works with Angular CLI and DevKit 21 or 22, ESLint 9 or 10, and Stylelint 17 or 18 subject to applicable Node.js engine and peer requirements. Check [tested version ranges](https://github.com/krema/lintfuse#requirements-and-compatibility).

Before adapter version 4.0.0 and LintFuse 1.0.0 are published, use the [local release-candidate instructions](https://github.com/krema/lintfuse/blob/main/docs/frameworks/angular.md#try-the-adapter-before-publication). Earlier adapter versions remain available on npm. See the [migration guide](https://github.com/krema/lintfuse/blob/main/MIGRATION.md) before upgrading an existing version 3.x or earlier configuration.

## Documentation

- [Angular quickstart and migration](https://github.com/krema/lintfuse/blob/main/docs/frameworks/angular.md)
- [Option migration and rollback](https://github.com/krema/lintfuse/blob/main/MIGRATION.md)
- [CLI and reports reference](https://github.com/krema/lintfuse/blob/main/docs/cli.md)
- [Public API and package contracts](https://github.com/krema/lintfuse/blob/main/docs/api.md)
- [Security policy](https://github.com/krema/lintfuse/blob/main/SECURITY.md)

[MIT license](https://github.com/krema/lintfuse/blob/main/LICENSE).
