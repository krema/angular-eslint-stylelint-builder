import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { readArtifacts, releaseArtifacts } from './publish.mjs';

const core = {
  name: '@krema/lintfuse',
  directory: 'packages/lintfuse',
  version: '1.0.0',
  integrity: 'sha512-core',
  dependencies: {},
};
const adapter = {
  name: '@krema/angular-eslint-stylelint-builder',
  directory: 'packages/angular-adapter',
  version: '4.0.0',
  integrity: 'sha512-adapter',
  dependencies: { [core.name]: '^1.0.0' },
};
const artifacts = [core, adapter];
const tag = artifact => `${artifact.name}@${artifact.version}`;

function makeOperations({ published = [], tags = [], missingPackages = [], attempts = [] } = {}) {
  const trace = [];
  const registry = new Map(
    published.map(artifact => [tag(artifact), { version: artifact.version, dist: { integrity: artifact.integrity } }])
  );
  const gitTags = new Set(tags.map(tag));
  const pending = new Map(attempts.map(artifact => [tag(artifact), artifact.integrity]));
  const operations = {
    hasTag: value => gitTags.has(value),
    packageExists: name => !missingPackages.includes(name),
    attemptIntegrity: artifact => pending.get(tag(artifact)) ?? null,
    recordAttempt: artifact => pending.set(tag(artifact), artifact.integrity),
    lookup: (name, version) => registry.get(`${name}@${version}`) ?? null,
    publish: artifact => {
      trace.push(`publish ${tag(artifact)}`);
      registry.set(tag(artifact), { version: artifact.version, dist: { integrity: artifact.integrity } });
    },
    tag: value => {
      trace.push(`tag ${value}`);
      gitTags.add(value);
    },
    githubRelease: artifact => trace.push(`release ${tag(artifact)}`),
    wait: () => undefined,
    log: () => undefined,
  };
  return { trace, operations, registry, gitTags, pending };
}

const execute = (operations, selected = artifacts) => releaseArtifacts(selected, operations, { dryRun: false });

test('dry run queries candidates but does not publish or create tags', async () => {
  const { operations, trace } = makeOperations();
  assert.deepEqual(
    (await releaseArtifacts(artifacts, operations)).map(result => result.mode),
    ['publish', 'publish']
  );
  assert.deepEqual(trace, []);
});

test('fresh publication verifies the core before publishing the adapter', async () => {
  const { operations, trace } = makeOperations();
  const lookup = operations.lookup;
  operations.lookup = (name, version) => {
    const result = lookup(name, version);
    if (result) trace.push(`verify ${name}@${version}`);
    return result;
  };
  await execute(operations);
  assert.deepEqual(trace, [
    `publish ${tag(core)}`,
    `verify ${tag(core)}`,
    `tag ${tag(core)}`,
    `release ${tag(core)}`,
    `publish ${tag(adapter)}`,
    `verify ${tag(adapter)}`,
    `tag ${tag(adapter)}`,
    `release ${tag(adapter)}`,
  ]);
});

test('partial publication resumes after registry confirms the interrupted adapter submission', async () => {
  const { operations, trace, registry, pending } = makeOperations();
  const publish = operations.publish;
  operations.publish = artifact => {
    if (artifact === adapter) throw new Error('npm unavailable');
    publish(artifact);
  };
  await assert.rejects(execute(operations), /Registry did not make/);
  assert.ok(pending.has(tag(adapter)));
  registry.set(tag(adapter), { version: adapter.version, dist: { integrity: adapter.integrity } });
  operations.publish = publish;
  trace.length = 0;
  await execute(operations);
  assert.deepEqual(trace, [`release ${tag(core)}`, `tag ${tag(adapter)}`, `release ${tag(adapter)}`]);
});

test('never resubmits an uncertain earlier release until npm confirms its state', async () => {
  const { operations, trace } = makeOperations({ attempts: [core] });
  assert.equal((await releaseArtifacts(artifacts, operations))[0].mode, 'uncertain');
  await assert.rejects(execute(operations), /Do not retry publication/);
  assert.deepEqual(trace, []);
});

test('refuses different candidate bytes for a pending release', async () => {
  const { operations, trace } = makeOperations({ attempts: [{ ...core, integrity: 'sha512-different' }] });
  await assert.rejects(execute(operations), /Pending publication has different integrity/);
  assert.deepEqual(trace, []);
});

test('an uncreated package requires explicit initial npm bootstrap before live publication', async () => {
  const { operations, trace } = makeOperations({ missingPackages: [core.name] });
  assert.equal((await releaseArtifacts(artifacts, operations))[0].mode, 'bootstrap');
  await assert.rejects(execute(operations), /Complete the explicitly authorized first publication/);
  assert.deepEqual(trace, []);
});

test('record the verified integrity before invoking npm publish', async () => {
  const { operations, pending, trace } = makeOperations();
  const publish = operations.publish;
  operations.publish = artifact => {
    assert.equal(pending.get(tag(artifact)), artifact.integrity);
    publish(artifact);
  };
  await execute(operations);
  assert.ok(trace.includes(`publish ${tag(core)}`));
});

test('allows delayed registry visibility and verifies a submission even when npm exits with an error', async () => {
  const { operations, trace, registry } = makeOperations();
  const intervals = [];
  let pending;
  operations.publish = artifact => {
    trace.push(`publish ${tag(artifact)}`);
    pending = artifact;
    throw new Error('transport disconnected');
  };
  operations.wait = interval => {
    intervals.push(interval);
    if (interval >= 20_000)
      registry.set(tag(pending), { version: pending.version, dist: { integrity: pending.integrity } });
  };
  await execute(operations);
  assert.deepEqual(intervals, [5000, 10000, 20000, 5000, 10000, 20000]);
  assert.deepEqual(
    trace.filter(value => value.startsWith('publish ')),
    [`publish ${tag(core)}`, `publish ${tag(adapter)}`]
  );
});

