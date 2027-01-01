import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { verifyEvidence } from './verify-evidence.mjs';

const commit = 'a'.repeat(40);
const manifest = '0'.repeat(64) + '  ./krema-lintfuse-1.0.0.tgz\n';

function validEvidence() {
  return {
    commit,
    verifiedAt: '2027-01-01T10:00:00Z',
    packageManifestHash: createHash('sha256').update(manifest).digest('hex'),
    matrix: { angular: [{ host: '21' }], vite: [{ host: '7' }] },
    frameworks: ['react', 'vue', 'svelte', 'next', 'nuxt', 'astro'],
    platforms: ['ubuntu-latest', 'windows-latest', 'macos-latest'],
    frameworkDetails: ['react', 'vue', 'svelte', 'next', 'nuxt', 'astro'].map(framework => ({
      framework,
      packageManager: 'npm',
      artifactHash: '0'.repeat(64),
      installed: { '@krema/lintfuse': '1.0.0' },
      checks: (framework === 'nuxt'
        ? ['native configuration', 'generated Nuxt configuration']
        : ['native configuration']
      ).map(mode => ({
        mode,
        runs: [
          { case: 'findings', exitCode: 1, findings: 3 },
          { case: 'clean', exitCode: 0, findings: 0 },
        ],
      })),
    })),
  };
}

async function check(evidence, expectedCommit = commit, checksumManifest = manifest) {
  const directory = await mkdtemp(join(tmpdir(), 'lintfuse-evidence-'));
  try {
    const evidenceFile = join(directory, 'verified.json');
    await writeFile(join(directory, 'SHA256SUMS'), checksumManifest);
    await writeFile(evidenceFile, JSON.stringify(evidence));
    await verifyEvidence(directory, evidenceFile, expectedCommit);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('accepts commit-bound evidence when both matrices, all frameworks and platform checks are present', async () => {
  await check(validEvidence());
});

test('rejects stale commits, modified artifacts and incomplete compatibility reports', async () => {
  const valid = validEvidence();
  const invalid = [
    { ...valid, commit: 'b'.repeat(40) },
    { ...valid, verifiedAt: undefined },
    { ...valid, matrix: { angular: [], vite: [{}] } },
    { ...valid, frameworks: ['react', 'vue', 'svelte', 'next', 'nuxt'] },
    { ...valid, frameworks: ['react', 'vue', 'svelte', 'next', 'next', 'nuxt'] },
    { ...valid, platforms: ['ubuntu-latest', 'windows-latest'] },
    { ...valid, frameworkDetails: valid.frameworkDetails.slice(1) },
    { ...valid, frameworkDetails: valid.frameworkDetails.map(detail => ({ ...detail, artifactHash: 'f'.repeat(64) })) },
  ];
  for (const evidence of invalid) await assert.rejects(check(evidence), /Missing complete compatibility evidence/);
  await assert.rejects(check(valid, commit, 'tampered manifest'), /Missing complete compatibility evidence/);
  await assert.rejects(check(valid, 'wrong'), /Expected the verified GitHub commit SHA/);
});
