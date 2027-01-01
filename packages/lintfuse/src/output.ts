import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { LintOptions, LintRunResult } from './types.js';
import { legacyFormatter } from './core.js';
import { formatReport, githubActionsReport } from './report.js';

export async function renderOutput(result: LintRunResult, options: LintOptions, tty: boolean) {
  const format = options.format ?? (tty ? 'pretty' : 'text');
  const rendered = await formatReport(result, format, options, (name, files) =>
    legacyFormatter(result.root, name, files)
  );
  let output = rendered;
  if (options.outputFile) {
    const path = resolve(result.root, options.outputFile);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, rendered, 'utf8');
    output = '';
  }
  let annotations = '';
  if (options.github ?? process.env.GITHUB_ACTIONS === 'true') {
    const github = githubActionsReport(result, options);
    annotations = github.annotations;
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, github.summary, 'utf8');
  }
  const diagnostics: string[] = [];
  const human = (format === 'pretty' || format === 'text') && !options.outputFile;
  for (const linter of [result.eslint, result.stylelint]) {
    if (!human && linter.error) diagnostics.push(`${linter.name}: ${linter.error}`);
    if ((!human || options.silent) && linter.note) {
      diagnostics.push(`${linter.name}: ${linter.note}`);
    }
  }
  if (result.operationalError && !result.eslint.error && !result.stylelint.error) {
    diagnostics.push('No files were linted. Check the project configuration or use explicit file patterns.');
  }
  return { output, annotations, diagnostics: diagnostics.map(sanitizeDiagnostic) };
}

/** Keep auxiliary text on one line so it cannot introduce CI workflow commands. */
export function sanitizeDiagnostic(value: string): string {
  const cleaned = Array.from(value, char => {
    const code = char.charCodeAt(0);
    return code < 32 || (code >= 127 && code <= 159) ? ' ' : char;
  }).join('');
  return cleaned.trimStart().startsWith('::') ? `LintFuse: ${cleaned}` : cleaned;
}
