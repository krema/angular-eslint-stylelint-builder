# Vite and other JavaScript projects

Run combined linting from an existing Vite application's project directory. Standalone JavaScript or TypeScript projects can follow the same procedure with their own local ESLint and Stylelint configurations.

## Use your native configurations

Install ESLint 9 or 10 and Stylelint 17 or 18 alongside the necessary native parser, syntax and plugin packages. The Vite compatibility tests cover both major 7 and 8, including configured Vue embedded styles. Verify Node.js engine and peer requirements for the specific versions installed in your project.

If you need a small illustration for ordinary JavaScript source and CSS, these are native configuration examples.

`eslint.config.mjs`:

```js
export default [{ files: ['src/**/*.js'], rules: { 'no-debugger': 'error' } }];
```

`stylelint.config.mjs`:

```js
export default { rules: { 'color-no-invalid-hex': true } };
```

Choose the framework-specific ESLint and Stylelint settings you already use. The [React](react.md), [Vue](vue.md), [Svelte](svelte.md) and [Astro](astro.md) guides show embedded-style examples. The lint command runs independently of the Vite development server or build.

## Install LintFuse and run

[Install the CLI](../getting-started.md#install-and-run) (or the local release candidate), then run from the project directory.

```sh
pnpm exec lintfuse
```

A failure identifies the linter rule, file and location. The compatibility tests verify JavaScript and CSS findings and embedded Vue styles when the Stylelint native overrides select them. Correct the findings and rerun to produce a clean run with exit code `0`.

See the [CLI reference](../cli.md) for fix, report or explicit pattern options.
