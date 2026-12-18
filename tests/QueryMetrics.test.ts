import { describe, expect, it } from 'vitest';
import { QueryMetrics, queryMetrics } from '../src/metrics';
import { buildSequelizeReference } from '../src/processing';

describe('QueryMetrics', () => {
  it('tracks totals and per-model counts and returns an independent snapshot', () => {
    expect(queryMetrics).toBeInstanceOf(QueryMetrics);
    expect(buildSequelizeReference).toBeTypeOf('function');
    const metrics = new QueryMetrics();
    expect(metrics.getTotalQueryCount()).toBe(0);
    expect(metrics.getQueryCountForModel('missing')).toBe(0);
    for (let i = 0; i < 10; i++) metrics.recordQuery(i < 6 ? 'User' : 'Team');
    expect(metrics.getTotalQueryCount()).toBe(10);
    expect(metrics.getQueryCountForModel('User')).toBe(6);
    expect(metrics.getQueryCountForModel('Team')).toBe(4);
    const snapshot = metrics.getQueriesByModel();
    snapshot.set('User', 100);
    expect(metrics.getQueryCountForModel('User')).toBe(6);
    metrics.reset();
    expect(metrics.getTotalQueryCount()).toBe(0);
    expect(metrics.getQueriesByModel().size).toBe(0);
    expect(snapshot.get('Team')).toBe(4);
  });
});
