import { randomUUID } from "node:crypto";
import { QueryTypes, type Sequelize } from "sequelize";

interface ScopeRow {
  generation: string;
  body: string;
}

/** Conditional scope replacement on PostgreSQL and SQLite 3.35+. */
export class SequelizeDecisionStore {
  readonly backend: "postgres" | "sqlite";
  readonly maxBytes = 8 * 1024 * 1024;
  readonly #db: Sequelize;
  readonly #table: string;

  constructor(db: Sequelize) {
    const dialect = db.getDialect();
    if (dialect !== "postgres" && dialect !== "sqlite")
      throw new TypeError("Use PostgreSQL or SQLite 3.35+");
    this.backend = dialect;
    this.#db = db;
    this.#table = (dialect === "postgres" ? "public." : "main.") + "fjell_decision_scopes_v1";
  }

  /** Call once as the schema owner. Operations never create or modify schema. */
  async install() {
    const collation = this.backend === "postgres" ? '"C"' : "BINARY";
    await this.#db.query(
      "CREATE TABLE IF NOT EXISTS " +
        this.#table +
        " (scope TEXT COLLATE " +
        collation +
        " NOT NULL PRIMARY KEY, generation TEXT NOT NULL, body TEXT NOT NULL)",
      { transaction: null, logging: false, useMaster: true },
    );
  }

  async #query<T extends object>(sql: string, bind: string[]) {
    return this.#db.query<T>(sql, {
      bind,
      type: QueryTypes.SELECT,
      transaction: null,
      logging: false,
      useMaster: true,
    });
  }

  async load(scope: string) {
    const [row] = await this.#query<ScopeRow>(
      "SELECT generation,body FROM " + this.#table + " WHERE scope=$1",
      [scope],
    );
    if (!row) return null;
    if (typeof row.generation !== "string" || !row.generation || typeof row.body !== "string")
      throw new Error("Invalid decision row");
    return { token: row.generation, body: row.body };
  }

  async commit(scope: string, token: string | null, body: string) {
    if (!body || Buffer.byteLength(body) > this.maxBytes)
      throw new RangeError("Invalid image size");
    const next = randomUUID();
    const options = { transaction: null, logging: false, useMaster: true } as const;
    const [, count] =
      token === null
        ? await this.#db.query(
          "INSERT INTO " +
              this.#table +
              " (scope,generation,body) VALUES ($1,$2,$3) " +
              "ON CONFLICT (scope) DO NOTHING",
          { ...options, bind: [scope, next, body], type: QueryTypes.INSERT },
        )
        : await this.#db.query(
          "UPDATE " + this.#table + " SET generation=$2,body=$3 WHERE scope=$1 AND generation=$4",
          { ...options, bind: [scope, next, body, token], type: QueryTypes.UPDATE },
        );
    if (count !== 0 && count !== 1) throw new Error("Unexpected decision write count");
    return count === 1;
  }
}
