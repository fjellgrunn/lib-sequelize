# @fjell/lib-sequelize · Integration

[npm 5.3.0](https://www.npmjs.com/package/@fjell/lib-sequelize/v/5.3.0) · [Release source](https://github.com/fjellgrunn/lib-sequelize/tree/3f686ff85bf2ff823a5d25ab3f625f80d1c6cfc3) · [Manifest](https://github.com/fjellgrunn/lib-sequelize/blob/3f686ff85bf2ff823a5d25ab3f625f80d1c6cfc3/package.json)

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

## Direct dependencies

Declared Fjell dependencies in the [release manifest](https://github.com/fjellgrunn/lib-sequelize/blob/3f686ff85bf2ff823a5d25ab3f625f80d1c6cfc3/package.json).

- [`@fjell/core`](https://getfjell.com/core.html?language=typescript) · `5.0.3`
- [`@fjell/lib`](https://getfjell.com/lib.html?language=typescript) · `5.0.4`
- [`@fjell/logging`](https://getfjell.com/logging.html?language=typescript) · `5.0.2`
- [`@fjell/registry`](https://getfjell.com/registry.html?language=typescript) · `5.0.3`
- [`@fjell/types`](https://getfjell.com/types.html?language=typescript) · `5.0.1`
- [`@fjell/validation`](https://getfjell.com/validation.html?language=typescript) · `5.0.3`

## Related APIs

- [Validate a change before writing](https://getfjell.com/lib.html?language=typescript)
- [Resolve an operation by coordinate](https://getfjell.com/registry.html?language=typescript)
- [Document paths and write conditions](https://getfjell.com/lib-firestore.html?language=typescript)

[Run the example](usage.md) · [Verify the result](playbooks.md)
