#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { runLint, exitCode } from './core.js';
import { renderOutput, sanitizeDiagnostic } from './output.js';
import type { LintOptions } from './types.js';

const help = `LintFuse — run ESLint and Stylelint together

Usage: lintfuse [options]

  --root <path>              Project root (default: current directory)
  --eslint-files <glob>      Explicit ESLint file pattern (repeatable)
  --stylelint-files <glob>   Explicit Stylelint file pattern (repeatable)
  --eslint-config <path>     Existing ESLint config override
  --stylelint-config <path>  Existing Stylelint config override
  --fix                      Apply available automatic fixes
  --cache                    Enable both native linter caches
  --quiet                    Report errors only
  --silent                   Suppress auxiliary output
  --max-warnings <number>    Fail above the warning limit (default: -1)
  --force                    Return success for lint findings, not runtime errors
  --format <format>          pretty, text, json, junit, sarif, or ESLint formatter
  --output-file <path>       Write report to file
  --github-actions           Emit GitHub annotations and job summary
  --version                  Show the installed version
  --help                     Show this help
`;

async function main() {
  const { values } = parseArgs({
    options: {
      root: { type: 'string' },
      'eslint-files': { type: 'string', multiple: true },
      'stylelint-files': { type: 'string', multiple: true },
      'eslint-config': { type: 'string' },
      'stylelint-config': { type: 'string' },
      fix: { type: 'boolean' },
      cache: { type: 'boolean' },
      quiet: { type: 'boolean' },
      silent: { type: 'boolean' },
      'max-warnings': { type: 'string' },
      force: { type: 'boolean' },
      format: { type: 'string' },
      'output-file': { type: 'string' },
      'github-actions': { type: 'boolean' },
      version: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    process.stdout.write(help);
    return;
  }
  if (values.version) {
    const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    process.stdout.write(`${manifest.version}\n`);
    return;
  }
  const maxWarnings = values['max-warnings'] === undefined ? -1 : Number(values['max-warnings']);
  if (!Number.isInteger(maxWarnings) || maxWarnings < -1) throw new Error('--max-warnings must be an integer >= -1.');
  const options: LintOptions = {
    root: resolve(values.root ?? process.cwd()),
    eslintFilePatterns: values['eslint-files'],
    stylelintFilePatterns: values['stylelint-files'],
    eslintConfig: values['eslint-config'],
    stylelintConfig: values['stylelint-config'],
    fix: values.fix,
    eslintCache: values.cache,
    stylelintCache: values.cache,
    quiet: values.quiet,
    silent: values.silent,
    force: values.force,
    maxWarnings,
    format: values.format,
    outputFile: values['output-file'],
    github: values['github-actions'],
  };
  const result = await runLint(options);
  const { output, annotations, diagnostics } = await renderOutput(result, options, !!process.stdout.isTTY);
  if (output) process.stdout.write(output.endsWith('\n') ? output : `${output}\n`);
  if (annotations) process.stderr.write(annotations.endsWith('\n') ? annotations : `${annotations}\n`);
  for (const diagnostic of diagnostics) process.stderr.write(`${diagnostic}\n`);
  process.exitCode = exitCode(result);
}

main().catch(error => {
  process.stderr.write(`LintFuse: ${sanitizeDiagnostic(error instanceof Error ? error.message : String(error))}\n`);
  process.exitCode = 2;
});
