import { createRegistry } from '@fjell/lib';
import { ComKey, Item } from '@fjell/types';
import { DataTypes, Sequelize } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkWrite } from '../src/processing/WriteIdentity.js';
import { createCoordinate, createOperations, createOptions, createSequelizeLibrary } from '../src/index.js';

type Player = Item<'player', 'team'> & { teamId: number; name: string };
const sql: string[] = [];
const database = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: statement => sql.push(statement) });
const Row = database.define('player', {
  id: { type: DataTypes.INTEGER, primaryKey: true }, teamId: DataTypes.INTEGER, name: DataTypes.STRING
});
const key: ComKey<'player', 'team'> = { kt: 'player', pk: 0, loc: [{ kt: 'team', lk: 0 }] };
const teamRef = (pk: number) => ({ refs: { team: { key: { kt: 'team', pk } } } });
const coordinate = createCoordinate<'player', 'team'>(['player', 'team']);
const registry = Object.assign(createRegistry(), {
  get: vi.fn(() => ({ operations: { get: async (team: object) => ({ key: team }) } }))
});
const preCreate = vi.fn(async (item: Partial<Player>) => item);
const preUpdate = vi.fn(async (_key: Player['key'], item: Partial<Player>) => item);
const onChange = vi.fn();
const options = createOptions<Player, 'player', 'team'>({
  references: [{ column: 'teamId', kta: ['team'], property: 'team' }],
  hooks: { preCreate, preUpdate, onChange }
});
const library = createSequelizeLibrary<Player, 'player', 'team'>(registry, coordinate, [Row], options);
const raw = createOperations<Player, 'player', 'team'>([Row], coordinate, registry, options);

beforeAll(async () => { await database.sync(); });
beforeEach(async () => {
  await Row.destroy({ where: {} });
  await Row.create({ id: 0, teamId: 0, name: 'Original' });
  vi.clearAllMocks();
  sql.length = 0;
});
afterAll(async () => { await database.close(); });

describe('write identity validation', () => {
  it('rejects an explicit owner column that disagrees with a reference before create hooks', async () => {
    await expect(library.operations.create({ name: 'New', teamId: 0, ...teamRef(9) },
      { locations: key.loc })).rejects.toThrow(/conflict/i);
    expect(preCreate).not.toHaveBeenCalled();
    expect(sql).toHaveLength(0);
    expect(await Row.count()).toBe(1);
  });

  it('rejects a conflicting reference on update before the original-item read or hooks', async () => {
    await expect(library.operations.update(key, teamRef(1))).rejects.toThrow(/conflict/i);
    expect(preUpdate).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(sql).toHaveLength(0);
    expect((await Row.findByPk(0))?.get('teamId')).toBe(0);
  });

  it('rejects mismatched keys and owner columns in the raw and wrapped APIs', async () => {
    for (const ops of [raw, library.operations]) {
      await expect(ops.update(key, { key: { ...key, pk: 2 } })).rejects.toThrow(/conflict/i);
      await expect(ops.update(key, { teamId: 3 })).rejects.toThrow(/conflict/i);
      await expect(ops.upsert(key, {}, [{ kt: 'team', lk: 9 }])).rejects.toThrow(/conflict/i);
      await expect(ops.create({ id: 3 }, { key })).rejects.toThrow(/conflict/i);
    }
    expect(sql).toHaveLength(0);
    expect(preCreate).not.toHaveBeenCalled();
    expect(preUpdate).not.toHaveBeenCalled();
  });

  it.each([0, 7])('accepts an HTTP key for the same numeric row and parent (%i)', async id => {
    if (id) await Row.create({ id, teamId: id, name: 'Original' });
    const target: ComKey<'player', 'team'> = { kt: 'player', pk: String(id), loc: [{ kt: 'team', lk: String(id) }] };
    const bodyKey: ComKey<'player', 'team'> = { kt: 'player', pk: id, loc: [{ kt: 'team', lk: id }] };
    const result = await library.operations.update(target, {
      name: 'Updated', key: bodyKey, teamId: id, ...teamRef(id)
    });
    expect(result).toMatchObject({ name: 'Updated', teamId: id });
    expect(preUpdate).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledOnce();
    expect((await Row.findByPk(id))?.get('name')).toBe('Updated');
    expect((await Row.findByPk(id))?.get('teamId')).toBe(id);
  });

  it.each(['00', '0x0', '1', '+0', ' 0', '0.0'])(
    'does not collapse a distinct textual owner %s into zero before a write', async owner => {
      const urlKey: ComKey<'player', 'team'> = { kt: 'player', pk: '0', loc: [{ kt: 'team', lk: owner }] };
      await expect(library.operations.update(urlKey, { teamId: 0, ...teamRef(0) })).rejects.toMatchObject({
        errorInfo: { code: 'VALIDATION_ERROR', operation: { type: 'update' }, details: { retryable: false } }
      });
      expect(preUpdate).not.toHaveBeenCalled();
      expect(sql).toHaveLength(0);
    });

  it('keeps text columns and untyped inputs strict even when an identifier looks numeric', () => {
    const textRow = database.define('textPlayer', {
      id: { type: DataTypes.STRING, primaryKey: true }, teamId: DataTypes.STRING
    });
    const path: ComKey<'player', 'team'> = { kt: 'player', pk: '0', loc: [{ kt: 'team', lk: '0' }] };
    expect(() => checkWrite({ key }, path, void 0, { model: textRow })).toThrow(/conflict/i);
    expect(() => checkWrite({ teamId: 0 }, path, void 0, { model: textRow })).toThrow(/conflict/i);
    expect(() => checkWrite({ teamId: 0 }, path, void 0)).toThrow(/conflict/i);
    expect(() => checkWrite({ teamId: '0' }, path, void 0, { model: textRow })).not.toThrow();
  });

  it('retains owner zero and delivers the old and new versions exactly once', async () => {
    const result = await library.operations.update(key, { name: 'Updated', teamId: 0, ...teamRef(0) });
    expect(result).toMatchObject({ key, name: 'Updated', teamId: 0 });
    expect(preUpdate).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ name: 'Original', teamId: 0 }), expect.objectContaining({ name: 'Updated', teamId: 0 }));
    expect((await Row.findByPk(0))?.get('teamId')).toBe(0);
  });
});

