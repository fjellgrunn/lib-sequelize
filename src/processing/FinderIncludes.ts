import type { AggregationDefinition } from '@fjell/lib';
import type { Model, ModelStatic } from 'sequelize';

type Location = { readonly kt: string; readonly lk: string | number };

export interface FinderParentKey {
  readonly kt: string;
  readonly pk: string | number;
  readonly loc?: readonly Location[];
}

export interface FinderInclude {
  /** The application guarantees the finder and loader enforce the current reader's permissions. */
  authorized: true;
  /** Set to false for filtered or paginated includes. A predicate can select complete groups. */
  complete: boolean | ((parent: FinderParentKey) => boolean);
  /** Optional foreign-key attributes, immediate parent first, then each ancestor. */
  ownerFields?: readonly string[];
  /** Fetch all missing groups together. Return one explicit group per full parent key, including []. */
  loadMany?: (parents: readonly FinderParentKey[]) => Promise<readonly {
    parent: FinderParentKey;
    items: readonly object[];
  }[]>;
}

export type FinderIncludes = Record<string, Record<string, FinderInclude>>;

interface Parent {
  key: FinderParentKey;
  values: Record<string, unknown>;
}

const validId = (id: unknown) =>
  (typeof id === 'number' && Number.isFinite(id)) || (typeof id === 'string' && id.length > 0);

function identity(key: FinderParentKey): string {
  const loc = key.loc ?? [];
  if (!key.kt || !validId(key.pk) || !Array.isArray(loc) || loc.some(l => !l.kt || !validId(l.lk))) {
    throw new Error('Invalid finder parent identity');
  }
  return JSON.stringify([[key.kt, key.pk], ...loc.map(l => [l.kt, l.lk])]);
}

function belongsTo(child: object, parent: FinderParentKey, fields: readonly string[], type: string): boolean {
  if (!child || typeof child !== 'object' || Array.isArray(child)) return false;
  const owners = [{ kt: parent.kt, lk: parent.pk }, ...(parent.loc ?? [])];
  const values = child as Record<string, unknown>;
  // A Fjell key, if supplied, must agree with the persisted ownership columns.
  const key = values.key as FinderParentKey | undefined;
  if (typeof key !== 'undefined' && (!key || key.kt !== type || !validId(key.pk) ||
    !Array.isArray(key.loc) || key.loc.length !== owners.length)) return false;
  if (key && Object.hasOwn(values, 'id') && values.id !== key.pk) return false;
  return owners.every(({ kt, lk }, i) => {
    const field = fields[i];
    const loc = key?.loc?.[i];
    if (key && (!loc || loc.kt !== kt || loc.lk !== lk)) return false;
    if (Object.hasOwn(values, field)) return values[field] === lk;
    return !!loc;
  });
}

async function includeGroups(
  parents: Parent[], definition: AggregationDefinition, policy: FinderInclude, foreignKey?: string
): Promise<Map<string, unknown>> {
  const { property, kta, cardinality } = definition;
  if (policy?.authorized !== true ||
    (typeof policy.complete !== 'boolean' && typeof policy.complete !== 'function')) {
    throw new Error('Finder includes require explicit authorization and completeness');
  }
  const fields = policy.ownerFields ?? kta.slice(1).map((kt, i) => i === 0 && foreignKey ? foreignKey : `${kt}Id`);
  if (fields.length !== kta.length - 1 || fields.some(field => !field)) {
    throw new Error('Finder owner fields must cover every location');
  }
  const one = cardinality === 'one';
  const groups = new Map<string, unknown>();
  const missing = new Map<string, FinderParentKey>();
  const valid = (items: readonly object[], parent: FinderParentKey) =>
    Array.isArray(items) && (!one || items.length <= 1) &&
    items.every(item => belongsTo(item, parent, fields, kta[0]));

  for (const { key, values } of parents) {
    const id = identity(key);
    const raw = values[property];
    const included = one ? (raw === null ? [] : [raw]) : raw;
    const complete = typeof policy.complete === 'function' ? policy.complete(key) : policy.complete;
    if (complete === true && Object.hasOwn(values, property) && Array.isArray(included) && valid(included, key)) {
      groups.set(id, raw);
    } else {
      missing.set(id, key);
    }
  }
  if (missing.size) {
    if (!policy.loadMany) throw new Error('Missing, filtered or mismatched finder include requires loadMany');
    const loaded = await policy.loadMany([...missing.values()]);
    for (const { parent, items } of loaded) {
      const id = identity(parent);
      const requested = missing.get(id);
      if (!requested || !valid(items, requested)) throw new Error('Invalid finder batch ownership or duplicate group');
      groups.set(id, one ? items[0] ?? null : items);
      missing.delete(id);
    }
    if (missing.size) throw new Error('Finder batch omitted one or more parents');
  }
  return groups;
}

/** Prepare independent per-row values without changing the finder's Sequelize instances. */
export async function prepareFinderIncludes(
  parents: Parent[], locations: readonly Location[], model: ModelStatic<Model>,
  aggregations: AggregationDefinition[], policies: Record<string, FinderInclude>
): Promise<Map<string, unknown>[]> {
  const values = parents.map(() => new Map<string, unknown>());
  if (!parents.length) return values;
  for (const { key } of parents) {
    if (locations.length && (locations.length !== key.loc?.length ||
      locations.some((l, i) => l.kt !== key.loc?.[i].kt || l.lk !== key.loc?.[i].lk))) {
      throw new Error('Finder returned a different owner');
    }
  }
  for (const [property, policy] of Object.entries(policies)) {
    const definition = aggregations.find(agg => agg.property === property);
    const { kt, loc } = parents[0].key;
    const types = [kt, ...(loc ?? []).map(l => l.kt)];
    if (!definition || definition.kta.length !== types.length + 1 ||
      types.some((type, i) => type !== definition.kta[i + 1])) {
      throw new Error('Finder include must name a configured child aggregation with a matching parent path');
    }
    const foreignKey = model.associations?.[property]?.foreignKey;
    const groups = await includeGroups(parents, definition, policy, foreignKey);
    parents.forEach(({ key }, index) => values[index].set(property, groups.get(identity(key))));
  }
  return values;
}
