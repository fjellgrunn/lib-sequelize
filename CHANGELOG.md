# Changelog

## [5.4.0] - 2026-12-27

### Added

- Add `@fjell/lib-sequelize/decisions` as an opt-in entry point. Persist decision scopes through Sequelize on SQLite and PostgreSQL with conditional row updates. Existing Item APIs remain unchanged.

All notable changes to `@fjell/lib-sequelize` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [5.3.0] — 2026-12-26

### Added
- Add opt-in, scoped PostgreSQL query observation with bounded in-memory metrics, dry-run explanations and a permanent stop control.
- Ship a two-session PostgreSQL parity check and a paired timing diagnostic in the agent guide.

## [5.2.0] — 2026-12-24

### Added
- Allow custom finders to declare authorized, complete includes and to load incomplete groups in one batch per relationship.
- Expose `onChange` in the Sequelize hook type and detect it when wrapping a model.

### Fixed
- Map validated nested create keys to the SQL identifier and parent columns, preserving zero and omitting the virtual `key` field from SQL.
- Check write identities and ordered reference columns before hooks and again before persistence. Retain numeric zero and recognize its canonical URL spelling on integer columns only.

## Earlier changes

### Changed
- Upgrade Vitest 3 → 4 and align TypeScript 5.9 / esbuild 0.25.11 with sibling packages
- Flatten coverage thresholds for Vitest 4 and set honest floors (lines/statements 90, functions 85, branches 80)
- Expand `package.json` `files` whitelist to include README, LICENSE, and CHANGELOG

### Added
- CHANGELOG.md
