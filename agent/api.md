# Source map · @fjell/lib-sequelize 5.3.0

Resolve `@fjell/lib-sequelize` in the consuming workspace. Check the exact export map, declarations and ESM entry point before generating an import.

## Observation in 5.3.0

- [`createQueryObserver`](https://github.com/fjellgrunn/lib-sequelize/blob/de147009c324f6892762b86aa57fc54ad0560b0e/src/metrics/QueryObserver.ts#L55) returns `run`, `snapshot` and `stop`. Read the [scope and limits](observation.md).
- [Integration check](https://github.com/fjellgrunn/lib-sequelize/blob/de147009c324f6892762b86aa57fc54ad0560b0e/agent/postgres-observation.mjs) at `de147009c324f6892762b86aa57fc54ad0560b0e` has SHA-256 `f7327005684e741fb8d62e982d281327e9283301215b4cb468b8d41d214c155e`.

## Earlier instance wrapper reference

- [`wrapSequelizeInstance`](https://github.com/fjellgrunn/lib-sequelize/blob/9bde258dbc81aaef18c6a15874601fbca62bc97c/src/util/SequelizeInstanceWrapper.ts#L50) · declaration

Map an actual model with the correct owner constraint. Check what a wrapped instance allows. Use the transaction object for every participating call. Choose and install the real dialect driver explicitly, including SQLite when required by a test.

Use these anchors to inspect the declarations and the relevant examples in a single revision. A file path is a reference for reading source. It does not grant a supported deep import. Confirm argument and return types before editing the caller.

## Read a check before implementing

- [`create`](https://github.com/fjellgrunn/lib-sequelize/blob/9bde258dbc81aaef18c6a15874601fbca62bc97c/tests/ops/create.test.ts#L60)
- [`should create item with PriKey`](https://github.com/fjellgrunn/lib-sequelize/blob/9bde258dbc81aaef18c6a15874601fbca62bc97c/tests/ops/create.test.ts#L126)
- [`should create item with ComKey using location`](https://github.com/fjellgrunn/lib-sequelize/blob/9bde258dbc81aaef18c6a15874601fbca62bc97c/tests/ops/create.test.ts#L166)
- [`should create item with specified ID`](https://github.com/fjellgrunn/lib-sequelize/blob/9bde258dbc81aaef18c6a15874601fbca62bc97c/tests/ops/create.test.ts#L210)
- [`should throw error if location key type not found in model`](https://github.com/fjellgrunn/lib-sequelize/blob/9bde258dbc81aaef18c6a15874601fbca62bc97c/tests/ops/create.test.ts#L252)
- [`should throw error if item attribute does not exist on model`](https://github.com/fjellgrunn/lib-sequelize/blob/9bde258dbc81aaef18c6a15874601fbca62bc97c/tests/ops/create.test.ts#L275)

The [reference file](https://github.com/fjellgrunn/lib-sequelize/blob/9bde258dbc81aaef18c6a15874601fbca62bc97c/tests/ops/create.test.ts) comes from `9bde258dbc81aaef18c6a15874601fbca62bc97c`. Its SHA-256 is `2fec8627747922db90a74cce9235dd12ea9dfde83988a8195a44c2dc3b7a2869`. Compare the complete file at that commit with the recorded bytes if there is a version discrepancy.

## Catch the wrong result

Insert the same complete identity twice. An explicit duplicate outcome must leave one row and preserve the original body.

[Run the source checks](verify.md) · [Plan an integration](use.md)
