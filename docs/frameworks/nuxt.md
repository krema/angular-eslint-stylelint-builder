# Nuxt quickstart

Run the Nuxt ESLint configuration and Stylelint together against your Nuxt project, including its Vue components' embedded styles.

## Use your native configurations

The Nuxt consumer check used Nuxt 4.7.1, Vue 3.5.24, ESLint 10.17.0, `@nuxt/eslint-config` 1.17.0, Stylelint 18.3.0 and `postcss-html` 2.0.1. Use compatible packages and a Node.js release satisfying their peer and engine requirements.

Retain the native Nuxt config. The generated-config route using [`@nuxt/eslint`](https://eslint.nuxt.com/packages/module) 1.17.0 was also checked with Nuxt 4.7.1. In `nuxt.config.mjs`, add the module to your existing Nuxt configuration if it is not already configured:

```js
export default defineNuxtConfig({
  modules: ['@nuxt/eslint'],
  devtools: { enabled: false },
  eslint: { config: { autoInit: false } },
});
```

Run `pnpm exec nuxt prepare` from your Nuxt project to generate `.nuxt/eslint.config.mjs`. Use its native Nuxt config in your `eslint.config.mjs`, for example:

```js
import withNuxt from './.nuxt/eslint.config.mjs';

export default withNuxt({ files: ['**/*.vue'], rules: { 'vue/no-dupe-keys': 'error' } });
```

If your setup cannot load the generated import, run the native Nuxt preparation again before running LintFuse.

A project using the standalone Nuxt ESLint config factory can use this native `eslint.config.mjs` to add its own rule override:

```js
import { createConfigForNuxt } from '@nuxt/eslint-config';

export default createConfigForNuxt().append({
  files: ['**/*.vue'],
  rules: { 'vue/no-dupe-keys': 'error' },
});
```

Use the native Stylelint override for Vue component `<style>` blocks, keeping the rest of your existing Stylelint configuration. Install a compatible `postcss-html` when required.

```js
export default {
  rules: { 'color-no-invalid-hex': true },
  overrides: [{ files: ['**/*.vue'], customSyntax: 'postcss-html' }],
};
```

Use your native ignores for generated `.nuxt/` files when appropriate.

## Install LintFuse and run

[Install the CLI](../getting-started.md#install-and-run) (or the local release candidate). From the Nuxt project directory, ensure the native ESLint configuration can load, then run:

```sh
pnpm exec lintfuse
```

The config-factory consumer check detected a duplicate Vue data key and an invalid hex color in the same Nuxt Vue component. Once both were corrected, the run returned exit code `0`.

See the [CLI reference](../cli.md) for fix, report or explicit pattern options.
