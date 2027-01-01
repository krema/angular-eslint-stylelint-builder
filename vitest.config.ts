import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['packages/**/src/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/*.ts'],
      exclude: ['**/*.spec.ts'],
      reporter: ['text', 'json-summary', 'html'],
      thresholds: { lines: 80, statements: 78, functions: 90, branches: 70 },
    },
  },
});
