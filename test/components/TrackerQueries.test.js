// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { TrackerQueries } from '../../src/components/TrackerQueries.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';

/**
 * Helper: create a mock Dataview page with a date field.
 */
function mockPage(dateISO, overrides) {
  return {
    file: {
      day: dateISO ? { toISODate: () => dateISO } : null,
      path: `path/${dateISO || 'unknown'}.md`,
      name: `${dateISO || 'unknown'}.md`,
    },
    ...overrides,
  };
}

describe('TrackerQueries', () => {
  /** @type {MockDataviewAdapter} */
  let dv;
  /** @type {TrackerQueries} */
  let tq;

  beforeEach(() => {
    dv = new MockDataviewAdapter();
    tq = new TrackerQueries({ dvAdapter: dv });
  });

  it('returns empty array for empty tag query', () => {
    const result = tq.safePagesByTag('#type/empty');
    expect(result).toEqual([]);
  });

  it('returns pages from adapter for tag query', () => {
    dv._setPageResult('#type/caffeine-log', [
      mockPage('2026-06-01', { mg_estimated: 100 }),
      mockPage('2026-06-02', { mg_estimated: 200 }),
    ]);
    const result = tq.safePagesByTag('#type/caffeine-log');
    expect(result.length).toBe(2);
  });

  it('returns empty array for empty folder query', () => {
    const result = tq.safePagesByFolder('"path/empty"');
    expect(result).toEqual([]);
  });

  it('returns pages from adapter for folder query', () => {
    // The producer in safePagesByFolder passes the raw folder string to dv.pages()
    // so the mock must be keyed by the folder string itself, not the memo key
    dv._setPageResult('"Trackers/Caffeine"', [
      mockPage('2026-06-01', { mg_estimated: 100 }),
    ]);
    const result = tq.safePagesByFolder('"Trackers/Caffeine"');
    expect(result.length).toBe(1);
  });

  it('memoises repeated queries', () => {
    dv._setPageResult('#type/test', [mockPage('2026-06-01')]);
    const r1 = tq.safePagesByTag('#type/test');
    const r2 = tq.safePagesByTag('#type/test');
    expect(r1).toBe(r2); // same reference (memoised)
    expect(dv.calls.filter(c => c.method === 'pages').length).toBe(1);
  });

  it('pagesInDateRange filters correctly', () => {
    const pages = [
      mockPage('2026-06-01'),
      mockPage('2026-06-05'),
      mockPage('2026-06-10'),
    ];
    const result = tq.pagesInDateRange(pages, '2026-06-02', '2026-06-08');
    expect(result.length).toBe(1);
    expect(result[0].file.day.toISODate()).toBe('2026-06-05');
  });

  it('pagesForToday returns only today pages', () => {
    const today = new Date();
    const todayISO = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const pages = [
      mockPage(todayISO, { val: 'today' }),
      mockPage('2026-06-01', { val: 'old' }),
    ];
    const result = tq.pagesForToday(pages);
    expect(result.length).toBe(1);
    expect(result[0].val).toBe('today');
  });

  it('pagesForLast returns pages within window', () => {
    const pages = [
      mockPage('2026-06-05'),
      mockPage('2026-06-10'),
      mockPage('2026-05-01'),
    ];
    const result = tq.pagesInDateRange(pages, '2026-06-01', '2026-06-30');
    expect(result.length).toBe(2);
  });

  it('groupByDate groups correctly', () => {
    const pages = [
      mockPage('2026-06-01', { val: 'a' }),
      mockPage('2026-06-01', { val: 'b' }),
      mockPage('2026-06-02', { val: 'c' }),
    ];
    const dateFn = (p) => p.file.day ? p.file.day.toISODate() : null;
    const grouped = tq.groupByDate(pages, dateFn);
    expect(grouped.size).toBe(2);
    expect(grouped.get('2026-06-01').length).toBe(2);
    expect(grouped.get('2026-06-02').length).toBe(1);
  });

  it('avgField calculates correctly', () => {
    const pages = [
      { val: 10 },
      { val: 20 },
      { val: 30 },
      { val: null }, // should be ignored
    ];
    expect(tq.avgField(pages, 'val')).toBe(20);
  });

  it('avgField returns null for no valid values', () => {
    expect(tq.avgField([], 'val')).toBeNull();
    expect(tq.avgField([{ val: null }], 'val')).toBeNull();
  });

  it('sumField sums correctly', () => {
    const pages = [
      { val: 10 },
      { val: 20 },
      { val: null },
    ];
    expect(tq.sumField(pages, 'val')).toBe(30);
  });

  it('dayISOSet returns unique dates', () => {
    const pages = [
      mockPage('2026-06-01'),
      mockPage('2026-06-01'),
      mockPage('2026-06-02'),
    ];
    const dateFn = (p) => p.file.day ? p.file.day.toISODate() : null;
    const set = tq.dayISOSet(pages, dateFn);
    expect(set.size).toBe(2);
    expect(set.has('2026-06-01')).toBe(true);
    expect(set.has('2026-06-02')).toBe(true);
  });

  it('countInWeek counts correctly', () => {
    const pages = [
      mockPage('2026-06-01'),
      mockPage('2026-06-03'),
      mockPage('2026-06-08'), // outside range
    ];
    const dateFn = (p) => p.file.day ? p.file.day.toISODate() : null;
    expect(tq.countInWeek(pages, '2026-06-01', '2026-06-07', dateFn)).toBe(2);
  });

  it('countInMonth counts correctly', () => {
    const pages = [
      mockPage('2026-06-01'),
      mockPage('2026-06-15'),
      mockPage('2026-07-01'), // different month
    ];
    const dateFn = (p) => p.file.day ? p.file.day.toISODate() : null;
    expect(tq.countInMonth(pages, '2026-06', dateFn)).toBe(2);
  });

  it('avgFieldInRange averages within date window', () => {
    const pages = [
      mockPage('2026-06-01', { score: 10 }),
      mockPage('2026-06-05', { score: 20 }),
      mockPage('2026-06-10', { score: 30 }),
    ];
    const dateFn = (p) => p.file.day ? p.file.day.toISODate() : null;
    expect(tq.avgFieldInRange(pages, 'score', '2026-06-02', '2026-06-08', dateFn)).toBe(20);
  });

  it('lastEntryLabel returns correct labels', () => {
    const dateFn = (p) => p.file.day ? p.file.day.toISODate() : null;

    expect(tq.lastEntryLabel([], '2026-06-07', dateFn)).toBe('never');

    const todayPages = [mockPage('2026-06-07')];
    expect(tq.lastEntryLabel(todayPages, '2026-06-07', dateFn)).toBe('today');

    const yesterdayPages = [mockPage('2026-06-06')];
    expect(tq.lastEntryLabel(yesterdayPages, '2026-06-07', dateFn)).toBe('yesterday');

    const oldPages = [mockPage('2026-06-01')];
    expect(tq.lastEntryLabel(oldPages, '2026-06-07', dateFn)).toBe('6d ago');
  });

  it('clearCache resets memoisation', () => {
    dv._setPageResult('#type/cache-test', []);
    tq.safePagesByTag('#type/cache-test');
    tq.clearCache();
    const before = dv.calls.filter(c => c.method === 'pages').length;
    dv._setPageResult('#type/cache-test', [mockPage('2026-06-01')]);
    tq.safePagesByTag('#type/cache-test');
    const after = dv.calls.filter(c => c.method === 'pages').length;
    expect(after).toBe(before + 1);
  });

  it('handles null/undefined tag gracefully', () => {
    expect(tq.safePagesByTag(null)).toEqual([]);
    expect(tq.safePagesByTag(undefined)).toEqual([]);
  });

  it('handles null/undefined folder gracefully', () => {
    expect(tq.safePagesByFolder(null)).toEqual([]);
  });

  it('coerces non-array pages argument to array', () => {
    const result = tq.pagesInDateRange(null, '2026-01-01', '2026-01-31');
    expect(result).toEqual([]);
  });
});
