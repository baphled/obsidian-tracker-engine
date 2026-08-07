// @ts-nocheck
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WeeklyReview } from '../../src/analytics/WeeklyReview.js';
import * as CannabisReview from '../../src/analytics/CannabisReview.js';

// ============================================================================
// Helpers
// ============================================================================

/** Create a mock page object with a date and optional field overrides. */
function mockPage(dateISO, overrides = {}) {
  return {
    file: {
      day: dateISO ? { toISODate: () => dateISO } : null,
      path: `Trackers/${dateISO || 'unknown'}.md`,
      name: `${dateISO || 'unknown'}.md`,
      etags: [],
      link: `[[${dateISO || 'unknown'}]]`,
    },
    ...overrides,
  };
}

/** Return a fresh set of mock dependencies for each test. */
function createMockDeps() {
  return {
    queries: {
      safePagesByTag: vi.fn(() => []),
      safePagesByFolder: vi.fn(() => []),
      pagesInDateRange: vi.fn(() => []),
      groupByDate: vi.fn(() => new Map()),
      avgField: vi.fn(() => null),
      sumField: vi.fn(() => 0),
      dayISOSet: vi.fn(() => new Set()),
    },
    dates: {
      todayISO: vi.fn(() => '2026-06-09'),
      weekStartISO: vi.fn((iso) => {
        // Simulate Monday calculation: 2026-06-01 is a Monday
        if (!iso) return '2026-06-08'; // fallback
        const d = new Date(iso + 'T00:00:00');
        const dow = d.getDay();
        const monday = new Date(d);
        monday.setDate(d.getDate() - ((dow + 6) % 7));
        const y = monday.getFullYear();
        const m = String(monday.getMonth() + 1).padStart(2, '0');
        const day = String(monday.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      }),
      lastNDays: vi.fn((n, refISO) => {
        const ref = new Date((refISO || '2026-06-09') + 'T00:00:00');
        const days = [];
        for (let i = n - 1; i >= 0; i--) {
          const d = new Date(ref);
          d.setDate(d.getDate() - i);
          days.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
        }
        return days;
      }),
      allowancePeriod: vi.fn(() => ({ start: '2026-06-01', end: '2026-06-30', label: '1 Jun → 30 Jun' })),
      pageDateISO: vi.fn((p) => {
        if (!p || !p.file) return null;
        if (p.file.day && typeof p.file.day.toISODate === 'function') return p.file.day.toISODate();
        return null;
      }),
      streakEndingToday: vi.fn(() => 0),
      parseLeadingNum: vi.fn(() => null),
    },
    derive: {
      dateMapSum: vi.fn(() => new Map()),
      dateMapNumber: vi.fn(() => new Map()),
      countByDate: vi.fn(() => new Map()),
      windowMeanFromMap: vi.fn(() => ({ avg: null, n: 0 })),
      inferDailyState: vi.fn(() => new Map()),
      weeklyEnergyTrend: vi.fn(() => ({ thisAvg: null, arrow: '→', comparison: 'no data', daysThisWeek: 0 })),
      cannabisCapContribution: vi.fn(() => 0),
      projectMonthEnd: vi.fn(() => null),
    },
    correlations: {
      correlate: vi.fn(() => null),
    },
    capacity: {
      history: vi.fn(() => []),
      forecast: vi.fn(() => null),
    },
  };
}

// ============================================================================
// Constructor
// ============================================================================

describe('WeeklyReview', () => {
  describe('constructor', () => {
    it('instantiates with no opts and does not crash', () => {
      const wr = new WeeklyReview();
      expect(wr).toBeInstanceOf(WeeklyReview);
    });

    it('instantiates with null opts and does not crash', () => {
      const wr = new WeeklyReview(null);
      expect(wr).toBeInstanceOf(WeeklyReview);
    });

    it('sets injected dependencies from opts', () => {
      const deps = createMockDeps();
      const wr = new WeeklyReview({
        queries: deps.queries,
        dates: deps.dates,
        derive: deps.derive,
        correlations: deps.correlations,
        capacity: deps.capacity,
      });
      expect(wr._queries).toBe(deps.queries);
      expect(wr._dates).toBe(deps.dates);
      expect(wr._derive).toBe(deps.derive);
      expect(wr._correlations).toBe(deps.correlations);
      expect(wr._capacity).toBe(deps.capacity);
    });

    it('defaults flowerCapG to 60 when not provided', () => {
      const deps = createMockDeps();
      const wr = new WeeklyReview({
        queries: deps.queries,
        dates: deps.dates,
        derive: deps.derive,
      });
      expect(wr._flowerCapG).toBe(60);
    });

    it('uses custom flowerCapG when provided', () => {
      const deps = createMockDeps();
      const wr = new WeeklyReview({
        queries: deps.queries,
        dates: deps.dates,
        derive: deps.derive,
        flowerCapG: 30,
      });
      expect(wr._flowerCapG).toBe(30);
    });

    it('sets correlations to null when not provided', () => {
      const deps = createMockDeps();
      const wr = new WeeklyReview({
        queries: deps.queries,
        dates: deps.dates,
        derive: deps.derive,
      });
      expect(wr._correlations).toBeNull();
    });

    it('sets capacity to null when not provided', () => {
      const deps = createMockDeps();
      const wr = new WeeklyReview({
        queries: deps.queries,
        dates: deps.dates,
        derive: deps.derive,
      });
      expect(wr._capacity).toBeNull();
    });

    it('initialises supporting trackers configuration', () => {
      const deps = createMockDeps();
      const wr = new WeeklyReview({
        queries: deps.queries,
        dates: deps.dates,
        derive: deps.derive,
      });
      expect(Array.isArray(wr.SUPPORTING_TRACKERS)).toBe(true);
      expect(wr.SUPPORTING_TRACKERS.length).toBeGreaterThan(0);
      // Verify each tracker has the expected shape
      for (const t of wr.SUPPORTING_TRACKERS) {
        expect(t).toHaveProperty('key');
        expect(t).toHaveProperty('tag');
        expect(t).toHaveProperty('mode');
      }
    });

    it('initialises AuDHD constants', () => {
      const wr = new WeeklyReview();
      expect(wr.AUDHD_TAG).toBe('#type/audhd-log');
      expect(Array.isArray(wr.AUDHD_DOMAINS)).toBe(true);
      expect(wr.AUDHD_DOMAINS.length).toBe(5);
    });
  });
});

// ============================================================================
// weeksOverview
// ============================================================================

describe('WeeklyReview.weeksOverview', () => {
  /** @type {ReturnType<typeof createMockDeps>} */
  let deps;
  /** @type {WeeklyReview} */
  let wr;
  /** @type {Object} */
  let dv;

  beforeEach(() => {
    deps = createMockDeps();
    wr = new WeeklyReview({
      queries: deps.queries,
      dates: deps.dates,
      derive: deps.derive,
      correlations: deps.correlations,
      flowerCapG: 60,
    });
    dv = {};
  });

  it('returns empty array when dv is falsy', async () => {
    const result = await wr.weeksOverview(null);
    expect(result).toEqual([]);
  });

  it('returns empty array when dv is undefined', async () => {
    const result = await wr.weeksOverview(undefined);
    expect(result).toEqual([]);
  });

  it('defaults to 8 weeks when n is not provided', async () => {
    const result = await wr.weeksOverview(dv);
    expect(result.length).toBe(8);
  });

  it('returns correct number of rows for given n', async () => {
    const result = await wr.weeksOverview(dv, 3);
    expect(result.length).toBe(3);
  });

  it('defaults to 8 when n is 0', async () => {
    const result = await wr.weeksOverview(dv, 0);
    expect(result.length).toBe(8);
  });

  it('defaults to 8 when n is null', async () => {
    const result = await wr.weeksOverview(dv, null);
    expect(result.length).toBe(8);
  });

  it('calls safePagesByTag WITHOUT dv parameter', async () => {
    await wr.weeksOverview(dv, 1);
    // safePagesByTag must be called with ONLY the tag string — never with dv
    for (const call of deps.queries.safePagesByTag.mock.calls) {
      expect(call.length).toBe(1);
      expect(typeof call[0]).toBe('string');
    }
  });

  it('calls safePagesByTag with correct tag strings', async () => {
    await wr.weeksOverview(dv, 1);
    const tags = deps.queries.safePagesByTag.mock.calls.map((c) => c[0]);
    expect(tags).toContain('#type/state-check-log');
    expect(tags).toContain('#type/sleep');
    expect(tags).toContain('#type/cannabis-dose-log');
    expect(tags).toContain('#type/quick-log');
  });

  it('returns rows with expected shape when no data', async () => {
    const result = await wr.weeksOverview(dv, 2);
    for (const row of result) {
      expect(row).toHaveProperty('weekStartISO');
      expect(row).toHaveProperty('weekEndISO');
      expect(row).toHaveProperty('label');
      expect(row).toHaveProperty('isCurrent');
      expect(row).toHaveProperty('energyAvg');
      expect(row).toHaveProperty('energyArrow');
      expect(row).toHaveProperty('sleepAvg');
      expect(row).toHaveProperty('flowerG');
      expect(row).toHaveProperty('regEvents');
      expect(row).toHaveProperty('dominantState');
    }
  });

  it('returns newest-first order', async () => {
    const result = await wr.weeksOverview(dv, 2);
    // The newest week should be first (current week at index 0)
    expect(result[0].isCurrent).toBe(true);
    expect(result[result.length - 1].isCurrent).toBe(false);
  });

  it('computes energy average when data is present', async () => {
    // Provide state-check pages with energy values in the current week
    const monday = deps.dates.weekStartISO('2026-06-09');
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/state-check-log') {
        return [
          mockPage(monday, { energy: 6 }),
          mockPage(monday, { energy: 8 }),
        ];
      }
      return [];
    });

    const result = await wr.weeksOverview(dv, 1);
    // Current week should have an energy average
    const current = result.find((r) => r.isCurrent);
    expect(current).toBeDefined();
    expect(current.energyAvg).toBeCloseTo(7, 1);
  });

  it('computes sleep average from sleep pages', async () => {
    const monday = deps.dates.weekStartISO('2026-06-09');
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/sleep') {
        return [
          mockPage(monday, { hours_slept: 7.5 }),
          mockPage(monday, { hours_slept: 6.5 }),
        ];
      }
      return [];
    });

    const result = await wr.weeksOverview(dv, 1);
    const current = result.find((r) => r.isCurrent);
    expect(current).toBeDefined();
    // Min per day: day has both entries, min of 7.5 and 6.5 = 6.5
    expect(current.sleepAvg).toBeCloseTo(6.5, 1);
  });

  it('counts cannabis flower contributions via derive', async () => {
    const monday = deps.dates.weekStartISO('2026-06-09');
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/cannabis-dose-log') {
        return [mockPage(monday, { route: 'flower', amount_g: 0.3 })];
      }
      return [];
    });
    deps.derive.cannabisCapContribution.mockReturnValue(0.3);

    const result = await wr.weeksOverview(dv, 1);
    const current = result.find((r) => r.isCurrent);
    expect(current).toBeDefined();
    expect(current.flowerG).toBeCloseTo(0.3, 2);
  });

  it('delegates overview cannabis bucketing to the shared helper', async () => {
    const monday = deps.dates.weekStartISO('2026-06-09');
    const pages = [
      mockPage('2026-06-02', { amount_g: 0.3 }),
      mockPage(monday, { amount_g: 0.4 }),
    ];
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/cannabis-dose-log') {
        return pages;
      }
      return [];
    });
    const spy = vi.spyOn(CannabisReview, 'cannabisFlowerTotalsByWindow').mockReturnValue([0.3, 0.4]);

    const result = await wr.weeksOverview(dv, 2);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toMatchObject({
      dosePages: pages,
      dates: deps.dates,
      derive: deps.derive,
    });
    expect(spy.mock.calls[0][0].windows).toEqual([
      { start: '2026-06-01', end: '2026-06-07' },
      { start: '2026-06-08', end: '2026-06-14' },
    ]);
    expect(result[0].flowerG).toBe(0.4);
    expect(result[1].flowerG).toBe(0.3);
    spy.mockRestore();
  });

  it('delegates weekly cannabis aggregation to the helper seam', async () => {
    const monday = deps.dates.weekStartISO('2026-06-09');
    const pages = [
      mockPage(monday, { amount_g: 0.3 }),
      mockPage(monday, { amount_g: 0.2 }),
    ];
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/cannabis-dose-log') {
        return pages;
      }
      return [];
    });
    deps.derive.cannabisCapContribution.mockImplementation((page) => page.amount_g || 0);

    const spy = vi.spyOn(CannabisReview, 'buildCannabisReview');
    const data = await wr.buildData(dv);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toMatchObject({
      dosePages: pages,
      refISO: '2026-06-09',
      weekStartISO: '2026-06-08',
      weekEndISO: '2026-06-14',
      allowanceCycleEndDay: 23,
      flowerCapG: 60,
    });
    expect(data.cannabis).toMatchObject({
      flowerWeekG: 0.5,
      weekSessions: 2,
      flowerMonthG: 0.5,
      flowerCap: 60,
      pace: 'on track',
      dayOfMonth: 9,
    });
    expect(data.cannabis.monthPct).toBeCloseTo(0.8333333333333334, 10);
    expect(data.cannabis.row).toHaveLength(7);
    spy.mockRestore();
  });

  it('returns energy arrow "→" when no prior week exists for comparison', async () => {
    const result = await wr.weeksOverview(dv, 1);
    // Single week — newest and only — has no prior week
    expect(result[0].energyArrow).toBe('→');
  });

  it('excludes night-routine cross-tagged pages from sleep scan', async () => {
    const monday = deps.dates.weekStartISO('2026-06-09');
    const tuesday = (() => {
      const d = new Date(monday + 'T00:00:00');
      d.setDate(d.getDate() + 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();

    const normalSleepPage = { ...mockPage(monday), hours_slept: 7 };
    const crossTaggedPage = { ...mockPage(tuesday), hours_slept: 8 };
    // Dataview etags are a DataArray-like object with a `.values` iterable property
    crossTaggedPage.file.etags = { values: ['#type/night-routine'] };

    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/sleep') {
        return [normalSleepPage, crossTaggedPage];
      }
      return [];
    });

    const result = await wr.weeksOverview(dv, 1);
    const current = result.find((r) => r.isCurrent);
    expect(current.sleepAvg).toBe(7);
  });
});

