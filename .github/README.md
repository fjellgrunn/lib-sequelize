# @fjell/lib-sequelize

Connects Fjell Item operations to Sequelize models. Map keys to columns and references to associations. Enforce the complete key in a database constraint and pass the transaction to each related operation.

[npm 5.3.0](https://www.npmjs.com/package/@fjell/lib-sequelize/v/5.3.0) · [Release source](https://github.com/fjellgrunn/lib-sequelize/tree/3f686ff85bf2ff823a5d25ab3f625f80d1c6cfc3) · [Manifest](https://github.com/fjellgrunn/lib-sequelize/blob/3f686ff85bf2ff823a5d25ab3f625f80d1c6cfc3/package.json)

## Keep the foreign key when writing a row

The returned row retains merchantId and omits the populated merchant object. The input remains available to the caller. This mapping test uses no database. Install the driver for the Sequelize dialect before connecting.

Save [lib-sequelize.mjs](https://github.com/fjellgrunn/lib-sequelize/blob/working/docs/lib-sequelize.mjs) in an empty directory. Run the following with Node.js 22.14+ or 24 and npm.

```sh
npm install --save-exact @fjell/lib-sequelize@5.3.0
node lib-sequelize.mjs
```

```js
import { stripSequelizeReferenceItems } from "@fjell/lib-sequelize";

const entry = {
  merchantId: 0,
  merchant: { key: { kt: "merchant", pk: 0 }, name: "Example" },
  cents: 1250
};
const stored = stripSequelizeReferenceItems(entry, [
  { property: "merchant", column: "merchantId", kta: ["merchant"] }
]);
console.log(stored.merchantId, "merchant" in stored, "merchant" in entry);
```

Expected output

```text
0 false true
```

## Map Items to SQL tables

For an application table with account_id, entry_id and cents, a lookup must constrain both key columns. Declare a unique constraint on (account_id, entry_id). In Sequelize, configure the model’s primary attribute and associations explicitly. The native adapters use their own Item table format.

| API | Use |
| --- | --- |
| `createSequelizeLibrary` | Map primary and parent keys, fields and associations to a Sequelize model. |
| `wrapSequelizeInstance` | Use the adapter’s wrapper when working with a model instance through the library. |
| `createQueryObserver` | Collect bounded PostgreSQL query metrics within one authorized scope. Observation is opt-in. |

Install the driver for your dialect. Version 5.3.0 adds opt-in PostgreSQL query observation with createQueryObserver. It collects bounded metrics and leaves index changes to the operator.

### PostgreSQL query observation

Use [`createQueryObserver`](https://github.com/fjellgrunn/lib-sequelize/blob/working/agent/observation.md) to measure read queries in one trusted tenant and policy scope. It starts disabled. The [two-session test](https://github.com/fjellgrunn/lib-sequelize/blob/working/agent/postgres-observation.mjs) checks ordered pages, duplicate creation, rollback and disabling observation. The [PostgreSQL QuickStart](https://getfjell.com/example-adaptive.html) runs on synthetic data.

## Application checks

Insert entry 0 under two accounts and read each through a new connection. Exercise a rollback in a transaction, then verify both stored values. Check query count, result order and pagination with the actual dialect.

## Documentation

[API reference](https://getfjell.com/lib-sequelize.html?language=typescript) · [Diagram](https://getfjell.com/diagrams.html?language=typescript#flow-lib-sequelize) · [Dependencies](https://getfjell.com/architecture.html?language=typescript#part-lib-sequelize) · [Tests](https://getfjell.com/lib-sequelize.html?language=typescript#reference-check)

[Integration and tests](https://github.com/fjellgrunn/lib-sequelize/blob/working/docs/README.md) · [More examples](https://getfjell.com/example-node.html#sample-lib-sequelize) · [Agent guide](https://getfjell.com/agents.html#guide-lib-sequelize)
