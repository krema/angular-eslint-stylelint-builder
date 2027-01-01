# LintFuse Angular adapter

The Angular CLI builder for [LintFuse](https://github.com/krema/lintfuse), using the same framework-independent ESLint and Stylelint core as the standalone CLI.

Install compatible locally configured ESLint and Stylelint versions and `@krema/angular-eslint-stylelint-builder`. The existing builder identifier works as before:

```json
{
  "lint": {
    "builder": "@krema/angular-eslint-stylelint-builder:lint",
    "options": {}
  }
}
```

Run `ng lint`. Omit patterns for automatic discovery, or keep existing `eslintFilePatterns` and `stylelintFilePatterns` for explicit scope. See the [full documentation](https://github.com/krema/lintfuse#readme) and [migration guide](https://github.com/krema/lintfuse/blob/main/MIGRATION.md) for supported versions, legacy options, CI reports and upgrade instructions.
