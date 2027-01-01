# Next.js quickstart

Use the existing Next.js ESLint configuration together with Stylelint to check React source files and CSS Modules with one command.

## Use your native configurations

The Next.js consumer check used Next.js 16.5.3, React 19.3.1, ESLint 9.39.5, `eslint-config-next` 16.5.3 and Stylelint 18.3.0. The official Next.js config includes plugins with their own ESLint peer restrictions. Select a combination that installs with satisfied peer dependencies; check the current [Next.js ESLint documentation](https://nextjs.org/docs/app/api-reference/config/eslint) for the applicable requirements.

Keep your native Next.js ESLint flat config. One existing-config pattern is the official Core Web Vitals preset plus a project override for the image rule in `eslint.config.mjs`.

```js
import nextVitals from 'eslint-config-next/core-web-vitals';

const config = [...nextVitals, { files: ['**/*.jsx'], rules: { '@next/next/no-img-element': 'error' } }];
export default config;
```

Your existing `stylelint.config.mjs` checks CSS Modules (`*.module.css`) and ordinary styles. For example, a project may check colors using this native configuration:

```js
const config = { rules: { 'color-no-invalid-hex': true } };
export default config;
```

Use the native ignore mechanisms to exclude generated paths such as `.next/` when relevant. If your project uses CSS-in-JS, see the [React quickstart](react.md) for native syntax overrides appropriate to your styling library.

## Install LintFuse and run

[Install the CLI](../getting-started.md#install-and-run) (or the local release candidate) and run from the project directory.

```sh
pnpm exec lintfuse
```

The consumer check detected the Next.js `no-img-element` lint rule in a JSX page and invalid hex colors in a CSS Module. Correcting these findings and rerunning yielded exit code `0`. No Next.js build or development server is necessary for this lint command.

See the [CLI reference](../cli.md) for fix, report or explicit pattern options.
