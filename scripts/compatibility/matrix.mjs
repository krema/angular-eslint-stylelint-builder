import { readFile, mkdir, writeFile, appendFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import semver from 'semver';

const registry = 'https://registry.npmjs.org/';
const names = { eslint: 'eslint', stylelint: 'stylelint', angular: '@angular/core', cli: '@angular/cli', vite: 'vite' };
const repositoryRoot = resolve(import.meta.dirname, '../..');

export function stableVersions(packument) {
  if (!packument || !packument.versions || typeof packument.versions !== 'object') {
    throw new Error('Missing npm version metadata');
  }
  const versions = Object.keys(packument.versions).filter(
    version => semver.valid(version) && !semver.prerelease(version)
  );
  if (!versions.length) throw new Error(`No stable versions for ${packument.name ?? 'package'}`);
  return versions.sort(semver.compare);
}

export function endpoints(packument) {
  const versions = stableVersions(packument);
  const majors = [...new Set(versions.map(semver.major))].slice(-2);
  if (majors.length !== 2 || majors[1] - majors[0] !== 1) {
    throw new Error(`Current and previous major versions unavailable for ${packument.name ?? 'package'}`);
  }
  return majors.flatMap(major => {
    const line = versions.filter(version => semver.major(version) === major);
    return [...new Set([line[0], line.at(-1)])];
  });
}

export function compatibleNodes(releases, manifests) {
  const available = releases
    .map(release => release.version.replace(/^v/, ''))
    .filter(version => semver.valid(version) && !semver.prerelease(version) && semver.major(version) % 2 === 0)
    .sort(semver.compare);
  const ranges = manifests.map(manifest => manifest.engines?.node ?? '*');
  const compatible = available.filter(version => ranges.every(range => semver.satisfies(version, range)));
  return [...new Set([compatible[0], compatible.at(-1)].filter(Boolean))];
}

function selectedPeerConflict(manifests, selected) {
  for (const manifest of manifests) {
    for (const [peer, range] of Object.entries(manifest.peerDependencies ?? {})) {
      if (selected[peer] && !semver.satisfies(selected[peer], range)) {
        return `${manifest.name}@${manifest.version} requires ${peer}@${range}, selected ${selected[peer]}`;
      }
    }
  }
}

async function getJson(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Metadata request failed (${response.status}): ${url}`);
  return response.json();
}

export function createRegistryLoader(fetchJson = getJson) {
  const cache = new Map();
  return name => {
    if (!cache.has(name)) {
      cache.set(
        name,
        fetchJson(`${registry}${encodeURIComponent(name)}`, { accept: 'application/vnd.npm.install-v1+json' })
      );
    }
    return cache.get(name);
  };
}

async function chooseVersion(load, packageName, range, requiredMajor) {
  const packument = await load(packageName);
  const candidates = stableVersions(packument).filter(
    version =>
      (requiredMajor === undefined || semver.major(version) === requiredMajor) && semver.satisfies(version, range)
  );
  if (!candidates.length) throw new Error(`No stable ${packageName} satisfies ${range}`);
  return candidates.at(-1);
}

async function angularHosts(load, framework, cli) {
  const frameworks = endpoints(framework);
  const clis = endpoints(cli);
  return Promise.all(
    frameworks.map(async version => {
      const major = semver.major(version);
      const frameworkLine = frameworks.filter(candidate => semver.major(candidate) === major);
      const cliLine = clis.filter(candidate => semver.major(candidate) === major);
      if (!cliLine.length) throw new Error(`No Angular CLI for framework ${version}`);
      const cliVersion = version === frameworkLine[0] ? cliLine[0] : cliLine.at(-1);
      const cliMetadata = cli.versions[cliVersion];
      const selected = { [names.angular]: version, [names.cli]: cliVersion };
      for (const dependency of ['@angular-devkit/architect', '@angular-devkit/core']) {
        const range = cliMetadata.dependencies?.[dependency];
        if (!range) throw new Error(`Angular CLI ${cliVersion} lacks ${dependency}`);
        selected[dependency] = await chooseVersion(load, dependency, range);
      }
      // Angular core peers are actual runtime dependencies of an installed Angular project.
      for (const [peer, range] of Object.entries(framework.versions[version].peerDependencies ?? {})) {
        if (framework.versions[version].peerDependenciesMeta?.[peer]?.optional) continue;
        selected[peer] = await chooseVersion(load, peer, range);
      }
      return { host: version, selected };
    })
  );
}

export async function generateCompatibility({ load = createRegistryLoader(), nodeReleases, core, adapter }) {
  if (!Array.isArray(nodeReleases) || !nodeReleases.length || !core || !adapter)
    throw new Error('Missing compatibility data');
  const [eslint, stylelint, angular, cli, vite] = await Promise.all(Object.values(names).map(load));
  const lintVersions = [endpoints(eslint), endpoints(stylelint)];
  const hosts = {
    angular: await angularHosts(load, angular, cli),
    vite: await Promise.all(
      endpoints(vite).map(async host => ({
        host,
        selected: { [names.vite]: host, 'postcss-html': await chooseVersion(load, 'postcss-html', '*') },
      }))
    ),
  };
  const matrix = { angular: [], vite: [] };
  const excluded = [];
  for (const [track, trackHosts] of Object.entries(hosts)) {
    for (const host of trackHosts) {
      for (const eslintVersion of lintVersions[0]) {
        for (const stylelintVersion of lintVersions[1]) {
          const selected = { ...host.selected, [names.eslint]: eslintVersion, [names.stylelint]: stylelintVersion };
          const local = track === 'angular' ? [core, adapter] : [core];
          const remote = await Promise.all(
            Object.entries(selected).map(async ([name, version]) => {
              const metadata = (await load(name)).versions[version];
              if (!metadata) throw new Error(`Missing exact metadata for ${name}@${version}`);
              return metadata;
            })
          );
          const manifests = [...local, ...remote];
          const upstreamConflict = selectedPeerConflict(remote, selected);
          const localConflict = selectedPeerConflict(local, selected);
          const peerConflict = upstreamConflict ?? localConflict;
          const nodes = compatibleNodes(nodeReleases, manifests);
          const description = { track, host: host.host, eslint: eslintVersion, stylelint: stylelintVersion };
          if (peerConflict || !nodes.length) {
            excluded.push({
              ...description,
              reason: peerConflict ?? 'No compatible stable even-major Node.js release',
              bridgeConstraint: Boolean(localConflict && !upstreamConflict),
            });
            continue;
          }
          for (const node of nodes) matrix[track].push({ ...description, node, dependencies: selected });
        }
      }
    }
    if (!matrix[track].length) throw new Error(`No compatible ${track} matrix rows`);
  }
  return {
    matrix,
    excluded,
    endpoints: {
      eslint: lintVersions[0],
      stylelint: lintVersions[1],
      angular: endpoints(angular),
      angularCli: endpoints(cli),
      vite: endpoints(vite),
    },
  };
}

async function main() {
  const [core, adapter, nodeReleases] = await Promise.all([
    readFile(resolve(repositoryRoot, 'packages/lintfuse/package.json'), 'utf8').then(JSON.parse),
    readFile(resolve(repositoryRoot, 'packages/angular-adapter/package.json'), 'utf8').then(JSON.parse),
    getJson('https://nodejs.org/dist/index.json'),
  ]);
  const load = createRegistryLoader();
  const report = await generateCompatibility({ core, adapter, nodeReleases, load });
  // Verify a compatible previously published adapter when its range admits the candidate core.
  const released = await load(adapter.name);
  const releasedVersion = released['dist-tags']?.latest;
  const releasedManifest = released.versions?.[releasedVersion];
  if (!releasedManifest) throw new Error('The existing Angular adapter has no latest registry metadata');
  const releasedRange = releasedManifest.dependencies?.[core.name];
  if (releasedRange && semver.satisfies(core.version, releasedRange)) {
    const candidates = report.matrix.angular.filter(
      row =>
        !selectedPeerConflict([releasedManifest], row.dependencies) &&
        semver.satisfies(row.node, releasedManifest.engines?.node ?? '*')
    );
    if (!candidates.length) {
      throw new Error(
        `Released adapter ${releasedVersion} accepts core ${core.version}, but no supported Angular fixture remains compatible`
      );
    }
    for (const row of new Set([candidates[0], candidates.at(-1)])) row.publishedAdapter = releasedVersion;
    report.releasedAdapter = {
      version: releasedVersion,
      coreRange: releasedRange,
      testedRows: report.matrix.angular.filter(row => row.publishedAdapter).length,
    };
  } else {
    report.releasedAdapter = {
      version: releasedVersion,
      coreRange: releasedRange ?? null,
      testedRows: 0,
      reason: 'Latest released adapter does not depend on the candidate core version',
    };
  }
  const output = resolve(process.argv[2] ?? 'compatibility-report.json');
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify({ generatedAt: new Date().toISOString(), ...report }, null, 2) + '\n');
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(
      process.env.GITHUB_OUTPUT,
      Object.entries(report.matrix)
        .map(([track, rows]) => `${track}=${JSON.stringify({ include: rows })}\n`)
        .join('')
    );
  }
  if (report.excluded.some(row => row.bridgeConstraint)) {
    throw new Error(
      'The rolling upstream support window conflicts with a declared LintFuse peer range. Update or explicitly resolve support before release.'
    );
  }
  console.log(
    `Generated ${report.matrix.angular.length} Angular and ${report.matrix.vite.length} Vite rows; ${report.excluded.length} incompatible combinations. Report: ${output}`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
