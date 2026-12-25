# Working on @fjell/lib-sequelize

[@fjell/lib-sequelize@5.2.0](https://www.npmjs.com/package/@fjell/lib-sequelize/v/5.2.0) · [source v5.2.0](https://github.com/fjellgrunn/lib-sequelize/tree/9bde258dbc81aaef18c6a15874601fbca62bc97c) · [field guide](https://getfjell.com/lib-sequelize.html?language=typescript)

Use PostgreSQL or SQLite when relationships, indexes and an explicit transaction boundary drive the design.

**When to skip it.** Keep direct Sequelize models for operations that need no shared Item behavior, hook boundary or portable identity.

## Before editing

Use the verified tag for reproduction. Recheck the version in `package.json` before applying this to a newer checkout.

1. Read the [local decision](guide/index.md) and [integration boundaries](guide/integration.md). Confirm the application's actual version and dependencies.
2. Start with the [consumer example](guide/usage.md). Can a direct save slip past a hook boundary? Compare the program's last line with the expected observation.
3. Reproduce against the [focused source tests](guide/playbooks.md) and report the exact revision and Node version. Exercise any new behavior in the application as well as in the library.

TypeScript maps Sequelize models. Native previews store JSON Items in a dedicated SQL schema. Existing normalized tables require an explicit mapping. Supply your dialect driver.

Keep Vitest 4 coverage floors at 90% for statements and lines, 85% for functions and 80% for branches. In 5.2.0, `sqlite3` is an optional peer (^6.0.1). Install the driver for the dialect you actually use. This example uses `pg`. Review the [Sequelize UUID advisory](https://github.com/advisories/GHSA-w5hq-g745-h8pq) on the resolved tree before adoption.

## Evidence for the change

Put zero under two parents. Read each association, then roll back a rejected change and check the original rows.

If you are working in the full Fjell workspace, follow the parent `AGENTS.md` for linking, review and release procedures. Include the failing assertion, the smallest change, the passing check and what remains unverified. Keep synthetic fixtures separate from customer data. If you only read the [machine-readable decision](https://getfjell.com/agents/lib-sequelize.json), label the result as a proposal.
