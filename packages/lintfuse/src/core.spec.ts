import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { runLint, exitCode } from './core.js';
import { loadStylelint } from './local-linters.js';
import { discoverStylelintFiles } from './discovery.js';

let root: string;
const eslintConfig = "export default [{files:['**/*.js'],rules:{'no-debugger':'error','semi':['error','always']}}];";
const stylelintConfig =
  "export default {rules:{'color-no-invalid-hex':true},overrides:[{files:['**/*.vue','**/*.html'],customSyntax:'postcss-html'}]};";

beforeEach(async () => {
  root = await mkdtemp(resolve(process.cwd(), 'test/.lintfuse-'));
  await writeFile(resolve(root, 'eslint.config.mjs'), eslintConfig);
  await writeFile(resolve(root, 'stylelint.config.mjs'), stylelintConfig);
});
afterEach(async () => {
  if (root) await rm(root, { recursive: true, force: true });
});

describe('LintFuse core', () => {
  it('uses existing configs and selects configured embedded files', async () => {
    await writeFile(resolve(root, 'app.js'), 'debugger;\n');
    await writeFile(resolve(root, 'app.vue'), '<template><div/></template><style>.x { color: #zzzzzz; }</style>');
    await writeFile(resolve(root, 'irrelevant.md'), 'not CSS');
    await writeFile(resolve(root, 'ordinary.css'), '.x { color: red; }');
    const result = await runLint({ root });
    expect(result.operationalError).toBe(false);
    expect(result.eslint.files.some(file => file.filePath.endsWith('app.js'))).toBe(true);
    expect(result.stylelint.files.map(file => file.filePath)).toEqual(
      expect.arrayContaining([resolve(root, 'app.vue'), resolve(root, 'ordinary.css')])
    );
    expect(result.stylelint.files.some(file => file.filePath.endsWith('.md'))).toBe(false);
    expect(result.errors).toBe(2);
    expect(exitCode(result)).toBe(1);
  });

  it('honors inherited and nested configurations and automatic ignores for embedded style types', async () => {
    await writeFile(
      resolve(root, 'shared.mjs'),
      "export default {rules:{'color-no-invalid-hex':true},overrides:[{files:['**/*.vue','**/*.svelte','**/*.html'],customSyntax:'postcss-html'}]};"
    );
    await writeFile(resolve(root, 'stylelint.config.mjs'), "export default {extends:['./shared.mjs']};");
    await writeFile(resolve(root, 'view.svelte'), '<style>.x { color: #zzzzzz; }</style>');
    await writeFile(resolve(root, 'app.component.html'), '<style>.x { color: #zzzzzz; }</style>');
    await mkdir(resolve(root, 'nested'));
    await writeFile(
      resolve(root, 'nested/stylelint.config.mjs'),
      "export default {extends:['../shared.mjs'],overrides:[{files:['**/*.html'],customSyntax:'postcss-html'}]};"
    );
    await writeFile(resolve(root, 'nested/view.html'), '<style>.x { color: #zzzzzz; }</style>');
    await mkdir(resolve(root, 'ignored'));
    await writeFile(resolve(root, 'ignored/stylelint.config.mjs'), 'export default [;');
    await writeFile(resolve(root, 'ignored/view.html'), '<style>.x { color: #zzzzzz; }</style>');
    await writeFile(resolve(root, 'ignored.vue'), '<style>.x { color: #zzzzzz; }</style>');
    await writeFile(resolve(root, '.stylelintignore'), 'ignored.vue\nignored/\n');
    const result = await runLint({ root, eslintFilePatterns: [] });
    expect(result.operationalError).toBe(false);
    expect(result.stylelint.files.map(file => file.filePath)).toEqual(
      expect.arrayContaining([resolve(root, 'view.svelte'), resolve(root, 'app.component.html')])
    );
    expect(result.stylelint.files.some(file => file.filePath === resolve(root, 'ignored.vue'))).toBe(false);
    expect(result.stylelint.files.some(file => file.filePath === resolve(root, 'nested/view.html'))).toBe(true);
    expect(result.errors).toBe(3);
  });

  it('applies explicit ignore patterns after the native ignore file in automatic discovery', async () => {
    await mkdir(resolve(root, 'ignored'));
    await writeFile(resolve(root, 'ignored/stylelint.config.mjs'), 'export default [;');
    await writeFile(resolve(root, 'ignored/view.html'), '<style>.x { color: #zzzzzz; }</style>');
    await writeFile(resolve(root, 'restored.vue'), '<style>.x { color: #zzzzzz; }</style>');
    await writeFile(resolve(root, 'good.css'), '.x { color: red; }');
    await writeFile(resolve(root, '.stylelintignore'), 'restored.vue\n');
    const patterns = ['ignored/', '!restored.vue'];
    const linter = await loadStylelint(root);
    const selected = await discoverStylelintFiles(linter, root, undefined, patterns);
    expect(selected.files).toContain(resolve(root, 'restored.vue'));
    expect(selected.files.some(file => file.includes('/ignored/'))).toBe(false);
    // Stylelint remains authoritative about the final ignore outcome, including versions with additional ignore checks.
    const native = await linter.lint({
      cwd: root,
      files: selected.files,
      ignorePattern: patterns,
      allowEmptyInput: true,
    });
    const result = await runLint({ root, eslintFilePatterns: [], stylelintIgnorePatterns: patterns });
    expect(result.operationalError, JSON.stringify(result)).toBe(false);
    expect(result.stylelint.files.map(file => file.filePath)).toEqual(
      native.results.filter(file => !file.ignored).map(file => file.source)
    );
  });

  it('combines sequential ESLint and Stylelint fixes in one tagged-template source', async () => {
    await writeFile(
      resolve(root, 'stylelint.config.mjs'),
      "export default {rules:{'color-hex-length':'short'},overrides:[{files:['**/*.js'],customSyntax:'postcss-lit'}]};"
    );
    const filename = resolve(root, 'component.js');
    await writeFile(filename, 'const styles = css`.x { color: #ffffff; }`\n');
    const result = await runLint({
      root,
      eslintFilePatterns: ['component.js'],
      stylelintFilePatterns: ['component.js'],
      fix: true,
    });
    expect(result.success).toBe(true);
    const content = await readFile(filename, 'utf8');
    expect(content).toContain('#fff');
    expect(content.trimEnd()).toMatch(/`;$/);
  });

  it('supports explicit globs, intentional skip and native ignores', async () => {
    await writeFile(resolve(root, 'good.css'), '.x { color: red; }');
    await writeFile(resolve(root, 'bad.css'), '.x { color: #zzzzzz; }');
    await writeFile(resolve(root, '.stylelintignore'), 'bad.css\n');
    const result = await runLint({ root, eslintFilePatterns: [], stylelintFilePatterns: ['*.css'] });
    expect(result.eslint.status).toBe('skipped');
    expect(result.stylelint.status).toBe('passed');
    expect(result.stylelint.fileCount).toBe(1);
    expect(exitCode(result)).toBe(0);
  });

  it('reports ambiguous global custom syntax and allows explicit fallback', async () => {
    await writeFile(
      resolve(root, 'stylelint.config.mjs'),
      "export default {customSyntax:'postcss-html',rules:{'color-no-invalid-hex':true}};"
    );
    await writeFile(resolve(root, 'embedded.html'), '<style>.x { color: #zzzzzz; }</style>');
    await writeFile(resolve(root, 'app.js'), 'const clean = true;\n');
    const ambiguous = await runLint({ root, eslintFilePatterns: ['app.js'] });
    expect(exitCode(ambiguous)).toBe(2);
    expect(ambiguous.stylelint.error).toContain('--stylelint-files');
    const linter = await loadStylelint(root);
    const selection = await discoverStylelintFiles(linter, root);
    expect(selection.files).not.toContain(resolve(root, 'embedded.html'));
    expect(selection.note).toContain('--stylelint-files');
    const result = await runLint({ root, eslintFilePatterns: [], stylelintFilePatterns: ['embedded.html'] });
    expect(result.stylelint.files[0]?.filePath).toBe(resolve(root, 'embedded.html'));
    expect(exitCode(result)).toBe(1);
  });

  it('does not allow force to hide operational failures or empty scope', async () => {
    const empty = await runLint({ root, eslintFilePatterns: [], stylelintFilePatterns: [], force: true });
    expect(exitCode(empty)).toBe(2);
    await writeFile(resolve(root, 'app.js'), 'debugger;\n');
    const bad = await runLint({ root, eslintConfig: 'missing.js', stylelintFilePatterns: [], force: true });
    expect(bad.eslint.status).toBe('error');
    expect(exitCode(bad)).toBe(2);
  });

  it('enforces warning thresholds even when quiet and permits forcing lint findings', async () => {
    await writeFile(
      resolve(root, 'eslint.config.mjs'),
      "export default [{files:['**/*.js'],rules:{'no-debugger':'warn'}}];"
    );
    await writeFile(resolve(root, 'app.js'), 'debugger;\n');
    const options = { root, eslintFilePatterns: ['app.js'], stylelintFilePatterns: [] };
    expect(exitCode(await runLint(options))).toBe(0);
    expect(exitCode(await runLint({ ...options, quiet: true, maxWarnings: 0 }))).toBe(1);
    expect(exitCode(await runLint({ ...options, maxWarnings: 0, force: true }))).toBe(0);
  });

  it('preserves operational failure for invalid Stylelint options', async () => {
    await writeFile(
      resolve(root, 'stylelint.config.mjs'),
      "export default {rules:{'color-hex-length':'invalid-option'}};"
    );
    await writeFile(resolve(root, 'style.css'), '.x { color: #123456; }');
    const result = await runLint({ root, eslintFilePatterns: [], force: true });
    expect(result.stylelint.status).toBe('error');
    expect(exitCode(result)).toBe(2);
  });

  it('writes fixes and evaluates final file contents', async () => {
    await writeFile(resolve(root, 'app.js'), 'const answer = 42\n');
    const result = await runLint({ root, eslintFilePatterns: ['app.js'], stylelintFilePatterns: [], fix: true });
    expect(result.success).toBe(true);
    expect(await readFile(resolve(root, 'app.js'), 'utf8')).toContain('42;');
  });
});
