# @fjell/lib-sequelize · Test an integration

[npm 5.3.0](https://www.npmjs.com/package/@fjell/lib-sequelize/v/5.3.0) · [Release source](https://github.com/fjellgrunn/lib-sequelize/tree/3f686ff85bf2ff823a5d25ab3f625f80d1c6cfc3) · [Manifest](https://github.com/fjellgrunn/lib-sequelize/blob/3f686ff85bf2ff823a5d25ab3f625f80d1c6cfc3/package.json)

## Verify the release

1. Use an empty directory and the [example program](https://github.com/fjellgrunn/lib-sequelize/blob/working/docs/lib-sequelize.mjs). Check the output against the example below.
2. Inspect the dependency tree with `npm ls @fjell/lib-sequelize` and confirm `5.3.0`. Match the installed version to the [release source](https://github.com/fjellgrunn/lib-sequelize/tree/3f686ff85bf2ff823a5d25ab3f625f80d1c6cfc3) before comparing behavior.
3. Insert entry 0 under two accounts and read each through a new connection. Exercise a rollback in a transaction, then verify both stored values. Check query count, result order and pagination with the actual dialect.

Install the driver for your dialect. Version 5.3.0 adds opt-in PostgreSQL query observation with createQueryObserver. It collects bounded metrics and leaves index changes to the operator.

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

## Review a change

Check the consumer’s lockfile and the selected operation before editing. Reproduce the failing case in isolation. Keep a regression test for both success and failure. Compare the observable result and generated requests or stored values with the previous release before rollout.

[API reference](https://getfjell.com/lib-sequelize.html?language=typescript) · [Diagram](https://getfjell.com/diagrams.html?language=typescript#flow-lib-sequelize) · [Dependencies](https://getfjell.com/architecture.html?language=typescript#part-lib-sequelize) · [Tests](https://getfjell.com/lib-sequelize.html?language=typescript#reference-check)