test('recovers published version with missing tag if integrity matches', async () => {
  const { operations, trace } = makeOperations({ published: [core] });
  assert.deepEqual(
    (await execute(operations)).map(result => result.mode),
    ['resume', 'publish']
  );
  assert.ok(!trace.includes(`publish ${tag(core)}`));
  assert.ok(trace.includes(`tag ${tag(core)}`));
});

test('rejects a conflicting untagged registry version before publishing any package', async () => {
  const { operations, trace } = makeOperations({ published: [{ ...adapter, integrity: 'sha512-conflict' }] });
  await assert.rejects(execute(operations), /Registry integrity does not match/);
  assert.deepEqual(trace, []);
});

test('an adapter-only release uses the already published core if integrity matches', async () => {
  const { operations, trace } = makeOperations({ published: [core], tags: [core] });
  assert.deepEqual(
    (await execute(operations)).map(result => result.mode),
    ['released', 'publish']
  );
  assert.deepEqual(trace, [
    `release ${tag(core)}`,
    `publish ${tag(adapter)}`,
    `tag ${tag(adapter)}`,
    `release ${tag(adapter)}`,
  ]);
});

test('an adapter release refuses a different payload for the supposedly tested core', async () => {
  const { operations, trace } = makeOperations({
    published: [{ ...core, integrity: 'sha512-conflict' }],
    tags: [core],
  });
  await assert.rejects(execute(operations), /Registry integrity does not match/);
  assert.deepEqual(trace, []);
});

test('a core-only release preserves immutable previously tagged adapter versions', async () => {
  const { operations, trace } = makeOperations({
    published: [{ ...adapter, integrity: 'sha512-old-adapter' }],
    tags: [adapter],
  });
  await execute(operations);
  assert.deepEqual(trace, [
    `publish ${tag(core)}`,
    `tag ${tag(core)}`,
    `release ${tag(core)}`,
    `release ${tag(adapter)}`,
  ]);
});

test('a publication that produces a wrong registry integrity prevents adapter publication', async () => {
  const { operations, trace, registry } = makeOperations();
  operations.publish = artifact => {
    trace.push(`publish ${tag(artifact)}`);
    registry.set(tag(artifact), { version: artifact.version, dist: { integrity: 'sha512-bad' } });
  };
  await assert.rejects(execute(operations), /Registry integrity does not match/);
  assert.deepEqual(trace, [`publish ${tag(core)}`]);
});

test('adapter publication requires a compatible declared dependency', async () => {
  const { operations, trace } = makeOperations();
  await assert.rejects(
    execute(operations, [core, { ...adapter, dependencies: { [core.name]: '^2.0.0' } }]),
    /does not accept/
  );
  assert.deepEqual(trace, []);
});

test('registry lookup failure is not mistaken for an unpublished version', async () => {
  const { operations, trace } = makeOperations();
  operations.lookup = () => {
    throw new Error('registry unreachable');
  };
  await assert.rejects(execute(operations), /registry unreachable/);
  assert.deepEqual(trace, []);
});

test('publication stops if the core does not become available in the registry', async () => {
  const { operations, trace } = makeOperations();
  operations.publish = artifact => trace.push(`publish ${tag(artifact)}`);
  await assert.rejects(execute(operations), /Registry did not make/);
  assert.deepEqual(trace, [`publish ${tag(core)}`]);
});

test('an existing Git tag with missing registry version prevents publication', async () => {
  const { operations, trace } = makeOperations({ tags: [core] });
  await assert.rejects(execute(operations), /missing valid registry metadata/);
  assert.deepEqual(trace, []);
});

test('outdated version cannot replace a newer registry latest version', async () => {
  const { operations, trace } = makeOperations();
  operations.lookup = (name, version) => (name === core.name && version === 'latest' ? { version: '2.0.0' } : null);
  await assert.rejects(execute(operations), /below the existing latest version/);
  assert.deepEqual(trace, []);
});

test('reject missing or modified verification artifacts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'lintfuse-release-test-'));
  try {
    const artifactDirectory = join(root, 'artifacts');
    await mkdir(artifactDirectory);
    const lines = [];
    for (const artifact of artifacts) {
      const source = join(root, artifact.directory);
      await mkdir(source, { recursive: true });
      const manifest = JSON.stringify({
        name: artifact.name,
        version: artifact.version,
        dependencies: artifact.dependencies,
      });
      await writeFile(join(source, 'package.json'), manifest);
      const packageDirectory = join(source, 'package');
      await mkdir(packageDirectory);
      await writeFile(join(packageDirectory, 'package.json'), manifest);
      const filename = `${artifact.name.slice(1).replace('/', '-')}-${artifact.version}.tgz`;
      const file = join(artifactDirectory, filename);
      execFileSync('tar', ['-czf', file, '-C', source, 'package']);
      lines.push(
        `${createHash('sha256')
          .update(await readFile(file))
          .digest('hex')}  ./${filename}`
      );
    }
    const manifestFile = join(artifactDirectory, 'SHA256SUMS');
    await writeFile(manifestFile, `${lines.join('\n')}\n`);
    assert.deepEqual(
      (await readArtifacts(artifactDirectory, root)).map(artifact => artifact.name),
      [core.name, adapter.name]
    );
    await writeFile(manifestFile, `${'0'.repeat(64)}${lines[0].slice(64)}\n${lines[1]}\n`);
    await assert.rejects(readArtifacts(artifactDirectory, root), /Checksum mismatch/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
