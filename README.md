# LintFuse

[![Integration tests](https://github.com/krema/lintfuse/actions/workflows/integration-test.yml/badge.svg)](https://github.com/krema/lintfuse/actions/workflows/integration-test.yml)

Run ESLint and Stylelint together with one command. LintFuse uses the linters, plugins, rules, syntax configurations and ignores already installed in your project. It provides a framework-independent command-line interface, a shared TypeScript core and an Angular CLI adapter for `ng lint`.

> **First release pending.** `@krema/lintfuse` 1.0.0 and Angular adapter 4.0.0 are release candidates. Use the [local package instructions](docs/getting-started.md#try-a-release-candidate-locally) to try them before they are available on npm. Earlier published Angular adapter versions remain available.

## Get started

If ESLint and Stylelint already work in your project, install LintFuse from the project directory once its first release is on npm.

```sh
pnpm add -D @krema/lintfuse
pnpm exec lintfuse
```

With npm, use `npm install -D @krema/lintfuse` and `npx lintfuse`. A run prints both linter results and returns an exit code suitable for CI. You can also enable native automatic fixes, produce JSON, JUnit XML or SARIF reports and use GitHub Actions annotations and job summaries.

```text
🔎 LintFuse

❌ ESLint     issues      4 files    0.07s
❌ Stylelint  issues      2 files    0.09s

  src/main.js
    1:1     error   ESLint  no-debugger  Unexpected 'debugger' statement.

  src/App.vue
    2:26    error   Stylelint  color-no-invalid-hex  Invalid hex color "#zzzzzz" (color-no-invalid-hex)

  src/style.css
    1:19    error   Stylelint  color-no-invalid-hex  Invalid hex color "#zzzzzz" (color-no-invalid-hex)

────────────────────────────────────────
6 files · 3 errors · 0 warnings
Linting failed in 0.16s
```

This is an example of a captured Vite consumer test. File counts and timings depend on your project. See the [integration workflow](https://github.com/krema/lintfuse/actions/workflows/integration-test.yml) for actual test outputs and job summaries.

## Framework quickstarts

Choose the guide for your existing project. Each uses native ESLint and Stylelint configurations, with optional syntax overrides in Stylelint for embedded styles.

| Project                           | Quickstart                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------ |
| Angular                           | [Use `ng lint` or the standalone CLI](docs/frameworks/angular.md)              |
| React                             | [Lint JSX, TSX, CSS and CSS-in-JS](docs/frameworks/react.md)                   |
| Vue                               | [Lint scripts, templates and styles in Vue components](docs/frameworks/vue.md) |
| Svelte                            | [Lint Svelte components and embedded styles](docs/frameworks/svelte.md)        |
| Next.js                           | [Use Next.js ESLint configuration and CSS Modules](docs/frameworks/nextjs.md)  |
| Nuxt                              | [Use Nuxt ESLint configuration and Vue components](docs/frameworks/nuxt.md)    |
| Astro                             | [Lint Astro components and their styles](docs/frameworks/astro.md)             |
| Vite or other JavaScript projects | [Run both linters from the project root](docs/frameworks/vite.md)              |

Angular projects using the existing builder identifier can keep it. See the [Angular migration guide](MIGRATION.md) for version 3.x compatibility and option changes.

## Requirements and compatibility

LintFuse loads both linters from the consumer project. Their own Node.js, plugin and parser peer requirements also apply.

| Technology           | Target major ranges                                            |
| -------------------- | -------------------------------------------------------------- |
| ESLint               | 9, 10                                                          |
| Stylelint            | 17, 18                                                         |
| Angular CLI / DevKit | 21, 22                                                         |
| Vite                 | 7, 8                                                           |
| Node.js              | 20.19+; actual intersection of the chosen dependencies applies |

The compatibility workflow discovers the current and previous stable upstream majors and tests the latest stable minor and patch in each. Angular framework, CLI and DevKit versions are paired within a major. Tests cover compatible boundary Node.js majors, using their latest compatible stable releases, with npm and pnpm. Framework-specific smoke tests use representative, peer-compatible versions of React, Vue, Svelte, Next.js, Nuxt and Astro. Framework plugins determine the combinations available to your project, so the core's peer range alone does not establish support for every plugin version.

The [compatibility workflow](https://github.com/krema/lintfuse/actions/workflows/integration-test.yml) publishes verification evidence after successful checks of the packed packages. Its reports show exact tested versions and any incompatible combinations. The [framework quickstarts](#framework-quickstarts) describe their example setups.

## Reference and contribution

- [Install LintFuse and run a first check](docs/getting-started.md)
- [CLI options, exit codes, reports and troubleshooting](docs/cli.md)
- [Public API and package contracts](docs/api.md)
- [Migrate an existing Angular builder](MIGRATION.md)
- [Contribute, run tests and prepare releases](CONTRIBUTING.md)
- [Report a security vulnerability](SECURITY.md)

[MIT license](LICENSE).
