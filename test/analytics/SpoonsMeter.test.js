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
    it('flags over-plan when actual spent exceeds planned by ≥ 2', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', planned_spoons: 4, actual_spend_spoons: 8 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.plannedDelta.flag).toBe(true);
      expect(r.plannedDelta.kind).toBe('over-plan');
      expect(r.plannedDelta.delta).toBe(4);
    });

    it('flags under-plan when actual spent is below planned by ≥ 2', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', planned_spoons: 8, actual_spend_spoons: 3 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.plannedDelta.flag).toBe(true);
      expect(r.plannedDelta.kind).toBe('under-plan');
    });

    it('flags over-capacity when actual spent exceeds modelled capacity by ≥ 2', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', actual_spend_spoons: 10 }]);
      stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 4, restedness: 0 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.capacityDelta.flag).toBe(true);
      expect(r.capacityDelta.kind).toBe('over-capacity');
      expect(r.capacityDelta.delta).toBeGreaterThanOrEqual(2);
    });

    it('flags spare-capacity when actual spent is well below modelled', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', actual_spend_spoons: 2 }]);
      stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 8.5, restedness: 5 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.capacityDelta.flag).toBe(true);
      expect(r.capacityDelta.kind).toBe('spare-capacity');
    });

    it('does not flag when the delta is under the threshold', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', planned_spoons: 6, actual_spend_spoons: 7 }]);
      stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 7.5, restedness: 3 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.plannedDelta.flag).toBe(false);
      expect(r.capacityDelta.flag).toBe(false);
    });

    it('treats a derived (provisional) spend as non-flagging', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', planned_spoons: 2 }]);
      stubTag('#type/state-check-log', [
        { d: '2026-08-18', energy: 8 },
        { d: '2026-08-18', energy: 4 },
      ]);
      const r = meter().read({}, '2026-08-18');
      expect(r.actualSpent).toBeNull();
      expect(r.plannedDelta.provisional).toBe(true);
      expect(r.plannedDelta.flag).toBe(false);
      expect(r.capacityDelta.provisional).toBe(true);
    });

    it('returns null planned when no spoons-check exists for the day', () => {
      const r = meter().read({}, '2026-08-18');
      expect(r.planned).toBeNull();
      expect(r.plannedDelta.flag).toBe(false);
    });

    it('reads legacy believed_spoons as the planned value (migration fallback)', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', believed_spoons: 7, actual_spend_spoons: 5 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.planned).toBe(7);
      expect(r.believed).toBe(7);
      expect(r.spent).toBe(5);
    });

    it('prefers planned_spoons over legacy believed_spoons when both exist', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', planned_spoons: 6, believed_spoons: 9 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.planned).toBe(6);
    });
  });

  describe('spent', () => {
    it('reads actual_spend_spoons directly as the evening spend', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', planned_spoons: 8, actual_spend_spoons: 6 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.actualSpent).toBe(6);
      expect(r.spent).toBe(6);
    });

    it('reads legacy actual_spoons as the evening spend (migration fallback)', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', planned_spoons: 8, actual_spoons: 6 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.actualSpent).toBe(6);
      expect(r.spent).toBe(6);
    });

    it('prefers actual_spend_spoons over legacy actual_spoons when both exist', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', planned_spoons: 8, actual_spend_spoons: 4, actual_spoons: 9 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.actualSpent).toBe(4);
    });

    it('spent is null until the evening actual is logged', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', planned_spoons: 8 }]);
      const r = meter().read({}, '2026-08-18');
      expect(r.spent).toBeNull();
    });
  });

  describe('7-day rolling window', () => {
    it('history() returns seven newest-first entries with deltas intact', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-17', planned_spoons: 9, actual_spend_spoons: 8 }]);
      stubTag('#type/sleep', [{ d: '2026-08-17', hours_slept: 4, restedness: 0 }]);
      const h = meter().history({}, 7);
      expect(h).toHaveLength(7);
      expect(h[0].date).toBe('2026-08-18');
      expect(h[1].date).toBe('2026-08-17');
      expect(h[1].capacityDelta.flag).toBe(true);
      expect(h[1].spent).toBe(8);
    });
  });

  describe('derived spent (before the evening read)', () => {
    it('derives spent from in-day State Check energy decline', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', planned_spoons: 8 }]);
      stubTag('#type/state-check-log', [
        { d: '2026-08-18', energy: 7 },
        { d: '2026-08-18', energy: 3 },
      ]);
      const r = meter().read({}, '2026-08-18');
      expect(r.spent).toBe(4);
    });

    it('adds routine/self-care activity load to derived spent', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/morning-routine', [{ d: '2026-08-18', shower: true, water: true, brush_teeth: true, daylight: true }]);
      stubTag('#type/self-care', [{ d: '2026-08-18', journaling_reflection: true, rest_without_guilt: true }]);
      stubTag('#type/state-check-log', [
        { d: '2026-08-18', energy: 6 },
        { d: '2026-08-18', energy: 4 },
      ]);
      const r = meter().read({}, '2026-08-18');
      expect(r.spent).toBe(3.5);
    });

    it('adds social/masking strain load to derived spent', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/audhd-log', [
        { d: '2026-08-18', domain: 'social-masking', valence: 'strain', intensity: 4 },
        { d: '2026-08-18', domain: 'social-masking', valence: 'strain', intensity: 3 },
      ]);
      const r = meter().read({}, '2026-08-18');
      expect(r.spent).toBe(2.1);
    });

    it('prefers the evening actual_spend_spoons over the derived estimate', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/spoons-check', [{ d: '2026-08-18', planned_spoons: 8, actual_spend_spoons: 3 }]);
      stubTag('#type/state-check-log', [
        { d: '2026-08-18', energy: 7 },
        { d: '2026-08-18', energy: 2 },
      ]);
      const r = meter().read({}, '2026-08-18');
      expect(r.spent).toBe(3);
    });

    it('spent stays null with no evening read and no day activity', () => {
      const r = meter().read({}, '2026-08-18');
      expect(r.spent).toBeNull();
    });
  });

  describe('carry-over debt', () => {
    it('bills yesterday\'s social/masking load at full weight (1-day delay)', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/audhd-log', [{ d: '2026-08-17', domain: 'social-masking', valence: 'strain', intensity: 4 }]);
      const debt = meter().debt('2026-08-18');
      expect(debt.total).toBeCloseTo(1.2, 1);
      expect(debt.breakdown.maskingYesterday).toBeCloseTo(1.2, 1);
    });

    it('bills the day-before (weekend) load at half weight', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/audhd-log', [{ d: '2026-08-16', domain: 'social-masking', valence: 'strain', intensity: 5 }]);
      stubTag('#type/self-care', [{ d: '2026-08-16', journaling_reflection: true, rest_without_guilt: true }]);
      const debt = meter().debt('2026-08-18');
      expect(debt.total).toBeCloseTo(1.0, 1);
      expect(debt.breakdown.weekendSocial).toBeCloseTo(0.8, 1);
      expect(debt.breakdown.weekendActivity).toBeCloseTo(0.3, 1);
    });

    it('counts yesterday\'s in-day energy decline as debt evidence', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/state-check-log', [
        { d: '2026-08-17', energy: 8 },
        { d: '2026-08-17', energy: 2 },
      ]);
      const debt = meter().debt('2026-08-18');
      expect(debt.breakdown.declineYesterday).toBeCloseTo(3, 1);
    });

    it('caps total debt at 4', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/audhd-log', [
        { d: '2026-08-17', domain: 'social-masking', valence: 'strain', intensity: 5 },
        { d: '2026-08-17', domain: 'social-masking', valence: 'strain', intensity: 5 },
        { d: '2026-08-17', domain: 'social-masking', valence: 'strain', intensity: 5 },
        { d: '2026-08-17', domain: 'social-masking', valence: 'strain', intensity: 5 },
      ]);
      stubTag('#type/self-care', [{ d: '2026-08-16', journaling_reflection: true, rest_without_guilt: true, daylight_10_min: true }]);
      expect(meter().debt('2026-08-18').total).toBe(4);
    });

    it('reduces modelled spoons when sleep was fine but the weekend was heavy', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      const stubFresh = () => {
        stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 8, restedness: 4 }]);
      };
      stubFresh();
      const rested = meter().modelled({}, '2026-08-18');

      stubTag('#type/audhd-log', [{ d: '2026-08-17', domain: 'social-masking', valence: 'strain', intensity: 5 }]);
      const hungover = meter().modelled({}, '2026-08-18');

      expect(hungover).toBeLessThan(rested);
    });

    it('exposes a human-readable explanation naming the debt sources', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/audhd-log', [{ d: '2026-08-17', domain: 'social-masking', valence: 'strain', intensity: 4 }]);
      const m = meter();
      const explanation = m.debtExplanation('2026-08-18');
      expect(explanation).toMatch(/−1\.2 carry-over/);
      expect(explanation).toMatch(/social\/masking from 2026-08-17/);
    });

    it('returns no explanation when there is no debt', () => {
      expect(meter().debtExplanation('2026-08-18')).toBeNull();
    });
  });

  describe('derived restoration credit', () => {
    it('returns 0 with no Energy Restoration entries', () => {
      expect(meter().restorationCredit('2026-08-18')).toBe(0);
    });

    it('computes a flat per-strategy credit when no duration exists', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/energy-restoration', [
        { d: '2026-08-18', first_stabiliser_water: true, first_stabiliser_walk: true, recovery_pocket_protected: true },
      ]);
      const r = meter().read({}, '2026-08-18');
      expect(r.restorationCredit).toBe(1.5); // 3 strategies × flat 0.5
    });

    it('weights each strategy by the sleep duration field when present', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/energy-restoration', [
        { d: '2026-08-18', sleep: 8, first_stabiliser_water: true, first_stabiliser_walk: true },
      ]);
      const r = meter().read({}, '2026-08-18');
      // raw 4.8 is capped at +3 in the exposed credit
      expect(r.restorationCredit).toBe(3); // 2 strategies × (8 × 0.3) = 4.8 → capped
    });

    it('sums across multiple entries and caps the daily credit at +3', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/energy-restoration', [
        { d: '2026-08-18', sleep: 8, first_stabiliser_water: true, first_stabiliser_walk: true, recovery_pocket_protected: true },
        { d: '2026-08-18', sleep: 7.5, first_stabiliser_stretch: true, first_stabiliser_silence: true },
      ]);
      expect(meter().restorationCredit('2026-08-18')).toBe(3);
    });

    it('adds the credit to modelled spoons after debt subtraction', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      const baseline = () => {
        stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 7.5, restedness: 3 }]);
      };
      baseline();
      const before = meter().modelled({}, '2026-08-18');

      stubTag('#type/energy-restoration', [
        { d: '2026-08-18', first_stabiliser_water: true, first_stabiliser_walk: true },
      ]);
      const after = meter().modelled({}, '2026-08-18');

      expect(after).toBeCloseTo(before + 1, 0);
    });

    it('cannot offset debt beyond the +3 cap (debt still bites)', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 7.5, restedness: 3 }]);
      // Heavy weekend + yesterday masking: debt caps at 4.
      stubTag('#type/audhd-log', [
        { d: '2026-08-17', domain: 'social-masking', valence: 'strain', intensity: 5 },
        { d: '2026-08-17', domain: 'social-masking', valence: 'strain', intensity: 5 },
        { d: '2026-08-17', domain: 'social-masking', valence: 'strain', intensity: 5 },
        { d: '2026-08-17', domain: 'social-masking', valence: 'strain', intensity: 5 },
      ]);
      stubTag('#type/self-care', [{ d: '2026-08-16', journaling_reflection: true, rest_without_guilt: true, daylight_10_min: true }]);
      stubTag('#type/energy-restoration', [
        { d: '2026-08-18', sleep: 9, first_stabiliser_water: true, first_stabiliser_walk: true, first_stabiliser_stretch: true, first_stabiliser_silence: true, recovery_pocket_protected: true },
      ]);
      const m = meter();
      // baseline 6 + 0 sleep deviation + 0.3 restedness ≈ 6.3 − 4 debt + 3 credit ≈ 5
      expect(m.restorationCredit('2026-08-18')).toBe(3);
      expect(m.modelled({}, '2026-08-18')).toBeLessThanOrEqual(6);
      expect(m.debt('2026-08-18').total).toBe(4);
    });

    it('credit cannot push modelled past the 12 clamp', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/sleep', [{ d: '2026-08-18', hours_slept: 10, restedness: 5 }]);
      stubTag('#type/state-check-log', [{ d: '2026-08-17', energy: 10 }]);
      stubTag('#type/energy-restoration', [
        { d: '2026-08-18', sleep: 9, first_stabiliser_water: true, first_stabiliser_walk: true, first_stabiliser_stretch: true },
      ]);
      expect(meter().modelled({}, '2026-08-18')).toBe(12);
    });

    it('exposes the credit in history() entries', () => {
      mockDates.pageDateISO.mockImplementation((p) => p.d);
      stubTag('#type/energy-restoration', [
        { d: '2026-08-17', first_stabiliser_water: true },
      ]);
      const h = meter().history({}, 3);
      expect(h[1].restorationCredit).toBe(0.5);
      expect(h[0].restorationCredit).toBe(0);
    });
  });
});
