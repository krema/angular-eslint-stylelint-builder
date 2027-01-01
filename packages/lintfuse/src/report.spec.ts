import { readFile } from 'node:fs/promises';
import { Ajv } from 'ajv';
import { createRequire } from 'node:module';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { legacyFormatter } from './core.js';
import { renderOutput, sanitizeDiagnostic } from './output.js';
import { resolve } from 'node:path';
import type { ESLint } from 'eslint';
import { describe, expect, it, vi } from 'vitest';
import { formatReport, githubActionsReport } from './report.js';
import type { LintRunResult } from './types.js';

const root = resolve('fixture');

function file(filePath: string, messages: ESLint.LintResult['messages']): ESLint.LintResult {
  return {
    filePath: resolve(root, filePath),
    messages,
    errorCount: messages.filter(message => message.severity === 2).length,
    warningCount: messages.filter(message => message.severity === 1).length,
    fatalErrorCount: 0,
    fixableErrorCount: 0,
    fixableWarningCount: 0,
    suppressedMessages: [],
    usedDeprecatedRules: [],
  };
}

function example(): LintRunResult {
  return {
    root,
    errors: 1,
    warnings: 1,
    durationMs: 1250,
    success: false,
    operationalError: false,
    eslint: {
      name: 'eslint',
      status: 'issues',
      durationMs: 750,
      fileCount: 2,
      files: [
        file('src/main.ts', []),
        file('src/source, file.ts', [
          {
            ruleId: 'eslint\tno-debugger',
            severity: 2,
            message: 'Unexpected <debugger> & "quote"\n::group:: 100%',
            line: 2,
            column: 3,
            endLine: 2,
            endColumn: 9,
          },
        ]),
      ],
    },
    stylelint: {
      name: 'stylelint',
      status: 'issues',
      durationMs: 500,
      fileCount: 1,
      files: [
        file('src/theme.css', [
          { ruleId: 'stylelint\tcolor-no-invalid-hex', severity: 1, message: 'Invalid color', line: 4, column: 5 },
        ]),
      ],
      note: 'Using configured styles',
    },
  };
}

