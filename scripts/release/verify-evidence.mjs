import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const frameworks = ['react', 'vue', 'svelte', 'next', 'nuxt', 'astro'];
const platforms = ['ubuntu-latest', 'windows-latest', 'macos-latest'];

function exactNames(values, expected) {
  return Array.isArray(values) && values.length === expected.length && expected.every(name => values.includes(name));
}

export async function verifyEvidence(artifactDirectory, evidenceFile, commit) {
  if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Expected the verified GitHub commit SHA.');
  const evidence = JSON.parse(await readFile(evidenceFile, 'utf8'));
  const manifest = await readFile(join(artifactDirectory, 'SHA256SUMS'), 'utf8');
  const manifestHash = createHash('sha256').update(manifest).digest('hex');
  const coreHash = manifest.match(/^([a-f0-9]{64}) [ *](?:\.\/)?krema-lintfuse-([\d.]+)\.tgz$/m);
  const details = evidence.frameworkDetails;
  const detailsValid =
    coreHash &&
    Array.isArray(details) &&
    exactNames(
      details.map(detail => detail.framework),
      frameworks
    ) &&
    details.every(detail => {
      const expectedModes =
        detail.framework === 'nuxt'
          ? ['native configuration', 'generated Nuxt configuration']
          : ['native configuration'];
      return (
        detail.artifactHash === coreHash[1] &&
        detail.installed?.['@krema/lintfuse'] === coreHash[2] &&
        detail.packageManager === 'npm' &&
        Array.isArray(detail.checks) &&
        exactNames(
          detail.checks.map(check => check.mode),
          expectedModes
        ) &&
        detail.checks.every(check => {
          const runs = check.runs;
          return (
            Array.isArray(runs) &&
            runs.length === 2 &&
            runs.some(run => run.case === 'findings' && run.exitCode === 1 && run.findings === 3) &&
            runs.some(run => run.case === 'clean' && run.exitCode === 0 && run.findings === 0)
          );
        })
      );
    });
  if (
    evidence.packageManifestHash !== manifestHash ||
    evidence.commit !== commit ||
    !Number.isFinite(Date.parse(evidence.verifiedAt)) ||
    !Array.isArray(evidence.matrix?.angular) ||
    !evidence.matrix.angular.length ||
    !Array.isArray(evidence.matrix?.vite) ||
    !evidence.matrix.vite.length ||
    !exactNames(evidence.frameworks, frameworks) ||
    !detailsValid ||
    !exactNames(evidence.platforms, platforms)
  ) {
    throw new Error('Missing complete compatibility evidence for the release revision.');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  verifyEvidence(process.argv[2], process.argv[3], process.env.GITHUB_SHA).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
