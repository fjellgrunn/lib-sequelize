import { ValidationError } from '@fjell/core';
import type { Model, ModelStatic } from 'sequelize';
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

type ColumnModel = ModelStatic<Model>;
const integerTypes = new Set(['TINYINT', 'SMALLINT', 'MEDIUMINT', 'INTEGER', 'BIGINT']);

// A decimal URL parameter and a numeric JSON value may denote the same
// integer column. Never parse an ID or collapse identifiers in text columns.
function sameId(model: ColumnModel | undefined, column: string, left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (!((Number.isSafeInteger(left) && String(left) === right) ||
    (Number.isSafeInteger(right) && String(right) === left))) return false;
  const type = model?.getAttributes?.()[column]?.type;
  return !!type && typeof type === 'object' && 'key' in type &&
    typeof type.key === 'string' && integerTypes.has(type.key);
}

// All sources of a particular SQL column must agree, including explicit
// detaches. Absence means "unchanged" and zero is a valid identifier.
export function checkWrite(
  item: Write, target: Identity | undefined, locations: readonly Location[] | undefined,
  context: {
    primaryKey?: string;
    definitions?: readonly SequelizeReferenceDefinition[];
    model?: ColumnModel;
    operation?: 'create' | 'update' | 'upsert';
  } = {}
): void {
  const { model, primaryKey = model?.primaryKeyAttribute ?? 'id', definitions = [], operation = 'create' } = context;
  function conflict(): never {
    const error = new ValidationError('Conflicting record or reference identity');
    error.errorInfo.operation.type = operation;
    if (error.errorInfo.details) error.errorInfo.details.retryable = false;
    throw error;
  }
  const claims = new Map<string, unknown>();
  const claim = (column: string, value: unknown) => {
    if ((item[column] !== void 0 && !sameId(model, column, item[column], value)) ||
      (claims.has(column) && !sameId(model, column, claims.get(column), value))) conflict();
    claims.set(column, value);
  };
  if (target && item.key && target.kt !== item.key.kt) conflict();
  if (target) claim(primaryKey, target.pk);
  if (item.key) claim(primaryKey, item.key.pk);
  const path = target?.loc ?? locations ?? item.key?.loc;
  for (const candidate of [target?.loc, locations, item.key?.loc]) {
    if (candidate && path && (candidate.length !== path.length ||
      candidate.some((loc, i) => loc.kt !== path[i].kt || !sameId(model, loc.kt + 'Id', loc.lk, path[i].lk)))) conflict();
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
  primaryKey = 'id', definitions: readonly SequelizeReferenceDefinition[] = [],
  model?: ColumnModel
): void {
  const { create, update, upsert } = operations;
  operations.create = async (...args) => {
    const [item, options] = args;
    checkWrite(item, options?.key, options?.locations, { primaryKey, definitions, model, operation: 'create' });
    return create(...args);
  };
  operations.update = async (...args) => {
    const [key, item] = args;
    checkWrite(item, key, void 0, { primaryKey, definitions, model, operation: 'update' });
    return update(...args);
  };
  operations.upsert = async (...args) => {
    const [key, item, locations] = args;
    checkWrite(item, key, locations, { primaryKey, definitions, model, operation: 'upsert' });
    return upsert(...args);
  };
}
