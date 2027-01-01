import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFile, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { profiles } from './profiles.mjs';

const coreName = '@krema/lintfuse';

function run(command, args, cwd, expected = 0) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      FORCE_COLOR: '0',
      GITHUB_ACTIONS: 'false',
      GITHUB_STEP_SUMMARY: '',
      NUXT_TELEMETRY_DISABLED: '1',
    },
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  assert.equal(
    result.status,
    expected,
    `${command} ${args.join(' ')} exited ${result.status}, expected ${expected}\n${result.stdout}\n${result.stderr}`
  );
  return result;
}

async function writeProjectFile(root, path, content) {
  const target = join(root, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
}

function assertFinding(report, root, path, rule) {
  const result = report.find(
    entry =>
      relative(root, entry.filePath).split(sep).join('/') === path &&
      entry.messages.some(message => message.ruleId === rule && message.severity === 2)
  );
  assert.ok(result, `Missing ${rule} error in ${path}: ${JSON.stringify(report)}`);
}

async function preview(label, result, summary) {
  const output = [result.stdout, result.stderr].filter(Boolean).join('\n').trim();
  assert.match(output, /🔎 LintFuse/, 'Expected actual pretty terminal output');
  assert.match(output, result.status === 0 ? /Linting passed/ : /Linting failed/);
  console.log(`\n--- ${label} (exit ${result.status}) ---\n${output}\n`);
  if (summary) {
    await appendFile(summary, `### ${label} (exit ${result.status})\n\n\`\`\`text\n${output}\n\`\`\`\n\n`);
  }
  return output;
}

async function verifyMode(root, profile, label, cli, summary) {
  const runs = [];
  for (const findings of [true, false]) {
    await writeProjectFile(root, profile.sourcePath, profile.source(findings));
    if (profile.style) await writeProjectFile(root, profile.stylePath, profile.style(findings));
    await writeProjectFile(root, 'src/theme.css', `.button { color: ${findings ? '#zzzzzz' : '#123456'}; }\n`);
    const expected = findings ? 1 : 0;
    const args = ['--max-warnings', '0'];
    const machine = run(process.execPath, [cli, '--format', 'json', ...args], root, expected);
    const report = JSON.parse(machine.stdout);
    assert.ok(Array.isArray(report), 'Expected the structured JSON compatibility report');
    const messages = report.flatMap(entry => entry.messages);
    if (findings) {
      assert.equal(messages.length, 3, 'Expected exactly three deliberately introduced findings');
      assert.ok(
        messages.every(message => message.severity === 2),
        'Expected three errors and no warnings'
      );
      assertFinding(report, root, profile.sourcePath, `eslint\t${profile.eslintRule}`);
      assertFinding(report, root, profile.stylePath, 'stylelint\tcolor-no-invalid-hex');
      assertFinding(report, root, 'src/theme.css', 'stylelint\tcolor-no-invalid-hex');
    } else {
      assert.equal(report.length, 0, 'Corrected project must have no reported findings');
    }
    const terminal = run(process.execPath, [cli, '--format', 'pretty', ...args], root, expected);
    const output = await preview(`${profile.label} · ${label} · ${findings ? 'Findings' : 'Clean'}`, terminal, summary);
    if (findings) {
      assert.ok(output.includes(profile.eslintRule), 'Missing ESLint rule in the actual terminal report');
      assert.match(output, /color-no-invalid-hex/, 'Missing Stylelint rule in the actual terminal report');
    } else {
      assert.match(output, /0 errors\s*·\s*0 warnings/, 'Clean terminal summary must have no errors or warnings');
    }
    runs.push({
      case: findings ? 'findings' : 'clean',
      exitCode: terminal.status,
      findings: messages.length,
    });
  }
  return { mode: label, runs };
}

async function verifyFramework(framework, artifactDirectory, summary) {
  const profile = profiles[framework];
  assert.ok(profile && Object.hasOwn(profiles, framework), `Unknown framework: ${framework}`);
  const matches = (await readdir(artifactDirectory)).filter(name => /^krema-lintfuse-.+\.tgz$/.test(name));
  assert.equal(matches.length, 1, 'Expected exactly one packed core tarball');
  const tarball = resolve(artifactDirectory, matches[0]);
  const artifactHash = createHash('sha256')
    .update(await readFile(tarball))
    .digest('hex');
  const root = await realpath(await mkdtemp(join(tmpdir(), `lintfuse-${framework}-`)));
  try {
    const manifest = {
      name: `lintfuse-${framework}-consumer`,
      version: '1.0.0',
      private: true,
      type: 'module',
      devDependencies: { ...profile.dependencies, [coreName]: `file:${tarball}` },
    };
    await writeProjectFile(root, 'package.json', JSON.stringify(manifest, null, 2));
    await writeProjectFile(root, 'eslint.config.mjs', profile.eslint);
    await writeProjectFile(root, 'stylelint.config.mjs', profile.stylelint);
    console.log(
      `Installing ${profile.label} profile with Node ${process.versions.node} and strict npm peer dependencies`
    );
    run('npm', ['install', '--strict-peer-deps', '--ignore-scripts', '--no-audit', '--no-fund'], root);
    const installed = {};
    for (const name of Object.keys(manifest.devDependencies)) {
      const pkg = JSON.parse(await readFile(join(root, 'node_modules', ...name.split('/'), 'package.json'), 'utf8'));
      if (name !== coreName) assert.equal(pkg.version, profile.dependencies[name], `Unexpected ${name} version`);
      installed[name] = pkg.version;
    }
    const cli = join(root, 'node_modules', ...coreName.split('/'), 'dist', 'cli.js');
    assert.equal(run(process.execPath, [cli, '--version'], root).stdout.trim(), installed[coreName]);
    assert.equal(
      matches[0],
      `krema-lintfuse-${installed[coreName]}.tgz`,
      'Installed core differs from tested tarball version'
    );
    const checks = [await verifyMode(root, profile, 'native configuration', cli, summary)];
    if (framework === 'nuxt') {
      await writeProjectFile(
        root,
        'nuxt.config.mjs',
        `export default defineNuxtConfig({
  modules: ['@nuxt/eslint'],
  devtools: { enabled: false },
  eslint: { config: { autoInit: false } },
});\n`
      );
      run('npm', ['exec', '--no', '--', 'nuxt', 'prepare'], root);
      const generated = await readFile(join(root, '.nuxt', 'eslint.config.mjs'), 'utf8');
      assert.match(generated, /createConfigForNuxt/, 'Nuxt must generate the actual ESLint configuration');
      await writeProjectFile(
        root,
        'eslint.config.mjs',
        `import withNuxt from './.nuxt/eslint.config.mjs';
export default withNuxt({ files: ['**/*.vue'], rules: { 'vue/no-dupe-keys': 'error' } });\n`
      );
      checks.push(await verifyMode(root, profile, 'generated Nuxt configuration', cli, summary));
    }
    return { framework, node: process.versions.node, packageManager: 'npm', artifactHash, installed, checks };
  } finally {
    if (process.env.KEEP_COMPAT_FIXTURE) console.log(`Retained fixture at ${root}`);
    else await rm(root, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const framework = process.argv[2];
  assert.ok(
    framework && Object.hasOwn(profiles, framework),
    'Usage: node scripts/compatibility/frameworks/run.mjs <react|vue|svelte|next|nuxt|astro> <artifact-dir> [evidence-file]'
  );
  const artifactDirectory = resolve(process.argv[3] ?? 'packages-artifact');
  const evidence = await verifyFramework(framework, artifactDirectory, process.env.GITHUB_STEP_SUMMARY);
  if (process.argv[4]) {
    const path = resolve(process.argv[4]);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(evidence, null, 2));
  }
  console.log(
    `Verified ${profiles[framework].label} with packed LintFuse ${evidence.installed[coreName]} (${evidence.node}, npm strict peer dependencies)`
  );
}
