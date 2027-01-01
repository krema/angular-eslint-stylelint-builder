import { createRequire } from 'node:module';
import { dirname, parse, resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import type * as ESLintLibrary from 'eslint';
import type stylelint from 'stylelint';

async function loadFromProject(root: string, name: string) {
  const require = createRequire(resolve(root, 'package.json'));
  let entry: string;
  try {
    entry = require.resolve(name);
  } catch (error) {
    throw new Error(`Unable to resolve ${name} from ${root}. Install a supported version in this project.`, {
      cause: error,
    });
  }
  return { module: await import(pathToFileURL(entry).href), entry };
}

export async function loadESLint(root: string): Promise<typeof ESLintLibrary> {
  const { module } = await loadFromProject(root, 'eslint');
  const library = module.ESLint ? module : module.default;
  if (!library?.ESLint) throw new Error('The installed ESLint does not expose its public Node.js API.');
  const version = library.ESLint.version;
  if (!/^(9|10)\./.test(version)) throw new Error(`ESLint ${version} is unsupported. Install ESLint 9 or 10.`);
  return library;
}

export async function loadStylelint(root: string): Promise<typeof stylelint> {
  const { module, entry } = await loadFromProject(root, 'stylelint');
  const library = module.default ?? module;
  if (!library?.lint || !library.resolveConfig)
    throw new Error('The installed Stylelint does not expose its public Node.js API.');
  const version = library.version ?? (await installedVersion(entry, 'stylelint'));
  if (!/^(17|18)\./.test(version)) {
    throw new Error(`Stylelint ${version} is unsupported. Install Stylelint 17 or 18.`);
  }
  return library;
}

// Older Stylelint Node APIs omit `version`. Resolve metadata from the loaded package,
// never from a different installation elsewhere in the workspace.
async function installedVersion(entry: string, name: string): Promise<string> {
  let directory = dirname(entry);
  while (directory !== parse(directory).root) {
    try {
      const metadata = JSON.parse(await readFile(resolve(directory, 'package.json'), 'utf8'));
      if (metadata.name === name && typeof metadata.version === 'string') return metadata.version;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    directory = dirname(directory);
  }
  throw new Error(`Unable to determine the installed ${name} version.`);
}
