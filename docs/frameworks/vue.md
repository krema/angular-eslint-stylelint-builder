# Vue quickstart

Lint Vue single-file component templates and scripts with ESLint, and their `<style>` blocks and ordinary stylesheets with Stylelint.

## Use your native configurations

The Vue consumer check used Vue 3.5.24, ESLint 10.17.0, `eslint-plugin-vue` 10.14.0, `vue-eslint-parser` 10.5.1, Stylelint 18.3.0 and `postcss-html` 2.0.1. Use compatible versions of these packages and Node.js in your existing project. Vue projects may have additional TypeScript tooling required by their own config.

Keep your existing Vue ESLint configuration. If starting with an ESLint flat configuration, a native `eslint.config.mjs` can use the Vue preset and any project-specific rules.

```js
import vue from 'eslint-plugin-vue';

export default [...vue.configs['flat/recommended'], { files: ['**/*.vue'], rules: { 'vue/no-dupe-keys': 'error' } }];
```

For embedded styles, add a matching, installed custom syntax to the existing `stylelint.config.mjs`. For example:

```js
export default {
  rules: { 'color-no-invalid-hex': true },
  overrides: [{ files: ['**/*.vue'], customSyntax: 'postcss-html' }],
};
```

For a component using a different style language, install and configure the compatible syntax package in Stylelint as required by that language. Keep `.vue` files selected by ESLint independently.

## Install LintFuse and run

[Install the CLI](../getting-started.md#install-and-run) (or the local release candidate) and run from your project directory.

```sh
pnpm exec lintfuse
```

A duplicate Vue data key and an invalid hex color in the same `.vue` file were both detected in the consumer check. The report lists each linter's rule and location. Fix the source and rerun. A clean project returns exit code `0`.

For Nuxt projects with generated or project-aware ESLint configuration, follow the [Nuxt quickstart](nuxt.md). See the [CLI reference](../cli.md) for fix, report or explicit pattern options.
