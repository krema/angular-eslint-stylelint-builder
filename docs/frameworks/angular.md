# Angular quickstart

Use the existing Angular CLI `ng lint` target with LintFuse's adapter, or run the standalone command in an Angular workspace.

## Prerequisites

Use Angular 21 or 22, matching Angular CLI and DevKit packages, ESLint 9 or 10 and Stylelint 17 or 18. Their parser and plugin peer requirements determine the exact installable combinations. Verify the [compatibility evidence](../../README.md#requirements-and-compatibility). The Angular project must already have usable native ESLint and Stylelint configurations. Use the appropriate configured Angular ESLint parser or template support for TypeScript and template files.

## Configure `ng lint`

Once Angular adapter 4.0.0 is published, add it as a development dependency.

```sh
pnpm add -D @krema/angular-eslint-stylelint-builder@^4
```

Alternatively, `npm install -D @krema/angular-eslint-stylelint-builder@^4` installs the adapter in npm-based workspaces. Until the initial release is available, follow [Try the adapter before publication](#try-the-adapter-before-publication).

Add or retain this target under your project's `architect` (or `targets`) in `angular.json`.

```json
{
  "lint": {
    "builder": "@krema/angular-eslint-stylelint-builder:lint",
    "options": {}
  }
}
```

If upgrading from earlier adapter versions, keep any existing explicit file patterns that intentionally limit the lint scope. Omitted arrays enable automatic discovery, while an explicit empty array skips that linter. The [migration guide](../../MIGRATION.md) covers backward compatibility and deprecated options.

From the Angular workspace root, run:

```sh
pnpm exec ng lint
```

Use `npx ng lint` after installing the local Angular CLI in an npm project. Both native linter results appear in the report. A successful lint run returns Angular's normal success result. You can also use the target options `fix`, `format`, and `outputFile` in `angular.json`.

## Use the standalone CLI

If you prefer the same lint command for every project type, [install the standalone CLI](../getting-started.md#install-and-run) and use `pnpm exec lintfuse` from the workspace. Its default file discovery leverages your native configurations. For nested projects, use `--root` or explicit patterns for the intended lint scope.

## Try the adapter before publication

Download the test artifact `lintfuse-packages` from the [integration workflow](https://github.com/krema/lintfuse/actions/workflows/integration-test.yml). Extract its archive and keep both `.tgz` package files. From the consumer Angular workspace, use these paths in your npm installation, replacing `/absolute/path/to/` with the extracted directory.

```sh
npm install -D /absolute/path/to/krema-lintfuse-1.0.0.tgz /absolute/path/to/krema-angular-eslint-stylelint-builder-4.0.0.tgz
npx ng lint
```

For pnpm, when the core has not yet been published, set a temporary workspace-root override for the adapter's dependency on the core tarball. For example, merge this setting into the existing `pnpm-workspace.yaml` or use the existing root override mechanism without removing other overrides:

```yaml
overrides:
  '@krema/angular-eslint-stylelint-builder>@krema/lintfuse': file:/absolute/path/to/krema-lintfuse-1.0.0.tgz
```

Then use `pnpm add -D` with both tarball paths and `pnpm exec ng lint`. Remove the override when upgrading to the released versions. The compatibility tests exercise this local tarball resolution with both package managers.

For troubleshooting, see the [CLI reference](../cli.md#troubleshooting).
