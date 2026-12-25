# Connecting @fjell/lib-sequelize

Use the verified tag for reproduction. Recheck the version in `package.json` before applying this to a newer checkout.

## Where it fits

Use PostgreSQL or SQLite when relationships, indexes and an explicit transaction boundary drive the design. TypeScript maps Sequelize models. Native previews store JSON Items in a dedicated SQL schema. Existing normalized tables require an explicit mapping. Supply your dialect driver.

The [example](usage.md) makes one point observable. A real Sequelize model runs on a temporary PGlite database. Fjell rejects a direct save on a wrapped row. A separate Sequelize transaction sees its own change, then rolls back to shirt 7. PGlite provides a single local PostgreSQL session. The wrapper emits an expected diagnostic. Test multi-session locking, deployed dialects and actual application hooks separately.

## Two connections to consider

| Neighbor | How the application uses it |
| --- | --- |
| [@fjell/lib](https://getfjell.com/lib.html?language=typescript) | Put the rule in the application operation. Test whether a direct model write would skip it. |
| [@fjell/lib-firestore](https://getfjell.com/lib-firestore.html?language=typescript) | When moving from rows to documents, retain the foreign key even when the joined name is absent. |

These are design choices. The actual direct Fjell relationships in the [release manifest](https://github.com/fjellgrunn/lib-sequelize/blob/9bde258dbc81aaef18c6a15874601fbca62bc97c/package.json) are listed below.

[@fjell/core](https://getfjell.com/core.html?language=typescript), [@fjell/lib](https://getfjell.com/lib.html?language=typescript), [@fjell/logging](https://getfjell.com/logging.html?language=typescript), [@fjell/registry](https://getfjell.com/registry.html?language=typescript), [@fjell/types](https://getfjell.com/types.html?language=typescript), [@fjell/validation](https://getfjell.com/validation.html?language=typescript).

## Try the boundary in your application

Put zero under two parents. Read each association, then roll back a rejected change and check the original rows.

Check an outcome and its side effects separately. Keep the authorization decision with the application. [Read the related chapters](https://getfjell.com/books.html#route-concurrency) or [run the focused checks](playbooks.md).
