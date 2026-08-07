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
