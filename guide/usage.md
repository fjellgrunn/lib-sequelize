# Can a direct save slip past a hook boundary?

[@fjell/lib-sequelize@5.2.0](https://www.npmjs.com/package/@fjell/lib-sequelize/v/5.2.0) · [source v5.2.0](https://github.com/fjellgrunn/lib-sequelize/tree/9bde258dbc81aaef18c6a15874601fbca62bc97c) · [field guide](https://getfjell.com/lib-sequelize.html?language=typescript)

A real Sequelize model runs on a temporary PGlite database. Fjell rejects a direct save on a wrapped row. A separate Sequelize transaction sees its own change, then rolls back to shirt 7.

## Run with a checked lockfile

Use Node.js 22.14+ or 24. In a fresh parent directory run the following. The lab's checkout contains all sixteen exercises. The standalone variant below installs just this example’s inputs.

~~~sh
git clone --depth 1 --branch v0.1.0 https://github.com/fjellgrunn/example-node.git fjell-node-lab
cd fjell-node-lab
node scripts/run.mjs --describe lib-sequelize
npm ci
npm test
node scripts/run.mjs --json lib-sequelize
~~~

Look for this observation in the JSON result.

> The direct save was blocked. PGlite restored shirt 7 on rollback.

PGlite provides a single local PostgreSQL session. The wrapper emits an expected diagnostic. Test multi-session locking, deployed dialects and actual application hooks separately.

## Run only this program

Start in a new empty directory outside the lab. Save the following as `package.json`. Keep the resulting lockfile for a repeatable run. It pins transitive versions that can change on a new resolution.

~~~json
{
  "name": "club-lib-sequelize",
  "private": true,
  "type": "module",
  "version": "0.0.0",
  "dependencies": {
    "@fjell/lib-sequelize": "5.2.0",
    "sequelize": "6.37.8",
    "pg": "8.23.1",
    "@electric-sql/pglite": "0.6.4",
    "@electric-sql/pglite-socket": "0.3.5"
  },
  "devDependencies": {
    "typescript": "5.9.3",
    "@types/node": "22.20.8",
    "@types/emscripten": "1.41.6"
  }
}
~~~

Save [lib-sequelize.mts](https://github.com/fjellgrunn/example-node/blob/a67a9797ed28874a4d0cb6c7c2512ea2673ae076/examples/lib-sequelize.mts) alongside the manifest. This listing matches its source at `a67a9797ed28`.

~~~ts
/// <reference types="emscripten" />
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { Sequelize, DataTypes } from "sequelize";
import { wrapSequelizeInstance } from "@fjell/lib-sequelize";

// Start a temporary PostgreSQL engine with no files and one local connection.
const memory = await PGlite.create("memory://");
const host = "127.0.0.1";
const server = new PGLiteSocketServer({ db: memory, host, port: 0 });
try {
  await server.start();
  const [address, assigned] = server.getServerConn().split(":");
  const port = Number(assigned);
  assert.equal(address, host);
  assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
  const db = new Sequelize({
    dialect: "postgres",
    host,
    port,
    database: "postgres",
    username: "postgres",
    logging: false,
    pool: { max: 1, min: 0 },
  });
  try {
    const Player = db.define(
      "Player",
      {
        id: { type: DataTypes.INTEGER, primaryKey: true },
        shirt: { type: DataTypes.INTEGER, allowNull: false },
      },
      { timestamps: false },
    );
    await Player.sync();
    const row = await Player.create({ id: 0, shirt: 7 });
    // A wrapped row cannot save around an application’s Fjell hooks.
    const guarded = wrapSequelizeInstance(row, {
      itemType: "player",
      hasHooks: true,
    });
    guarded.set("shirt", 99);
    await assert.rejects(guarded.save(), /Direct save\(\) call blocked/);
    assert.equal((await Player.findByPk(0))?.get("shirt"), 7);
    const stop = new Error("roll back the rehearsal");
    await assert.rejects(
      db.transaction(async (transaction) => {
        await Player.update({ shirt: 12 }, { where: { id: 0 }, transaction });
        assert.equal((await Player.findByPk(0, { transaction }))?.get("shirt"), 12);
        throw stop;
      }),
      (e) => e === stop,
    );
    assert.equal((await Player.findByPk(0))?.get("shirt"), 7);
    console.log("The direct save was blocked. PGlite restored shirt 7 on rollback.");
  } finally {
    await db.close();
  }
} finally {
  try {
    await server.stop();
  } finally {
    await memory.close();
  }
}
~~~

The two compiler invocations check Bundler resolution and produce a NodeNext build. Check the audit output, including any advisories below the failure threshold.

~~~sh
npm install --package-lock-only
npm ci
npm ls --all
npm audit --audit-level=high
node node_modules/typescript/bin/tsc lib-sequelize.mts --strict --noUncheckedIndexedAccess --verbatimModuleSyntax --noEmitOnError --target ES2022 --types node --outDir build --noEmit --module ESNext --moduleResolution Bundler
node node_modules/typescript/bin/tsc lib-sequelize.mts --strict --noUncheckedIndexedAccess --verbatimModuleSyntax --noEmitOnError --target ES2022 --types node --outDir build --module NodeNext
node build/lib-sequelize.mjs
~~~

Both variants used synthetic data. The stand-alone program prints the observation above. [Try a related failure case](playbooks.md) or [review the integration](integration.md).
