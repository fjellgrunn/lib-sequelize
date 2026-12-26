# Verify @fjell/lib-sequelize 5.3.0

## PostgreSQL observation

Use the [5.3.0 source example](https://github.com/fjellgrunn/lib-sequelize/blob/2ed5d6004c73378dcdcac2ea83df3263fd66bdbf/agent/postgres-observation.mjs) and the
[operator instructions](observation.md#rehearse-and-roll-back). The script
requires two real PostgreSQL sessions on a disposable loopback instance. A
passing run prints a final JSON object with `status` set to `passed` and
`rollback` and `killSwitch` both true. Inspect cost and supported limits
separately. The integration test exercises a synthetic table only.

## Reproduce the earlier creation checks

[Baseline 5.2.0 at 9bde258dbc81](https://github.com/fjellgrunn/lib-sequelize/tree/9bde258dbc81aaef18c6a15874601fbca62bc97c) · [Evidence file](https://github.com/fjellgrunn/lib-sequelize/blob/9bde258dbc81aaef18c6a15874601fbca62bc97c/tests/ops/create.test.ts)

Run source checks only from a clean, trusted checkout. An installed package may omit the test suite. The linked baseline predates this documentation package. Repeat the check on the installed version before claiming it passed there. Read the test file, fixtures, hooks and service requirements before running any commands. Installation may download dependencies and execute project build steps.

Use Node.js 24 and the source lockfile. Run npm test separately for broader coverage. Some full test scripts also run formatting or generate output. The first check is local. A PostgreSQL claim requires a PostgreSQL run with the actual driver.

```sh
npm ci
npx --no-install vitest run tests/ops/create.test.ts
```

## Test the consumer separately

The following is a proposed application exercise. The linked source check covers one part of the problem. It cannot certify the consuming application.

1. Build an isolated SQL fixture containing entry 0 under A and B. Verify round trips. Change A inside a transaction and deliberately abort it.
2. **Observe success.** A read after rollback returns the two original amounts. A separate committed update affects only A.
3. **Break one assumption.** Insert the same complete identity twice. An explicit duplicate outcome must leave one row and preserve the original body.
4. **Check the boundary.** SQLite and PostgreSQL use different locking and driver behavior. Name the engine actually tested. Never infer a production schema migration from a demonstration.

Start with an assertion that fails for the intended reason. A missing tool, permission failure or skipped case cannot serve as that failure. Restore the correct implementation, repeat both checks and keep the failing fixture in the suite.

## Handoff

Return the identity constraint, parameter bindings using synthetic inputs and a read from outside the transaction.

Record the revision, runtime, command, exit status and skipped services. Separate the observed baseline, the observed application result and what remains unverified. Stop when the version or surface differs from the one reviewed. Request an updated source reference before proceeding.

[Integration](use.md) · [Machine contract](../FJELL_AGENT.json)
