import { DataTypes, Op, Sequelize } from 'sequelize';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createRegistry } from '@fjell/lib';
import { type Item } from '@fjell/types';
import { createCoordinate, createOperations, createOptions, createQueryObserver } from '../src/index.js';
import { beginObservation } from '../src/metrics/QueryObserver.js';
import { estimateBytes, type ReadInput } from '../src/metrics/QueryShape.js';

// Real Sequelize model metadata without a network connection. The separate
// test:postgres script runs the published API against two database sessions.
const db = new Sequelize({ dialect: 'postgres', logging: false });
const Entry = db.define('entry', {
  id: { type: DataTypes.INTEGER, primaryKey: true },
  teamId: DataTypes.INTEGER, clubId: DataTypes.INTEGER, name: DataTypes.STRING
}, { timestamps: false, scopes: { short: { attributes: ['id'] } } });
const Other = db.define('other', { name: DataTypes.STRING });
const scope = Symbol('customer-a');
const setup = (capacity?: number) => createQueryObserver({ scope, models: [Entry], capacity });
const input = { kta: ['entry', 'team', 'club'] };
const rows = [Entry.build({ id: 0, teamId: 2, clubId: 0, name: 'unredacted' })];
const record = () => beginObservation(Entry, 'get', () => ({ ...input, where: { id: 0, teamId: 2, clubId: 0 } }))?.(rows);
afterAll(() => db.close());

