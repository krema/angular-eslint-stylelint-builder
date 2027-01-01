# React quickstart

Run ESLint on JSX and TSX alongside Stylelint on stylesheets or CSS-in-JS in an existing React project.

## Use your native configurations

Choose compatible installed versions of ESLint, Stylelint, the React ESLint plugins and any TypeScript parser or Stylelint syntax package. The React consumer check used React 19.3.1, ESLint 9.39.5, `eslint-plugin-react` 7.37.5, `eslint-plugin-react-hooks` 7.1.1, `@typescript-eslint/parser` 8.79.0, Stylelint 18.3.0 and `postcss-styled-syntax` 0.7.4. The tested React plugin declares ESLint peer support through major 9. Verify updated peer ranges before using major 10. The full range of the core is documented under [compatibility](../../README.md#requirements-and-compatibility).

An existing ESLint configuration that selects JSX or TSX and has the relevant parser and React rules needs no changes. For a minimal TSX native configuration, include settings like these in `eslint.config.mjs` as appropriate for your project.

```js
import react from 'eslint-plugin-react';
import hooks from 'eslint-plugin-react-hooks';
import parser from '@typescript-eslint/parser';

export default [
  {
    files: ['src/**/*.{jsx,tsx}'],
    languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { react, 'react-hooks': hooks },
    rules: { 'react/jsx-key': 'error', 'react-hooks/rules-of-hooks': 'error' },
  },
];
```

Stylelint discovers normal stylesheet files using its existing configuration. If your components use styled-components syntax and you want to lint their embedded styles, install a compatible `postcss-styled-syntax` and scope it to the relevant files in `stylelint.config.mjs`. Retain your existing rules and other overrides.

```js
export default {
  rules: { 'color-no-invalid-hex': true },
  overrides: [{ files: ['**/*.tsx'], customSyntax: 'postcss-styled-syntax' }],
};
```

## Install LintFuse and run

[Install the CLI](../getting-started.md#install-and-run) (or the local release candidate) and run from your project directory.

```sh
pnpm exec lintfuse
```

The report contains separate ESLint and Stylelint results. In the React check, a missing `key` on an element in an array and an invalid hex color in a styled TSX component were both identified. Correct the reported source and rerun. A clean project returns exit code `0`.

See the [CLI reference](../cli.md) for fix, report or explicit pattern options.
