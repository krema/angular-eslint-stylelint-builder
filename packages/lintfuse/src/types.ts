import type { ESLint } from 'eslint';

export interface LintOptions {
  root: string;
  eslintFilePatterns?: string[];
  stylelintFilePatterns?: string[];
  eslintConfig?: string | null;
  stylelintConfig?: string | null;
  eslintIgnorePatterns?: string[];
  stylelintIgnorePatterns?: string[];
  fix?: boolean;
  eslintCache?: boolean;
  stylelintCache?: boolean;
  eslintCacheLocation?: string | null;
  stylelintCacheLocation?: string | null;
  eslintCacheStrategy?: 'metadata' | 'content' | null;
  quiet?: boolean;
  silent?: boolean;
  force?: boolean;
  maxWarnings?: number;
  format?: string;
  outputFile?: string | null;
  github?: boolean;
}

export interface LinterRun {
  name: 'eslint' | 'stylelint';
  status: 'passed' | 'issues' | 'skipped' | 'error';
  durationMs: number;
  fileCount: number;
  files: ESLint.LintResult[];
  error?: string;
  note?: string;
}

export interface LintRunResult {
  root: string;
  eslint: LinterRun;
  stylelint: LinterRun;
  errors: number;
  warnings: number;
  success: boolean;
  operationalError: boolean;
  durationMs: number;
}
