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
