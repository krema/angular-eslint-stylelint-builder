import { createRequire } from 'node:module';
import { resolve } from 'node:path';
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
  return import(pathToFileURL(entry).href);
}

export async function loadESLint(root: string): Promise<typeof ESLintLibrary> {
  const module = await loadFromProject(root, 'eslint');
  const library = module.ESLint ? module : module.default;
  if (!library?.ESLint) throw new Error('The installed ESLint does not expose its public Node.js API.');
  const version = library.ESLint.version;
  if (!/^(9|10)\./.test(version)) throw new Error(`ESLint ${version} is unsupported. Install ESLint 9 or 10.`);
  return library;
}

export async function loadStylelint(root: string): Promise<typeof stylelint> {
  const module = await loadFromProject(root, 'stylelint');
  const library = module.default ?? module;
  if (!library?.lint || !library.resolveConfig)
    throw new Error('The installed Stylelint does not expose its public Node.js API.');
  if (!/^(17|18)\./.test(library.version)) {
    throw new Error(`Stylelint ${library.version} is unsupported. Install Stylelint 17 or 18.`);
  }
  return library;
}
