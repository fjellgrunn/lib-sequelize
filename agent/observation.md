# Observe a PostgreSQL workload in 5.3.0

The adapter can measure ordinary Fjell reads without changing the business
query. Collection is off by default. The only mode is `dry-run`. This component
creates no indexes, moves no records and never retries an operation.

## Establish the boundary

Use Node 22+ and a PostgreSQL driver compatible with your Sequelize version.
The test uses `pg@8.23.1` with Sequelize 6.37.8. See the
[application dependency guidance](../README.md#dependency-security) before
installing. Supply the original, unscoped model constructor and static schema
names. Keep credentials, tenant IDs and physical table names out of these names.

Authorize the principal and enforce visibility in the host before the read.
Create a private symbol and a separate observer for each tenant and policy
boundary. Include the principal if answers differ per principal. Keep that
binding in trusted host state. Rotate it on policy changes. Never take a scope
from an HTTP field or share a callback across tenants.

```js
import { createQueryObserver } from '@fjell/lib-sequelize';

// Created by the host for one authorization boundary.
const scope = Symbol();
const observer = createQueryObserver({ scope, models: [Entry], capacity: 64 });

// Called after authorization. The host supplies the actual request binding.
async function readPage(requestScope, permittedOwners) {
  return observer.run(requestScope, () => library.operations.all(
    { orderBy: [{ field: 'score', direction: 'desc' }] },
    permittedOwners,
    { limit: 20, offset: 0 }
  ));
}

const page = await readPage(scope, [{ kt: 'team', lk: 0 }]);
const measurements = observer.snapshot();
observer.stop();
```

A mismatched scope runs ordinary application code exactly once with collection
disabled. It **does not deny access**. A callback or query throwing an error
still rejects. Each call to `run` starts a fresh request in the current Node
async context. Await all its reads before returning. Child work that outlives a
request loses observation. Nested runs replace the outer observation context
until they return. Use the same installed copy of the adapter for the observer
and Fjell operations.

## Interpret a snapshot

The copy returned by `snapshot()` belongs to the operator. Keep it in the
trusted process and outside any client result or portable read envelope. It
contains cardinality and timing information that can itself be sensitive.
The observer records no SQL text, predicate values, keys, row data, stack
traces, symbols, connection strings or finder parameters. Existing application,
Fjell and Sequelize logging have separate controls and can include input data.

| Field | Meaning |
| --- | --- |
| `mode`, `enabled`, `reason` | Dry run state and whether collection stopped |
| `events` | Completed samples in completion order. Group by `request` and sort by `sequence` for invocation order |
| `model`, `operation` | Static model name and `all`, `get`, `create`, `update` or `remove` |
| `predicates` | Canonical conjunction of declared field names and operators. Supported operators are `eq ne gt gte lt lte in is not` |
| `projection`, `order` | Declared base attributes and effective adapter order with uppercase directions |
| `parents`, `pagination` | Ordered immediate-parent-first key types, limit presence and nonzero offset flag |
| `cardinality`, `total` | Returned rows and adapter count before pagination. A successful single write counts as one |
| `latencyMs` | Monotonic elapsed time. Reads include row processing and the count for `all`. Write samples measure mutation work |
| `bytes` | Estimate of base scalar payload only, excluding wire framing, includes and object overhead. Numeric values and dates cost eight bytes, booleans one, strings their UTF-8 size and buffers their length. Null means unknown |
| `writesPerSecond` | Successful adapter mutations divided by observer lifetime, including idle time, independent of event eviction |
| `discarded` | Counts of unsupported shapes, exceeded request budgets and evicted samples |

The observer derives owner paths from the resolved SQL field names.
It never rereads the caller's key or location objects. The packaged check
compares SQL, getter calls and results on both paths. The measurements
describe the adapter request before Sequelize applies its own hooks. `one` delegates to `all`, and an upsert can perform both create and update.
The write rate measures operation activity without claiming a transaction
committed. Raw driver calls, independent sessions, custom finder SQL and
application actions have no automatic samples. A failed read produces no
completed event. Only authorized successful reads are suitable for analysis.
A recurring parent path can suggest a batch for separate testing. No event
proves a query is safe to combine, replay, cache or authorize.

### Limits and unsupported inputs

- Supply 1–16 distinct original PostgreSQL models, each with 1–64 declared
  attributes. Use ASCII identifiers of up to 63 characters starting with a
  letter or underscore. Scoped models and nonempty default scopes are rejected.
- Retain 1–512 events, default 64. At most 32 concurrent runs per observer
  collect up to 128 operations each. Excess work still runs normally.
- Samples support at most 24 predicates, 8 sort fields and 5 direct parent
  levels. Disjunctions, indirect relationship expressions, unknown operators
  and unsupported parent paths are discarded. They are never simplified into
  a different predicate.
- Estimates inspect at most 1,024 scalar cells and report at most 65,536
  bytes. Larger or complex payloads yield `null`. No value is serialized to
  obtain the estimate. Writes also have `bytes: null`.

## Rehearse and roll back

Run the [packaged test](postgres-observation.mjs) only on a disposable
loopback PostgreSQL instance. Supply `FJELL_TEST_POSTGRES_URL` through the
test environment. It must select `127.0.0.1` and the database `observer`, with
no query parameters. The test creates a unique synthetic table and drops it on
exit. Duplicate creation intentionally produces an existing adapter diagnostic.

```sh
# Source checkout with the repository lockfile
npm ci
npm run build
npm test
npm run test:postgres

# Separate consumer with the reviewed package and pg installed
node node_modules/@fjell/lib-sequelize/agent/postgres-observation.mjs
```

For a paired timing diagnostic, set `FJELL_OBSERVATION_BENCHMARK=1` on the
test. It alternates ordinary and observed calls, discards 20 warm-up pairs,
then reports all 100 measurements per path as totals and p50/p95/p99 in
milliseconds. Small loopback timings do not establish production benefit.

Deploy the library with observation off. Start with a single approved host
scope and an explicit latency budget. Compare authorized ordered rows, keys,
metadata, error rates and latency against the ordinary path. Abort on a
mismatch, sensitive fields, cross-scope samples or a budget violation. Call
`observer.stop()` to purge retained events immediately and permanently
disarm pending completions. Discard previously exported snapshots separately.
Remove the wrapper and rerun the same parity check. The ordinary read requires
no migration. Restore the prior application lockfile and redeploy the prior
build to revert the package. There is no database rollback for observation.
