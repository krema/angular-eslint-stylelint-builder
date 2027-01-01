# LintFuse releases

Both public packages are versioned independently with Changesets. The core is `@krema/lintfuse`; the Angular adapter is `@krema/angular-eslint-stylelint-builder`. The initial manifests already contain the first release versions for the new workspace (1.0.0 and 4.0.0 respectively). They do not need an additional initial changeset.

## Prepare a release candidate

Run `pnpm changeset` for changes to either public package. Select only the affected packages and the appropriate semantic version increment. [The package contracts](../docs/api.md#compatibility-and-versions) identify what constitutes a breaking change. Changesets maintains versions, dependency ranges and individual changelogs. The release workflow can create or update a version pull request. The repository must allow the intended workflow to create and maintain that pull request, and the same required checks apply to it.

For the first release, keep the publishing workflow manually disabled while the repository is being prepared. The repository variable `NPM_RELEASE_ENABLED` must remain unset or disabled until a maintainer has explicitly authorized the first publication. Inspect a verified package artifact without publication using:

```sh
node scripts/release/publish.mjs release-artifacts --dry-run
```

Extract the verified package artifact from the [integration workflow](https://github.com/krema/lintfuse/actions/workflows/integration-test.yml) to `release-artifacts`, or pass the path to the directory containing both `.tgz` files and `SHA256SUMS`. The dry run queries npm and reports whether a candidate requires initial bootstrap, publication, recovery, or no further work. It does not publish packages or create tags or releases.

## First release and Trusted Publishing

Proceed with a live release only after explicit maintainer authorization, all required CI checks succeed, the verified artifacts have been reviewed, and the GitHub identity used for the release is `krema`.

The first release of a previously uncreated npm package may require a one-time bootstrap through an authorized npm maintainer with interactive two-factor authentication. Use precisely the verified core tarball. Review the package name, version and artifact integrity before that step. This is a publishing action and must wait for the explicit authorization. Once npm accepts the initial core version, wait for the registry to serve its verified integrity and configure the core package's Trusted Publisher. The existing adapter package can be configured with a Trusted Publisher through its package settings before its next release.

Configure [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) for both packages:

| Setting            | Value         |
| ------------------ | ------------- |
| GitHub owner       | `krema`       |
| Repository         | `lintfuse`    |
| Workflow filename  | `release.yml` |
| GitHub environment | `npm-release` |
| Allowed npm action | `npm publish` |

Use the GitHub-hosted release workflow with OIDC (`id-token: write`), a compatible npm CLI, and npm provenance. The approved workflow handles the publish using short-lived credentials. Persistent npm write tokens are unnecessary for this process. The initial interactive bootstrap of a previously uncreated core package may lack automatic OIDC provenance; subsequent versions published through Trusted Publishing should include it. Verify the actual registry attestation for each published version rather than assuming it exists. Verify the initial Trusted Publisher configuration while it is valid (npm currently requires a first successful publish within two days of setup). After verifying OIDC for each package, revoke obsolete automation tokens and restrict traditional token publication on npm as appropriate. Do not copy tokens or one-time credentials into GitHub issue descriptions, command logs or conversation messages.

Keep the initial publication on hold until the maintainer decides to enable the workflow and set `NPM_RELEASE_ENABLED` to `true`. A manual workflow dispatch defaults to dry-run. Following approval and the one-time bootstrap if required, the maintainer can run the enabled workflow with dispatch mode `publish`. The workflow performs the complete verification again and consumes the exact artifacts. Subsequent authorized automated releases can use the enabled automatic path. Verify that every registry version is installable and has the expected provenance and digest. When both initial package versions are publicly available, update the README release-status note and registry links as a small documentation change.

Version pull requests created through the repository `GITHUB_TOKEN` may require a maintainer to select **Approve workflows to run** for their checks. Wait for the required checks before merging. See [GitHub workflow token behavior](https://docs.github.com/en/actions/concepts/security/github_token#when-github_token_triggers_workflow_runs).

## Artifacts and recovery

The release script verifies the artifact checksums and verification evidence, including framework/platform checks. It publishes the core before a dependent adapter, verifies registry integrity, and then creates package-specific Git tags and GitHub releases. An adapter release requires the exact tested core version to be available in the registry.

A temporarily unavailable registry version may still be under npm security scanning or awaiting registry propagation. A durable annotated attempt tag `lintfuse-release-attempt/<package@version>` records the expected SHA-512 before a publish is submitted. The script polls for the version and integrity for up to approximately 13 minutes; an uncertain attempt cannot automatically submit the same version again. If a candidate remains unavailable, first obtain evidence from npm about whether publication was accepted. Manually resolve an attempt marker only after authorized review of the registry state and confirmed non-acceptance; do not delete the marker merely because a request timed out.

A verified version that already exists in npm without its release tag can be finalized only when its registry integrity matches the tested artifact. Once the release has its package-specific tag, the script leaves that immutable release intact. Recover from an interrupted release using the original verified tarball, commit and evidence. The two packages can be released independently; prevent adapter publication while the required core version is unavailable.

If a published release causes a regression or vulnerability, pin the previous known-good version and restore the consumer lockfile. Prepare a corrective version, run all required checks, and publish it via the authorized workflow. Deprecate the affected version with an upgrade message if warranted and coordinate disclosure through the [security policy](../SECURITY.md). Preserve the historical package versions and tags; [npm's unpublish policy](https://docs.npmjs.com/policies/unpublish/) limits irreversible removal.
