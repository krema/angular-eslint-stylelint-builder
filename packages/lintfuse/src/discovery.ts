import { readdir } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import type stylelint from 'stylelint';

const stylesheetExtensions = new Set(['.css', '.scss', '.sass', '.less', '.pcss', '.sss']);
const ignoredDirectories = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  '.angular',
  '.vite',
  '.cache',
]);

async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory() && !ignoredDirectories.has(entry.name)) files.push(...(await listFiles(path)));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

export interface StylelintSelection {
  files: string[];
  note?: string;
}

/** Resolve candidate-specific syntaxes using Stylelint itself; a global custom syntax has no file-selection information. */
export async function discoverStylelintFiles(
  linter: typeof stylelint,
  root: string,
  configFile?: string
): Promise<StylelintSelection> {
  const candidates = await listFiles(root);
  const files: string[] = [];
  const directorySyntax = new Map<string, unknown>();
  let ambiguous = false;
  const options = { cwd: root, configFile };
  for (const candidate of candidates) {
    if (stylesheetExtensions.has(extname(candidate).toLowerCase())) {
      files.push(candidate);
      continue;
    }
    const config = await linter.resolveConfig(candidate, options);
    if (!config?.customSyntax) continue;
    const directory = dirname(candidate);
    if (!directorySyntax.has(directory)) {
      const fallback = await linter.resolveConfig(
        resolve(directory, '.lintfuse-unmatched-probe.lintfuse-unknown'),
        options
      );
      directorySyntax.set(directory, fallback?.customSyntax);
    }
    const defaultSyntax = directorySyntax.get(directory);
    if (defaultSyntax && config.customSyntax === defaultSyntax) {
      ambiguous = true;
      continue;
    }
    files.push(candidate);
  }
  return {
    files: files.sort(),
    note: ambiguous
      ? 'A global Stylelint custom syntax does not identify all embedded files. Use --stylelint-files <glob> for additional file types.'
      : undefined,
  };
}
