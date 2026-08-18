// @ts-nocheck
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SpoonsMeter } from '../../src/analytics/SpoonsMeter.js';

/**
 * Fresh mock dependencies for each test — mirrors TrackerCapacity.test.js.
 */
function createMockQueries() {
  return {
    safePagesByTag: vi.fn(() => []),
    pagesInDateRange: vi.fn(() => []),
    groupByDate: vi.fn(() => new Map()),
    avgField: vi.fn(() => null),
    sumField: vi.fn(() => 0),
  };
}

function createMockDates() {
  return {
    todayISO: vi.fn(() => '2026-08-18'),
    pageDateISO: vi.fn(() => null),
    timeToMinutes: vi.fn(() => 0),
    lastNDays: vi.fn(() => []),
  };
}

describe('SpoonsMeter', () => {
  let mockQueries;
  let mockDates;

  let stubs;
  const stubTag = (tag, pages) => {
    // Accumulate stubs: each safePagesByTag call must serve every stubbed tag.
    stubs.set(tag, pages);
    mockQueries.safePagesByTag.mockImplementation((t) => stubs.get(t) || []);
  };

  beforeEach(() => {
    mockQueries = createMockQueries();
    mockDates = createMockDates();
    stubs = new Map();
  });

  const meter = () => new SpoonsMeter({ queries: mockQueries, dates: mockDates });

  describe('modelled spoons', () => {
    it('returns a neutral baseline (6) with no sleep or state data', () => {
      const m = meter().modelled({});
      expect(m).toBe(6);
    });

    it('rewards a full rested night above target sleep', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 8.5, restedness: 5 }]);
      const m = meter().modelled({}, '2026-08-18');
      expect(m).toBeGreaterThan(6);
      expect(m).toBeLessThanOrEqual(12);
    });

    it('penalises a short fragmented night', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 4, restedness: 1 }]);
      const m = meter().modelled({}, '2026-08-18');
      expect(m).toBeLessThan(6);
      expect(m).toBeGreaterThanOrEqual(0);
    });

    it('is clamped to the 0–12 scale', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 12, restedness: 5 }]);
      stubTag('#type/state-check-log', [{ d: '2026-08-17', energy: 10 }]);
      expect(meter().modelled({}, '2026-08-18')).toBe(12);
    });

    it('factors prior-day State Check energy (low energy yesterday drags today down)', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      const base = () => {
        stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 7.5, restedness: 3 }]);
      };
      base();
      const withLow = new SpoonsMeter({ queries: mockQueries, dates: mockDates });
      stubTag('#type/state-check-log', [{ d: '2026-08-17', energy: 2 }]);
      const low = withLow.modelled({}, '2026-08-18');

      const withHigh = new SpoonsMeter({ queries: mockQueries, dates: mockDates });
      stubTag('#type/state-check-log', [{ d: '2026-08-17', energy: 9 }]);
      const high = withHigh.modelled({}, '2026-08-18');

      expect(low).toBeLessThan(high);
    });
  });

  describe('divergence', () => {
    it('flags overspend risk when believed exceeds modelled by ≥ 2', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', believed_spoons: 10 }]);
      stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 4, restedness: 0 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.divergence.flag).toBe(true);
      expect(r.divergence.kind).toBe('overspend-risk');
      expect(r.divergence.delta).toBeGreaterThanOrEqual(2);
    });

    it('flags under-confidence when believed is below modelled by ≥ 2', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', believed_spoons: 3 }]);
      stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 8.5, restedness: 5 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.divergence.flag).toBe(true);
      expect(r.divergence.kind).toBe('under-confidence');
    });

    it('does not flag when the delta is under the threshold', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', believed_spoons: 6 }]);
      stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 7.5, restedness: 3 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.divergence.flag).toBe(false);
    });

    it('returns null believed when no spoons-check exists for the day', () => {
      const r = meter().read({}, '2026-08-18');
      expect(r.believed).toBeNull();
      expect(r.divergence.flag).toBe(false);
    });
  });

  describe('spent', () => {
    it('derives spent as believed − evening actual spoons', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', believed_spoons: 8, actual_spoons: 2 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.spent).toBe(6);
    });

    it('never reports negative spend', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', believed_spoons: 2, actual_spoons: 9 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.spent).toBe(0);
    });

    it('spent is null until the evening actual is logged', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', believed_spoons: 8 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.spent).toBeNull();
    });
  });

  describe('7-day rolling window', () => {
    it('history() returns seven newest-first entries with divergence intact', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-17', believed_spoons: 9, actual_spoons: 1 }]);
      stubTag('#type/sleep', [{ d: '2026-08-17', hours_slept: 4, restedness: 0 }]);
      const h = meter().history({}, 7);
      expect(h).toHaveLength(7);
      expect(h[0].date).toBe('2026-08-18');
      expect(h[1].date).toBe('2026-08-17');
      expect(h[1].divergence.flag).toBe(true);
      expect(h[1].spent).toBe(8);
    });
  });
});
