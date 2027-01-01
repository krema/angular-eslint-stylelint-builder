import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import semver from 'semver';

const registryUrl = 'https://registry.npmjs.org';
const packages = [
  { name: '@krema/lintfuse', directory: 'packages/lintfuse' },
  { name: '@krema/angular-eslint-stylelint-builder', directory: 'packages/angular-adapter' },
];

const releaseTag = artifact => `${artifact.name}@${artifact.version}`;
const attemptTag = artifact => `lintfuse-release-attempt/${releaseTag(artifact)}`;
const pollDelays = [5_000, 10_000, 20_000, 30_000, ...Array(12).fill(60_000)];

export async function readArtifacts(artifactDirectory, root = process.cwd()) {
  const entries = (await readdir(artifactDirectory)).filter(file => file.endsWith('.tgz'));
  if (entries.length !== packages.length) throw new Error('Expected exactly two verified package tarballs.');

  const checksums = new Map();
  for (const line of (await readFile(join(artifactDirectory, 'SHA256SUMS'), 'utf8')).trim().split('\n')) {
    const match = /^([a-f0-9]{64}) [ *](?:\.\/)?([\w@.-]+\.tgz)$/.exec(line);
    if (!match || checksums.has(match[2])) throw new Error('Malformed package checksum manifest.');
    checksums.set(match[2], match[1]);
  }
  if (checksums.size !== entries.length) throw new Error('Package checksum manifest does not cover both tarballs.');

  const artifacts = new Map();
  for (const entry of entries) {
    const file = resolve(artifactDirectory, entry);
    const bytes = await readFile(file);
    if (createHash('sha256').update(bytes).digest('hex') !== checksums.get(entry)) {
      throw new Error(`Checksum mismatch for ${entry}.`);
    }
    const manifest = JSON.parse(execFileSync('tar', ['-xOf', file, 'package/package.json'], { encoding: 'utf8' }));
    const expected = packages.find(pkg => pkg.name === manifest.name);
    if (!expected || manifest.private || artifacts.has(manifest.name)) {
      throw new Error(`Unexpected or duplicate package in ${entry}.`);
    }
    const sourceManifest = JSON.parse(await readFile(join(root, expected.directory, 'package.json'), 'utf8'));
    if (
      sourceManifest.version !== manifest.version ||
      sourceManifest.name !== manifest.name ||
      !semver.valid(manifest.version) ||
      semver.prerelease(manifest.version)
    ) {
      throw new Error(`Unexpected stable version for ${manifest.name}.`);
    }
    for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
      if (Object.values(manifest[field] ?? {}).some(value => value.startsWith('workspace:'))) {
        throw new Error(`Unresolved workspace dependency in ${manifest.name}.`);
      }
    }
    artifacts.set(manifest.name, {
      ...expected,
      file,
      version: manifest.version,
      dependencies: manifest.dependencies ?? {},
      integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
    });
  }
  return packages.map(pkg => {
    const artifact = artifacts.get(pkg.name);
    if (!artifact) throw new Error(`Missing verified tarball for ${pkg.name}.`);
    return artifact;
  });
}

function verifyIntegrity(artifact, metadata) {
  if (metadata?.version !== artifact.version || metadata.dist?.integrity !== artifact.integrity) {
    throw new Error(`Registry integrity does not match the verified tarball for ${releaseTag(artifact)}.`);
  }
}

async function classify(artifact, operations) {
  const tagged = await operations.hasTag(releaseTag(artifact));
  const metadata = await operations.lookup(artifact.name, artifact.version);
  if (tagged) {
    if (metadata?.version !== artifact.version || !metadata.dist?.integrity) {
      throw new Error(`Git release ${releaseTag(artifact)} is missing valid registry metadata.`);
    }
    return { artifact, mode: 'released', metadata };
  }
  if (metadata) {
    verifyIntegrity(artifact, metadata);
    return { artifact, mode: 'resume', metadata };
  }
  const latest = await operations.lookup(artifact.name, 'latest');
  if (latest && (!semver.valid(latest.version) || semver.gt(latest.version, artifact.version))) {
    throw new Error(`Refusing to publish ${releaseTag(artifact)} below the existing latest version.`);
  }
  const attempt = await operations.attemptIntegrity(artifact);
  if (attempt !== null) {
    if (attempt !== artifact.integrity)
      throw new Error(`Pending publication has different integrity for ${releaseTag(artifact)}.`);
    return { artifact, mode: 'uncertain' };
  }
  if (!latest && !(await operations.packageExists(artifact.name))) return { artifact, mode: 'bootstrap' };
  return { artifact, mode: 'publish' };
}

