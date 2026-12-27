# @fjell/lib-sequelize · Node.js example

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

[API and application responsibilities](integration.md) · [Verification](playbooks.md)
