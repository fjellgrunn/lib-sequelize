import { AsyncLocalStorage } from 'node:async_hooks';
import type { Model } from 'sequelize';
import {
  estimateBytes, normalize, type ObservedModel, type Operation, type QueryShape, type ReadInput, schemaFor
} from './QueryShape.js';

export interface QueryObservation extends QueryShape {
  /** Local request number and start order within that request. */
  request: number;
  sequence: number;
  latencyMs: number;
  /** Estimated scalar payload size, or null when unknown. */
  bytes: number | null;
  cardinality: number;
  total: number;
}

export interface QueryObserverOptions {
  /** Unique symbol issued by the trusted host for one tenant and visibility policy. */
  scope: symbol;
  /** Original model constructors, before wrapping. */
  models: readonly ObservedModel[];
  /** Retained event count. Defaults to 64, hard limit 512. */
  capacity?: number;
}

export interface QueryObservationSnapshot {
  mode: 'dry-run';
  enabled: boolean;
  reason: string;
  events: QueryObservation[];
  writesPerSecond: number;
  discarded: { unsupported: number; budget: number; evicted: number };
}

export interface QueryObserver {
  /** Runs the application exactly once. Unmatched scopes are never observed. */
  run<T>(scope: symbol, operation: () => Promise<T> | T): Promise<T>;
  snapshot(): QueryObservationSnapshot;
  /** Permanently stop collection, including outstanding operations, and discard retained data. */
  stop(): void;
}

type Finish = (rows?: readonly Model[], total?: number) => void;
type Begin = (model: ObservedModel, operation: Operation, read?: () => ReadInput) => Finish | undefined;
const context = new AsyncLocalStorage<Begin | undefined>();

/** Internal adapter hook. The lazy input avoids inspecting arguments outside an active request. */
export const beginObservation: Begin = (model, operation, read) => context.getStore()?.(model, operation, read);

/**
 * Dry-run telemetry for first-party PostgreSQL operations. No logger, SQL,
 * shared tenant map, external sink, optimizer, or database writes.
 */
export const createQueryObserver = ({ scope, models, capacity = 64 }: QueryObserverOptions): QueryObserver => {
  if (typeof scope !== 'symbol' || Symbol.keyFor(scope) !== void 0) throw new TypeError('Use a private scope symbol');
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 512) throw new RangeError('Capacity must be 1–512');
  if (!models.length || models.length > 16) throw new RangeError('Provide 1–16 trusted models');
  const schemas = new Map(models.map(model => [model, schemaFor(model)]));
  if (new Set([...schemas.values()].map(schema => schema.name)).size !== models.length) {
    throw new Error('Model names must be unique within one observer');
  }
  const events: QueryObservation[] = [];
  const discarded = { unsupported: 0, budget: 0, evicted: 0 };
  const started = performance.now();
  let enabled = true;
  let nextRequest = 0;
  let pending = 0;
  let writes = 0;

  return {
    async run(current, operation) {
      // Explicitly mask any enclosing observer, including on a scope mismatch.
      if (!enabled || current !== scope) return context.run(void 0, operation);
      if (pending >= 32) {
        discarded.budget++;
        return context.run(void 0, operation);
      }
      pending++;
      const request = ++nextRequest;
      let sequence = 0;
      let active = true;
      const begin: Begin = (model, op, read) => {
        const schema = schemas.get(model);
        if (!active || !enabled || !schema) return;
        if (sequence >= 128) {
          discarded.budget++;
          return;
        }
        const index = ++sequence;
        let shape: QueryShape;
        try {
          shape = normalize(schema, op, read?.());
        } catch {
          // An unsupported query is still executed unchanged.
          discarded.unsupported++;
          return;
        }
        const start = performance.now();
        return (rows, total) => {
          // Detached work and late completions cannot revive a stopped scope.
          if (!active || !enabled) return;
          try {
            const latencyMs = performance.now() - start;
            if (typeof total !== 'undefined' && (!Number.isSafeInteger(total) || total < 0)) {
              discarded.unsupported++;
              return;
            }
            const bytes = rows ? estimateBytes(rows, schema.fields) : null;
            const cardinality = rows?.length ?? 1;
            if (!rows) writes++;
            if (events.length === capacity) {
              events.shift();
              discarded.evicted++;
            }
            events.push({
              ...shape, request, sequence: index, latencyMs, bytes, cardinality, total: total ?? cardinality
            });
          } catch {
            discarded.unsupported++;
          }
        };
      };
      try {
        return await context.run(begin, operation);
      } finally {
        active = false;
        pending--;
      }
    },
    snapshot() {
      return {
        mode: 'dry-run',
        enabled,
        reason: enabled ? 'Observation only. No query or storage changes.' : 'Stopped. Retained data discarded.',
        events: structuredClone(events),
        writesPerSecond: writes * 1000 / Math.max(1, performance.now() - started),
        discarded: { ...discarded }
      };
    },
    stop() {
      enabled = false;
      schemas.clear();
      events.length = 0;
      writes = 0;
      discarded.unsupported = discarded.evicted = discarded.budget = 0;
    }
  };
};