async function waitForVerifiedVersion(artifact, operations) {
  // Registry scanning can delay publication for minutes. Never retry npm publish
  // just because a read has not observed the accepted version yet.
  for (const interval of [...pollDelays, 0]) {
    const metadata = await operations.lookup(artifact.name, artifact.version);
    if (metadata) {
      verifyIntegrity(artifact, metadata);
      return;
    }
    if (interval) {
      operations.log(`Waiting ${interval / 1000}s for registry visibility of ${releaseTag(artifact)}...`);
      await operations.wait(interval);
    }
  }
  throw new Error(
    `Registry did not make ${releaseTag(artifact)} available after publication. The release attempt remains recorded. Do not retry publication until npm confirms its state.`
  );
}

/** Publishes core first, then adapter. A tagged version is immutable; an untagged existing version is recoverable only by hash. */
export async function releaseArtifacts(artifacts, operations, { dryRun = true } = {}) {
  const [core, adapter] = artifacts;
  if (core?.name !== packages[0].name || adapter?.name !== packages[1].name || artifacts.length !== 2) {
    throw new Error('Release requires the core and adapter in dependency order.');
  }
  const candidates = [];
  for (const artifact of artifacts) candidates.push(await classify(artifact, operations));

  if (!dryRun && candidates.some(candidate => candidate.mode === 'bootstrap')) {
    throw new Error(
      'npm package does not exist yet. Complete the explicitly authorized first publication from the verified tarball, configure Trusted Publishing, and rerun.'
    );
  }
  const [coreCandidate, adapterCandidate] = candidates;
  if (adapterCandidate.mode !== 'released') {
    const range = adapter.dependencies[core.name];
    if (typeof range !== 'string' || !semver.validRange(range) || !semver.satisfies(core.version, range)) {
      throw new Error('Adapter dependency does not accept the verified core version.');
    }
    // Publishing the adapter against a different payload of an already released core would invalidate its tests.
    if (coreCandidate.metadata) verifyIntegrity(core, coreCandidate.metadata);
  }

  for (const candidate of candidates) {
    const { artifact, mode } = candidate;
    operations.log(`${releaseTag(artifact)}: ${mode}${dryRun ? ' (dry run)' : ''}`);
    if (dryRun) continue;

    if (mode === 'publish') {
      await operations.recordAttempt(artifact);
      let submissionError;
      try {
        await operations.publish(artifact);
      } catch (error) {
        // An interrupted CLI can still have sent a valid submission to npm.
        submissionError = error;
        operations.log(
          `npm publish did not report success for ${releaseTag(artifact)}. Checking registry before stopping.`
        );
      }
      try {
        await waitForVerifiedVersion(artifact, operations);
      } catch (verificationError) {
        if (submissionError) throw new Error(verificationError.message, { cause: submissionError });
        throw verificationError;
      }
    } else if (mode === 'resume' || mode === 'uncertain') {
      await waitForVerifiedVersion(artifact, operations);
    }

    if (mode !== 'released') {
      await operations.tag(releaseTag(artifact));
    }
    await operations.githubRelease(artifact);
  }
  return candidates.map(({ artifact, mode }) => ({ name: artifact.name, version: artifact.version, mode }));
}

