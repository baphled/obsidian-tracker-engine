// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RecentEntriesQuery } from '../../../src/plugin/capture/RecentEntriesQuery.js';

describe('RecentEntriesQuery', () => {
  /** @type {any} */
  let mockDv;
  /** @type {any} */
  let query;

  beforeEach(() => {
    mockDv = {
      pages: vi.fn(),
    };
    query = new RecentEntriesQuery({ dataviewApi: mockDv });
  });

  it('returns empty array when Dataview API is null', () => {
    const q = new RecentEntriesQuery({ dataviewApi: null });
    expect(q.recent('#type/supplement-log')).toEqual([]);
  });

  it('returns empty array when Dataview throws', () => {
    mockDv.pages = vi.fn(() => { throw new Error('fail'); });
    expect(query.recent('#type/test')).toEqual([]);
  });

  it('returns most recent entry first', () => {
    mockDv.pages = vi.fn(() => [
      { file: { day: { toISODate: () => '2026-06-01' } }, supplement: 'Vitamin D', unit: 'capsule' },
      { file: { day: { toISODate: () => '2026-06-19' } }, supplement: 'Magnesium', unit: 'tablet' },
      { file: { day: { toISODate: () => '2026-06-10' } }, supplement: 'Zinc', unit: 'capsule' },
    ]);

    const result = query.mostRecent('#type/supplement-log');
    expect(result).not.toBeNull();
    expect(result.dayISO).toBe('2026-06-19');
    expect(result.fields.supplement).toBe('Magnesium');
  });

  it('extracts frontmatter fields from Dataview pages', () => {
    mockDv.pages = vi.fn(() => [
      { file: { day: { toISODate: () => '2026-06-19' } }, supplement: 'Magnesium', unit: 'tablet', amount: 2 },
    ]);

    const entries = query.recent('#type/supplement-log');
    expect(entries.length).toBe(1);
    expect(entries[0].fields).toEqual({
      supplement: 'Magnesium',
      unit: 'tablet',
      amount: 2,
    });
  });

  it('skips Dataview-internal fields (file, __*)', () => {
    mockDv.pages = vi.fn(() => [
      { file: { day: { toISODate: () => '2026-06-19' } }, __internal: 'skip', supplement: 'Zinc' },
    ]);

    const entries = query.recent('#type/test');
    expect(entries[0].fields.supplement).toBe('Zinc');
    expect(entries[0].fields.__internal).toBeUndefined();
    expect(entries[0].fields.file).toBeUndefined();
  });

  it('respects the limit parameter', () => {
    const pages = [];
    for (let i = 1; i <= 10; i++) {
      pages.push({ file: { day: { toISODate: () => `2026-06-${String(i).padStart(2, '0')}` } }, test: i });
    }
    mockDv.pages = vi.fn(() => pages);

    const entries = query.recent('#type/test', 3);
    expect(entries.length).toBe(3);
  });

  it('mostRecent returns null when no entries', () => {
    mockDv.pages = vi.fn(() => []);
    expect(query.mostRecent('#type/test')).toBeNull();
  });

  it('handles pages without file.day', () => {
    mockDv.pages = vi.fn(() => [
      { file: { }, supplement: 'No date' },
    ]);

    const result = query.mostRecent('#type/test');
    expect(result).not.toBeNull();
    expect(result.dayISO).toBe('');
  });

  it('prepends # to tag if missing', () => {
    mockDv.pages = vi.fn(() => []);
    query.recent('type/test');
    expect(mockDv.pages).toHaveBeenCalledWith('#type/test');
  });
});
