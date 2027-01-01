import { Architect, type BuilderContext } from '@angular-devkit/architect';
import { builder } from './index.js';
import { TestingArchitectHost } from '@angular-devkit/architect/testing/index.js';
import { logging, schema } from '@angular-devkit/core';
import type { JsonValue } from '@angular-devkit/core';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';

const builderId = '@krema/angular-eslint-stylelint-builder:lint';
const packagePath = path.resolve('packages/angular-adapter');

describe('Angular adapter', () => {
  let architect: Architect;
  let logger: logging.Logger;
  let log: string[];

  beforeEach(async () => {
    for (const file of ['autofixable.ts', 'file.ts', 'file.css']) {
      await fs.copyFile(`test/src/${file}.bak`, `test/src/${file}`);
    }
    const registry = new schema.CoreSchemaRegistry();
    registry.addPostTransform(schema.transforms.addUndefinedDefaults);
    const host = new TestingArchitectHost(path.resolve('test'), path.resolve('test'));
    await host.addBuilderFromPackage(packagePath);
    architect = new Architect(host, registry);
    logger = new logging.Logger('test');
    log = [];
    logger.subscribe(entry => log.push(entry.message));
  });

  afterEach(async () => {
    await Promise.all(
      ['src/autofixable.ts', 'src/file.ts', 'src/file.css', 'lint-report.json'].map(file =>
        fs.rm(`test/${file}`, { force: true })
      )
    );
  });

  async function lint(options: Record<string, JsonValue> = {}) {
    const run = await architect.scheduleBuilder(
      builderId,
      {
        eslintFilePatterns: ['src/**/*.ts'],
        stylelintFilePatterns: ['src/**/*.css'],
        eslintConfig: 'eslint.config.js',
        stylelintConfig: 'stylelint.config.js',
        ...options,
      },
      { logger }
    );
    try {
      return await run.result;
    } finally {
      await run.stop();
      logger.complete();
    }
  }

  it('publishes the Angular manifest and entry points', async () => {
    const manifest = JSON.parse(await fs.readFile(path.join(packagePath, 'package.json'), 'utf8'));
    const builders = JSON.parse(await fs.readFile(path.join(packagePath, manifest.builders), 'utf8'));
    for (const entry of [
      manifest.main,
      manifest.types,
      builders.builders.lint.schema,
      builders.builders.lint.implementation,
    ]) {
      await expect(fs.access(path.join(packagePath, entry))).resolves.toBeUndefined();
    }
  });

  it('reports both linters and rejects findings', async () => {
    const result = await lint({ format: 'json', outputFile: 'lint-report.json' });
    expect(result.success).toBe(false);
    const report = await fs.readFile('test/lint-report.json', 'utf8');
    expect(report).toContain('eslint\\tno-debugger');
    expect(report).toContain('stylelint\\tcolor-no-invalid-hex');
    expect(Array.isArray(JSON.parse(report))).toBe(true);
  });

  it('preserves explicit ignore patterns and deliberate skip', async () => {
    const result = await lint({ eslintFilePatterns: [], stylelintIgnorePatterns: ['**/file.css'] });
    expect(result.success).toBe(false); // No files linted must not be a false pass.
    expect(log.join('\n')).not.toContain('no-debugger');
    expect(log.join('\n')).not.toContain('color-no-invalid-hex');
  });

  it('applies fixes and writes parseable JSON', async () => {
    await lint({ fix: true, format: 'json', outputFile: 'lint-report.json' });
    const source = await fs.readFile('test/src/autofixable.ts', 'utf8');
    expect(source).not.toContain('else');
    const report = await fs.readFile('test/lint-report.json', 'utf8');
    expect(() => JSON.parse(report)).not.toThrow();
  });

  it('executes the source adapter and reports output-file failures', async () => {
    const context = { workspaceRoot: path.resolve('test'), logger } as unknown as BuilderContext;
    const options = { eslintFilePatterns: ['src/**/*.ts'], stylelintFilePatterns: ['src/**/*.css'] };
    const result = await builder({ ...options, format: 'text', noEslintrc: true }, context);
    expect(result.success).toBe(false);
    expect(log.join('\n')).toContain('noEslintrc is deprecated');
    expect(log.join('\n')).toContain('no-debugger');
    const broken = await builder({ ...options, format: 'json', outputFile: 'src' }, context);
    expect(broken.success).toBe(false);
    expect(log.join('\n')).toMatch(/EISDIR|illegal operation|directory/i);
  });

  it('accepts and deprecates the legacy noEslintrc option', async () => {
    await lint({ noEslintrc: true });
    expect(log.join('\n')).toContain('noEslintrc is deprecated');
  });
});
