# @fjell/lib-sequelize playbook

[@fjell/lib-sequelize@5.2.0](https://www.npmjs.com/package/@fjell/lib-sequelize/v/5.2.0) · [source v5.2.0](https://github.com/fjellgrunn/lib-sequelize/tree/9bde258dbc81aaef18c6a15874601fbca62bc97c) · [field guide](https://getfjell.com/lib-sequelize.html?language=typescript)

Use the verified tag for reproduction. Recheck the version in `package.json` before applying this to a newer checkout.

## 1. Decide before adding a dependency

Use PostgreSQL or SQLite when relationships, indexes and an explicit transaction boundary drive the design. Keep direct Sequelize models for operations that need no shared Item behavior, hook boundary or portable identity.

Read the [decision record](https://getfjell.com/agents/lib-sequelize.json) or run `node src/cli.mjs explain lib-sequelize typescript` in [Navigator v0.2.0](https://github.com/fjellgrunn/navigator/tree/v0.2.0). The decision includes a proposed test. An adviser cannot certify the environment where your application will run.

## 2. Reproduce one behavior

Follow [the consumer run](usage.md). Match the package version, source SHA-256 and observation from `node scripts/run.mjs --json lib-sequelize` with the [pinned recipe](https://github.com/fjellgrunn/example-node/blob/a67a9797ed28874a4d0cb6c7c2512ea2673ae076/recipes.json). If the dependency tree differs, record it before changing any code.

PGlite provides a single local PostgreSQL session. The wrapper emits an expected diagnostic. Test multi-session locking, deployed dialects and actual application hooks separately.

## 3. Check the source

Use Node.js 22.14+ or 24 in a fresh folder. The checked source revision is `9bde258dbc81aaef18c6a15874601fbca62bc97c`.

~~~sh
git clone --depth 1 --branch v5.2.0 https://github.com/fjellgrunn/lib-sequelize.git inspect-lib-sequelize
cd inspect-lib-sequelize
test "$(git rev-parse HEAD)" = "9bde258dbc81aaef18c6a15874601fbca62bc97c" || exit 1
npm ci
node node_modules/vitest/vitest.mjs run tests/finder-includes.test.ts tests/write-identities.test.ts
~~~

This focused run passed **34 tests** on each of Node.js 22.24 and 24.24. The consumer above runs against npm. The tests here exercise a source checkout.

- [tests/finder-includes.test.ts](https://github.com/fjellgrunn/lib-sequelize/blob/9bde258dbc81aaef18c6a15874601fbca62bc97c/tests/finder-includes.test.ts)
- [tests/write-identities.test.ts](https://github.com/fjellgrunn/lib-sequelize/blob/9bde258dbc81aaef18c6a15874601fbca62bc97c/tests/write-identities.test.ts)

## 4. Extend the exercise

Use an isolated copy of the target dialect. Change the owner column while keeping the old parent key. Count writes and hooks. Force a rollback, then reload the row through a fresh connection and confirm the original parent and shirt.

This is a proposed application check. Record the setup, inputs, observations and any remaining differences. State whether the backing service was real, emulated or absent.