async function registryLookup(name, version) {
  const url = `${registryUrl}/${encodeURIComponent(name)}${version === undefined ? '' : `/${encodeURIComponent(version)}`}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    let response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(15000), cache: 'no-store' });
    } catch (error) {
      if (attempt === 2) throw new Error(`Registry lookup failed for ${name}@${version}.`, { cause: error });
      await delay(1000 * (attempt + 1));
      continue;
    }
    if (response.status === 404) return null;
    if (response.ok) return response.json();
    if (response.status !== 429 && response.status < 500) {
      throw new Error(`Registry lookup for ${name}@${version} returned HTTP ${response.status}.`);
    }
    await delay(1000 * (attempt + 1));
  }
  throw new Error(`Registry lookup did not succeed for ${name}@${version}.`);
}

function hasTag(tag) {
  const result = spawnSync('git', ['show-ref', '--verify', '--quiet', `refs/tags/${tag}`]);
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  throw new Error(`Unable to check Git tag ${tag}.`);
}

function attemptIntegrity(artifact) {
  const tag = attemptTag(artifact);
  if (!hasTag(tag)) return null;
  const contents = execFileSync('git', ['for-each-ref', '--format=%(contents)', `refs/tags/${tag}`], {
    encoding: 'utf8',
  }).trim();
  if (!/^sha512-[A-Za-z0-9+/=]+$/.test(contents))
    throw new Error(`Invalid release attempt integrity for ${releaseTag(artifact)}.`);
  return contents;
}

function recordAttempt(artifact) {
  const tag = attemptTag(artifact);
  execFileSync('git', ['tag', '-a', tag, '-m', artifact.integrity, process.env.GITHUB_SHA], { stdio: 'inherit' });
  execFileSync('git', ['push', 'origin', `refs/tags/${tag}`], { stdio: 'inherit' });
}

async function githubRelease(artifact) {
  const tag = releaseTag(artifact);
  const repository = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repository || !token) throw new Error('GitHub release requires repository and token context.');
  const url = `https://api.github.com/repos/${repository}/releases`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const existing = await fetch(`${url}/tags/${encodeURIComponent(tag)}`, { headers });
  if (existing.ok) return;
  if (existing.status !== 404) throw new Error(`Unable to check GitHub release ${tag}: HTTP ${existing.status}.`);

  const changelog = await readFile(join(artifact.directory, 'CHANGELOG.md'), 'utf8');
  const heading = `## ${artifact.version}`;
  const lines = changelog.split('\n');
  const start = lines.indexOf(heading);
  if (start === -1) throw new Error(`Missing changelog entry for ${tag}.`);
  const end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  const notes = lines
    .slice(start + 1, end === -1 ? undefined : end)
    .join('\n')
    .trim();
  const created = await fetch(url, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ tag_name: tag, name: tag, body: notes, make_latest: 'false' }),
  });
  if (!created.ok) throw new Error(`GitHub release ${tag} failed: HTTP ${created.status}.`);
}

async function main() {
  const [directory, mode = '--dry-run'] = process.argv.slice(2);
  if (!directory || !['--dry-run', '--publish'].includes(mode)) {
    throw new Error('Usage: node scripts/release/publish.mjs <artifact-directory> [--dry-run|--publish]');
  }
  const dryRun = mode === '--dry-run';
  if (
    !dryRun &&
    (process.env.GITHUB_ACTIONS !== 'true' ||
      process.env.GITHUB_REF !== 'refs/heads/main' ||
      process.env.NPM_RELEASE_ENABLED !== 'true' ||
      !process.env.ACTIONS_ID_TOKEN_REQUEST_URL ||
      !process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)
  ) {
    throw new Error('Live publication requires the gated GitHub Actions main-branch workflow.');
  }
  if (!dryRun) {
    const npmVersion = execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim();
    if (!semver.satisfies(npmVersion, '>=11.5.1') || !semver.satisfies(process.versions.node, '>=22.14.0')) {
      throw new Error('Trusted publishing requires npm 11.5.1+ and Node.js 22.14+');
    }
    if (process.env.NODE_AUTH_TOKEN || process.env.NPM_TOKEN)
      throw new Error('Regular releases use OIDC only. Remove npm tokens from this job.');
  }
  const artifacts = await readArtifacts(directory);
  await releaseArtifacts(
    artifacts,
    {
      hasTag,
      lookup: registryLookup,
      packageExists: async name => Boolean(await registryLookup(name)),
      attemptIntegrity,
      recordAttempt,
      publish: artifact =>
        execFileSync(
          'npm',
          ['publish', artifact.file, '--access', 'public', '--ignore-scripts', '--registry', registryUrl],
          { stdio: 'inherit', timeout: 120_000 }
        ),
      tag: tag => {
        execFileSync('git', ['tag', tag, process.env.GITHUB_SHA], { stdio: 'inherit' });
        execFileSync('git', ['push', 'origin', `refs/tags/${tag}`], { stdio: 'inherit' });
      },
      githubRelease,
      wait: delay,
      log: console.log,
    },
    { dryRun }
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
