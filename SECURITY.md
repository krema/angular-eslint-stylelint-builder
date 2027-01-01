# Security policy

## Supported versions

The actively developed lines are LintFuse 1.x and the Angular adapter 4.x. The first release of these lines is pending during release preparation. Earlier published Angular adapter versions remain available for projects that cannot yet upgrade. Security fixes are prioritized for the current supported release once available. The [compatibility policy](README.md#requirements-and-compatibility) describes the engine, linter and host versions tested with LintFuse. The security support of upstream runtimes, frameworks and plugins comes from their respective maintainers.

## Report a vulnerability

Use the private [GitHub vulnerability reporting page](https://github.com/krema/lintfuse/security/advisories/new) if available. Include the affected package and version, an explanation of the impact, and a minimal reproduction with any sensitive data removed. Please keep exploitable details private until the maintainer has assessed the report and coordinated disclosure.

If the private reporting form is unavailable, use [GitHub Issues](https://github.com/krema/lintfuse/issues) to request a private reporting channel. Do not include exploit details, private code, credentials or sensitive logs in the public issue.

## Handling reports

The maintainer investigates the affected release and vulnerability scope, prepares the smallest corrective change and verifies it against the required tests and dependency audit. Affected published versions remain immutable. A corrected release and, when warranted, an npm deprecation notice or GitHub security advisory communicate the issue and upgrade path. The [release runbook](.changeset/README.md) describes the publish authorization and recovery process.
