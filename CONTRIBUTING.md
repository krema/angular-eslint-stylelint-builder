# Contributing to LintFuse

Use the public maintainer identity `krema` for maintainer-authored changes, using the GitHub noreply address. Contributors use their own authorized identities. Keep the public package metadata under `krema`.

## Development setup

The pnpm workspace contains `packages/lintfuse` (core and executable) and `packages/angular-adapter` (Angular adapter). Use Node.js 22.24 or newer compatible with the development dependencies and pnpm 10. Run commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm test:coverage
pnpm lint
pnpm format:check
node --test scripts/compatibility/*.test.mjs
pnpm test:release
```

The full workspace dependency audit runs with `pnpm audit` and is a required integration check. Run it when changing dependencies. Keep implementation changes and their tests in the relevant package; cover behavior through the normal entry points.

## Build and pack local artifacts

From the repository root, build both packages and pack them into a local directory.

```sh
pnpm build
mkdir -p packages-artifact
pnpm --dir packages/lintfuse pack --pack-destination "$PWD/packages-artifact"
pnpm --dir packages/angular-adapter pack --pack-destination "$PWD/packages-artifact"
```

The packages can then be installed into external consumer projects using the [release-candidate instructions](docs/getting-started.md#try-a-release-candidate-locally) or [Angular adapter instructions](docs/frameworks/angular.md#try-the-adapter-before-publication). Creating a local package archive does not publish it to npm.

## Compatibility and framework tests

Generate a proposed compatibility matrix from the repository root with `node scripts/compatibility/matrix.mjs compatibility-report.json`. This command queries current registry metadata and requires network access. The [integration workflow](https://github.com/krema/lintfuse/actions/workflows/integration-test.yml) installs the exact packed artifacts and checks native linter behavior, output and exit codes. The current and previous stable major versions of the core linters, Angular and Vite use the latest stable versions in those lines; the generator records excluded incompatible combinations and selects compatible runtime boundaries.

The framework checks use six representative profiles (React, Vue, Svelte, Next.js, Nuxt and Astro), keeping native plugin configurations and strict peer resolution. They cover clean and failing runs, expected linter rule IDs and visible output. To exercise a profile locally against the previously packed artifacts, supply the profile and package archive directory to the framework runner, for example:

```sh
node scripts/compatibility/frameworks/run.mjs react packages-artifact
```

The tests install in temporary external projects and do not publish anything. The package-quality jobs also validate the packed manifests with publint, compile a TypeScript consumer, and execute CLI smoke tests on Linux, Windows and macOS. The Linux job records CycloneDX SBOMs and runtime audit results for the external core and adapter consumer graphs. The audit fails for vulnerabilities in LintFuse-owned runtime dependencies and reports findings in upstream peers separately. Use the resulting job summaries and verified compatibility report to update framework guides when upstream requirements change. Keep framework-specific integration tests focused instead of crossing every framework/plugin version with the core matrix.

## Prepare a change for release

Use `pnpm changeset` for changes to either public package. Select only the affected packages and the appropriate semantic version increment. See the [API and package contracts](docs/api.md#compatibility-and-versions) and [release runbook](.changeset/README.md) for what constitutes a breaking change and how the first release is authorized and verified.

Update the relevant native-configuration quickstart or CLI reference for behavior changes. Check relative documentation links and use absolute GitHub URLs in each npm package's README, since those packages do not ship the repository-wide documentation tree.

For security-sensitive changes, use the [security policy](SECURITY.md).

## Maintainer identity and protected merges

Before committing, set the repository-local Git user name to `krema` and the email to `krema@users.noreply.github.com`. Verify both author and committer on the exact commit before pushing. For maintainer merges, use the locally verified fast-forward commit from the reviewed PR after all required checks are green. GitHub server-side merge commits may use the account profile name. The profile is maintained independently of this repository, and existing commits remain intact.

The repository requires the aggregate integration check, dependency review and CodeQL on pull requests. The scheduled OpenSSF Scorecard run records diagnostic results as a GitHub Actions artifact; use it to identify practical improvements.
