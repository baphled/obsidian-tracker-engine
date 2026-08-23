// @ts-check
import { describe, it, expect, vi } from 'vitest';
import { CannabisDoseLogReader } from '../../src/components/CannabisDoseLogReader.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';

function dosePage(overrides = {}) {
  const dates = new TrackerDates();
  const today = dates.todayISO();
  return {
    file: { name: `${today} Dose.md`, day: { toISODate: () => today } },
    route: 'flower',
    amount_g: 1,
    ...overrides,
  };
}

describe('CannabisDoseLogReader', () => {
  it('returns queried pages or an empty array', () => {
    const pages = [dosePage()];
    const queryPages = vi.fn(() => pages);
    const reader = new CannabisDoseLogReader({ dates: new TrackerDates(), queryPages });

    expect(reader.pages()).toBe(pages);
    expect(queryPages).toHaveBeenCalledTimes(1);
    expect(reader.pages(pages)).toBe(pages);
    expect(reader.pages(null)).toEqual([]);
  });

  it('filters recent pages newest-first without owning widget logic', () => {
    const dates = new TrackerDates();
    const reader = new CannabisDoseLogReader({ dates, queryPages: vi.fn() });
    const older = dosePage({ file: { name: `${dates.daysAgoISO(4)} Dose.md`, day: { toISODate: () => dates.daysAgoISO(4) } } });
    const newest = dosePage({ file: { name: `${dates.daysAgoISO(1)} Dose.md`, day: { toISODate: () => dates.daysAgoISO(1) } } });
    const tooOld = dosePage({ file: { name: `${dates.daysAgoISO(10)} Dose.md`, day: { toISODate: () => dates.daysAgoISO(10) } } });

    expect(reader.recentPages([older, newest, tooOld], 7)).toEqual([newest, older]);
  });

  it('filters allowance-period pages using the shared date rules', () => {
    const dates = new TrackerDates();
    const reader = new CannabisDoseLogReader({ dates, queryPages: vi.fn() });
    const inPeriod = dosePage({ file: { name: '2026-06-20 Dose.md', day: { toISODate: () => '2026-06-20' } } });
    const outPeriod = dosePage({ file: { name: '2026-06-14 Dose.md', day: { toISODate: () => '2026-06-14' } } });

    expect(reader.allowancePages([inPeriod, outPeriod], '2026-06-20', 15)).toEqual([inPeriod]);
  });

  it('summarises total oil and flower with derive support', () => {
    const dates = new TrackerDates();
    const reader = new CannabisDoseLogReader({ dates, queryPages: vi.fn() });
    const derive = {
      cannabisCapContribution: vi.fn((page) => (page.route === 'oil' ? 0 : page.amount_g || 0)),
    };
    const pages = [
      dosePage({ route: 'oil', amount_ml: 2 }),
      dosePage({ route: 'flower', amount_g: 3 }),
    ];

    expect(reader.totals(pages, derive)).toEqual({ oilMl: 2, flowerG: 3 });
    expect(derive.cannabisCapContribution).toHaveBeenCalledTimes(2);
  });

  it('formats dose amounts and last-dose labels consistently', () => {
    const dates = new TrackerDates();
    const reader = new CannabisDoseLogReader({ dates, queryPages: vi.fn() });
    const today = dates.todayISO();

    expect(reader.formatDose({ amount_g: 1.25 })).toBe('1.3g');
    expect(reader.formatDose({ amount_ml: 0.5 })).toBe('0.5ml');
    expect(reader.formatDose({})).toBe('—');
    expect(reader.lastDoseLabel([])).toBe('never');
    expect(reader.lastDoseLabel([dosePage({ file: { name: `${today} Dose.md`, day: { toISODate: () => today } } })])).toBe('today');
  });

  it('owns day filtering, labelling, and totals detail for DayOverviewWidget', () => {
    const dates = new TrackerDates();
    const reader = new CannabisDoseLogReader({ dates, queryPages: vi.fn() });
    const dateISO = '2026-06-09';
    const flower = dosePage({
      file: { name: '2026-06-09 0915 Dose.md', day: { toISODate: () => dateISO } },
      product: 'Lemon Haze',
      amount_g: 0.12,
      dose_time: '09:15',
    });
    const oil = dosePage({
      file: { name: '2026-06-09 1430 Dose.md', day: { toISODate: () => dateISO } },
      route: 'oil',
      product: 'Full Spectrum',
      amount_g: null,
      amount_ml: 0.5,
      dose_time: '14:30',
    });
    const otherDay = dosePage({
      file: { name: '2026-06-08 0915 Dose.md', day: { toISODate: () => '2026-06-08' } },
      product: 'Old Dose',
      amount_g: 1,
      dose_time: '09:15',
    });

    const dayPages = reader.pagesForDate([flower, oil, otherDay], dateISO);

    expect(dayPages).toEqual([flower, oil]);
    expect(reader.describeDose(flower)).toBe('Lemon Haze · 0.1g');
    expect(reader.describeDose(oil)).toBe('Full Spectrum · 0.5ml');
    expect(reader.daySummaryDetail(dayPages, { cannabisCapContribution: vi.fn((page) => (page.route === 'oil' ? 0 : page.amount_g || 0)) })).toBe('0.12 g flower · 0.5 ml oil');
    expect(reader.dayTimelineEvents([flower, oil, otherDay], dateISO)).toEqual([
      expect.objectContaining({ icon: '🌿', summary: 'Lemon Haze · 0.1g', time: '09:15' }),
      expect.objectContaining({ icon: '🌿', summary: 'Full Spectrum · 0.5ml', time: '14:30' }),
    ]);
  });
});
