# LintFuse releases

Run `pnpm changeset` for changes to either public package. Select only the affected packages and the appropriate SemVer bump. Changesets maintains package versions, dependency ranges and individual changelogs. The release workflow opens or updates the version pull request. Merging this pull request triggers the complete verification workflow and, on success, npm publishing.

The initial manifests already contain the first release versions for the new workspace. They do not need an additional initial changeset.

Publishing consumes the exact package tarballs from the complete compatibility run. The release script verifies the artifact checksums and registry integrity, publishes the core before a dependent adapter, then creates package-specific Git tags and GitHub releases. Failed releases can be rerun safely. If a version is already present in npm without its Git tag, the tarball integrity must match before the release can be completed. If the version has its tag, the script leaves that immutable release intact. An adapter release requires the exact tested core version to be available in the registry.

Repository setup for a maintainer:

- Enable the GitHub Actions setting that allows creation of pull requests for automatic version PRs.
- Configure npm trusted publishing for both packages, with the current repository owner/name and `release.yml` as the workflow. The new package's first publish may need a narrowly scoped npm publishing token, supplied as repository secret `NPM_TOKEN`. The token is used only by the publish step. Once trusted publishing is configured, remove the token.
- Use package-specific tags to identify released versions. To revert an upgrade, pin the previous known-good package version and restore the lockfile. Publish a new corrective version to address a faulty release. Previously published versions remain available.

To inspect release candidates without publishing, run `node scripts/release/publish.mjs <artifact-directory> --dry-run` using the artifact downloaded from the compatibility workflow. This command queries npm and does not change packages, tags or releases.
