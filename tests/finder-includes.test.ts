import { createRegistry } from '@fjell/lib';
import { Item } from '@fjell/types';
import { DataTypes, Model, Op, Sequelize } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createCoordinate, createOperations, createOptions, FinderInclude, FinderParentKey
} from '../src/index.js';

const statements: string[] = [];
const db = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: sql => statements.push(sql) });
const Parent = db.define('parent', {
  id: { type: DataTypes.INTEGER, primaryKey: true },
  ownerId: DataTypes.INTEGER
});
const Child = db.define('child', {
  id: { type: DataTypes.INTEGER, primaryKey: true },
  parentId: DataTypes.INTEGER,
  ownerId: DataTypes.INTEGER
});
Parent.hasMany(Child, { foreignKey: 'parentId', as: 'children' });
Parent.hasOne(Child, { foreignKey: 'parentId', as: 'firstChild' });
const include = [{ model: Child, as: 'children' }];
const trusted = { complete: true, authorized: true } as const;
const all = vi.fn(async () => ({ items: [], metadata: { total: 0, returned: 0, hasMore: false, offset: 0 } }));
const registry = Object.assign(createRegistry(), { get: vi.fn(() => ({ operations: { all } })) });
const sqlCount = () => statements.filter(sql => /SELECT /i.test(sql)).length;
const meta = { total: 99, returned: 1, hasMore: true, offset: 3, limit: 1 };

function setup(query: () => Promise<Model[]>, policy?: FinderInclude, page = false) {
  type ParentItem = Item<'parent'> & { id: number; aggs: { children: { id: number; parentId: number }[] } };
  const options = createOptions<ParentItem, 'parent'>({
    finders: {
      list: async () => {
        const rows = await query() as (Model & ParentItem)[];
        return page ? { items: rows, metadata: meta } : rows;
      }
    },
    ...(policy && { finderIncludes: { list: { children: policy } } }),
    aggregations: [{ property: 'children', kta: ['child', 'parent'], cardinality: 'many' }]
  });
  return createOperations<ParentItem, 'parent'>([Parent], createCoordinate(['parent'], []), registry, options);
}

function build(id: number, ownerId: number, children: object[]) {
  return Parent.build({ id, ownerId, children, createdAt: new Date(), updatedAt: new Date() },
    { isNewRecord: false, include });
}

beforeAll(async () => {
  await db.sync();
  const rows = Array.from({ length: 51 }, (_, id) => ({ id, ownerId: 4 }));
  await Parent.bulkCreate(rows);
  await Child.bulkCreate(rows.slice(0, 50).map(({ id, ownerId }) => ({ id: 1000 + id, parentId: id, ownerId })));
});
beforeEach(() => {
  statements.length = 0;
  vi.clearAllMocks();
});
afterAll(async () => { await db.close(); });

