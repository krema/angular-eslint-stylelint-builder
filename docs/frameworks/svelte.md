# Svelte quickstart

Lint a Svelte component's syntax or script using its native ESLint configuration and its embedded style blocks using Stylelint.

## Use your native configurations

The Svelte consumer check used Svelte 5.64.0, ESLint 10.17.0, `eslint-plugin-svelte` 3.26.0, Stylelint 18.3.0 and `postcss-html` 2.0.1. Use mutually compatible versions of these packages, Node.js and any existing parser or preprocessor.

Keep your existing Svelte ESLint flat configuration. As a minimal illustration, use the native recommended preset from `eslint-plugin-svelte` together with project rules in `eslint.config.mjs`.

```js
import svelte from 'eslint-plugin-svelte';

export default [
  ...svelte.configs.recommended,
  { files: ['**/*.svelte'], rules: { 'svelte/no-at-html-tags': 'error' } },
];
```

To include CSS in components, configure the installed `postcss-html` custom syntax for Svelte files using your native `stylelint.config.mjs`.

```js
export default {
  rules: { 'color-no-invalid-hex': true },
  overrides: [{ files: ['**/*.svelte'], customSyntax: 'postcss-html' }],
};
```

Keep any existing SvelteKit configuration, TypeScript support or syntax overrides required by your own project.

## Install LintFuse and run

[Install the CLI](../getting-started.md#install-and-run) (or the local release candidate) and run from the project directory.

```sh
pnpm exec lintfuse
```

The Svelte check detected use of `{@html}` under the configured `svelte/no-at-html-tags` rule and an invalid hex color in that component's style block. Fix reported findings and rerun. A clean project returns exit code `0`.

See the [CLI reference](../cli.md) for fix, report or explicit pattern options.
