// @ts-nocheck
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MonthlyReview } from '../../src/analytics/MonthlyReview.js';
import * as CannabisReview from '../../src/analytics/CannabisReview.js';

function mockPage(dateISO, overrides = {}) {
  return {
    file: {
      day: dateISO ? { toISODate: () => dateISO } : null,
      etags: [],
    },
    ...overrides,
  };
}

function createMockDeps() {
  return {
    queries: {
      safePagesByTag: vi.fn(() => []),
    },
    dates: {
      todayISO: vi.fn(() => '2026-06-09'),
      pageDateISO: vi.fn((p) => p?.file?.day?.toISODate?.() || null),
      allowancePeriod: vi.fn(() => ({ start: '2026-06-01', end: '2026-06-30', label: '1 Jun → 30 Jun' })),
    },
    derive: {
      cannabisCapContribution: vi.fn((page) => page?.amount_g || 0),
      dateMapNumber: vi.fn(() => new Map()),
      windowMeanFromMap: vi.fn(() => ({ avg: null, n: 0 })),
      inferDailyState: vi.fn(() => new Map()),
      countByDate: vi.fn(() => new Map()),
      dateMapSum: vi.fn(() => new Map()),
    },
  };
}

describe('MonthlyReview cannabis seam', () => {
  let deps;
  let review;

  beforeEach(() => {
    deps = createMockDeps();
    review = new MonthlyReview({
      queries: deps.queries,
      dates: deps.dates,
      derive: deps.derive,
      flowerCapG: 60,
    });
  });

  it('delegates monthly cannabis aggregation to the pure helper', async () => {
    const pages = [
      mockPage('2026-06-02', { amount_g: 0.3 }),
      mockPage('2026-06-09', { amount_g: 0.2 }),
    ];
    const sentinel = {
      perWeek: [{ start: '2026-06-01', end: '2026-06-07', flowerG: 0.3, sessions: 1 }],
      flowerMonthG: 0.5,
      flowerCap: 60,
      monthPct: 0.8333333333333334,
      projected: 1.6666666666666667,
      pace: 'on track',
      dayOfMonth: 9,
      allowancePeriod: { start: '2026-06-01', end: '2026-06-30', label: '1 Jun → 30 Jun' },
    };

    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/cannabis-dose-log') return pages;
      return [];
    });

    const spy = vi.spyOn(CannabisReview, 'buildMonthlyCannabisReview').mockReturnValue(sentinel);

    const data = await review.buildData({});

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].dosePages).toEqual(pages);
    expect(spy.mock.calls[0][0].refISO).toBe('2026-06-09');
    expect(spy.mock.calls[0][0].weeks).toHaveLength(5);
    expect(spy.mock.calls[0][0].weeks[0]).toEqual({ start: '2026-06-01', end: '2026-06-07' });
    expect(spy.mock.calls[0][0].allowanceCycleEndDay).toBe(23);
    expect(spy.mock.calls[0][0].flowerCapG).toBe(60);
    expect(data.cannabis).toBe(sentinel);
    spy.mockRestore();
  });

  it('delegates overview cannabis bucketing to the shared helper', async () => {
    const pages = [
      mockPage('2026-05-04', { amount_g: 0.3 }),
      mockPage('2026-06-09', { amount_g: 0.4 }),
    ];
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/cannabis-dose-log') {
        return pages;
      }
      return [];
    });
    const spy = vi.spyOn(CannabisReview, 'cannabisFlowerTotalsByWindow').mockReturnValue([0.3, 0.4]);

    const result = await review.monthsOverview({}, 2);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toMatchObject({
      dosePages: pages,
      dates: deps.dates,
      derive: deps.derive,
    });
    expect(spy.mock.calls[0][0].windows).toEqual([
      { start: '2026-05-01', end: '2026-05-31' },
      { start: '2026-06-01', end: '2026-06-30' },
    ]);
    expect(result[0].flowerG).toBe(0.4);
    expect(result[1].flowerG).toBe(0.3);
    spy.mockRestore();
  });

  it('delegates prior-month flower comparison to the pure helper', async () => {
    const helperSpy = vi.spyOn(CannabisReview, 'cannabisFlowerTotalInRange').mockReturnValue(0);

    const data = await review.buildData({});

    expect(helperSpy).toHaveBeenCalledTimes(1);
    expect(helperSpy.mock.calls[0][0]).toMatchObject({
      dates: deps.dates,
      derive: deps.derive,
      startISO: '2026-05-01',
      endISO: '2026-05-31',
    });
    expect(Array.isArray(helperSpy.mock.calls[0][0].dosePages)).toBe(true);
    expect(data.comparison.priorAgg.flowerG).toBe(0);
    helperSpy.mockRestore();
  });

  it('delegates monthly cannabis trend bucketing to the shared helper', () => {
    const monthlyTotals = [0.1, 0.2, 0.4, 0.6, 0.9, 1.3];
    const helperSpy = vi.spyOn(CannabisReview, 'cannabisFlowerTotalsByWindow').mockReturnValue(monthlyTotals);

    const trends = review._computeTrends({} , '2026-06-01');

    expect(helperSpy).toHaveBeenCalledTimes(1);
    expect(helperSpy.mock.calls[0][0]).toMatchObject({
      dates: deps.dates,
      derive: deps.derive,
    });
    expect(helperSpy.mock.calls[0][0].dosePages).toEqual([]);
    expect(helperSpy.mock.calls[0][0].windows).toEqual([
      { start: '2026-01-01', end: '2026-01-31' },
      { start: '2026-02-01', end: '2026-02-28' },
      { start: '2026-03-01', end: '2026-03-31' },
      { start: '2026-04-01', end: '2026-04-30' },
      { start: '2026-05-01', end: '2026-05-31' },
      { start: '2026-06-01', end: '2026-06-30' },
    ]);
    expect(trends.cannabisFlower).toEqual({
      monthlyTotals,
      slope: 'rising',
    });
    helperSpy.mockRestore();
  });
});