describe('authorized complete custom finder includes', () => {
  it.each([1, 12, 50])('loads %i parents in one SQL statement with zero child library calls', async count => {
    const ops = setup(() => Parent.findAll({ include, where: { id: { [Op.lt]: count } }, order: [['id', 'ASC']] }), trusted);
    const result = await ops.find('list', {}, []);
    expect(result.items.map(item => item.aggs.children)).toEqual(
      Array.from({ length: count }, (_, i) => [expect.objectContaining({ id: i + 1000, parentId: i })]));
    expect(sqlCount()).toBe(1);
    expect(all).not.toHaveBeenCalled();
  });

  it('preserves an explicitly loaded empty list and finder pagination', async () => {
    const ops = setup(() => Parent.findAll({ include, where: { id: 50 } }), trusted, true);
    const result = await ops.find('list', {}, []);
    expect(result.items[0].aggs.children).toEqual([]);
    expect(result.metadata).toMatchObject(meta);
    expect(all).not.toHaveBeenCalled();
  });

  it('keeps the authorized child library path unless the finder opts in', async () => {
    const ops = setup(() => Parent.findAll({ include, where: { id: 1 } }));
    const result = await ops.find('list', {}, []);
    expect(all).toHaveBeenCalledOnce();
    expect(result.items[0].aggs.children).not.toEqual([expect.objectContaining({ id: 1001 })]);
  });

  it('batches a filtered SQL include in a single authorized query', async () => {
    const loadMany = vi.fn(async (parents: readonly FinderParentKey[]) => {
      const children = await Child.findAll({
        where: { ownerId: 4, parentId: { [Op.in]: parents.map(key => key.pk) } }
      });
      return parents.map(parent => ({
        parent, items: children.filter(child => child.get('parentId') === parent.pk).map(child => child.toJSON())
      })).reverse();
    });
    const ops = setup(() => Parent.findAll({
      include: [{ ...include[0], where: { id: 1000 }, required: false }], order: [['id', 'ASC']]
    }), { ...trusted, complete: false, loadMany });
    const result = await ops.find('list', {}, []);
    expect(result.items).toHaveLength(51);
    expect(result.items[49].aggs.children[0].id).toBe(1049);
    expect(result.items[50].aggs.children).toEqual([]);
    expect(loadMany).toHaveBeenCalledOnce();
    expect(sqlCount()).toBe(2);
    expect(all).not.toHaveBeenCalled();
  });

  it('loads only missing or incomplete groups, including a repeated parent, without mutating rows', async () => {
    const partial = build(2, 4, [{ id: 9, parentId: 2, ownerId: 4 }]);
    const missing = Parent.build({ id: 3, ownerId: 4 }, { isNewRecord: false });
    const rows = [build(1, 4, []), partial, missing, missing];
    const loadMany = vi.fn(async (parents: readonly FinderParentKey[]) =>
      parents.map(parent => ({ parent, items: [{ id: 10, parentId: parent.pk }] })));
    const ops = setup(async () => rows, { ...trusted, complete: parent => parent.pk !== 2, loadMany });
    const { items } = await ops.find('list', {}, []);
    expect(loadMany).toHaveBeenCalledExactlyOnceWith([{ kt: 'parent', pk: 2 }, { kt: 'parent', pk: 3 }]);
    expect(items.map(item => item.aggs.children.map(c => c.id))).toEqual([[], [10], [10], [10]]);
    expect(partial.get({ plain: true })).toMatchObject({ children: [{ id: 9 }] });
    expect(missing.get('children')).toBeUndefined();
    expect(all).not.toHaveBeenCalled();
  });

  it('keeps repeated parent and child IDs distinct by full ownership path', async () => {
    const rows = [build(0, 0, []), build(0, 8, [])];
    type Nested = Item<'parent', 'owner'> & { aggs: { children: { id: number; ownerId: number }[] } };
    const loadMany = vi.fn(async (parents: readonly FinderParentKey[]) => parents.map(parent => ({
      parent, items: [{ id: 1, parentId: parent.pk, ownerId: parent.loc?.[0].lk }]
    })).reverse());
    const opts = createOptions<Nested, 'parent', 'owner'>({
      finders: { list: async () => rows as (Model & Nested)[] },
      finderIncludes: { list: { children: { ...trusted, complete: false, loadMany } } },
      aggregations: [{ property: 'children', kta: ['child', 'parent', 'owner'], cardinality: 'many' }]
    });
    const ops = createOperations<Nested, 'parent', 'owner'>([Parent], createCoordinate(['parent', 'owner'], []), registry, opts);
    const { items } = await ops.find('list', {}, []);
    expect(items.map(i => i.aggs.children[0].ownerId)).toEqual([0, 8]);
    expect(loadMany).toHaveBeenCalledOnce();
    expect(all).not.toHaveBeenCalled();
    await expect(ops.find('list', {}, [{ kt: 'owner', lk: 8 }])).rejects.toThrow();
    expect(loadMany).toHaveBeenCalledOnce();
  });

  it('does not return children for another parent or assume incomplete results are empty', async () => {
    const wrong = async () => [build(1, 4, [{ id: 5, parentId: 2, ownerId: 4 }])];
    await expect(setup(wrong, trusted).find('list', {}, [])).rejects.toThrow();
    for (const loadMany of [
      async () => [],
      async ([parent]: readonly FinderParentKey[]) => [{ parent, items: [{ parentId: 2 }] }],
      async () => [{ parent: { kt: 'parent', pk: 99 }, items: [] }],
      async ([parent]: readonly FinderParentKey[]) => [{ parent, items: [] }, { parent, items: [] }]
    ]) {
      await expect(setup(wrong, { ...trusted, loadMany }).find('list', {}, [])).rejects.toThrow();
    }
    expect(all).not.toHaveBeenCalled();
  });
});

