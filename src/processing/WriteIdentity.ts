import type { Operations } from '@fjell/lib';
import type { Item } from '@fjell/types';
import type { SequelizeReferenceDefinition } from './ReferenceBuilder.js';

type Location = { readonly kt: string; readonly lk: string | number };
type Identity = { readonly kt: string; readonly pk: string | number; readonly loc?: readonly Location[] };
type Write = {
  readonly [name: string]: unknown;
  readonly key?: Identity;
  readonly refs?: Record<string, { key: Identity } | undefined | null>;
};

function conflict(): never {
  throw new Error('Conflicting record or reference identity');
}

// All sources of a particular SQL column must agree, including explicit
// detaches. Absence means "unchanged" and zero is a valid identifier.
export function checkWrite(
  item: Write, target: Identity | undefined, locations: readonly Location[] | undefined,
  primaryKey = 'id', definitions: readonly SequelizeReferenceDefinition[] = []
): void {
  const claims = new Map<string, unknown>();
  const claim = (column: string, value: unknown) => {
    if ((item[column] !== void 0 && item[column] !== value) ||
      (claims.has(column) && claims.get(column) !== value)) conflict();
    claims.set(column, value);
  };
  if (target && item.key && target.kt !== item.key.kt) conflict();
  if (target) claim(primaryKey, target.pk);
  if (item.key) claim(primaryKey, item.key.pk);
  const path = target?.loc ?? locations ?? item.key?.loc;
  for (const candidate of [target?.loc, locations, item.key?.loc]) {
    if (candidate && path && (candidate.length !== path.length ||
      candidate.some((loc, i) => loc.kt !== path[i].kt || loc.lk !== path[i].lk))) conflict();
  }
  for (const loc of path ?? []) claim(loc.kt + 'Id', loc.lk);

  if (!definitions.length) return;
  for (const { column, kta, property, locationColumns } of definitions) {
    const ref = item.refs?.[property];
    if (item.refs && property in item.refs && ref == null) claim(column, null);
    const populated = item[property];
    const populatedKey = populated && typeof populated === 'object' && 'key' in populated
      ? populated.key as Identity : void 0;
    for (const key of [ref?.key, populatedKey]) {
      if (!key) continue;
      if (key.kt !== kta[0] || (typeof key.pk !== 'string' && !Number.isFinite(key.pk)) || key.pk === '') conflict();
      claim(column, key.pk);
      // An explicitly mapped composite reference cannot silently drop an ancestor.
      if ((key.loc?.length || locationColumns?.length) && (key.loc?.length !== kta.length - 1 ||
        (locationColumns?.length && locationColumns.length !== key.loc.length))) conflict();
      key.loc?.forEach((parent, index) => {
        if (parent.kt !== kta[index + 1] || parent.lk == null || parent.lk === '') conflict();
        const field = locationColumns?.[index];
        if (field) claim(field, parent.lk);
      });
    }
  }
}

// Install on fresh public operation objects. The outer check
// precedes reads and hooks. The inner check also covers hook-transformed data
// and consumers that construct the adapter operations directly.
export function guardWrites<
  V extends Item<S, L1, L2, L3, L4, L5>, S extends string,
  L1 extends string = never, L2 extends string = never, L3 extends string = never,
  L4 extends string = never, L5 extends string = never
>(
  operations: Pick<Operations<V, S, L1, L2, L3, L4, L5>, 'create' | 'update' | 'upsert'>,
  primaryKey = 'id', definitions: readonly SequelizeReferenceDefinition[] = []
): void {
  const { create, update, upsert } = operations;
  operations.create = async (...args) => {
    const [item, options] = args;
    checkWrite(item, options?.key, options?.locations, primaryKey, definitions);
    return create(...args);
  };
  operations.update = async (...args) => {
    const [key, item] = args;
    checkWrite(item, key, void 0, primaryKey, definitions);
    return update(...args);
  };
  operations.upsert = async (...args) => {
    const [key, item, locations] = args;
    checkWrite(item, key, locations, primaryKey, definitions);
    return upsert(...args);
  };
}
