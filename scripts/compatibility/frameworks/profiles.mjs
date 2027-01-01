// A single peer-compatible, representative install per framework. These are
// consumer projects, not dependencies of the LintFuse package itself.
const stylelint = '18.3.0';
const postcss = '8.5.35';
const typescript = '5.9.3';
const modernEslint = '10.17.0';
const reactEslint = '9.39.5';
const htmlSyntax = { 'postcss-html': '2.0.1', postcss };
const css = (selector, color) => `${selector} { color: ${color}; }\n`;

function stylelintConfig(extension, customSyntax) {
  const overrides = extension ? `, overrides: [{ files: ['**/*.${extension}'], customSyntax: '${customSyntax}' }]` : '';
  return `const config = { rules: { 'color-no-invalid-hex': true }${overrides} };\nexport default config;\n`;
}

const vueSource = findings =>
  `<template><button>{{ value }}</button></template>\n<script>export default {data(){return {value:1${findings ? ',value:2' : ''}}}}</script>\n<style>button {color:${findings ? '#zzzzzz' : '#123456'}}</style>\n`;
const vueRule = 'vue/no-dupe-keys';

export const profiles = {
  react: {
    label: 'React',
    dependencies: {
      eslint: reactEslint,
      stylelint,
      'eslint-plugin-react': '7.37.5',
      'eslint-plugin-react-hooks': '7.1.1',
      react: '19.3.1',
      'react-dom': '19.3.1',
      '@typescript-eslint/parser': '8.79.0',
      typescript,
      'postcss-styled-syntax': '0.7.4',
      postcss,
      'styled-components': '6.1.19',
    },
    eslint: `import react from 'eslint-plugin-react';
import hooks from 'eslint-plugin-react-hooks';
import parser from '@typescript-eslint/parser';
export default [{
  files: ['src/**/*.{jsx,tsx}'],
  languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
  plugins: { react, 'react-hooks': hooks },
  rules: { 'react/jsx-key': 'error', 'react-hooks/rules-of-hooks': 'error' },
}];
`,
    stylelint: stylelintConfig('tsx', 'postcss-styled-syntax'),
    sourcePath: 'src/App.tsx',
    stylePath: 'src/App.tsx',
    eslintRule: 'react/jsx-key',
    source: findings =>
      `import styled from 'styled-components';\nconst Button = styled.button\`color: ${findings ? '#zzzzzz' : '#123456'};\`;\nexport const App = () => [<Button${findings ? '' : ' key="test"'}>Test</Button>];\n`,
  },
  vue: {
    label: 'Vue',
    dependencies: {
      eslint: modernEslint,
      stylelint,
      'eslint-plugin-vue': '10.14.0',
      'vue-eslint-parser': '10.5.1',
      vue: '3.5.24',
      ...htmlSyntax,
    },
    eslint: `import vue from 'eslint-plugin-vue';
export default [...vue.configs['flat/recommended'], {
  files: ['**/*.vue'], rules: { 'vue/no-dupe-keys': 'error' },
}];
`,
    stylelint: stylelintConfig('vue', 'postcss-html'),
    sourcePath: 'src/ExamplePanel.vue',
    stylePath: 'src/ExamplePanel.vue',
    eslintRule: vueRule,
    source: vueSource,
  },
  svelte: {
    label: 'Svelte',
    dependencies: {
      eslint: modernEslint,
      stylelint,
      'eslint-plugin-svelte': '3.26.0',
      svelte: '5.64.0',
      ...htmlSyntax,
    },
    eslint: `import svelte from 'eslint-plugin-svelte';
export default [...svelte.configs.recommended, {
  files: ['**/*.svelte'], rules: { 'svelte/no-at-html-tags': 'error' },
}];
`,
    stylelint: stylelintConfig('svelte', 'postcss-html'),
    sourcePath: 'src/Panel.svelte',
    stylePath: 'src/Panel.svelte',
    eslintRule: 'svelte/no-at-html-tags',
    source: findings =>
      `<div>${findings ? '{@html "<strong>Example</strong>"}' : '<strong>Example</strong>'}</div>\n<style>div {color:${findings ? '#zzzzzz' : '#123456'}}</style>\n`,
  },
  next: {
    label: 'Next.js',
    dependencies: {
      eslint: reactEslint,
      stylelint,
      'eslint-config-next': '16.5.3',
      typescript,
      next: '16.5.3',
      react: '19.3.1',
      'react-dom': '19.3.1',
    },
    eslint: `import nextVitals from 'eslint-config-next/core-web-vitals';
const config = [...nextVitals, {
  files: ['**/*.jsx'], rules: { '@next/next/no-img-element': 'error' },
}];
export default config;
`,
    stylelint: stylelintConfig(),
    sourcePath: 'app/page.jsx',
    stylePath: 'app/page.module.css',
    eslintRule: '@next/next/no-img-element',
    source: findings =>
      findings
        ? 'export default function Page(){return <img src="/pic.png" alt="Example"/>;}\n'
        : 'import Image from "next/image";\nexport default function Page(){return <Image src="/pic.png" alt="Example" width={100} height={100}/>;}\n',
    style: findings => css('.image', findings ? '#zzzzzz' : '#123456'),
  },
  nuxt: {
    label: 'Nuxt',
    dependencies: {
      eslint: modernEslint,
      stylelint,
      '@nuxt/eslint-config': '1.17.0',
      '@nuxt/eslint': '1.17.0',
      typescript,
      nuxt: '4.7.1',
      vue: '3.5.24',
      ...htmlSyntax,
    },
    eslint: `import { createConfigForNuxt } from '@nuxt/eslint-config';
export default createConfigForNuxt().append({
  files: ['**/*.vue'], rules: { 'vue/no-dupe-keys': 'error' },
});
`,
    stylelint: stylelintConfig('vue', 'postcss-html'),
    sourcePath: 'app/app.vue',
    stylePath: 'app/app.vue',
    eslintRule: vueRule,
    source: vueSource,
  },
  astro: {
    label: 'Astro',
    dependencies: {
      eslint: modernEslint,
      stylelint,
      'eslint-plugin-astro': '3.2.3',
      'typescript-eslint': '8.79.0',
      typescript,
      astro: '7.5.8',
      ...htmlSyntax,
    },
    eslint: `import astro from 'eslint-plugin-astro';
export default [...astro.configs.recommended, {
  files: ['**/*.astro'], rules: { 'astro/no-unused-css-selector': 'error' },
}];
`,
    stylelint: stylelintConfig('astro', 'postcss-html'),
    sourcePath: 'src/Panel.astro',
    stylePath: 'src/Panel.astro',
    eslintRule: 'astro/no-unused-css-selector',
    source: findings =>
      `<div class="used">Example</div>\n<style>.${findings ? 'unused' : 'used'} {color:${findings ? '#zzzzzz' : '#123456'}}</style>\n`,
  },
};