describe('reference claims', () => {
  const definition = { column: 'captainId', kta: ['player', 'team'], property: 'captain', locationColumns: ['teamId'] };
  const check = (item: Parameters<typeof checkWrite>[0]) => checkWrite(item, key, key.loc, { definitions: [definition] });

  it('accepts matching references, full nested keys, explicit zero and unrelated detaches', () => {
    expect(() => check({ id: 0, captainId: 0, teamId: 0, captain: { key }, refs: { captain: { key } } })).not.toThrow();
    expect(() => check({ captainId: null, refs: { captain: null } })).not.toThrow();
    expect(() => check({ refs: {} })).not.toThrow();
  });

  it('rejects conflicting ancestor columns, incomplete paths and wrong reference types', () => {
    const badKeys = [
      { ...key, kt: 'wrong' },
      { ...key, loc: [{ kt: 'team', lk: 9 }] },
      { ...key, loc: [{ kt: 'team', lk: '0' }] },
      { ...key, loc: [{ kt: 'other', lk: 0 }] },
      { ...key, loc: [...key.loc, { kt: 'league', lk: 1 }] },
      { ...key, loc: [] },
      { kt: 'player', pk: 0 }
    ];
    for (const other of badKeys) {
      expect(() => check({ refs: { captain: { key: other } } })).toThrow(/conflict/i);
    }
    expect(() => check({ key: { ...key, kt: 'goal' } })).toThrow(/conflict/i);
    expect(() => check({ key: { ...key, loc: [] } })).toThrow(/conflict/i);
    expect(() => check({ captainId: 0, refs: { captain: null } })).toThrow(/conflict/i);
    expect(() => check({ captain: { key: { ...key, pk: 7 } }, refs: { captain: { key } } })).toThrow(/conflict/i);
  });

  it('rejects two properties making conflicting claims on the same foreign key', () => {
    const ref = { column: 'leaderId', property: 'leader', kta: ['player'] };
    const definitions = [ref, { ...ref, property: 'alternate' }];
    const refs = { leader: { key: { kt: 'player', pk: 0 } }, alternate: { key: { kt: 'player', pk: 1 } } };
    expect(() => checkWrite({ refs }, key, key.loc, { definitions })).toThrow(/conflict/i);
  });

  it('rejects explicit detach of the owner before SQL or update hooks', async () => {
    await expect(library.operations.update(key, { refs: JSON.parse('{"team":null}') })).rejects.toThrow(/conflict/i);
    expect(sql).toHaveLength(0);
    expect(preUpdate).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('checks the output of a pre-hook again before writing', async () => {
    preUpdate.mockResolvedValueOnce({ name: 'Bad hook', ...teamRef(1) });
    await expect(library.operations.update(key, { name: 'Allowed' })).rejects.toMatchObject({
      cause: { cause: { message: expect.stringMatching(/conflict/i) } }
    });
    expect(preUpdate).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
    expect(sql.filter(statement => /\b(INSERT|UPDATE|DELETE)\b/i.test(statement))).toEqual([]);
    expect((await Row.findByPk(0))?.get('teamId')).toBe(0);
  });
});

describe('keyed JSON creates', () => {
  it('stores a contained body key under the matching URL owner and preserves zero', async () => {
    await Row.destroy({ where: { id: 0 } });
    const result = await library.operations.create({ key, name: 'Storm' }, {
      locations: [{ kt: 'team', lk: '0' }]
    });
    expect(result.key).toEqual(key);
    expect((await Row.findByPk(0))?.get('teamId')).toBe(0);
    expect(preCreate).toHaveBeenCalledOnce();
    await expect(library.operations.create({ key, name: 'Duplicate' }, {
      locations: [{ kt: 'team', lk: '0' }]
    })).rejects.toThrow();
    expect(await Row.count()).toBe(1);
    expect((await Row.findByPk(0))?.get('name')).toBe('Storm');
  });

  it('rejects a mismatched composite create before an insert or hook', async () => {
    await expect(library.operations.create({ key, name: 'Other' }, {
      locations: [{ kt: 'team', lk: '3' }]
    })).rejects.toMatchObject({ errorInfo: { code: 'VALIDATION_ERROR' } });
    expect(preCreate).not.toHaveBeenCalled();
    expect(sql).toHaveLength(0);
  });

  it('stores a primary key embedded in an HTTP request without forwarding key as a SQL column', async () => {
    const simple = createOperations<Item<'player'> & { name: string }, 'player'>(
      [Row], createCoordinate<'player'>(['player']), registry, createOptions());
    const primary = { kt: 'player' as const, pk: 7 };
    const item = { name: 'Sam', key: primary };
    const result = await simple.create(item);
    expect(result.key).toEqual(primary);
    expect(item.key).toEqual(primary);
    expect((await Row.findByPk(7))?.get('name')).toBe('Sam');
  });
});