// ============================================================================
// buildData
// ============================================================================

describe('WeeklyReview.buildData', () => {
  /** @type {ReturnType<typeof createMockDeps>} */
  let deps;
  /** @type {WeeklyReview} */
  let wr;
  /** @type {Object} */
  let dv;

  beforeEach(() => {
    deps = createMockDeps();
    wr = new WeeklyReview({
      queries: deps.queries,
      dates: deps.dates,
      derive: deps.derive,
      correlations: deps.correlations,
      capacity: deps.capacity,
      flowerCapG: 60,
    });
    dv = {};
  });

  it('returns an object with expected top-level keys', async () => {
    const data = await wr.buildData(dv);
    expect(data).toBeDefined();
    expect(data).toHaveProperty('meta');
    expect(data).toHaveProperty('foundations');
    expect(data).toHaveProperty('state');
    expect(data).toHaveProperty('cannabis');
    expect(data).toHaveProperty('events');
    expect(data).toHaveProperty('cadence');
    expect(data).toHaveProperty('insight');
  });

  it('calls safePagesByTag WITHOUT dv parameter', async () => {
    await wr.buildData(dv);
    for (const call of deps.queries.safePagesByTag.mock.calls) {
      expect(call.length).toBe(1);
      expect(typeof call[0]).toBe('string');
    }
  });

  it('populates meta with expected fields', async () => {
    const data = await wr.buildData(dv);
    expect(data.meta).toBeDefined();
    expect(data.meta).toHaveProperty('weekStartISO');
    expect(data.meta).toHaveProperty('weekEndISO');
    expect(data.meta).toHaveProperty('todayISO');
    expect(data.meta).toHaveProperty('realTodayISO');
    expect(data.meta).toHaveProperty('isCurrentWeek');
    expect(data.meta).toHaveProperty('isPastWeek');
    expect(data.meta).toHaveProperty('weekLabel');
    expect(data.meta).toHaveProperty('daysElapsed');
    expect(data.meta).toHaveProperty('days');
    expect(data.meta).toHaveProperty('dow');
    expect(data.meta).toHaveProperty('dom');
  });

  it('populates events section with regulation and panic counts', async () => {
    const data = await wr.buildData(dv);
    expect(data.events).toBeDefined();
    expect(data.events).toHaveProperty('regulation');
    expect(data.events).toHaveProperty('panic');
    expect(data.events.regulation).toHaveProperty('countSoFar');
    expect(data.events.panic).toHaveProperty('countSoFar');
  });

  it('populates cadence section', async () => {
    const data = await wr.buildData(dv);
    expect(data.cadence).toBeDefined();
    expect(data.cadence).toHaveProperty('weekEndISO');
    expect(data.cadence).toHaveProperty('isSunday');
    expect(data.cadence).toHaveProperty('daysToClose');
    expect(data.cadence).toHaveProperty('daysElapsed');
    expect(data.cadence).toHaveProperty('daysTotal');
    expect(data.cadence.daysTotal).toBe(7);
  });

  it('handles null/empty datasets gracefully without crashing', async () => {
    // All mocks return empty by default — this should not throw
    const data = await wr.buildData(dv);
    expect(data).toBeDefined();
    expect(data.meta).toBeDefined();
  });

  it('works without correlations when not provided', async () => {
    const wrNoCorr = new WeeklyReview({
      queries: deps.queries,
      dates: deps.dates,
      derive: deps.derive,
    });
    expect(wrNoCorr._correlations).toBeNull();
    const data = await wrNoCorr.buildData(dv);
    expect(data).toBeDefined();
    expect(data.meta).toBeDefined();
  });

  it('works without capacity when not provided', async () => {
    const wrNoCap = new WeeklyReview({
      queries: deps.queries,
      dates: deps.dates,
      derive: deps.derive,
    });
    expect(wrNoCap._capacity).toBeNull();
    const data = await wrNoCap.buildData(dv);
    expect(data).toBeDefined();
    expect(data.capacity).toBeNull();
  });

  it('accepts weekAnchorISO to select a specific week', async () => {
    const data = await wr.buildData(dv, { weekAnchorISO: '2026-05-25' });
    expect(data.meta).toBeDefined();
    // The week start should be derived from the anchor, not today
    expect(data.meta.weekStartISO).toBeDefined();
  });

  it('accepts refISO as legacy alias for weekAnchorISO', async () => {
    const data = await wr.buildData(dv, { refISO: '2026-05-25' });
    expect(data.meta).toBeDefined();
  });

  it('gracefully handles invalid weekAnchorISO by falling back to current week', async () => {
    const data = await wr.buildData(dv, { weekAnchorISO: 'not-a-date' });
    expect(data.meta).toBeDefined();
  });

  it('returns insight as null when no conditions trigger', async () => {
    // Default mocks: no panic, no low capacity, no hard days, no over pace
    const data = await wr.buildData(dv);
    expect(data.insight).toBeNull();
  });

  it('calls derive methods with dv for data maps', async () => {
    await wr.buildData(dv);
    expect(deps.derive.dateMapNumber).toHaveBeenCalledWith(
      dv, 'type/state-check-log', 'energy', 'mean'
    );
    expect(deps.derive.dateMapNumber).toHaveBeenCalledWith(
      dv, 'type/sleep', 'hours_slept', 'min'
    );
  });

  it('returns safe defaults for empty data (no undefined values)', async () => {
    const data = await wr.buildData(dv);
    // All sections should be either an object or null — never undefined
    const sections = ['meta', 'foundations', 'state', 'cannabis', 'audhd',
      'capacity', 'events', 'cadence', 'intake', 'observation',
      'comparison', 'correlations', 'insight'];
    for (const key of sections) {
      const val = data[key];
      // Must be defined (object or null), never undefined
      expect(val).not.toBeUndefined();
    }
  });

  it('populates comparison section with delta descriptors', async () => {
    const data = await wr.buildData(dv);
    expect(data.comparison).toBeDefined();
    expect(data.comparison).toHaveProperty('priorWeekStartISO');
    expect(data.comparison).toHaveProperty('priorWeekEndISO');
    expect(data.comparison).toHaveProperty('energyRow');
    expect(data.comparison).toHaveProperty('sleepRow');
    expect(data.comparison).toHaveProperty('deltas');
  });

  it('comparison deltas report "not comparable" when no data exists', async () => {
    const data = await wr.buildData(dv);
    const deltas = data.comparison.deltas;
    expect(deltas.energy.comparable).toBe(false);
    expect(deltas.sleep.comparable).toBe(false);
  });

  it('delegates prior-week flower comparison to the pure helper', async () => {
    const helperSpy = vi.spyOn(CannabisReview, 'cannabisFlowerTotalInRange').mockReturnValue(0);

    const data = await wr.buildData(dv);

    expect(helperSpy).toHaveBeenCalledTimes(1);
    expect(helperSpy.mock.calls[0][0]).toMatchObject({
      dates: deps.dates,
      derive: deps.derive,
      startISO: '2026-06-01',
      endISO: '2026-06-07',
    });
    expect(Array.isArray(helperSpy.mock.calls[0][0].dosePages)).toBe(true);
    expect(data.comparison.priorAgg.flowerG).toBe(0);
    helperSpy.mockRestore();
  });
});

