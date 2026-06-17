// @ts-check
import { describe, it, expect, vi } from 'vitest';
import { TrackerCorrelations } from '../../src/atoms/TrackerCorrelations.js';

/**
 * Create a minimal Dataview mock.
 * @param {Array<Object>} pages - Mock page objects.
 * @returns {Object} Dataview-compatible mock.
 */
function mockDv(pages = []) {
  return {
    pages: vi.fn((tag) => ({
      values: pages,
      [Symbol.iterator]: function* () { yield* pages; },
    })),
  };
}

describe('TrackerCorrelations', () => {
  const tc = new TrackerCorrelations();

  it('can be instantiated', () => {
    expect(tc).toBeInstanceOf(TrackerCorrelations);
  });

  it('dailyCannabisTotals returns empty Map for no pages', () => {
    const dv = mockDv([]);
    const result = tc.dailyCannabisTotals(dv, ['2026-06-01']);
    expect(result).toBeInstanceOf(Map);
    expect(result.size).toBe(0);
  });

  it('dailyCannabisTotals aggregates by date', () => {
    const pages = [
      {
        file: { day: { toISODate: () => '2026-06-01' } },
        route: 'flower', amount_g: 0.3, product: 'Blackberry CBG',
      },
      {
        file: { day: { toISODate: () => '2026-06-01' } },
        route: 'oil', amount_ml: 0.5, product: 'SOMAÍ T10:C10',
      },
    ];
    const dv = mockDv(pages);
    const result = tc.dailyCannabisTotals(dv, ['2026-06-01']);
    expect(result.size).toBe(1);
    const day = result.get('2026-06-01');
    expect(day).toBeDefined();
    if (day) {
      expect(day.g).toBeCloseTo(0.3);
      expect(day.ml).toBeCloseTo(0.5);
      expect(day.sessions).toBe(2);
      expect(day.products).toContain('Blackberry CBG');
    }
  });

  it('nightlySleep aggregates sleep by date', () => {
    const pages = [
      {
        file: { day: { toISODate: () => '2026-06-01' } },
        hours_slept: 7.5, energy: 3,
      },
    ];
    const dv = mockDv(pages);
    const result = tc.nightlySleep(dv, ['2026-06-01']);
    expect(result.size).toBe(1);
    const night = result.get('2026-06-01');
    expect(night?.hours).toBeCloseTo(7.5);
  });

  it('correlate returns rows and stats', () => {
    const dv = mockDv([]);
    const result = tc.correlate(dv, ['2026-06-01', '2026-06-02']);
    expect(result).toHaveProperty('rows');
    expect(result).toHaveProperty('stats');
    expect(Array.isArray(result.rows)).toBe(true);
  });

  it('has no Obsidian API references', () => {
    const src = TrackerCorrelations.toString();
    expect(src).not.toContain('customJS');
  });

// ── _safePagesByTag ────────────────────────────────────────────────────

it('_safePagesByTag handles dv.pages error', () => {
  const throwingDv = {
    pages: vi.fn(() => { throw new Error('dv error'); }),
  };
  const result = tc._safePagesByTag(throwingDv, 'type/foo');
  expect(result).toEqual([]);
});

it('_safePagesByTag returns empty for null dv or null tag', () => {
  expect(tc._safePagesByTag(null, 'type/foo')).toEqual([]);
  expect(tc._safePagesByTag({}, null)).toEqual([]);
});

});
