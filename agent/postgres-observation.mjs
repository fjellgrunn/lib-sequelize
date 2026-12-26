/**
 * Standalone integration test for a disposable loopback PostgreSQL database.
 * Only creates and drops its own uniquely named table.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DataTypes, Sequelize } from 'sequelize';
import { createRegistry } from '@fjell/lib';
import * as Fjell from '@fjell/lib-sequelize';

const url = new URL(process.env.FJELL_TEST_POSTGRES_URL);
assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.pathname, '/observer');
assert.equal(url.search, '');
const settings = { logging: false, pool: { max: 2, min: 0 } };
let capturedSql;
const db = new Sequelize(url.href, { ...settings, logging: sql => capturedSql?.push(sql) });
const other = new Sequelize(url.href, settings);
const tableName = 'fjell_observer_' + randomUUID().replaceAll('-', '');
const define = connection => connection.define('entry', {
  id: { type: DataTypes.INTEGER, primaryKey: true },
  teamId: { type: DataTypes.INTEGER, allowNull: false },
  score: DataTypes.INTEGER,
  label: DataTypes.STRING
}, { tableName });
const Entry = define(db);
const External = define(other);
const { operations } = Fjell.createSequelizeLibrary(
  createRegistry(), Fjell.createCoordinate(['entry', 'team']), [Entry],
  Fjell.createOptions({ deleteOnRemove: true })
);
const owner = [{ kt: 'team', lk: 0 }];
const key = { kt: 'entry', pk: 0, loc: owner };
const query = () => operations.all({
  compoundCondition: {
    compoundType: 'AND',
    conditions: [{ column: 'score', operator: '>=', value: 3 }]
  },
  orderBy: [{ field: 'score', direction: 'desc' }]
}, owner, { limit: 1, offset: 1 });
const scope = Symbol();
let created = false;
try {
  await Entry.sync();
  created = true;
  await Entry.bulkCreate([
    { id: 0, teamId: 0, score: 4, label: 'private-a' },
    { id: 1, teamId: 0, score: 6, label: 'private-b' },
    { id: 2, teamId: 1, score: 5, label: 'private-c' }
  ]);
  const original = await query();
  assert.deepEqual(original.items.map(item => item.key), [key]);
  assert.equal(original.metadata.total, 2);
  const observer = Fjell.createQueryObserver?.({ scope, models: [Entry] });
  // A missing observer must fail this test even when ordinary reads still work.
  const observed = observer ? await observer.run(scope, query) : await query();
  assert.deepEqual(observed, original);
  assert.equal(observer?.snapshot().events.length ?? 0, 1, 'one real all() observation');
  const event = observer.snapshot().events[0];
  assert.equal(event.model, 'entry');
  assert.equal(event.operation, 'all');
  assert.deepEqual(event.predicates, [
    { field: 'score', operator: 'gte' }, { field: 'teamId', operator: 'eq' }
  ]);
  assert.deepEqual(event.parents, ['team']);
  assert.deepEqual(event.order, [{ field: 'score', direction: 'DESC' }]);
  assert.deepEqual(event.pagination, { limited: true, offset: true });
  assert.equal(event.cardinality, 1);
  assert.equal(event.total, 2);
  assert.ok(event.bytes > 0);
  assert.ok(event.latencyMs >= 0);
  // Neither an unrelated host scope nor a detached ordinary read is recorded.
  assert.deepEqual(await observer.run(Symbol(), query), original);
  assert.deepEqual(await query(), original);
  assert.equal(observer.snapshot().events.length, 1);

  // Accessors may have observable behavior. Additional reads of caller-owned
  // key properties can change the authorization predicate before PostgreSQL.
  const inspectAccess = async (kind, observe) => {
    let kt = 0;
    let lk = 0;
    let loc = 0;
    const path = [{
      get kt() { kt++; return 'team'; },
      get lk() { lk++; return 0; }
    }];
    const target = { kt: 'entry', pk: 0, get loc() { loc++; return path; } };
    const call = () => kind === 'all' ? operations.all({}, path) : operations.get(target);
    capturedSql = [];
    const result = observe ? await observer.run(scope, call) : await call();
    const sql = capturedSql;
    capturedSql = null;
    assert.ok(sql.length > 0);
    return { result, kt, lk, loc, sql };
  };
  for (const kind of ['get', 'all']) {
    const ordinary = await inspectAccess(kind, false);
    const measured = await inspectAccess(kind, true);
    assert.deepEqual(measured, ordinary, kind + ' must leave caller accessors untouched');
  }

  // A second session's changes are invisible until commit. Rollback restores the first answer.
  const rollback = new Error('expected rollback');
  await assert.rejects(other.transaction(async transaction => {
    await External.update({ score: 7 }, { where: { id: 0 }, transaction });
    assert.equal((await External.findByPk(0, { transaction })).get('score'), 7);
    assert.deepEqual(await observer.run(scope, query), original);
    throw rollback;
  }), error => error === rollback);
  assert.deepEqual(await query(), original);
  await External.update({ score: 7 }, { where: { id: 0 } });
  assert.equal((await observer.run(scope, query)).items[0].key.pk, 1);
  await observer.run(scope, async () => {
    assert.equal((await operations.get(key)).score, 7);
    await assert.rejects(operations.get({ ...key, loc: [{ kt: 'team', lk: 1 }] }));
    const added = { ...key, pk: 3 };
    await operations.create({ label: 'private-d', score: 3 }, { key: added });
    await assert.rejects(operations.create({ label: 'private-e', score: 9 }, { key: added }));
    assert.equal((await operations.get(added)).score, 3);
    await operations.update(added, { score: 8 });
    assert.equal((await operations.get(added)).score, 8);
    await operations.remove(added);
    await assert.rejects(operations.get(added));
  });
  const snapshot = observer.snapshot();
  assert.equal(snapshot.mode, 'dry-run');
  assert.doesNotMatch(JSON.stringify(snapshot), /private-|postgres:|fjell_observer_/);
  assert.deepEqual(snapshot.events.filter(e => !['get', 'all'].includes(e.operation))
    .map(e => e.operation), ['create', 'update', 'remove']);
  assert.ok(snapshot.writesPerSecond > 0);
  const current = await query();
  observer.stop();
  assert.deepEqual(await observer.run(scope, query), current);
  assert.equal(observer.snapshot().events.length, 0);
  // Optional paired diagnostic. Alternate order and exclude twenty warm-up
  // pairs. Keep slow samples and the full cost of the async scope.
  if (process.env.FJELL_OBSERVATION_BENCHMARK === '1') {
    const sample = Fjell.createQueryObserver({ scope, models: [Entry], capacity: 32 });
    const timings = { ordinary: [], observed: [] };
    for (let i = 0; i < 120; i++) {
      for (const mode of i % 2 ? ['ordinary', 'observed'] : ['observed', 'ordinary']) {
        const start = performance.now();
        const result = mode === 'ordinary' ? await query() : await sample.run(scope, query);
        const elapsed = performance.now() - start;
        assert.deepEqual(result, current);
        timings[mode].push(elapsed);
      }
    }
    assert.equal(sample.snapshot().discarded.evicted, 88);
    sample.stop();
    const stats = measured => {
      const values = measured.slice(20);
      const samples = values.toSorted((a, b) => a - b);
      return {
        n: values.length, sum: values.reduce((a, b) => a + b),
        p50: samples[49], p95: samples[94], p99: samples[98]
      };
    };
    console.log(JSON.stringify({ measurement: 'paired-loopback-ms',
      ordinary: stats(timings.ordinary), observed: stats(timings.observed) }));
  }
  const [[{ version }]] = await db.query("SELECT current_setting('server_version') AS version");
  console.log(JSON.stringify({ status: 'passed', version, events: snapshot.events.length,
    sessions: 2, rollback: true, killSwitch: true, event }));
} finally {
  try {
    if (created) await Entry.drop();
  } finally {
    await Promise.all([db.close(), other.close()]);
  }
}
