import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { QueryTypes, Sequelize } from "sequelize";
import { SequelizeDecisionStore } from "@fjell/lib-sequelize/decisions";

export async function fixture(t, dialect = "sqlite", run) {
  const root = run?.dir ?? (await mkdtemp(join(tmpdir(), "fjell-sql-")));
  let db;
  t.after(async () => {
    await db?.close();
    if (!run) await rm(root, { recursive: true, force: true });
  });
  async function open() {
    await db?.close();
    if (dialect === "postgres") {
      const host = process.env.FJELL_TEST_SOCKET;
      assert(host && isAbsolute(host), "Use a disposable local PostgreSQL socket");
      db = new Sequelize({
        database: "fjell_lab",
        username: "postgres",
        dialect,
        host,
        port: 5432,
        logging: false,
        dialectOptions: { ssl: false },
      });
      const [row] = await db.query("SELECT current_database() AS name,inet_server_addr() AS host", {
        type: QueryTypes.SELECT,
      });
      assert.deepEqual(row, { name: "fjell_lab", host: null });
    } else {
      db = new Sequelize({
        dialect: "sqlite",
        storage: join(root, "decisions.sqlite"),
        logging: false,
      });
    }
    return new SequelizeDecisionStore(db);
  }
  const store = await open();
  await store.install();
  return { store, reopen: open };
}