// ============================================================================
// Private helpers (tested indirectly via public methods)
// ============================================================================

describe('WeeklyReview private helpers (via public API)', () => {
  /** @type {ReturnType<typeof createMockDeps>} */
  let deps;
  /** @type {WeeklyReview} */
  let wr;
  /** @type {Object} */
  let dv;

  beforeEach(() => {
    deps = createMockDeps();
    wr = new WeeklyReview({
      queries: deps.queries,
      dates: deps.dates,
      derive: deps.derive,
      correlations: deps.correlations,
      capacity: deps.capacity,
      flowerCapG: 60,
    });
    dv = {};
  });

  it('meta.dow returns day-of-week labels for each day in the week', async () => {
    const data = await wr.buildData(dv);
    expect(data.meta.dow).toHaveLength(7);
    const validDows = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (const d of data.meta.dow) {
      expect(validDows).toContain(d);
    }
  });

  it('meta.dom returns day-of-month numbers', async () => {
    const data = await wr.buildData(dv);
    expect(data.meta.dom).toHaveLength(7);
    for (const d of data.meta.dom) {
      expect(typeof d).toBe('number');
      expect(d).toBeGreaterThanOrEqual(1);
      expect(d).toBeLessThanOrEqual(31);
    }
  });

  it('weekLabel in meta follows expected format', async () => {
    const data = await wr.buildData(dv);
    expect(data.meta.weekLabel).toBeDefined();
    expect(typeof data.meta.weekLabel).toBe('string');
    expect(data.meta.weekLabel.length).toBeGreaterThan(0);
  });

  it('events.regulation counts pages within the week', async () => {
    const monday = deps.dates.weekStartISO('2026-06-09');
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/quick-log') {
        return [mockPage(monday), mockPage(monday)];
      }
      return [];
    });
    const data = await wr.buildData(dv);
    expect(data.events.regulation.countSoFar).toBe(2);
  });

  it('events.panic counts pages within the week', async () => {
    const monday = deps.dates.weekStartISO('2026-06-09');
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#self-care/panic') {
        return [mockPage(monday), mockPage(monday), mockPage(monday)];
      }
      return [];
    });
    const data = await wr.buildData(dv);
    expect(data.events.panic.countSoFar).toBe(3);
  });

  it('panic events produce a non-null insight', async () => {
    const monday = deps.dates.weekStartISO('2026-06-09');
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#self-care/panic') {
        return [mockPage(monday)];
      }
      return [];
    });
    const data = await wr.buildData(dv);
    expect(data.insight).not.toBeNull();
    expect(data.insight).toContain('panic');
  });
});
