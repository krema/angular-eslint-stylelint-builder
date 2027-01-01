import { resolve } from 'node:path';
import type { ESLint } from 'eslint';
import type { LintOptions, LinterRun, LintRunResult } from './types.js';
import { loadESLint, loadStylelint } from './local-linters.js';
import { discoverStylelintFiles } from './discovery.js';

function state(name: LinterRun['name'], started: number, files: ESLint.LintResult[], note?: string): LinterRun {
  return {
    name,
    status: !files.length ? 'skipped' : files.some(file => file.errorCount || file.warningCount) ? 'issues' : 'passed',
    fileCount: files.length,
    files,
    durationMs: Math.round(performance.now() - started),
    note,
  };
}

function errorState(name: LinterRun['name'], started: number, error: unknown): LinterRun {
  return {
    ...state(name, started, []),
    status: 'error',
    error: error instanceof Error ? error.message : String(error),
  };
}

async function runESLint(options: LintOptions): Promise<LinterRun> {
  const started = performance.now();
  const name = 'eslint';
  if (options.eslintFilePatterns?.length === 0) return state(name, started, [], 'Explicit empty file patterns.');
  try {
    const library = await loadESLint(options.root);
    const instance = new library.ESLint({
      cwd: options.root,
      overrideConfigFile: options.eslintConfig ? resolve(options.root, options.eslintConfig) : undefined,
      fix: options.fix ?? false,
      cache: options.eslintCache ?? false,
      cacheLocation: options.eslintCacheLocation ?? undefined,
      cacheStrategy: options.eslintCacheStrategy ?? undefined,
      errorOnUnmatchedPattern: false,
      ignorePatterns: options.eslintIgnorePatterns,
    });
    const results = await instance.lintFiles(options.eslintFilePatterns ?? ['.']);
    if (options.fix) await library.ESLint.outputFixes(results);
    const files = results.map(file => ({
      ...file,
      messages: file.messages.map(message => ({
        ...message,
        ruleId: message.ruleId ? `eslint\t${message.ruleId}` : null,
      })),
    }));
    return state(name, started, files, files.length ? undefined : 'No ESLint files matched.');
  } catch (error) {
    return errorState(name, started, error);
  }
}

async function runStylelint(options: LintOptions): Promise<LinterRun> {
  const started = performance.now();
  const name = 'stylelint';
  if (options.stylelintFilePatterns?.length === 0) return state(name, started, [], 'Explicit empty file patterns.');
  try {
    const library = await loadStylelint(options.root);
    const configFile = options.stylelintConfig ? resolve(options.root, options.stylelintConfig) : undefined;
    const selection = options.stylelintFilePatterns
      ? { files: options.stylelintFilePatterns, note: undefined }
      : await discoverStylelintFiles(library, options.root, configFile, options.stylelintIgnorePatterns);
    if (!selection.files.length) {
      if (selection.note) return errorState(name, started, new Error(selection.note));
      return state(name, started, [], 'No Stylelint files matched.');
    }
    const results = await library.lint({
      cwd: options.root,
      configFile,
      files: selection.files,
      cache: options.stylelintCache ?? false,
      cacheLocation: options.stylelintCacheLocation ?? undefined,
      fix: options.fix ?? false,
      ignorePattern: options.stylelintIgnorePatterns,
      allowEmptyInput: true,
    });
    const files: ESLint.LintResult[] = results.results
      .filter(file => !file.ignored)
      .map(file => {
        const invalid = (file.invalidOptionWarnings ?? []).map(warning => ({
          ruleId: null,
          severity: 2 as const,
          message: warning.text,
          line: 1,
          column: 1,
        }));
        const messages = [
          ...file.warnings.map(warning => ({
            column: warning.column ?? 1,
            line: warning.line ?? 1,
            endColumn: warning.endColumn,
            endLine: warning.endLine,
            message: warning.text,
            ruleId: warning.rule ? `stylelint\t${warning.rule}` : null,
            severity: warning.severity === 'error' ? (2 as const) : (1 as const),
          })),
          ...invalid,
        ];
        return {
          filePath: file.source ?? '',
          errorCount: messages.filter(message => message.severity === 2).length,
          warningCount: messages.filter(message => message.severity === 1).length,
          fixableErrorCount: 0,
          fixableWarningCount: 0,
          fatalErrorCount: invalid.length,
          messages,
          suppressedMessages: [],
          usedDeprecatedRules: [],
        };
      });
    const result = state(
      name,
      started,
      files,
      selection.note ?? (files.length ? undefined : 'No Stylelint files matched.')
    );
    if (files.some(file => file.fatalErrorCount))
      return { ...result, status: 'error', error: 'Invalid Stylelint configuration options.' };
    if (results.errored && !files.some(file => file.errorCount))
      return { ...result, status: 'error', error: 'Stylelint reported an error without a file diagnostic.' };
    return result;
  } catch (error) {
    return errorState(name, started, error);
  }
}

export async function runLint(input: LintOptions): Promise<LintRunResult> {
  const started = performance.now();
  const options = { ...input, root: resolve(input.root) };
  // Both linters can write a shared file; do not execute autofixes concurrently.
  let eslint = await runESLint(options);
  let stylelint = await runStylelint(options);
  if (options.fix && eslint.status !== 'error' && stylelint.status !== 'error') {
    // Recheck the final source state after both sequential writers finish.
    const readonly = { ...options, fix: false, eslintCache: false, stylelintCache: false };
    eslint = await runESLint(readonly);
    stylelint = await runStylelint(readonly);
  }
  const files = [...eslint.files, ...stylelint.files];
  const errors = files.reduce((total, file) => total + file.errorCount, 0);
  const warnings = files.reduce((total, file) => total + file.warningCount, 0);
  const operationalError = eslint.status === 'error' || stylelint.status === 'error' || files.length === 0;
  const maxWarnings = options.maxWarnings ?? -1;
  const success =
    !operationalError && (options.force === true || (errors === 0 && (maxWarnings < 0 || warnings <= maxWarnings)));
  return {
    root: options.root,
    eslint,
    stylelint,
    errors,
    warnings,
    success,
    operationalError,
    durationMs: Math.round(performance.now() - started),
  };
}

export function exitCode(result: LintRunResult): number {
  return result.operationalError ? 2 : result.success ? 0 : 1;
}

export async function legacyFormatter(root: string, format: string, files: ESLint.LintResult[]): Promise<string> {
  const library = await loadESLint(root);
  const instance = new library.ESLint({ cwd: root });
  const formatter = await instance.loadFormatter(format);
  return formatter.format(files);
}