describe('MonthlyReview foundations sleep row', () => {
  let deps;
  let review;

  beforeEach(() => {
    deps = createMockDeps();
    review = new MonthlyReview({
      queries: deps.queries,
      dates: deps.dates,
      derive: deps.derive,
      flowerCapG: 60,
    });
  });

  it('builds a per-day sleep row across the whole month', async () => {
    const sleepMap = new Map([
      ['2026-06-02', 7.5],
      ['2026-06-05', 6.8],
    ]);
    deps.derive.dateMapNumber.mockImplementation((dv, tag) => {
      if (tag === 'type/sleep') return sleepMap;
      return new Map();
    });
    deps.derive.windowMeanFromMap.mockImplementation((map, start, end) => {
      if (start === '2026-06-03' && end === '2026-06-09') return { avg: 7.2, n: 3 };
      return { avg: null, n: 0 };
    });
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/sleep') {
        return [
          mockPage('2026-06-02', { hours_slept: 7.5 }),
          mockPage('2026-06-05', { hours_slept: 6.8 }),
        ];
      }
      return [];
    });

    const data = await review.buildData({});
    const sleep = data.foundations.sleep;

    expect(sleep.row).toHaveLength(30);
    expect(sleep.row[0]).toEqual({ date: '2026-06-01', kind: 'incomplete', value: 7.2, predicted: true });
    expect(sleep.row[1]).toEqual({ date: '2026-06-02', kind: 'actual', value: 7.5 });
    expect(sleep.row[4]).toEqual({ date: '2026-06-05', kind: 'actual', value: 6.8 });
    expect(sleep.row[9]).toEqual({ date: '2026-06-10', kind: 'future', value: null });
    expect(sleep.row[29]).toEqual({ date: '2026-06-30', kind: 'future', value: null });
    expect(sleep.predBasis).toEqual({ avg: 7.2, n: 3 });
    expect(sleep.monthlyAvg).toBeDefined();
    expect(sleep.weeklyAvgs).toHaveLength(5);
    expect(sleep.completionStrip).toHaveLength(30);
    expect(sleep.sleepDays).toBe(2);
  });

  it('leaves non-actual days null when no prediction basis exists', async () => {
    const sleepMap = new Map([['2026-06-02', 7.5]]);
    deps.derive.dateMapNumber.mockImplementation((dv, tag) => {
      if (tag === 'type/sleep') return sleepMap;
      return new Map();
    });
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/sleep') return [mockPage('2026-06-02', { hours_slept: 7.5 })];
      return [];
    });

    const data = await review.buildData({});
    const sleep = data.foundations.sleep;

    expect(sleep.predBasis).toBeNull();
    expect(sleep.row[0]).toEqual({ date: '2026-06-01', kind: 'incomplete', value: null });
    expect(sleep.row[1]).toEqual({ date: '2026-06-02', kind: 'actual', value: 7.5 });
    expect(sleep.row[9]).toEqual({ date: '2026-06-10', kind: 'future', value: null });
  });
});

