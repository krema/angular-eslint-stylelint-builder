import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stableVersions, endpoints, compatibleNodes, generateCompatibility, createRegistryLoader } from './matrix.mjs';

function packument(name, versions, makeMetadata = () => ({})) {
  return {
    name,
    versions: Object.fromEntries(versions.map(version => [version, { name, version, ...makeMetadata(version) }])),
  };
}

const nodeReleases = ['20.19.0', '20.20.0', '21.0.0', '22.12.0', '22.24.0', '24.15.0', '24.24.0'].map(version => ({
  version: `v${version}`,
}));
const core = {
  name: '@krema/lintfuse',
  version: '1.0.0',
  engines: { node: '>=20.19.0' },
  peerDependencies: { eslint: '>=9 <11', stylelint: '>=17 <19' },
};
const adapter = {
  name: '@krema/angular-eslint-stylelint-builder',
  version: '4.0.0',
  peerDependencies: { '@angular/cli': '>=21 <23', '@angular-devkit/core': '>=21 <23' },
};
const angularVersions = ['21.0.0', '21.2.34', '22.0.0', '22.3.2'];
const architectVersion = version =>
  `0.${version.split('.')[0]}${version.split('.')[1].padStart(2, '0')}.${version.split('.')[2]}`;
const makeRegistry = () => ({
  eslint: packument('eslint', ['8.9.9', '9.0.0', '9.39.5', '10.0.0', '10.17.0', '11.0.0-alpha.1'], version => ({
    engines: { node: version.startsWith('10.') ? '^20.19.0 || ^22.13.0 || >=24' : '>=18.18.0' },
  })),
  stylelint: packument('stylelint', ['17.0.0', '17.16.0', '18.0.0', '18.3.0'], version => ({
    engines: { node: version.startsWith('18.') ? '^22.22.2 || ^24.15.0' : '>=20.19.0' },
  })),
  vite: packument('vite', ['7.0.0', '7.3.8', '8.0.0', '8.4.6'], () => ({ engines: { node: '^20.19.0 || >=22.12.0' } })),
  '@angular/core': packument('@angular/core', angularVersions),
  '@angular/cli': packument('@angular/cli', angularVersions, version => ({
    dependencies: { '@angular-devkit/core': version, '@angular-devkit/architect': architectVersion(version) },
  })),
  '@angular-devkit/core': packument('@angular-devkit/core', angularVersions),
  '@angular-devkit/architect': packument('@angular-devkit/architect', angularVersions.map(architectVersion)),
  'postcss-html': packument('postcss-html', ['1.8.0']),
});
const loadFrom = data => async name => {
  assert.ok(data[name], `Unexpected mock metadata for ${name}`);
  return data[name];
};

test('latest stable version in each of the current and previous majors excludes prereleases and sorts semantically', () => {
  const metadata = packument('tool', ['11.0.0-next.1', '10.2.0', '9.10.0', '10.0.0', '9.0.0', '8.9.0']);
  assert.deepEqual(endpoints(metadata), ['9.10.0', '10.2.0']);
  assert.deepEqual(endpoints(packument('tool', ['9.0.0', '10.0.0'])), ['9.0.0', '10.0.0']);
  assert.throws(() => stableVersions({ name: 'empty', versions: {} }), /No stable versions/);
  assert.throws(() => endpoints(packument('tool', ['8.0.0', '10.0.0'])), /previous major/);
});

test('Node selection uses latest compatible patches of boundary even majors and deduplicates endpoints', () => {
  assert.deepEqual(
    compatibleNodes(nodeReleases, [{ engines: { node: '^20.19.0 || ^22.13.0' } }, { engines: { node: '>=22.22.2' } }]),
    ['22.24.0']
  );
  assert.deepEqual(compatibleNodes(nodeReleases, [{ engines: { node: '^20.19.0 || >=24.0.0' } }]), [
    '20.20.0',
    '24.24.0',
  ]);
  assert.deepEqual(compatibleNodes(nodeReleases, [{ engines: { node: '>=28' } }]), []);
});

test('generator produces separate full Cartesian latest-major tracks with actual Angular DevKit versions', async () => {
  const report = await generateCompatibility({ load: loadFrom(makeRegistry()), nodeReleases, core, adapter });
  assert.equal(report.matrix.angular.length, 16);
  assert.equal(report.matrix.vite.length, 16);
  assert.equal(report.excluded.length, 0);
  assert.equal(
    new Set(report.matrix.angular.map(row => JSON.stringify([row.host, row.eslint, row.stylelint, row.node]))).size,
    16
  );
  assert.ok(
    report.matrix.angular.every(
      row => row.dependencies['@angular-devkit/architect'] === architectVersion(row.dependencies['@angular/cli'])
    )
  );
  assert.ok(report.matrix.vite.every(row => row.dependencies.vite === row.host && !row.dependencies['@angular/cli']));
  assert.ok(
    report.matrix.angular
      .filter(row => row.stylelint.startsWith('18.'))
      .every(row => ['22.24.0', '24.24.0'].includes(row.node))
  );
});

test('invalid peer intersections are recorded rather than silently omitted', async () => {
  const registry = makeRegistry();
  registry.stylelint.versions['18.3.0'].peerDependencies = { eslint: '^10' };
  const report = await generateCompatibility({ load: loadFrom(registry), nodeReleases, core, adapter });
  assert.equal(report.excluded.length, 4);
  assert.ok(report.excluded.every(row => row.reason.includes('requires eslint@^10') && !row.bridgeConstraint));
  const outdated = { ...core, peerDependencies: { ...core.peerDependencies, stylelint: '^17' } };
  const result = await generateCompatibility({ load: loadFrom(registry), nodeReleases, core: outdated, adapter });
  assert.ok(result.excluded.some(row => row.bridgeConstraint));
});

test('missing metadata and empty compatibility fail instead of returning a green empty matrix', async () => {
  const registry = makeRegistry();
  registry.eslint.versions = {};
  await assert.rejects(
    generateCompatibility({ load: loadFrom(registry), nodeReleases, core, adapter }),
    /No stable versions/
  );
  await assert.rejects(
    generateCompatibility({
      load: loadFrom(makeRegistry()),
      nodeReleases,
      core: { ...core, engines: { node: '>=28' } },
      adapter,
    }),
    /No compatible angular matrix/
  );
});

test('registry loader caches exact package metadata requests across cells', async () => {
  let requests = 0;
  const load = createRegistryLoader(async url => {
    requests++;
    return { url };
  });
  const [a, b] = await Promise.all([load('@angular/cli'), load('@angular/cli')]);
  assert.equal(requests, 1);
  assert.equal(a, b);
  assert.ok(a.url.endsWith('%40angular%2Fcli'));
});
