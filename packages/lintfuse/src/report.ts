import type { ESLint } from 'eslint';
import { relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { LintOptions, LintRunResult, LinterRun } from './types.js';

type ReportOptions = Pick<LintOptions, 'quiet' | 'silent'>;
export type LegacyFormatter = (format: string, files: ESLint.LintResult[]) => Promise<string>;

type Finding = {
  linter: LinterRun['name'];
  path: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
  severity: 'error' | 'warning';
  rule: string;
  message: string;
};

const linterNames = { eslint: 'ESLint', stylelint: 'Stylelint' } as const;
const statusIcons = { passed: '✅', issues: '⚠️', skipped: '⏭️', error: '❌' } as const;

function runIcon(run: LinterRun): string {
  return run.status === 'issues' && run.files.some(file => file.errorCount > 0) ? '❌' : statusIcons[run.status];
}

function runs(result: LintRunResult): LinterRun[] {
  return [result.eslint, result.stylelint];
}

function projectPath(root: string, filePath: string): string {
  return filePath ? relative(resolve(root), resolve(root, filePath)).split(sep).join('/') : '';
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function milliseconds(ms: number): string {
  return `${(ms / 1000).toFixed(2)}s`;
}

function findings(result: LintRunResult, options: ReportOptions): Finding[] {
  return runs(result).flatMap(run =>
    run.files.flatMap(file =>
      file.messages
        .filter(message => message.severity === 2 || !options.quiet)
        .map(
          (message): Finding => ({
            linter: run.name,
            path: projectPath(result.root, file.filePath),
            line: message.line,
            column: message.column,
            endLine: message.endLine,
            endColumn: message.endColumn,
            severity: message.severity === 2 ? 'error' : 'warning',
            rule: message.ruleId?.replace(/^(eslint|stylelint)\t/, '') || 'parse-error',
            message: message.message,
          })
        )
    )
  );
}

// Match the old combined ESLint formatter contract: retain only files containing visible findings,
// with the original LintResult metadata and prefixed rule IDs. Do not mutate the native results.
function formatterFiles(result: LintRunResult, options: ReportOptions): ESLint.LintResult[] {
  return runs(result).flatMap(run =>
    run.files
      .filter(file => file.errorCount > 0 || (!options.quiet && file.warningCount > 0))
      .map(file =>
        options.quiet ? { ...file, messages: file.messages.filter(message => message.severity === 2) } : file
      )
  );
}

// Untrusted file names, rule messages and tool errors may contain newlines or control sequences.
function singleLine(value: string): string {
  return Array.from(value, char => {
    const code = char.charCodeAt(0);
    return code < 32 || (code >= 127 && code <= 159) ? ' ' : char;
  }).join('');
}

function humanReport(result: LintRunResult, options: ReportOptions, pretty: boolean): string {
  const lines: string[] = [];
  if (!options.silent) {
    lines.push(pretty ? '🔎 LintFuse' : 'LintFuse', '');
    for (const run of runs(result)) {
      const marker = pretty ? `${runIcon(run)} ` : '';
      lines.push(
        `${marker}${linterNames[run.name].padEnd(10)} ${run.status.padEnd(8)} ${String(run.fileCount).padStart(4)} ${(run.fileCount === 1 ? 'file' : 'files').padEnd(5)}    ${milliseconds(run.durationMs)}`
      );
    }
  }
  for (const run of runs(result)) {
    if (run.error) lines.push(`${linterNames[run.name]}: ${singleLine(run.error)}`);
    if (run.note && !options.silent) lines.push(`${linterNames[run.name]}: ${singleLine(run.note)}`);
  }

  const allFindings = findings(result, options);
  let previousPath: string | undefined;
  for (const finding of allFindings) {
    const file = singleLine(finding.path || '(no file)');
    if (file !== previousPath) {
      lines.push('', `  ${file}`);
      previousPath = file;
    }
    const position = finding.line > 0 ? `${finding.line}:${Math.max(1, finding.column)}` : '-';
    lines.push(
      `    ${position.padEnd(7)} ${finding.severity.padEnd(7)} ${linterNames[finding.linter]}  ${singleLine(finding.rule)}  ${singleLine(finding.message)}`
    );
  }
  if (!options.silent) {
    const summary = result.operationalError ? 'Linting failed' : result.success ? 'Linting passed' : 'Linting failed';
    lines.push(
      '',
      pretty ? '────────────────────────────────────────' : '----------------------------------------',
      `${countLabel(
        runs(result).reduce((sum, run) => sum + run.fileCount, 0),
        'file'
      )} · ${countLabel(result.errors, 'error')} · ${countLabel(result.warnings, 'warning')}`,
      `${summary} in ${milliseconds(result.durationMs)}`
    );
  }
  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}

function xml(value: string | number): string {
  const sanitized = Array.from(String(value), char => {
    const code = char.codePointAt(0)!;
    return code === 0x9 ||
      code === 0xa ||
      code === 0xd ||
      (code >= 0x20 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd) ||
      code > 0xffff
      ? char
      : '\ufffd';
  }).join('');
  return sanitized
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function findingText(finding: Finding): string {
  return `${finding.path || '(no file)'}:${finding.line}:${finding.column} ${finding.rule}: ${finding.message}`;
}

type TestCase = { name: string; failure?: string; error?: string; skipped?: boolean; warnings?: string };

function junitReport(result: LintRunResult, options: ReportOptions): string {
  const allFindings = findings(result, options);
  const suites: { name: string; time: number; cases: TestCase[] }[] = runs(result).map(run => {
    const byPath = new Map<string, Finding[]>();
    for (const finding of allFindings) {
      if (finding.linter === run.name) {
        const existing = byPath.get(finding.path) ?? [];
        existing.push(finding);
        byPath.set(finding.path, existing);
      }
    }
    const cases: TestCase[] = run.files.map(file => {
      const path = projectPath(result.root, file.filePath);
      const fileFindings = byPath.get(path) ?? [];
      const errors = fileFindings.filter(item => item.severity === 'error').map(findingText);
      const warnings = fileFindings.filter(item => item.severity === 'warning').map(findingText);
      return {
        name: path || '(no file)',
        failure: errors.join('\n') || undefined,
        warnings: warnings.join('\n') || undefined,
      };
    });
    if (run.status === 'skipped') cases.push({ name: 'lint run', skipped: true });
    if (run.status === 'error') cases.push({ name: 'lint run', error: run.error || 'Linter failed' });
    return { name: linterNames[run.name], time: run.durationMs / 1000, cases };
  });
  // Warning limits and aggregate operational errors must still be represented when no file failed.
  if (!result.success && !suites.some(suite => suite.cases.some(testCase => testCase.failure || testCase.error))) {
    const error = result.operationalError ? 'Linting could not be completed' : undefined;
    suites.push({
      name: 'LintFuse',
      time: 0,
      cases: [{ name: 'aggregate result', error, failure: error ? undefined : 'Linting failed the configured policy' }],
    });
  }
  const cases = suites.flatMap(suite => suite.cases);
  const counts = (items: TestCase[]) =>
    `tests="${items.length}" failures="${items.filter(item => item.failure).length}" errors="${items.filter(item => item.error).length}" skipped="${items.filter(item => item.skipped).length}"`;
  const suiteXml = suites.map(suite => {
    const tests = suite.cases.map(item => {
      const parts = [`    <testcase classname="${xml(suite.name)}" name="${xml(item.name)}">`];
      if (item.failure) parts.push(`      <failure>${xml(item.failure)}</failure>`);
      if (item.error) parts.push(`      <error>${xml(item.error)}</error>`);
      if (item.skipped) parts.push('      <skipped/>');
      if (item.warnings) parts.push(`      <system-out>${xml(item.warnings)}</system-out>`);
      parts.push('    </testcase>');
      return parts.join('\n');
    });
    return [
      `  <testsuite name="${xml(suite.name)}" ${counts(suite.cases)} time="${suite.time}">`,
      ...tests,
      '  </testsuite>',
    ].join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites name="LintFuse" ${counts(cases)} time="${result.durationMs / 1000}">`,
    ...suiteXml,
    '</testsuites>',
    '',
  ].join('\n');
}

function positiveInteger(value: number | undefined): value is number {
  return value !== undefined && Number.isInteger(value) && value > 0;
}

function sarifReport(result: LintRunResult, options: ReportOptions): string {
  const allFindings = findings(result, options);
  const directory = resolve(result.root);
  const rootUri = pathToFileURL(directory.endsWith(sep) ? directory : `${directory}${sep}`).href;
  const aggregateError = result.operationalError && !runs(result).some(run => run.status === 'error');
  const sarifRuns = runs(result).map((run, index) => {
    const runError =
      run.error ??
      (aggregateError && index === 0 ? 'LintFuse could not complete linting; no files were processed.' : undefined);
    const linterFindings = allFindings.filter(item => item.linter === run.name);
    const rules = Array.from(new Set(linterFindings.map(item => item.rule))).map(id => ({ id }));
    return {
      tool: { driver: { name: linterNames[run.name], rules } },
      originalUriBaseIds: { '%SRCROOT%': { uri: rootUri } },
      invocations: [
        {
          executionSuccessful: run.status !== 'error' && !runError,
          ...(runError ? { toolExecutionNotifications: [{ level: 'error', message: { text: runError } }] } : {}),
        },
      ],
      results: linterFindings.map(item => {
        const region = positiveInteger(item.line)
          ? {
              startLine: item.line,
              ...(positiveInteger(item.column) ? { startColumn: item.column } : {}),
              ...(positiveInteger(item.endLine) && item.endLine >= item.line ? { endLine: item.endLine } : {}),
              ...(positiveInteger(item.endColumn) &&
              (item.endLine ?? item.line) >= item.line &&
              ((item.endLine ?? item.line) > item.line || item.endColumn >= item.column)
                ? { endColumn: item.endColumn }
                : {}),
            }
          : undefined;
        return {
          ruleId: item.rule,
          ruleIndex: rules.findIndex(rule => rule.id === item.rule),
          level: item.severity,
          message: { text: item.message },
          ...(item.path
            ? {
                locations: [
                  {
                    physicalLocation: {
                      artifactLocation: {
                        uri: item.path
                          .split('/')
                          .map(segment => encodeURIComponent(segment))
                          .join('/'),
                        uriBaseId: '%SRCROOT%',
                      },
                      ...(region ? { region } : {}),
                    },
                  },
                ],
              }
            : {}),
        };
      }),
    };
  });
  return JSON.stringify(
    { $schema: 'https://json.schemastore.org/sarif-2.1.0.json', version: '2.1.0', runs: sarifRuns },
    null,
    2
  );
}

function escapeData(value: string): string {
  return value.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
}

function escapeProperty(value: string): string {
  return escapeData(value).replaceAll(':', '%3A').replaceAll(',', '%2C');
}

function annotation(item: Finding): string {
  const properties = [`title=${escapeProperty(`${linterNames[item.linter]}: ${item.rule}`)}`];
  if (item.path) properties.push(`file=${escapeProperty(item.path)}`);
  if (positiveInteger(item.line)) {
    properties.push(`line=${item.line}`);
    if (positiveInteger(item.column)) properties.push(`col=${item.column}`);
    if (positiveInteger(item.endLine) && item.endLine >= item.line) properties.push(`endLine=${item.endLine}`);
    if (positiveInteger(item.endColumn) && ((item.endLine ?? item.line) > item.line || item.endColumn >= item.column)) {
      properties.push(`endColumn=${item.endColumn}`);
    }
  }
  return `::${item.severity} ${properties.join(',')}::${escapeData(item.message)}`;
}

function markdownText(value: string): string {
  return singleLine(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\\', '\\\\')
    .replaceAll('|', '\\|')
    .replaceAll('`', '\\`')
    .replaceAll('[', '\\[')
    .replaceAll(']', '\\]');
}

export function githubActionsReport(
  result: LintRunResult,
  options: ReportOptions = {}
): { annotations: string; summary: string } {
  const annotations = findings(result, options).map(annotation);
  const lines = [
    '## LintFuse',
    '',
    '| Linter | Status | Files | Errors | Warnings | Duration |',
    '| --- | --- | ---: | ---: | ---: | ---: |',
  ];
  for (const run of runs(result)) {
    const errors = run.files.reduce((sum, file) => sum + file.errorCount, 0);
    const warnings = run.files.reduce((sum, file) => sum + file.warningCount, 0);
    lines.push(
      `| ${linterNames[run.name]} | ${runIcon(run)} ${run.status} | ${run.fileCount} | ${errors} | ${warnings} | ${milliseconds(run.durationMs)} |`
    );
  }
  lines.push(
    '',
    `**${result.success && !result.operationalError ? 'Passed' : 'Failed'}** · ${countLabel(result.errors, 'error')} · ${countLabel(result.warnings, 'warning')} · ${milliseconds(result.durationMs)}`
  );
  for (const run of runs(result)) {
    if (run.note) lines.push('', `- ${linterNames[run.name]}: ${markdownText(run.note)}`);
    if (run.error) {
      annotations.push(`::error title=${linterNames[run.name]}::${escapeData(run.error)}`);
      lines.push('', `- ${linterNames[run.name]}: ${markdownText(run.error)}`);
    }
  }
  return { annotations: annotations.length ? `${annotations.join('\n')}\n` : '', summary: `${lines.join('\n')}\n` };
}

export async function formatReport(
  result: LintRunResult,
  format: string,
  options: ReportOptions = {},
  legacyFormatter?: LegacyFormatter
): Promise<string> {
  switch (format) {
    case 'pretty':
      return humanReport(result, options, true);
    case 'text':
      return humanReport(result, options, false);
    case 'json':
      return JSON.stringify(formatterFiles(result, options));
    case 'junit':
      return junitReport(result, options);
    case 'sarif':
      return sarifReport(result, options);
    default:
      if (!legacyFormatter) throw new Error(`ESLint formatter ${JSON.stringify(format)} is unavailable`);
      return legacyFormatter(format, formatterFiles(result, options));
  }
}