describe('PostgreSQL query observation', () => {
  it('collects only normal successful PostgreSQL operations in an explicitly enabled scope', async () => {
    const observer = setup();
    const read = vi.spyOn(Entry, 'findOne').mockResolvedValue(rows[0]);
    const operations = createOperations<Item<'entry', 'team', 'club'>, 'entry', 'team', 'club'>(
      [Entry], createCoordinate(['entry', 'team', 'club']), createRegistry(), createOptions()
    );
    const get = () => operations.get({
      kt: 'entry', pk: 0, loc: [{ kt: 'team', lk: 2 }, { kt: 'club', lk: 0 }]
    });
    try {
      const original = await get();
      expect(await observer.run(Symbol('customer-a'), get)).toEqual(original);
      expect(observer.snapshot().events).toEqual([]);
      expect(await observer.run(scope, get)).toEqual(original);
      read.mockResolvedValueOnce(null);
      await expect(observer.run(scope, get)).rejects.toThrow();
      expect(read).toHaveBeenCalledTimes(4);
      expect(observer.snapshot().events).toEqual([expect.objectContaining({
        model: 'entry', operation: 'get', request: 1, sequence: 1,
        predicates: [
          { field: 'clubId', operator: 'eq' }, { field: 'id', operator: 'eq' }, { field: 'teamId', operator: 'eq' }
        ],
        parents: ['team', 'club'], projection: ['clubId', 'id', 'name', 'teamId'],
        cardinality: 1, total: 1, bytes: 34
      })]);
      expect(JSON.stringify(observer.snapshot())).not.toMatch(/unredacted|customer-a/);
    } finally {
      read.mockRestore();
    }
  });

  it('captures only the primary field for primary-key lookups', async () => {
    const observer = setup();
    const find = vi.spyOn(Entry, 'findByPk').mockImplementation(async () =>
      Entry.build({ id: 0, teamId: 2, clubId: 0, name: 'synthetic' }));
    const primary = createOperations<Item<'entry'>, 'entry'>(
      [Entry], createCoordinate(['entry']), createRegistry(), createOptions()
    );
    const nested = createOperations<Item<'entry', 'team'>, 'entry', 'team'>(
      [Entry], createCoordinate(['entry', 'team']), createRegistry(), createOptions()
    );
    try {
      await observer.run(scope, async () => {
        await primary.get({ kt: 'entry', pk: 0 });
        // @ts-expect-error Legacy JavaScript lookups permit an empty location array.
        await nested.get({ kt: 'entry', pk: 0, loc: [] });
      });
      expect(find).toHaveBeenCalledTimes(2);
      const events = observer.snapshot().events;
      expect(events).toHaveLength(2);
      for (const e of events) {
        expect(e.predicates).toEqual([{ field: 'id', operator: 'eq' }]);
        expect(e.parents).toEqual([]);
      }
    } finally {
      find.mockRestore();
    }
  });

  it('measures all and delegated one without changing pagination, order or the caller query', async () => {
    const observer = setup();
    const count = vi.spyOn(Entry, 'count').mockResolvedValue(2);
    const findAll = vi.spyOn(Entry, 'findAll').mockResolvedValue(rows);
    const ops = createOperations<Item<'entry'>, 'entry'>(
      [Entry], createCoordinate(['entry']), createRegistry(), createOptions()
    );
    const query = { orderBy: [{ field: 'name', direction: 'desc' as const }] };
    try {
      const result = await observer.run(scope, () => ops.all(query, [], { limit: 1, offset: 1 }));
      expect(result.metadata).toMatchObject({ total: 2, returned: 1, limit: 1, offset: 1, hasMore: false });
      expect(await observer.run(scope, () => ops.one({ orderBy: [{ field: 'id', direction: 'asc' }] })))
        .toEqual(result.items[0]);
      expect(query.orderBy[0].direction).toBe('desc');
      expect(observer.snapshot().events).toMatchObject([
        { operation: 'all', parents: [], cardinality: 1, total: 2,
          order: [{ field: 'name', direction: 'DESC' }], pagination: { limited: true, offset: true } },
        { operation: 'all', order: [{ field: 'id', direction: 'ASC' }], pagination: { limited: true, offset: false } }
      ]);
      expect(findAll).toHaveBeenCalledTimes(2);
      expect(count).toHaveBeenCalledTimes(2);
    } finally {
      count.mockRestore();
      findAll.mockRestore();
    }
  });

  it('recognizes repeated shapes independent of literals, typed keys and predicate order', async () => {
    const observer = setup();
    await observer.run(scope, async () => {
      for (const id of [0, '0', 'never-keep-this']) {
        const where = {
          teamId: { [Op.eq]: id }, [Op.and]: {
            name: { [Op.in]: [id] }, id: { [Op.lt]: 13, [Op.gte]: 0 }
          }
        };
        beginObservation(Entry, 'all', () => ({
          ...input, where, order: [['name', 'ASC'], ['id', 'DESC']], limited: true, offset: true
        }))?.([], 4);
      }
      beginObservation(Entry, 'all', () => ({
        ...input, where: { id: { [Op.gte]: 22, [Op.lt]: 24 }, name: { [Op.in]: [] }, teamId: { [Op.eq]: -1 } }
      }))?.([]);
    });
    const { events } = observer.snapshot();
    expect(events.map(e => [e.request, e.sequence])).toEqual([[1, 1], [1, 2], [1, 3], [1, 4]]);
    for (const event of events) {
      expect(event.predicates).toEqual([
        { field: 'id', operator: 'gte' }, { field: 'id', operator: 'lt' }, { field: 'name', operator: 'in' },
        { field: 'teamId', operator: 'eq' }
      ]);
    }
    expect(events[0]).toMatchObject({
      projection: ['clubId', 'id', 'name', 'teamId'],
      order: [{ field: 'name', direction: 'ASC' }, { field: 'id', direction: 'DESC' }],
      pagination: { limited: true, offset: true }, bytes: 0, cardinality: 0, total: 4
    });
    expect(events[3].pagination).toEqual({ limited: false, offset: false });
    expect(JSON.stringify(events)).not.toContain('never-keep-this');
  });

  it('isolates concurrent and nested scopes without changing writes or invoking a callback twice', async () => {
    const first = setup();
    const secondScope = Symbol();
    const second = createQueryObserver({ scope: secondScope, models: [Entry] });
    const runOnce = vi.fn(() => beginObservation(Entry, 'create')?.());
    await Promise.all([
      first.run(scope, async () => {
        await second.run(scope, record);
        beginObservation(Other, 'update')?.();
        await second.run(secondScope, runOnce);
        record();
      }),
      second.run(secondScope, async () => {
        await Promise.resolve();
        beginObservation(Entry, 'remove')?.();
      })
    ]);
    expect(runOnce).toHaveBeenCalledOnce();
    expect(first.snapshot().events.map(e => e.operation)).toEqual(['get']);
    expect(first.snapshot().writesPerSecond).toBe(0);
    expect(second.snapshot().events.map(e => e.operation).sort()).toEqual(['create', 'remove']);
    expect(second.snapshot().writesPerSecond).toBeGreaterThan(0);
    expect(second.snapshot().events[0]).toMatchObject({
      bytes: null, cardinality: 1, predicates: [], order: [], parents: [], projection: []
    });
    expect(second.snapshot().mode).toBe('dry-run');
  });

  it('preserves the original result and error including overflow and late completions', async () => {
    const observer = setup(2);
    const error = new Error('private');
    const invoke = vi.fn(() => { throw error; });
    await expect(observer.run(scope, invoke)).rejects.toBe(error);
    expect(invoke).toHaveBeenCalledOnce();
    await observer.run(scope, () => {
      for (let i = 0; i < 129; i++) record();
    });
    const first = observer.snapshot();
    expect(first.discarded).toEqual({ evicted: 126, unsupported: 0, budget: 1 });
    expect(first.events.map(e => e.sequence)).toEqual([127, 128]);
    first.events[0].parents.length = 0;
    first.discarded.evicted = 0;
    expect(observer.snapshot().events[0].parents).toEqual(['team', 'club']);
    expect(observer.snapshot().discarded.evicted).toBe(126);
    const complete = await observer.run(scope, () => beginObservation(Entry, 'update'));
    complete?.();
    expect(observer.snapshot().writesPerSecond).toBe(0);
    await observer.run(scope, async () => {
      const late = beginObservation(Entry, 'update');
      observer.stop();
      late?.();
      record();
    });
    expect(await observer.run(scope, () => { record(); return 42; })).toBe(42);
    expect(observer.snapshot()).toMatchObject({ enabled: false, events: [], writesPerSecond: 0 });
  });

  it('limits concurrent requests and rejects detached async activity without suppressing application work', async () => {
    const observer = setup();
    let resume!: () => void;
    const wait = new Promise<void>(resolve => { resume = resolve; });
    let detached!: Promise<void>;
    await observer.run(scope, () => { detached = wait.then(record); });
    const requests = Array.from({ length: 33 }, (_, i) => observer.run(scope, async () => {
      await wait;
      record();
      return i;
    }));
    resume();
    expect(await Promise.all(requests)).toEqual(Array.from({ length: 33 }, (_, i) => i));
    await detached;
    expect(observer.snapshot().discarded.budget).toBe(1);
    expect(observer.snapshot().events).toHaveLength(32);
  });

  it('never retains arbitrary symbols, expression text, unsupported shapes or diagnostic errors', async () => {
    const observer = setup();
    const rejected: ReadInput[] = [
      { ...input, where: { [Op.or]: { name: { [Op.eq]: 'secret' } } } },
      { ...input, where: { [Op.and]: [] } },
      { ...input, where: { secret: { [Op.eq]: 'x' } } },
      { ...input, where: { id: 0 } },
      { ...input, where: { id: 'secret' } },
      { ...input, where: { id: {} } },
      { ...input, where: { id: { secret: 1 } } },
      { ...input, where: { id: { [Symbol('secret')]: 1 } } },
      { ...input, order: [['id', 'secret']] },
      { ...input, order: [['secret', 'ASC']] },
      { ...input, order: Array(9).fill(['id', 'ASC']) },
      { kta: Array(7).fill('team') },
      { kta: ['entry', 'bad name'] }
    ];
    await observer.run(scope, () => {
      beginObservation(Entry, 'all', () => input)?.(rows, -1);
      beginObservation(Entry, 'all', () => input)?.(rows, NaN);
      for (const attempt of rejected) beginObservation(Entry, 'all', () => attempt)?.(rows);
      beginObservation(Entry, 'get', () => ({ kta: ['entry', 'unmapped'], where: { id: 0, unmappedId: 2 } }))?.(rows);
      beginObservation(Entry, 'get', () => ({ ...input, where: { id: 0, other: 2 } }))?.(rows);
      beginObservation(Entry, 'get', () => ({ ...input, where: { other: 0 } }))?.(rows);
      beginObservation(Entry, 'all', () => { throw new Error('secret'); })?.(rows);
      const broken = new Proxy(rows[0], { getOwnPropertyDescriptor() { throw new Error('secret'); } });
      beginObservation(Entry, 'get', () => input)?.([broken]);
    });
    expect(observer.snapshot().events).toEqual([]);
    expect(observer.snapshot().discarded.unsupported).toBe(rejected.length + 7);
    expect(JSON.stringify(observer.snapshot())).not.toContain('secret');
  });

  it('accepts exactly 24 operators but drops larger queries', async () => {
    const wide = db.define('wide', Object.fromEntries(Array.from({ length: 25 }, (_, i) => ['col' + i, DataTypes.INTEGER])));
    const observer = createQueryObserver({ models: [wide], scope });
    await observer.run(scope, () => {
      for (const count of [24, 25]) {
        const where = Object.fromEntries(Array.from({ length: count }, (_, i) => ['col' + i, { [Op.eq]: 0 }]));
        beginObservation(wide, 'all', () => ({ ...input, where }))?.([]);
      }
    });
    expect(observer.snapshot().events[0].predicates).toHaveLength(24);
    expect(observer.snapshot().discarded.unsupported).toBe(1);
  });

  it('rejects shared scopes, invalid capacities, non-PostgreSQL models and oversized or ambiguous schemas', async () => {
    const sqlite = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false });
    try {
      const invalid = db.define('invalid', { 'bad name': DataTypes.INTEGER });
      const tooMany = db.define('big', Object.fromEntries(Array.from({ length: 65 }, (_, i) => ['col' + i, DataTypes.INTEGER])));
      for (const models of [
        [], Array(17).fill(Entry), [Entry, Entry], [sqlite.define('test', {})], [invalid], [tooMany],
        [db.define('bad model', {})], [Entry.scope('short')],
        [db.define('scopedEntry', {}, { defaultScope: { attributes: ['id'] } })]
      ]) expect(() => createQueryObserver({ scope, models })).toThrow();
      for (const capacity of [0, -1, 0.5, 513, NaN]) expect(() => setup(capacity)).toThrow();
      expect(() => createQueryObserver({ models: [Entry], scope: Symbol.for('tenant') })).toThrow();
      expect(() => createQueryObserver({ models: [Entry], scope: 'raw' as unknown as symbol })).toThrow();
    } finally {
      await sqlite.close();
    }
  });
});

