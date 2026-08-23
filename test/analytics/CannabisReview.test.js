import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as CannabisReview from '../../src/analytics/CannabisReview.js';

function mockPage(dateISO, overrides = {}) {
  return {
    file: {
      day: dateISO ? { toISODate: () => dateISO } : null,
    },
    ...overrides,
  };
}

function createDeps() {
  return {
    dates: {
      pageDateISO: vi.fn((page) => page?.file?.day?.toISODate?.() || null),
      allowancePeriod: vi.fn(() => ({ start: '2026-06-01', end: '2026-06-30', label: '1 Jun → 30 Jun' })),
    },
    derive: {
      cannabisCapContribution: vi.fn((page) => page?.amount_g || 0),
    },
  };
}

describe('buildCannabisReview', () => {
  let deps;

  beforeEach(() => {
    deps = createDeps();
  });

  it('returns null when there is nothing to aggregate', () => {
    const result = CannabisReview.buildCannabisReview({
      dosePages: [],
      dates: deps.dates,
      derive: deps.derive,
      refISO: '2026-06-09',
      weekStartISO: '2026-06-08',
      weekEndISO: '2026-06-14',
      allowanceCycleEndDay: 23,
      flowerCapG: 60,
    });

    expect(result).toBeNull();
  });

  it('aggregates weekly cannabis review data from preloaded pages', () => {
    const pages = [
      mockPage('2026-06-08', { amount_g: 0.3 }),
      mockPage('2026-06-09', { amount_g: 0.2 }),
      mockPage('2026-06-12', { amount_g: 0.4 }),
    ];

    const result = CannabisReview.buildCannabisReview({
      dosePages: pages,
      dates: deps.dates,
      derive: deps.derive,
      refISO: '2026-06-09',
      weekStartISO: '2026-06-08',
      weekEndISO: '2026-06-14',
      allowanceCycleEndDay: 23,
      flowerCapG: 60,
    });

    expect(deps.dates.allowancePeriod).toHaveBeenCalledWith('2026-06-09', 23);
    expect(deps.derive.cannabisCapContribution).toHaveBeenCalledTimes(3);
    expect(result).toMatchObject({
      flowerWeekG: 0.9,
      weekSessions: 3,
      flowerMonthG: 0.9,
      flowerCap: 60,
      pace: 'on track',
      dayOfMonth: 9,
      allowancePeriod: { start: '2026-06-01', end: '2026-06-30', label: '1 Jun → 30 Jun' },
    });
    expect(result.monthPct).toBeCloseTo(1.5, 10);
    expect(result.row).toHaveLength(7);
    expect(result.row[0]).toMatchObject({ date: '2026-06-08', kind: 'actual', value: 0.3 });
    expect(result.row[1]).toMatchObject({ date: '2026-06-09', kind: 'actual', value: 0.2 });
    expect(result.row[4]).toMatchObject({ date: '2026-06-12', kind: 'future', value: null });
  });
});


describe('buildMonthlyCannabisReview', () => {
  let deps;

  beforeEach(() => {
    deps = createDeps();
  });

  it('returns null when there is nothing to aggregate', () => {
    const result = CannabisReview.buildMonthlyCannabisReview({
      dosePages: [],
      dates: deps.dates,
      derive: deps.derive,
      refISO: '2026-06-09',
      weeks: [{ start: '2026-06-08', end: '2026-06-14' }],
      allowanceCycleEndDay: 23,
      flowerCapG: 60,
    });

    expect(result).toBeNull();
  });

  it('aggregates monthly cannabis review data from preloaded pages', () => {
    const pages = [
      mockPage('2026-06-02', { amount_g: 0.3 }),
      mockPage('2026-06-09', { amount_g: 0.2 }),
      mockPage('2026-06-18', { amount_g: 0.4 }),
    ];
    const weeks = [
      { start: '2026-06-01', end: '2026-06-07' },
      { start: '2026-06-08', end: '2026-06-14' },
      { start: '2026-06-15', end: '2026-06-21' },
    ];

    const result = CannabisReview.buildMonthlyCannabisReview({
      dosePages: pages,
      dates: deps.dates,
      derive: deps.derive,
      refISO: '2026-06-09',
      weeks,
      allowanceCycleEndDay: 23,
      flowerCapG: 60,
    });

    expect(deps.dates.allowancePeriod).toHaveBeenCalledWith('2026-06-09', 23);
    expect(deps.derive.cannabisCapContribution).toHaveBeenCalledTimes(3);
    expect(result).toMatchObject({
      flowerMonthG: 0.9,
      flowerCap: 60,
      pace: 'on track',
      dayOfMonth: 9,
      allowancePeriod: { start: '2026-06-01', end: '2026-06-30', label: '1 Jun → 30 Jun' },
    });
    expect(result.monthPct).toBeCloseTo(1.5, 10);
    expect(result.projected).toBeCloseTo(3.0, 10);
    expect(result.perWeek).toEqual([
      { start: '2026-06-01', end: '2026-06-07', flowerG: 0.3, sessions: 1 },
      { start: '2026-06-08', end: '2026-06-14', flowerG: 0.2, sessions: 1 },
      { start: '2026-06-15', end: '2026-06-21', flowerG: 0.4, sessions: 1 },
    ]);
  });
});

describe('cannabisFlowerTotalInRange', () => {
  let deps;

  beforeEach(() => {
    deps = createDeps();
  });

  it('returns the inclusive flower total for preloaded pages in range', () => {
    const pages = [
      mockPage('2026-06-01', { amount_g: 0.3 }),
      mockPage('2026-06-15', { amount_g: 0.4 }),
      mockPage('2026-07-01', { amount_g: 0.9 }),
    ];

    const result = CannabisReview.cannabisFlowerTotalInRange({
      dosePages: pages,
      dates: deps.dates,
      derive: deps.derive,
      startISO: '2026-06-01',
      endISO: '2026-06-30',
    });

    expect(result).toBe(0.7);
    expect(deps.dates.pageDateISO).toHaveBeenCalledTimes(3);
    expect(deps.derive.cannabisCapContribution).toHaveBeenCalledTimes(2);
  });
});

describe('cannabisFlowerTotalsByWindow', () => {
  let deps;

  beforeEach(() => {
    deps = createDeps();
  });

  it('aggregates inclusive flower totals for each preloaded window', () => {
    const pages = [
      mockPage('2026-06-02', { amount_g: 0.3 }),
      mockPage('2026-06-09', { amount_g: 0.2 }),
      mockPage('2026-06-18', { amount_g: 0.4 }),
      mockPage('2026-07-01', { amount_g: 0.9 }),
    ];
    const windows = [
      { start: '2026-06-01', end: '2026-06-07' },
      { start: '2026-06-08', end: '2026-06-14' },
      { start: '2026-06-15', end: '2026-06-21' },
    ];

    const result = CannabisReview.cannabisFlowerTotalsByWindow({
      dosePages: pages,
      dates: deps.dates,
      derive: deps.derive,
      windows,
    });

    expect(result).toEqual([0.3, 0.2, 0.4]);
    expect(deps.dates.pageDateISO).toHaveBeenCalledTimes(4);
    expect(deps.derive.cannabisCapContribution).toHaveBeenCalledTimes(3);
  });
});
