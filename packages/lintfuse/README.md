# LintFuse

Run your project-local ESLint and Stylelint together in one command, using the existing native linter configurations. LintFuse provides a framework-independent CLI, an ESM API with TypeScript declarations, reports and GitHub Actions annotations.

## Get started

With compatible ESLint and Stylelint installations and configuration in your project:

```sh
pnpm add -D @krema/lintfuse
pnpm exec lintfuse
```

With npm, use `npm install -D @krema/lintfuse` and `npx lintfuse`.

The CLI reports both linters' findings and returns an exit code suitable for CI. Use `--fix` for native autofixes, `--format json`, `--format junit` or `--format sarif` for machine-readable reports, and `--help` to see all options.

LintFuse requires Node.js 20.19 or later, ESLint 9 or 10, and Stylelint 17 or 18. Your linter plugins, syntax packages and other project dependencies may require newer versions. Check the [compatibility policy and evidence](https://github.com/krema/lintfuse#requirements-and-compatibility).

Before the first published version is available, follow the [local release-candidate instructions](https://github.com/krema/lintfuse/blob/main/docs/getting-started.md#try-a-release-candidate-locally). Installation from npm requires a published package.

## Documentation

- [Get started](https://github.com/krema/lintfuse/blob/main/docs/getting-started.md)
- [Framework quickstarts for Angular, React, Vue, Svelte, Next.js, Nuxt, Astro and Vite](https://github.com/krema/lintfuse#framework-quickstarts)
- [CLI reference and troubleshooting](https://github.com/krema/lintfuse/blob/main/docs/cli.md)
- [Public API and package contracts](https://github.com/krema/lintfuse/blob/main/docs/api.md)
- [Angular migration guide](https://github.com/krema/lintfuse/blob/main/MIGRATION.md)
- [Security policy](https://github.com/krema/lintfuse/blob/main/SECURITY.md)

[MIT license](https://github.com/krema/lintfuse/blob/main/LICENSE).
