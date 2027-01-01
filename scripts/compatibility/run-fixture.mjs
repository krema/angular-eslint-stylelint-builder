import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFile, cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const coreName = '@krema/lintfuse';
const adapterName = '@krema/angular-eslint-stylelint-builder';
const fixtures = resolve(import.meta.dirname, 'fixtures');

function run(command, args, cwd, expected = 0, environment = {}) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, FORCE_COLOR: '0', GITHUB_ACTIONS: 'false', GITHUB_STEP_SUMMARY: '', ...environment },
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== expected) {
    throw new Error(
      `${command} ${args.join(' ')} exited ${result.status}, expected ${expected}\n${result.stdout}\n${result.stderr}`
    );
  }
  return result;
}

async function showOutput(label, result) {
  const output = [result.stdout, result.stderr].filter(Boolean).join('\n').trim();
  assert.match(output, /🔎 LintFuse/, 'Expected actual pretty terminal output');
  console.log(`\n--- ${label} (exit ${result.status}) ---\n${output}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `### ${label} (exit ${result.status})\n\n\`\`\`text\n${output}\n\`\`\`\n\n`);
  }
  return output;
}

async function findTarball(directory, prefix) {
  const matches = (await readdir(directory)).filter(
    filename => filename.startsWith(prefix) && filename.endsWith('.tgz')
  );
  assert.equal(matches.length, 1, `Expected one ${prefix} tarball in ${directory}`);
  return resolve(directory, matches[0]);
}

function installedPackage(root, name) {
  return readFile(join(root, 'node_modules', ...name.split('/'), 'package.json'), 'utf8').then(JSON.parse);
}

function checkReport(report, expectedRules) {
  const serialized = JSON.stringify(report);
  for (const rule of expectedRules) assert.ok(serialized.includes(rule), `Expected ${rule} in report: ${serialized}`);
  for (const rule of ['no-debugger', 'color-no-invalid-hex']) {
    if (!expectedRules.includes(rule))
      assert.ok(!serialized.includes(rule), `Unexpected ${rule} in report: ${serialized}`);
  }
}

async function writeSources(directory, bad, embedded = false) {
  await writeFile(join(directory, 'src', 'main.js'), bad ? 'debugger;\n' : 'export const value = 1;\n');
  await writeFile(
    join(directory, 'src', 'style.css'),
    bad ? '.example { color: #zzzzzz; }\n' : '.example { color: #123456; }\n'
  );
  if (embedded) {
    await writeFile(
      join(directory, 'src', 'App.vue'),
      `<template><div>Example</div></template>\n<style>.example { color: ${bad ? '#zzzzzz' : '#123456'}; }</style>\n`
    );
  }
}

