import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { publint } from 'publint';

const artifacts = resolve(process.argv[2] ?? 'packages-artifact');
const evidence = process.argv[3] ? resolve(process.argv[3]) : undefined;
const checksums = new Map(
  (await readFile(join(artifacts, 'SHA256SUMS'), 'utf8'))
    .trim()
    .split(/\r?\n/)
    .map(line => {
      const match = /^([a-f0-9]{64}) [ *](?:\.\/)?([\w@.-]+\.tgz)$/.exec(line);
      assert.ok(match, 'Malformed release checksum manifest');
      return [match[2], match[1]];
    })
);
assert.equal(checksums.size, 2);
const root = await mkdtemp(join(tmpdir(), 'lintfuse-quality-'));
const coreName = '@krema/lintfuse';
const adapterName = '@krema/angular-eslint-stylelint-builder';
const windows = process.platform === 'win32';

function run(command, args, cwd, expected = 0) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, GITHUB_ACTIONS: 'false', GITHUB_STEP_SUMMARY: '', FORCE_COLOR: '0' },
    shell: windows && command === 'npm',
  });
  if (result.error) throw result.error;
  assert.equal(result.status, expected, `${command} ${args.join(' ')}\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}

async function checkTarball(prefix, name, directory, entrypoints) {
  const filenames = (await readdir(artifacts)).filter(file => file.startsWith(prefix) && file.endsWith('.tgz'));
  assert.equal(filenames.length, 1);
  const tarball = join(artifacts, filenames[0]);
  assert.equal(
    createHash('sha256')
      .update(await readFile(tarball))
      .digest('hex'),
    checksums.get(filenames[0]),
    'Verified tarball checksum mismatch'
  );
  const target = join(root, directory);
  await mkdir(target);
  run('tar', ['-xzf', tarball, '-C', target], root);
  const pkgDir = join(target, 'package');
  const manifest = JSON.parse(await readFile(join(pkgDir, 'package.json'), 'utf8'));
  assert.equal(manifest.name, name);
  assert.equal(manifest.author, 'krema');
  assert.equal(manifest.license, 'MIT');
  assert.equal(manifest.repository.directory, `packages/${directory}`);
  assert.equal(manifest.type, 'module');
  for (const filename of ['LICENSE', 'README.md', 'CHANGELOG.md', ...entrypoints]) {
    await readFile(join(pkgDir, filename));
  }
  assert.equal(manifest.private, undefined);
  for (const script of ['preinstall', 'install', 'postinstall']) assert.equal(manifest.scripts?.[script], undefined);
  if (name === coreName) {
    const cli = await readFile(join(pkgDir, manifest.bin.lintfuse), 'utf8');
    assert.ok(cli.startsWith('#!/usr/bin/env node'));
  } else {
    assert.ok(!manifest.dependencies[coreName].startsWith('workspace:'));
  }
  const result = await publint({ pkgDir });
  assert.deepEqual(result.messages, [], `${name} package validation failed: ${JSON.stringify(result.messages)}`);
  console.log(`Validated packed ${name}@${manifest.version}`);
  return { manifest, tarball };
}

async function ownedRuntimeNames(directory, names) {
  const seen = new Set();
  async function visit(name, from) {
    if (seen.has(name)) return;
    seen.add(name);
    const require = createRequire(from);
    let manifestPath;
    try {
      manifestPath = require.resolve(`${name}/package.json`);
    } catch {
      // Packages may encapsulate their metadata in exports; walk from their actual entry point.
      let current = resolve(require.resolve(name), '..');
      for (;;) {
        try {
          const candidate = JSON.parse(await readFile(join(current, 'package.json'), 'utf8'));
          if (candidate.name === name) {
            manifestPath = join(current, 'package.json');
            break;
          }
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
        const parent = resolve(current, '..');
        if (parent === current) throw new Error(`Missing runtime metadata for ${name}`);
        current = parent;
      }
    }
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    for (const dependency of Object.keys(manifest.dependencies ?? {})) await visit(dependency, manifestPath);
  }
  for (const name of names) await visit(name, join(directory, 'package.json'));
  return seen;
}

async function auditConsumer(directory, core, adapter) {
  const audit = spawnSync('npm', ['audit', '--omit=dev', '--json'], {
    cwd: directory,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  if (audit.error) throw audit.error;
  assert.ok(audit.status === 0 || audit.status === 1, 'Consumer audit failed to execute');
  const details = JSON.parse(audit.stdout);
  assert.ok(
    details.metadata?.vulnerabilities && details.vulnerabilities && !details.error,
    'Incomplete consumer audit'
  );
  const owned = await ownedRuntimeNames(directory, [coreName, ...(adapter ? [adapterName] : [])]);
  const ownFindings = Object.keys(details.vulnerabilities).filter(name => owned.has(name));
  await writeFile(
    join(evidence, adapter ? 'adapter-consumer-audit.json' : 'core-consumer-audit.json'),
    JSON.stringify(
      {
        ownFindings,
        upstreamPeerFindings: Object.keys(details.vulnerabilities).filter(name => !owned.has(name)),
        audit: details,
      },
      null,
      2
    )
  );
  assert.deepEqual(ownFindings, [], 'Vulnerable LintFuse-owned runtime dependency');
  console.log(
    `Consumer audit: ${Object.keys(details.vulnerabilities).length} packages with advisory findings; none in LintFuse-owned runtime dependencies.`
  );
}

async function consumer(directory, core, adapter, eslint) {
  await mkdir(directory);
  const asFile = artifact => `file:${artifact.tarball.replaceAll('\\', '/')}`;
  const dependencies = {
    [coreName]: asFile(core),
    eslint,
    stylelint: '18.3.0',
    ...(adapter && {
      [adapterName]: asFile(adapter),
      '@angular-devkit/core': '21.2.34',
      '@angular-devkit/architect': '0.2102.34',
    }),
  };
  await writeFile(
    join(directory, 'package.json'),
    JSON.stringify(
      {
        name: adapter ? 'lintfuse-adapter-consumer' : 'lintfuse-core-consumer',
        version: '1.0.0',
        type: 'module',
        private: true,
        dependencies,
        devDependencies: { typescript: '5.9.3', '@types/node': '22.16.5' },
      },
      null,
      2
    )
  );
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--strict-peer-deps'], directory);
  await writeFile(
    join(directory, 'consumer.ts'),
    `import { runLint, exitCode, formatReport } from '${coreName}';
import type { LintOptions, LintRunResult } from '${coreName}';
const options: LintOptions = { root: '.', format: 'json' };
const result: LintRunResult = await runLint(options);
const code: number = exitCode(result);
const output: string = await formatReport(result, 'json');
${adapter ? `\nimport adapterBuilder, { builder } from '${adapterName}';\nimport type { BuilderOptions } from '${adapterName}';\nconst adapterOptions: BuilderOptions = { format: 'json' };\nvoid [adapterBuilder, builder, adapterOptions];` : ''}
void [code, output];\n`
  );
  await writeFile(
    join(directory, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        strict: true,
        noEmit: true,
      },
      include: ['consumer.ts'],
    })
  );
  run(process.execPath, [join(directory, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.json'], directory);
  await writeFile(
    join(directory, 'eslint.config.mjs'),
    "export default [{files:['src/**/*.js'],rules:{'no-debugger':'error'}}];\n"
  );
  await writeFile(join(directory, 'stylelint.config.mjs'), "export default {rules:{'color-no-invalid-hex':true}};\n");
  await mkdir(join(directory, 'src'));
  await writeFile(join(directory, 'src', 'ü.js'), 'debugger;\r\n');
  await writeFile(join(directory, 'src', 'theme.css'), '.x { color: #zzzzzz; }\r\n');
  assert.match(
    run('npm', ['exec', '--', 'lintfuse', '--version'], directory),
    new RegExp(`^${core.manifest.version.replaceAll('.', '\\.')}\\s*$`)
  );
  assert.match(run('npm', ['exec', '--', 'lintfuse', '--help'], directory), /Usage: lintfuse/);
  const broken = run('npm', ['exec', '--', 'lintfuse', '--format', 'pretty'], directory, 1);
  assert.match(broken, /no-debugger/);
  assert.match(broken, /color-no-invalid-hex/);
  assert.match(broken, /ü\.js/);
  await writeFile(join(directory, 'src', 'ü.js'), 'export const value = 1;\r\n');
  await writeFile(join(directory, 'src', 'theme.css'), '.x { color: #123456; }\r\n');
  const clean = run('npm', ['exec', '--', 'lintfuse', '--format', 'pretty'], directory);
  assert.match(clean, /Linting passed/);
  console.log(broken, clean);
  if (evidence) {
    await auditConsumer(directory, core, adapter);
    const sbom = run('npm', ['sbom', '--sbom-format=cyclonedx', '--omit=dev'], directory);
    const parsed = JSON.parse(sbom);
    assert.equal(parsed.bomFormat, 'CycloneDX');
    assert.ok(parsed.components.some(component => component.name === 'lintfuse' || component.name === coreName));
    await writeFile(join(evidence, adapter ? 'adapter-consumer.cdx.json' : 'core-consumer.cdx.json'), sbom);
  }
  console.log(`TypeScript and CLI consumer verified with ESLint ${eslint} on ${process.platform}.`);
}

try {
  if (evidence) await mkdir(evidence, { recursive: true });
  const core = await checkTarball('krema-lintfuse-', coreName, 'lintfuse', [
    'dist/index.d.ts',
    'dist/index.js',
    'dist/cli.js',
  ]);
  const adapter = await checkTarball('krema-angular-eslint-stylelint-builder-', adapterName, 'angular-adapter', [
    'dist/index.d.ts',
    'dist/index.js',
    'dist/schema.json',
    'builders.json',
  ]);
  if (process.platform === 'linux' || evidence) {
    await consumer(join(root, 'core consumer'), core, undefined, '9.39.5');
  }
  await consumer(join(root, 'adapter consumer'), core, adapter, '10.17.0');
} finally {
  await rm(root, { recursive: true, force: true });
}
