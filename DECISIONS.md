# Store decisions in Sequelize

`@fjell/lib-sequelize/decisions` implements the storage contract from `@fjell/decisions/store`. Persist decision scopes through Sequelize on SQLite and PostgreSQL with conditional row updates. The ordinary Item API is unchanged.

Install Decisions 0.2.0 and this component together with Node.js 22.14+ or 24.

~~~sh
npm install --save-exact https://github.com/fjellgrunn/studio/releases/download/v0.2.0/fjell-decisions-0.2.0.tgz @fjell/lib-sequelize@5.4.0
~~~

Supply `database`, an existing Sequelize 6 instance configured for PostgreSQL or SQLite 3.35+. The host must supply an authenticated `access` object with a scope, actor and authorization function. The calling application supplies the initial offers, goals and coverage in `seed`.

```js
import { StoredDecisions } from "@fjell/decisions/store";
import { SequelizeDecisionStore } from "@fjell/lib-sequelize/decisions";

const store = new SequelizeDecisionStore(database);
await store.install(); // Once, using the schema owner
const host = new StoredDecisions(store, access);
await host.initialize(seed); // Only for a new scope
const decision = await host.current(0);
console.log(decision.ref.key, decision.answer);
```

To resume, construct the host again with the same scope and omit initialization. Pass `host.reader()` to observers. Keep the raw store and the host in trusted code.

## Persistence

Use this entry when the application owns a Sequelize connection. Install its table once with `await store.install()`. It stores one complete image per scope in `public.fjell_decision_scopes_v1` on PostgreSQL or `main.fjell_decision_scopes_v1` on SQLite. Initial insert ignores an existing scope. Updates specify the observed generation. The driver reports the affected row count. Use the primary connection for reads. The image limit is 8 MiB.

These operations use their own atomic statements outside any ambient transaction. Install the dialect driver in the application. Other dialects are rejected. For direct pg, a normalized schema, a database clock and an independent hold inbox, use `@fjell/lib-postgresql/decisions`. It can open the original Decisions v1 schema. The Sequelize table uses a separate storage format.

All changes to the protected facts, holds, permissions and bookings must go through the same authority. If records in another system change independently, its writes are outside this guarantee. Retry an uncertain approval with its original decision reference and request ID. External provisioning needs a separate protocol.

## Verify from source

Run `npm run build`, then `npm run test:decisions`. The fixture creates its own temporary files. The test races three writers, checks the stored result after reopening and rejects stale or oversized replacements.
