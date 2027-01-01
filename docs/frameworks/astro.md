# Astro quickstart

Use Astro's ESLint plugin for `.astro` component source and Stylelint for its embedded CSS and stand-alone stylesheets.

## Use your native configurations

The Astro consumer check used Astro 7.5.8, ESLint 10.17.0, `eslint-plugin-astro` 3.2.3, `typescript-eslint` 8.79.0, Stylelint 18.3.0 and `postcss-html` 2.0.1. The tested Astro ESLint plugin requires ESLint 10 and a compatible Node.js release. Check its [requirements](https://ota-meshi.github.io/eslint-plugin-astro/user-guide/) when selecting versions.

Retain your native Astro ESLint flat config. For instance, the plugin's recommended config and a project rule for unused CSS selectors can be used in `eslint.config.mjs`.

```js
import astro from 'eslint-plugin-astro';

export default [
  ...astro.configs.recommended,
  { files: ['**/*.astro'], rules: { 'astro/no-unused-css-selector': 'error' } },
];
```

Where Astro components contain CSS, use the installed `postcss-html` syntax package with the corresponding native Stylelint file override in `stylelint.config.mjs`.

```js
export default {
  rules: { 'color-no-invalid-hex': true },
  overrides: [{ files: ['**/*.astro'], customSyntax: 'postcss-html' }],
};
```

## Install LintFuse and run

[Install the CLI](../getting-started.md#install-and-run) (or the local release candidate) and run from your project directory.

```sh
pnpm exec lintfuse
```

The Astro check detected an unused style selector and an invalid hex color in the same `.astro` component. Correct the findings and rerun. A clean project returns exit code `0`.

See the [CLI reference](../cli.md) for fix, report or explicit pattern options.
