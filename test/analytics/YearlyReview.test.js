import { describe, it, expect, vi, beforeEach } from 'vitest';
import { YearlyReview } from '../../src/analytics/YearlyReview.js';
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
      safePagesByFolder: vi.fn(() => []),
      pagesInDateRange: vi.fn(() => []),
      groupByDate: vi.fn(() => new Map()),
      avgField: vi.fn(() => null),
      sumField: vi.fn(() => 0),
      dayISOSet: vi.fn(() => new Set()),
    },
    dates: {
      todayISO: vi.fn(() => '2026-06-09'),
      pageDateISO: vi.fn((p) => p?.file?.day?.toISODate?.() || null),
      allowancePeriod: vi.fn(() => ({ start: '2026-01-01', end: '2026-12-31', label: '2026' })),
    },
    derive: {
      dateMapNumber: vi.fn(() => new Map()),
      windowMeanFromMap: vi.fn(() => ({ avg: null, n: 0 })),
      inferDailyState: vi.fn(() => new Map()),
      countByDate: vi.fn(() => new Map()),
      dateMapSum: vi.fn(() => new Map()),
      cannabisCapContribution: vi.fn((page) => page?.amount_g || 0),
    },
  };
}

describe('buildYearlyCannabisReview', () => {
  let deps;

  beforeEach(() => {
    deps = createMockDeps();
  });

  it('aggregates the yearly cannabis block from preloaded pages', () => {
    const pages = [
      mockPage('2026-01-04', { amount_g: 0.4 }),
      mockPage('2026-01-18', { amount_g: 0.6 }),
      mockPage('2026-02-03', { amount_g: 1.1 }),
      mockPage('2025-12-30', { amount_g: 9.9 }),
    ];
    const months = Array.from({ length: 12 }, (_, monthIdx) => ({
      start: `2026-${String(monthIdx + 1).padStart(2, '0')}-01`,
      end: `2026-${String(monthIdx + 1).padStart(2, '0')}-28`,
      label: `Month ${monthIdx + 1}`,
      short: `M${monthIdx + 1}`,
      monthIdx,
    }));

    const result = CannabisReview.buildYearlyCannabisReview({
      dosePages: pages,
      dates: deps.dates,
      derive: deps.derive,
      yearStartISO: '2026-01-01',
      yearEndISO: '2026-12-31',
      months,
      flowerCapG: 60,
    });

    expect(result).toMatchObject({
      flowerYearG: 2.1,
      sessions: 3,
      avgMonthlyG: 1.05,
      capMonths: 0,
      peakMonth: { month: 1, label: 'M2', grams: 1.1 },
      flowerCap: 60,
      monthlyFlower: [1, 1.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    });
    expect(deps.derive.cannabisCapContribution).toHaveBeenCalledTimes(3);
  });
});

describe('YearlyReview cannabis seam', () => {
  let deps;
  let review;

  beforeEach(() => {
    deps = createMockDeps();
    review = new YearlyReview({
      queries: deps.queries,
      dates: deps.dates,
      derive: deps.derive,
      flowerCapG: 60,
    });
  });

  it('delegates the yearly cannabis slice to the pure helper', async () => {
    const pages = [
      mockPage('2026-01-04', { amount_g: 0.4 }),
      mockPage('2026-02-03', { amount_g: 1.1 }),
    ];
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/cannabis-dose-log') return pages;
      return [];
    });

    const sentinel = {
      flowerYearG: 1.5,
      sessions: 2,
      avgMonthlyG: 0.75,
      capMonths: 0,
      peakMonth: { month: 1, label: 'M2', grams: 1.1 },
      monthlyFlower: [0.4, 1.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      flowerCap: 60,
    };
    const spy = vi.spyOn(CannabisReview, 'buildYearlyCannabisReview').mockReturnValue(sentinel);

    const data = await review.buildData({}, { yearStartISO: '2026-01-01' });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].dosePages).toEqual(pages);
    expect(spy.mock.calls[0][0].yearStartISO).toBe('2026-01-01');
    expect(spy.mock.calls[0][0].yearEndISO).toBe('2026-12-31');
    expect(spy.mock.calls[0][0].months).toHaveLength(12);
    expect(data.cannabis).toBe(sentinel);
    spy.mockRestore();
  });

  it('delegates overview cannabis bucketing to the shared helper', async () => {
    const pages = [
      mockPage('2025-12-30', { amount_g: 0.3 }),
      mockPage('2026-06-09', { amount_g: 0.4 }),
    ];
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/cannabis-dose-log') {
        return pages;
      }
      return [];
    });
    const spy = vi.spyOn(CannabisReview, 'cannabisFlowerTotalsByWindow').mockReturnValue([0.3, 0.4]);

    const result = await review.yearsOverview({}, 2);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toMatchObject({
      dosePages: pages,
      dates: deps.dates,
      derive: deps.derive,
    });
    expect(spy.mock.calls[0][0].windows).toEqual([
      { start: '2025-01-01', end: '2025-12-31', year: 2025 },
      { start: '2026-01-01', end: '2026-12-31', year: 2026 },
    ]);
    expect(result[0].flowerG).toBe(0.4);
    expect(result[1].flowerG).toBe(0.3);
    spy.mockRestore();
  });

  it('reports cannabis overlay in flower GRAMS consumed (not session counts)', async () => {
    const pages = [
      mockPage('2026-01-04', { amount_g: 0.4 }),
      mockPage('2026-02-03', { amount_g: 1.1 }),
    ];
    deps.queries.safePagesByTag.mockImplementation((tag) => {
      if (tag === '#type/cannabis-dose-log') return pages;
      return [];
    });

    const data = await review.buildData({}, { yearStartISO: '2026-01-01' });

    expect(data.intake).toBeTruthy();
    expect(data.intake.daily).toBeTruthy();
    const cannabis = data.intake.daily.cannabis;
    expect(cannabis).toBeTruthy();
    // Semantics lock: grams, not sessions.
    expect(cannabis.unit).toBe('g');
    expect(cannabis.label).toBe('Cannabis');
    // The per-day values are the actual flower grams summed via the shared
    // cannabisCapContribution helper (amount_g), so fractional grams survive.
    expect(cannabis.row.includes(0.4)).toBe(true);
    expect(cannabis.row.includes(1.1)).toBe(true);
    expect(cannabis.max).toBe(1.1);
  });

  it('delegates prior-year flower comparison to the pure helper', async () => {
    const helperSpy = vi.spyOn(CannabisReview, 'cannabisFlowerTotalInRange').mockReturnValue(0);

    const data = await review.buildData({}, { yearStartISO: '2026-01-01' });

    expect(helperSpy).toHaveBeenCalledTimes(1);
    expect(helperSpy.mock.calls[0][0]).toMatchObject({
      dates: deps.dates,
      derive: deps.derive,
      startISO: '2025-01-01',
      endISO: '2025-12-31',
    });
    expect(Array.isArray(helperSpy.mock.calls[0][0].dosePages)).toBe(true);
    expect(data.comparison.priorAgg.flowerG).toBe(0);
    helperSpy.mockRestore();
  });
});
