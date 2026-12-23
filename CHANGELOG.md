# Changelog

All notable changes to `@fjell/lib-sequelize` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Allow custom finders to declare authorized, complete includes and to load incomplete groups in one batch per relationship.
- Expose `onChange` in the Sequelize hook type and detect it when wrapping a model.

### Fixed
- Check write identities and ordered reference columns before hooks and again before persistence. Retain numeric zero.

### Changed
- Upgrade Vitest 3 → 4 and align TypeScript 5.9 / esbuild 0.25.11 with sibling packages
- Flatten coverage thresholds for Vitest 4 and set honest floors (lines/statements 90, functions 85, branches 80)
- Expand `package.json` `files` whitelist to include README, LICENSE, and CHANGELOG

### Added
- CHANGELOG.md