describe('reports', () => {
  it('renders a modern human summary plus actionable per-linter findings', async () => {
    const output = await formatReport(example(), 'pretty');
    expect(output).toContain('🔎 LintFuse');
    expect(output).toContain('❌ ESLint');
    expect(output).toContain('⚠️ Stylelint');
    expect(output).toContain('Using configured styles');
    expect(output).toContain('src/source, file.ts');
    expect(output).toContain('2:3');
    expect(output).toContain('no-debugger');
    expect(output).toContain('3 files · 1 errors · 1 warnings');
    expect(output).toContain('Linting failed in 1.25s');
    expect(output).not.toContain('\n::group::');
  });

  it('snapshots the visible terminal output for all relevant run outcomes', async () => {
    const issues = example();
    const clean = example();
    clean.eslint = { ...clean.eslint, status: 'passed', files: [file('src/main.ts', [])], fileCount: 1 };
    clean.stylelint = { ...clean.stylelint, status: 'passed', files: [file('src/theme.css', [])], note: undefined };
    clean.errors = 0;
    clean.warnings = 0;
    clean.success = true;
    const warnings = { ...issues, eslint: clean.eslint, errors: 0, success: true };
    const skipped = {
      ...clean,
      stylelint: { ...clean.stylelint, status: 'skipped' as const, files: [], fileCount: 0, note: 'No style files' },
    };
    const operational = {
      ...clean,
      success: false,
      operationalError: true,
      eslint: { ...clean.eslint, status: 'error' as const, files: [], fileCount: 0, error: 'Invalid ESLint config' },
    };
    for (const [label, result] of Object.entries({ clean, issues, warnings, skipped, operational })) {
      expect(await formatReport(result, 'pretty')).toMatchSnapshot(label);
    }
  });

  it('renders text without emoji or animation and supports silent/quiet', async () => {
    const output = await formatReport(example(), 'text', { quiet: true, silent: true });
    expect(output).toContain('no-debugger');
    expect(output).not.toContain('color-no-invalid-hex');
    expect(output).not.toContain('Linting failed');
    expect(output).not.toContain('LintFuse');
    expect(output).not.toContain('❌');
    expect(output).not.toContain(String.fromCharCode(27));
  });

  it('retains the combined legacy JSON shape and prefixed rule IDs', async () => {
    const result = example();
    const data = JSON.parse(await formatReport(result, 'json'));
    expect(data).toEqual([result.eslint.files[1], result.stylelint.files[0]]);
    expect(data[0].messages[0].ruleId).toBe('eslint\tno-debugger');
    expect(data[1].messages[0].ruleId).toBe('stylelint\tcolor-no-invalid-hex');
    expect(JSON.parse(await formatReport(result, 'json', { quiet: true }))).toEqual([result.eslint.files[1]]);
  });

  it('delegates existing ESLint formatter names and preserves original results', async () => {
    const formatter = vi.fn(async () => '<legacy/>');
    const result = example();
    expect(await formatReport(result, 'checkstyle', {}, formatter)).toBe('<legacy/>');
    expect(formatter).toHaveBeenCalledWith('checkstyle', [result.eslint.files[1], result.stylelint.files[0]]);
    expect(await formatReport(result, 'stylish', { quiet: true }, formatter)).toBe('<legacy/>');
    expect(result.stylelint.files[0].messages).toHaveLength(1);
    await expect(formatReport(result, 'unknown')).rejects.toThrow('unavailable');
  });

  it('loads ESLint stylish and a real file-based formatter through the installed API', async () => {
    const result = example();
    const formatter = (format: string, files: ESLint.LintResult[]) => legacyFormatter(process.cwd(), format, files);
    expect(await formatReport(result, 'stylish', {}, formatter)).toContain('no-debugger');
    expect(await formatReport(result, resolve('test/custom-formatter.cjs'), {}, formatter)).toBe('custom:2');
  });

  it('validates JUnit XML and the full SARIF schema including an aggregate error', async () => {
    const result = example();
    const junit = await formatReport(result, 'junit');
    expect(XMLValidator.validate(junit)).toBe(true);
    const parsed = new XMLParser({ ignoreAttributes: false }).parse(junit);
    expect(parsed.testsuites['@_tests']).toBe('3');
    const ajv = new Ajv({ strict: false });
    const addFormats = createRequire(import.meta.url)('ajv-formats') as (instance: Ajv) => void;
    addFormats(ajv);
    const schema = JSON.parse(await readFile(resolve('test/sarif-2.1.0.schema.json'), 'utf8'));
    const validate = ajv.compile(schema);
    const sarif = JSON.parse(await formatReport(result, 'sarif'));
    expect(validate(sarif), JSON.stringify(validate.errors)).toBe(true);
    result.eslint = { ...result.eslint, files: [], status: 'skipped', fileCount: 0 };
    result.stylelint = { ...result.stylelint, files: [], status: 'skipped', fileCount: 0 };
    result.operationalError = true;
    result.success = false;
    const skipped = JSON.parse(await formatReport(result, 'sarif'));
    expect(validate(skipped), JSON.stringify(validate.errors)).toBe(true);
    expect(skipped.runs[0].invocations[0].executionSuccessful).toBe(false);
  });

  it('keeps ambiguity notes visible with machine output and escapes control characters in diagnostics', async () => {
    const result = example();
    result.stylelint = {
      ...result.stylelint,
      status: 'skipped',
      files: [],
      fileCount: 0,
      note: 'Ambiguous syntax\n::warning::use a glob',
    };
    const rendered = await renderOutput(result, { root, format: 'json', github: false }, false);
    expect(JSON.parse(rendered.output)).toHaveLength(1);
    expect(rendered.diagnostics).toEqual(['stylelint: Ambiguous syntax ::warning::use a glob']);
    expect(sanitizeDiagnostic('::error::foo\n::group::bar')).toBe('LintFuse: ::error::foo ::group::bar');
  });

  it('renders JUnit test suites with escaped findings, errors and warnings', async () => {
    const result = example();
    const output = await formatReport(result, 'junit');
    expect(output).toMatch(
      /^<\?xml version="1.0" encoding="UTF-8"\?>\n<testsuites name="LintFuse" tests="3" failures="1" errors="0" skipped="0"/
    );
    expect(output).toContain('<testsuite name="ESLint" tests="2" failures="1"');
    expect(output).toContain('<testcase classname="ESLint" name="src/source, file.ts">');
    expect(output).toContain('&lt;debugger&gt; &amp; &quot;quote&quot;');
    expect(output).toContain('<system-out>src/theme.css:4:5 color-no-invalid-hex: Invalid color</system-out>');
    expect(output).toContain('</testsuites>');
  });

  it('surfaces aggregate warning-limit failures and operational/skip statuses in JUnit', async () => {
    const result = example();
    result.eslint = { ...result.eslint, files: [], status: 'skipped', fileCount: 0 };
    result.errors = 0;
    expect(await formatReport(result, 'junit', { quiet: true })).toContain(
      '<failure>Linting failed the configured policy</failure>'
    );
    result.stylelint = { ...result.stylelint, status: 'error', files: [], fileCount: 0, error: 'Invalid <config>' };
    result.operationalError = true;
    const output = await formatReport(result, 'junit');
    expect(output).toContain('tests="2" failures="0" errors="1" skipped="1"');
    expect(output).toContain('<error>Invalid &lt;config&gt;</error>');
    expect(output).toContain('<skipped/>');
  });

  it('produces SARIF 2.1 results, indexed rules and correctly encoded relative URIs', async () => {
    const result = example();
    const report = JSON.parse(await formatReport(result, 'sarif'));
    expect(report.version).toBe('2.1.0');
    expect(report.runs).toHaveLength(2);
    expect(report.runs[0].tool.driver).toEqual({ name: 'ESLint', rules: [{ id: 'no-debugger' }] });
    expect(report.runs[0].originalUriBaseIds['%SRCROOT%'].uri).toMatch(/^file:.*\/$/);
    expect(report.runs[0].results[0]).toMatchObject({
      ruleId: 'no-debugger',
      ruleIndex: 0,
      level: 'error',
      locations: [
        {
          physicalLocation: {
            artifactLocation: { uri: 'src/source%2C%20file.ts', uriBaseId: '%SRCROOT%' },
            region: { startLine: 2, startColumn: 3, endLine: 2, endColumn: 9 },
          },
        },
      ],
    });
    expect(report.runs[1].results[0]).toMatchObject({ ruleId: 'color-no-invalid-hex', level: 'warning' });
    expect(JSON.parse(await formatReport(result, 'sarif', { quiet: true })).runs[1].results).toEqual([]);
    result.stylelint = { ...result.stylelint, status: 'error', error: 'Invalid config' };
    expect(JSON.parse(await formatReport(result, 'sarif')).runs[1].invocations[0]).toMatchObject({
      executionSuccessful: false,
      toolExecutionNotifications: [{ level: 'error', message: { text: 'Invalid config' } }],
    });
  });

  it('escapes GitHub workflow commands and summarizes both linters', () => {
    const result = example();
    result.stylelint.note = 'Check <syntax> | file';
    const output = githubActionsReport(result);
    const commands = output.annotations.trim().split('\n');
    expect(commands).toHaveLength(2);
    expect(commands[0]).toContain(
      '::error title=ESLint%3A no-debugger,file=src/source%2C file.ts,line=2,col=3,endLine=2,endColumn=9::'
    );
    expect(commands[0]).toContain('%0A::group:: 100%25');
    expect(commands[1]).toContain('::warning title=Stylelint%3A color-no-invalid-hex');
    expect(output.summary).toContain('| ESLint | ❌ issues | 2 | 1 | 0 | 0.75s |');
    expect(output.summary).toContain('| Stylelint | ⚠️ issues | 1 | 0 | 1 | 0.50s |');
    expect(output.summary).toContain('Check &lt;syntax&gt; \\| file');
    expect(output.summary).toContain('**Failed** · 1 errors · 1 warnings');
    expect(githubActionsReport(result, { quiet: true }).annotations).not.toContain('color-no-invalid-hex');
  });
});
