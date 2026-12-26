import { type Model, type ModelStatic, Op } from 'sequelize';

// Only names supplied by the trusted schema are eligible. Never infer names
// from SQL, query values, JSON properties, finder arguments or locations.
export type ObservedModel = ModelStatic<Model>;
export type Operation = 'all' | 'get' | 'create' | 'update' | 'remove';

export interface QueryShape {
  model: string;
  operation: Operation;
  predicates: { field: string; operator: string }[];
  projection: string[];
  order: { field: string; direction: 'ASC' | 'DESC' }[];
  parents: string[];
  pagination: { limited: boolean; offset: boolean };
}

export interface ReadInput {
  kta: readonly string[];
  where?: Record<string, unknown>;
  order?: [string, string][];
  limited?: boolean;
  offset?: boolean;
}

const names = /^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/;
const operators = new Map<symbol, string>([
  [Op.eq, 'eq'], [Op.ne, 'ne'], [Op.gt, 'gt'], [Op.gte, 'gte'],
  [Op.lt, 'lt'], [Op.lte, 'lte'], [Op.in, 'in'], [Op.is, 'is'], [Op.not, 'not']
]);

export const schemaFor = (model: ObservedModel) => {
  const fields = Object.keys(model.getAttributes()).sort();
  if (model.sequelize?.getDialect() !== 'postgres' || typeof model.name !== 'string' || !names.test(model.name) ||
    Reflect.get(model, 'scoped') === true || Reflect.ownKeys(model.options.defaultScope ?? {}).length ||
    fields.length === 0 || fields.length > 64 || !fields.every(name => names.test(name))) {
    throw new Error('Observation requires an unscoped PostgreSQL model with 1–64 simple attribute names');
  }
  return { name: model.name, fields, primary: model.primaryKeyAttribute };
};

type Schema = ReturnType<typeof schemaFor>;

// Fjell builds a flat AND group plus top-level location, event, reference
// and deletion constraints. Reject other shapes instead of flattening OR.
const predicatesOf = (where: object, fields: string[]) => {
  const predicates: QueryShape['predicates'] = [];
  const collect = (group: object, top: boolean) => {
    for (const field of Reflect.ownKeys(group)) {
      const condition = Object.getOwnPropertyDescriptor(group, field)?.value;
      if (top && field === Op.and && condition && !Array.isArray(condition)) {
        collect(condition, false);
        continue;
      }
      if (typeof field !== 'string' || !fields.includes(field) || !condition ||
          typeof condition !== 'object') throw new Error('Unsupported predicate');
      const keys = Reflect.ownKeys(condition);
      if (!keys.length) throw new Error('Missing operator');
      for (const key of keys) {
        const operator = typeof key === 'symbol' && operators.get(key);
        if (!operator || predicates.length === 24) throw new Error('Unsupported operator or filter budget');
        predicates.push({ field, operator });
      }
    }
  };
  collect(where, true);
  return predicates.sort((a, b) => a.field.localeCompare(b.field, 'en') || a.operator.localeCompare(b.operator, 'en'));
};

export const normalize = (schema: Schema, operation: Operation, input?: ReadInput): QueryShape => {
  const shape: QueryShape = {
    model: schema.name, operation, predicates: [], projection: [], order: [], parents: [],
    pagination: { limited: false, offset: false }
  };
  if (!input) return shape; // write rate only
  const { kta, where, order = [] } = input;
  if (kta.length > 6 || order.length > 8) throw new Error('Observation budget exceeded');
  // The adapter already resolved the caller's locations into SQL field names.
  // Never touch the original key or its accessors during observation.
  for (let i = 1; i < kta.length; i++) {
    const parent = kta[i];
    if (typeof parent !== 'string' || !names.test(parent)) throw new Error('Unsupported owner');
    if (where && Object.hasOwn(where, parent + 'Id')) shape.parents.push(parent);
  }
  shape.projection = schema.fields;
  if (operation === 'get') {
    const keys = where ? Object.keys(where) : [schema.primary];
    if (keys.length !== shape.parents.length + 1 || !keys.includes(schema.primary) ||
        !keys.every(field => schema.fields.includes(field))) throw new Error('Indirect key');
    shape.predicates = keys.sort().map(field => ({ field, operator: 'eq' }));
  } else {
    shape.predicates = predicatesOf(where ?? {}, schema.fields);
    shape.pagination = { limited: !!input.limited, offset: !!input.offset };
    for (const [field, requested] of order) {
      const direction = requested === 'asc' ? 'ASC' : requested === 'desc' ? 'DESC' : requested;
      if (!schema.fields.includes(field) || (direction !== 'ASC' && direction !== 'DESC')) {
        throw new Error('Unsupported order');
      }
      shape.order.push({ field, direction });
    }
  }
  return shape;
};

// Bounded estimate of scalar payload size. No toJSON(), model getters or
// serialization. Return unknown for complex data or oversized results.
export const estimateBytes = (rows: readonly object[], fields: string[]): number | null => {
  if (rows.length * fields.length > 1024) return null;
  let bytes = 0;
  for (const row of rows) {
    const data = Object.getOwnPropertyDescriptor(row, 'dataValues')?.value;
    if (!data) return null;
    for (const field of fields) {
      const value = Object.getOwnPropertyDescriptor(data, field)?.value;
      if (value === null) continue;
      if (typeof value === 'string' && value.length <= 65536) bytes += Buffer.byteLength(value);
      else if (typeof value === 'number' || typeof value === 'bigint' || value instanceof Date) bytes += 8;
      else if (typeof value === 'boolean') bytes++;
      else if (Buffer.isBuffer(value)) bytes += value.length;
      else return null;
      if (bytes > 65536) return null;
    }
  }
  return bytes;
};
