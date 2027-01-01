export default {
  rules: { 'color-no-invalid-hex': true },
  overrides: [{ files: ['**/*.vue'], customSyntax: 'postcss-html' }],
};