describe('MonthlyReview foundations energy row', () => {
  let deps;
  let review;

  beforeEach(() => {
    deps = createMockDeps();
    review = new MonthlyReview({
      queries: deps.queries,
      dates: deps.dates,
      derive: deps.derive,
      flowerCapG: 60,
    });
  });

  it('builds a per-day energy row with predictions extending into future days', async () => {
    const energyMap = new Map([
      ['2026-06-02', 6.5],
      ['2026-06-05', 7.0],
    ]);
    deps.derive.dateMapNumber.mockImplementation((dv, tag) => {
      if (tag === 'type/state-check-log') return energyMap;
      return new Map();
    });
    deps.derive.windowMeanFromMap.mockImplementation((map) => {
      if (map === energyMap) return { avg: 6.8, n: 3 };
      return { avg: null, n: 0 };
    });

    const data = await review.buildData({});
    const energy = data.foundations.energy;

    expect(energy).toBeDefined();
    expect(energy.row).toHaveLength(30);
    expect(energy.row[0]).toEqual({ date: '2026-06-01', kind: 'incomplete', value: 6.8, predicted: true });
    expect(energy.row[1]).toEqual({ date: '2026-06-02', kind: 'actual', value: 6.5 });
    expect(energy.row[4]).toEqual({ date: '2026-06-05', kind: 'actual', value: 7.0 });
    expect(energy.row[9]).toEqual({ date: '2026-06-10', kind: 'future', value: 6.8, predicted: true });
    expect(energy.row[29]).toEqual({ date: '2026-06-30', kind: 'future', value: 6.8, predicted: true });
    expect(energy.predBasis).toEqual({ avg: 6.8, n: 3 });
    expect(energy.monthlyAvg).toBeDefined();
    expect(energy.monthlyN).toBeDefined();

    // Regression guard: sleep keeps its future = null asymmetry.
    expect(data.foundations.sleep.row[9]).toEqual({ date: '2026-06-10', kind: 'future', value: null });
  });

  it('leaves energy days null when no prediction basis exists', async () => {
    const energyMap = new Map([['2026-06-02', 6.5]]);
    deps.derive.dateMapNumber.mockImplementation((dv, tag) => {
      if (tag === 'type/state-check-log') return energyMap;
      return new Map();
    });
    deps.derive.windowMeanFromMap.mockImplementation(() => ({ avg: null, n: 0 }));

    const data = await review.buildData({});
    const energy = data.foundations.energy;

    expect(energy.predBasis).toBeNull();
    expect(energy.row[0]).toEqual({ date: '2026-06-01', kind: 'incomplete', value: null });
    expect(energy.row[1]).toEqual({ date: '2026-06-02', kind: 'actual', value: 6.5 });
    expect(energy.row[9]).toEqual({ date: '2026-06-10', kind: 'future', value: null });
  });
});
