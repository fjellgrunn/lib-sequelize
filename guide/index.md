# @fjell/lib-sequelize in a team roster

[@fjell/lib-sequelize@5.2.0](https://www.npmjs.com/package/@fjell/lib-sequelize/v/5.2.0) · [source v5.2.0](https://github.com/fjellgrunn/lib-sequelize/tree/9bde258dbc81aaef18c6a15874601fbca62bc97c) · [field guide](https://getfjell.com/lib-sequelize.html?language=typescript)

Use the verified tag for reproduction. Recheck the version in `package.json` before applying this to a newer checkout.

## Can a direct save slip past a hook boundary?

A real Sequelize model runs on a temporary PGlite database. Fjell rejects a direct save on a wrapped row. A separate Sequelize transaction sees its own change, then rolls back to shirt 7.

| Decision | Criterion |
| --- | --- |
| Choose this library | Use PostgreSQL or SQLite when relationships, indexes and an explicit transaction boundary drive the design. |
| Keep it simpler | Keep direct Sequelize models for operations that need no shared Item behavior, hook boundary or portable identity. |
| Responsibility of the caller | TypeScript maps Sequelize models. Native previews store JSON Items in a dedicated SQL schema. Existing normalized tables require an explicit mapping. Supply your dialect driver. |

## Choose a starting point

- [Run one program](usage.md) from a clean consumer. Expected result — The direct save was blocked. PGlite restored shirt 7 on rollback.
- [Trace the interfaces](integration.md) to see what belongs in the surrounding application.
- [Check the source and plan a failure case](playbooks.md) against the verified release.
- [Read the field books](https://getfjell.com/books.html#route-concurrency) · Can two writers both save an old version?

[Decision data](https://getfjell.com/agents/lib-sequelize.json) · [All sixteen exercises](https://github.com/fjellgrunn/example-node/blob/a67a9797ed28874a4d0cb6c7c2512ea2673ae076/recipes.json)
