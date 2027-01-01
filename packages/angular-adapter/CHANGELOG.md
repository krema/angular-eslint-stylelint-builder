# @krema/angular-eslint-stylelint-builder

## 4.0.0

- Move lint execution into the shared `@krema/lintfuse` package while retaining the existing Angular builder identifier.
- Document the supported Angular and linter version ranges and migration path for deprecated options.

## [3.0.2](https://github.com/krema/angular-eslint-stylelint-builder/compare/v3.0.1...v3.0.2) (2025-07-26)

### Bug Fixes

- **deps:** correct Angular peerDependencies ranges ([5e17307](https://github.com/krema/angular-eslint-stylelint-builder/commit/5e17307a6dd6757c9a207d7d0c754686f339cce0))

## [3.0.1](https://github.com/krema/angular-eslint-stylelint-builder/compare/v3.0.0...v3.0.1) (2025-07-26)

### Bug Fixes

- **deps:** correct Angular peerDependencies ranges ([18509fb](https://github.com/krema/angular-eslint-stylelint-builder/commit/18509fbb1b35b2e7fd36cc3e8032fa2e1715c404))

# [3.0.0](https://github.com/krema/angular-eslint-stylelint-builder/compare/v2.0.3...v3.0.0) (2025-07-25)

### Features

- **stylelint:** migrate to ESM for Stylelint to remove CommonJS API usage ([b531925](https://github.com/krema/angular-eslint-stylelint-builder/commit/b5319254e6404369ad260113df017353baeec6c7))

### BREAKING CHANGES

- **stylelint:** The CommonJS Node.js API for Stylelint has been deprecated and will be removed in the next major release. This commit updates `@krema/angular-eslint-stylelint-builder` and related configurations to utilize Stylelint's ECMAScript Modules (ESM) API.

Plugin authors or users of `stylelint.lint()` directly within their projects may need to adjust their imports or configurations to use ESM. Custom syntaxes and formatters are not affected.

The previous `DeprecationWarning: The CommonJS Node.js API is deprecated` message on `ng lint` will no longer appear.

See Stylelint migration guide: https://stylelint.io/migration-guide/to-16

chore(test): convert to vitest

ci(actions): disable fail fast

## [2.0.3](https://github.com/krema/angular-eslint-stylelint-builder/compare/v2.0.2...v2.0.3) (2025-07-16)

### Bug Fixes

- counting of stylelint warnings/errors ([2271238](https://github.com/krema/angular-eslint-stylelint-builder/commit/227123865b5e2e9ddbfa44c84ae4ee11fbefd562))
- update version compatibility and peer dependencies in README and package.json ([89c2222](https://github.com/krema/angular-eslint-stylelint-builder/commit/89c222283adbe31844a08147709e345bb721e0b4))

## [2.0.2](https://github.com/krema/angular-eslint-stylelint-builder/compare/v2.0.1...v2.0.2) (2025-06-05)

### Bug Fixes

- update npm version badge in README for consistency ([13982a3](https://github.com/krema/angular-eslint-stylelint-builder/commit/13982a3febbca22d6d5a1a3469d4bec9cc6d2796))

## [2.0.1](https://github.com/krema/angular-eslint-stylelint-builder/compare/v2.0.0...v2.0.1) (2025-06-05)

### Bug Fixes

- improve file handling and error logging in linting process ([cf347b1](https://github.com/krema/angular-eslint-stylelint-builder/commit/cf347b13de971f758d6517dec0ed464c12d606f6))

# [2.0.0](https://github.com/krema/angular-eslint-stylelint-builder/compare/v1.5.0...v2.0.0) (2025-06-04)

### Features

- support Angular v16–v20 and Stylelint 16 ([4a9fd92](https://github.com/krema/angular-eslint-stylelint-builder/commit/4a9fd92dcd719068405684d64c93b37cf4143e66))

### BREAKING CHANGES

- This release drops support for Angular versions below v16 and Stylelint versions below 16. The package now requires Angular v16–v20 and Stylelint 16 or newer.

# [1.5.0](https://github.com/krema/angular-eslint-stylelint-builder/compare/v1.4.0...v1.5.0) (2025-06-04)

### Bug Fixes

- rename .releaserc.js to .releaserc.cjs for semantic-release compatibility ([c8e20e3](https://github.com/krema/angular-eslint-stylelint-builder/commit/c8e20e36d69112075d889be815b16c5059e18345))

### Features

- **deps:** migrate ESLint and Stylelint configurations to new formats ([4112b6c](https://github.com/krema/angular-eslint-stylelint-builder/commit/4112b6c43cefdfe749e3a1fc2080e7b69d1905a5))
- **deps:** update ESLint and Stylelint configurations, add support for Angular 16+, and improve builder options ([f608f8d](https://github.com/krema/angular-eslint-stylelint-builder/commit/f608f8d7cce78fe9a8054439cef1947c8885c5d5))

# [1.4.0](https://github.com/krema/angular-eslint-stylelint-builder/compare/v1.3.0...v1.4.0) (2023-03-05)

### Features

- **stylelint:** add support for stylelint 15 ([6121242](https://github.com/krema/angular-eslint-stylelint-builder/commit/6121242050b7438644120285a7f2ee55272be27a))

# [1.3.0](https://github.com/krema/angular-eslint-stylelint-builder/compare/v1.2.3...v1.3.0) (2022-08-08)

### Features

- **deps:** 👷 add Angular 14 support ([47c7442](https://github.com/krema/angular-eslint-stylelint-builder/commit/47c74424f2ca713988acca54cd83973adc5b4eac))

## [1.2.3](https://github.com/krema/angular-eslint-stylelint-builder/compare/v1.2.2...v1.2.3) (2022-07-18)

### Bug Fixes

- **workflow:** use check-runs ([09d1768](https://github.com/krema/angular-eslint-stylelint-builder/commit/09d1768f860dad81f0071255f35bd49b9b41291b))

## [1.2.2](https://github.com/krema/angular-eslint-stylelint-builder/compare/v1.2.1...v1.2.2) (2022-05-23)

### Bug Fixes

- **autofix:** 🐛 write autofixes to disk for eslint ([5ba5bd2](https://github.com/krema/angular-eslint-stylelint-builder/commit/5ba5bd2202805b711e67e0bdbf2ee54136bfb372))

## [1.2.1](https://github.com/krema/angular-eslint-stylelint-builder/compare/v1.2.0...v1.2.1) (2022-05-07)

### Bug Fixes

- **stylelint:** 🐛 normalize windows and canonical paths ([d63cb36](https://github.com/krema/angular-eslint-stylelint-builder/commit/d63cb3676e940d2c80aa05f92fd901880be3a891))

# [1.2.0](https://github.com/krema/angular-eslint-stylelint-builder/compare/v1.1.0...v1.2.0) (2022-05-05)

### Features

- 📌 add backwards compatibility to Angular version 9 ([38a15c2](https://github.com/krema/angular-eslint-stylelint-builder/commit/38a15c2e7a54dfc246dc85fa298ba8f6794aedb2))

# [1.1.0](https://github.com/krema/angular-eslint-stylelint-builder/compare/v1.0.1...v1.1.0) (2022-04-30)

### Features

- **release:** add semantic-release ([a728b88](https://github.com/krema/angular-eslint-stylelint-builder/commit/a728b886dd591d9a01af70bdc828076af7993d7f))