describe('explicit include contracts', () => {
  it('accepts a single relationship including a null result', async () => {
    type Single = Item<'parent'>;
    const opts = createOptions<Single, 'parent'>({
      finders: { oneEach: async () => await Parent.findAll({
        include: [{ model: Child, as: 'firstChild' }], where: { id: { [Op.in]: [0, 50] } }, order: [['id', 'ASC']]
      }) as (Model & Single)[] },
      finderIncludes: { oneEach: { firstChild: trusted } },
      aggregations: [{ property: 'firstChild', kta: ['child', 'parent'], cardinality: 'one' }]
    });
    const ops = createOperations<Single, 'parent'>([Parent], createCoordinate(['parent']), registry, opts);
    const result = await ops.find('oneEach', {}, []);
    expect(result.items[0].aggs?.firstChild).toMatchObject({ id: 1000, parentId: 0 });
    expect(result.items[1].aggs?.firstChild).toBeNull();
    expect(registry.get).not.toHaveBeenCalled();
  });

  it('rejects wrong ancestor columns and missing authorization', async () => {
    const row = build(1, 8, [{ id: 9, parentId: 1, ownerId: 7 }]);
    type Nested = Item<'parent', 'owner'>;
    const opts = createOptions<Nested, 'parent', 'owner'>({
      finders: { list: async () => [row as Model & Nested] },
      finderIncludes: { list: { children: trusted } },
      aggregations: [{ property: 'children', kta: ['child', 'parent', 'owner'], cardinality: 'many' }]
    });
    const ops = createOperations<Nested, 'parent', 'owner'>([Parent], createCoordinate(['parent', 'owner']), registry, opts);
    await expect(ops.find('list', {}, [])).rejects.toThrow();
    const policy = Object.assign({}, trusted);
    Reflect.deleteProperty(policy, 'authorized');
    await expect(setup(async () => [row], policy).find('list', {}, [])).rejects.toThrow();
    expect(all).not.toHaveBeenCalled();
  });

  it('requires a complete, matching child path for each batch result', async () => {
    const raw = async () => [build(0, 4, [])];
    const load = (key: object) => setup(raw, {
      ...trusted, complete: false,
      loadMany: async ([parent]) => [{ parent, items: [{ key }] }]
    }).find('list', {}, []);
    const valid = { kt: 'child', pk: 0, loc: [{ kt: 'parent', lk: 0 }] };
    await expect(load(valid)).resolves.toMatchObject({ items: [{ aggs: { children: [{ key: valid }] } }] });
    await expect(load({ ...valid, kt: 'another' })).rejects.toThrow();
    await expect(setup(raw, { ...trusted, complete: false,
      loadMany: async ([parent]) => [{ parent, items: [{ id: 1, key: valid }] }]
    }).find('list', {}, [])).rejects.toThrow();
    await expect(load({ ...valid, loc: [{ kt: 'parent', lk: '0' }] })).rejects.toThrow();
    await expect(load({ ...valid, loc: [] })).rejects.toThrow();
    await expect(setup(raw, { ...trusted, ownerFields: [] }).find('list', {}, [])).rejects.toThrow();
  });

  it('honors onChange in both the public hook types and the model write guard', async () => {
    const { hasHooksDefined } = await import('../src/util/SequelizeInstanceWrapper.js');
    const options = createOptions<Item<'parent'>, 'parent'>({ hooks: { onChange: vi.fn() } });
    expect(hasHooksDefined(options)).toBe(true);
  });
});