async function runFixture(row, manager, artifactDirectory, publishedAdapter) {
  const directory = await mkdtemp(join(tmpdir(), 'lintfuse-compat-'));
  try {
    const coreTarball = await findTarball(artifactDirectory, 'krema-lintfuse-');
    const dependencies = { ...row.dependencies, [coreName]: `file:${coreTarball}` };
    if (row.track === 'angular') {
      dependencies[adapterName] =
        publishedAdapter ?? `file:${await findTarball(artifactDirectory, 'krema-angular-eslint-stylelint-builder-')}`;
    }
    const manifest = {
      name: 'lintfuse-consumer',
      private: true,
      type: 'module',
      version: '1.0.0',
      devDependencies: dependencies,
    };
    if (manager === 'pnpm' && row.track === 'angular') {
      // Make the dependency resolve to the tested tarball when the core has not been published yet.
      manifest.pnpm = { overrides: { [`${adapterName}>${coreName}`]: dependencies[coreName] } };
    }
    await writeFile(join(directory, 'package.json'), JSON.stringify(manifest, null, 2));
    await mkdir(join(directory, 'src'));
    await cp(join(fixtures, 'eslint.config.mjs'), join(directory, 'eslint.config.mjs'));
    await cp(
      join(fixtures, row.track === 'vite' ? 'stylelint-vite.config.mjs' : 'stylelint.config.mjs'),
      join(directory, 'stylelint.config.mjs')
    );
    await cp(
      join(fixtures, row.track === 'angular' ? 'angular.json' : 'vite.config.mjs'),
      join(directory, row.track === 'angular' ? 'angular.json' : 'vite.config.mjs')
    );
    console.log(
      `Installing ${row.track} ${row.host}, ESLint ${row.eslint}, Stylelint ${row.stylelint}, Node ${row.node}, ${manager}`
    );
    const args =
      manager === 'pnpm'
        ? ['install', '--strict-peer-dependencies', '--ignore-scripts', '--no-frozen-lockfile']
        : ['install', '--strict-peer-deps', '--ignore-scripts', '--no-audit', '--no-fund'];
    run(manager, args, directory);
    assert.equal(process.versions.node, row.node, 'Unexpected Node.js version');
    for (const [name, version] of Object.entries(row.dependencies)) {
      assert.equal((await installedPackage(directory, name)).version, version, `Unexpected ${name} version`);
    }
    const core = await installedPackage(directory, coreName);
    if (publishedAdapter)
      assert.equal(
        (await installedPackage(directory, adapterName)).version,
        publishedAdapter,
        'Unexpected published adapter version'
      );
    if (row.track === 'angular') {
      const require = createRequire(join(directory, 'node_modules', ...adapterName.split('/'), 'package.json'));
      const resolvedCoreManifest = await realpath(require.resolve(`${coreName}/package.json`));
      const directCoreManifest = await realpath(
        join(directory, 'node_modules', ...coreName.split('/'), 'package.json')
      );
      const coreFromAdapter = JSON.parse(await readFile(resolvedCoreManifest, 'utf8'));
      assert.equal(coreFromAdapter.version, core.version, 'Adapter resolved a different core version');
      assert.equal(resolvedCoreManifest, directCoreManifest, 'Adapter must resolve the same tested core artifact');
    }
    const cli = join(directory, 'node_modules', '.bin', 'lintfuse');
    const ng = join(directory, 'node_modules', '.bin', 'ng');
    const lint = async (expected, rules, adapterOnly = false) => {
      if (row.track === 'angular') {
        await rm(join(directory, 'lint-report.json'), { force: true });
        run(ng, ['lint', 'app'], directory, expected);
        checkReport(JSON.parse(await readFile(join(directory, 'lint-report.json'), 'utf8')), rules);
        if (!publishedAdapter && !adapterOnly)
          checkReport(JSON.parse(run(cli, ['--format', 'json'], directory, expected).stdout), rules);
      } else {
        const result = run(cli, ['--format', 'json'], directory, expected);
        const report = JSON.parse(result.stdout);
        checkReport(report, rules);
        if (rules.includes('color-no-invalid-hex'))
          assert.ok(JSON.stringify(report).includes('App.vue'), 'Configured embedded stylesheet missing from report');
      }
    };
    const preview = async (label, expected) => {
      let result;
      if (row.track === 'angular') {
        const configPath = join(directory, 'angular.json');
        const original = await readFile(configPath, 'utf8');
        const config = JSON.parse(original);
        const options = config.projects.app.architect.lint.options;
        options.format = 'pretty';
        delete options.outputFile;
        try {
          await writeFile(configPath, JSON.stringify(config));
          result = run(ng, ['lint', 'app'], directory, expected);
        } finally {
          await writeFile(configPath, original);
        }
      } else {
        result = run(cli, ['--format', 'pretty'], directory, expected);
      }
      return showOutput(`${row.track} ${row.host} · ${manager} · ${label}`, result);
    };
    await writeSources(directory, false, row.track === 'vite');
    await lint(0, []);
    assert.match(await preview('Clean project', 0), /Linting passed/);
    await writeSources(directory, true, row.track === 'vite');
    await lint(1, ['no-debugger', 'color-no-invalid-hex']);
    const findings = await preview('Lint findings', 1);
    assert.match(findings, /no-debugger/);
    assert.match(findings, /color-no-invalid-hex/);
    assert.match(findings, /Linting failed/);
    if (row.track === 'vite') {
      const fallback = run(cli, ['--format', 'json', '--stylelint-files', 'src/App.vue'], directory, 1);
      const report = JSON.parse(fallback.stdout);
      checkReport(report, ['no-debugger', 'color-no-invalid-hex']);
      assert.ok(JSON.stringify(report).includes('App.vue'));
      const sarif = JSON.parse(run(cli, ['--format', 'sarif'], directory, 1).stdout);
      assert.equal(sarif.version, '2.1.0');
      assert.ok(sarif.runs.flatMap(linter => linter.results).some(finding => finding.ruleId === 'no-debugger'));
      const junit = run(cli, ['--format', 'junit'], directory, 1).stdout;
      assert.match(junit, /<testsuites[\s>]/);
      assert.match(junit, /<failure>.*no-debugger/);
      const summaryPath = join(directory, 'github-summary.md');
      const github = run(cli, ['--format', 'json', '--github-actions'], directory, 1, {
        GITHUB_STEP_SUMMARY: summaryPath,
      });
      checkReport(JSON.parse(github.stdout), ['no-debugger', 'color-no-invalid-hex']);
      assert.match(github.stderr, /::error [^\n]*no-debugger/);
      assert.match(await readFile(summaryPath, 'utf8'), /## LintFuse/);
    }
    // Prove the Angular adapter retains explicit empty-pattern skip semantics.
    if (row.track === 'angular') {
      const config = JSON.parse(await readFile(join(directory, 'angular.json'), 'utf8'));
      config.projects.app.architect.lint.options.stylelintFilePatterns = [];
      await writeFile(join(directory, 'angular.json'), JSON.stringify(config));
      await lint(1, ['no-debugger'], true);
      assert.match(await preview('Stylelint explicitly skipped', 1), /⏭️ Stylelint/);
    }
    // Malformed config must fail rather than be reported as a successful clean run.
    await writeFile(join(directory, 'eslint.config.mjs'), 'export default [;\n');
    const broken = spawnSync(
      row.track === 'angular' ? ng : cli,
      row.track === 'angular' ? ['lint', 'app'] : ['--format', 'json'],
      { cwd: directory, encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: 'false', GITHUB_STEP_SUMMARY: '' } }
    );
    assert.equal(
      broken.status,
      row.track === 'angular' ? 1 : 2,
      'Invalid configuration must cause operational failure'
    );
    assert.match(await preview('Invalid configuration', row.track === 'angular' ? 1 : 2), /Linting failed/);
    console.log(
      `Verified ${row.track} ${row.host}: ${manager} (clean, findings, configuration failure${row.track === 'angular' ? ', explicit empty patterns' : ''})`
    );
  } finally {
    if (process.env.KEEP_COMPAT_FIXTURE) console.log(`Kept fixture at ${directory}`);
    else await rm(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const row = JSON.parse(process.argv[2] ?? process.env.MATRIX_ROW ?? 'null');
  assert.ok(
    row && ['angular', 'vite'].includes(row.track),
    'Usage: node run-fixture.mjs <matrix row JSON> [artifact directory] [npm|pnpm]'
  );
  const artifactDirectory = resolve(process.argv[3] ?? 'packages-artifact');
  const managers = process.argv[4] ? [process.argv[4]] : ['npm', 'pnpm'];
  for (const manager of managers) {
    await runFixture(row, manager, artifactDirectory);
    if (row.publishedAdapter) {
      console.log(`Checking previously published adapter ${row.publishedAdapter} against the candidate core`);
      await runFixture(row, manager, artifactDirectory, row.publishedAdapter);
    }
  }
}