describe('bounded scalar byte estimates', () => {
  it('measures UTF-8 and scalar payloads and leaves large or complex values unknown', () => {
    const estimate = (name: unknown) => estimateBytes([{ dataValues: { name } }], ['name']);
    expect(estimate('ø')).toBe(2);
    expect(estimate(2n)).toBe(8);
    expect(estimate(new Date())).toBe(8);
    expect(estimate(null)).toBe(0);
    expect(estimate(false)).toBe(1);
    expect(estimate(Buffer.alloc(1024))).toBe(1024);
    expect(estimate(Buffer.alloc(65537))).toBeNull();
    expect(estimate('ø'.repeat(65536))).toBeNull();
    expect(estimate('a'.repeat(65537))).toBeNull();
    expect(estimate({ value: 'x' })).toBeNull();
    expect(estimateBytes(Array(1025).fill(rows[0]), ['name'])).toBeNull();
    expect(estimateBytes([{}], ['name'])).toBeNull();
  });

  it('does not invoke a getter or serialization hook to calculate size', () => {
    const getter = vi.fn(() => 'secret');
    const row = { dataValues: Object.defineProperty({}, 'name', { get: getter }), toJSON: getter };
    expect(estimateBytes([row], ['name'])).toBeNull();
    expect(getter).not.toHaveBeenCalled();
  });
});
