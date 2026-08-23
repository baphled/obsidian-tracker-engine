// @ts-check
/**
 * HistoryData component tests — 14-day history window builder.
 *
 * Wraps DailySnapshot.lookup() into a date-windowed, sorted row array with a
 * byDate lookup map and a 7-day slice helper. All dates are LOCAL-frame
 * (via TrackerDates); never toISOString().
 *
 * British English throughout.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { HistoryData } from '../../src/components/HistoryData.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { createTestI18n } from '../helpers/i18n.js';

// ── Fixtures ───────────────────────────────────────────────────────────────

const FIXED_TODAY = '2026-06-18';

/**
 * Stub DailySnapshot whose lookup() returns a pre-seeded date→row map.
 * HistoryData reuses DailySnapshot; the test only stubs its output.
 */
function stubSnapshot(rowsByISO) {
  return {
    lookup() {
      return new Map(Object.entries(rowsByISO));
    },
  };
}

/** Stub TrackerDates with a fixed "today" for deterministic tests. */
function stubDates() {
  const td = new TrackerDates();
  td.todayISO = () => FIXED_TODAY;
  return td;
}

/** Build a DailyRow for a given ISO date. */
function row(date, over = {}) {
  return {
    date,
    caloriesEaten: 2000,
    exerciseBurn: 200,
    deficit: 850,
    slept7h: true,
    daylightOutside: true,
    restorativeMovement: true,
    hydration: 2500,
    mealCount: 3,
    ...over,
  };
}

// ── Constructor ────────────────────────────────────────────────────────────

describe('HistoryData — constructor', () => {
  it('throws when i18n is missing', () => {
    expect(
      () => new HistoryData({ snapshot: stubSnapshot({}), dates: stubDates() }),
    ).toThrow(/i18n/i);
  });

  it('throws when snapshot is missing', () => {
    expect(
      () => new HistoryData({ dates: stubDates(), i18n: createTestI18n() }),
    ).toThrow(/snapshot/i);
  });

  it('throws when dates is missing', () => {
    expect(
      () => new HistoryData({ snapshot: stubSnapshot({}), i18n: createTestI18n() }),
    ).toThrow(/dates/i);
  });
});

// ── build() ────────────────────────────────────────────────────────────────

describe('HistoryData.build', () => {
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;
  /** @type {ReturnType<typeof stubDates>} */
  let dates;

  beforeEach(() => {
    i18n = createTestI18n();
    dates = stubDates();
  });

  it('returns empty rows for an empty snapshot', () => {
    const hd = new HistoryData({ snapshot: stubSnapshot({}), dates, i18n });
    const result = hd.build({});
    expect(result.rows).toEqual([]);
    expect(result.byDate.size).toBe(0);
  });

  it('returns rows sorted oldest to newest', () => {
    const data = {
      '2026-06-17': row('2026-06-17'),
      '2026-06-15': row('2026-06-15'),
      '2026-06-18': row('2026-06-18'),
    };
    const hd = new HistoryData({ snapshot: stubSnapshot(data), dates, i18n });
    const result = hd.build({});
    expect(result.rows.map((r) => r.date)).toEqual([
      '2026-06-15',
      '2026-06-17',
      '2026-06-18',
    ]);
  });

  it('returns a byDate map keyed by ISO date', () => {
    const data = {
      '2026-06-17': row('2026-06-17'),
      '2026-06-18': row('2026-06-18'),
    };
    const hd = new HistoryData({ snapshot: stubSnapshot(data), dates, i18n });
    const result = hd.build({});
    expect(result.byDate.get('2026-06-17')).toBeDefined();
    expect(result.byDate.get('2026-06-18')).toBeDefined();
    expect(result.byDate.get('2026-06-16')).toBeUndefined();
  });

  it('returns startISO and endISO for the window', () => {
    const data = { '2026-06-18': row('2026-06-18') };
    const hd = new HistoryData({ snapshot: stubSnapshot(data), dates, i18n });
    const result = hd.build({});
    expect(result.endISO).toBe(FIXED_TODAY);
    expect(result.startISO).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('defaults to a 14-day window', () => {
    const data = { '2026-06-18': row('2026-06-18') };
    const hd = new HistoryData({ snapshot: stubSnapshot(data), dates, i18n });
    const result = hd.build({});
    expect(result.startISO).toBe('2026-06-05');
  });

  it('respects a custom days option', () => {
    const data = { '2026-06-18': row('2026-06-18') };
    const hd = new HistoryData({ snapshot: stubSnapshot(data), dates, i18n });
    const result = hd.build({}, { days: 7 });
    expect(result.startISO).toBe('2026-06-12');
  });

  it('respects a custom endDate option', () => {
    const data = { '2026-06-10': row('2026-06-10') };
    const hd = new HistoryData({ snapshot: stubSnapshot(data), dates, i18n });
    const result = hd.build({}, { days: 7, endDate: '2026-06-10' });
    expect(result.endISO).toBe('2026-06-10');
    expect(result.startISO).toBe('2026-06-04');
  });

  it('handles a partial window (fewer days than requested)', () => {
    const data = { '2026-06-18': row('2026-06-18') };
    const hd = new HistoryData({ snapshot: stubSnapshot(data), dates, i18n });
    const result = hd.build({});
    expect(result.rows.length).toBe(1);
  });

  it('excludes rows outside the window (future dates)', () => {
    const data = {
      '2026-06-18': row('2026-06-18'),
      '2026-06-20': row('2026-06-20'),
    };
    const hd = new HistoryData({ snapshot: stubSnapshot(data), dates, i18n });
    const result = hd.build({});
    expect(result.rows.map((r) => r.date)).toEqual(['2026-06-18']);
  });
});

// ── sliceSevenDay() ────────────────────────────────────────────────────────

describe('HistoryData.sliceSevenDay', () => {
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;
  /** @type {ReturnType<typeof stubDates>} */
  let dates;

  beforeEach(() => {
    i18n = createTestI18n();
    dates = stubDates();
  });

  it('returns empty array before build is called', () => {
    const hd = new HistoryData({ snapshot: stubSnapshot({}), dates, i18n });
    expect(hd.sliceSevenDay()).toEqual([]);
  });

  it('returns the 7 most recent rows after build', () => {
    const data = {};
    for (let i = 13; i >= 0; i--) {
      const d = `2026-${String(6).padStart(2, '0')}-${String(18 - i).padStart(2, '0')}`;
      data[d] = row(d);
    }
    const hd = new HistoryData({ snapshot: stubSnapshot(data), dates, i18n });
    hd.build({});
    const slice = hd.sliceSevenDay();
    expect(slice.length).toBe(7);
    expect(slice[0].date).toBe('2026-06-12');
    expect(slice[6].date).toBe('2026-06-18');
  });

  it('returns fewer than 7 when less data is available', () => {
    const data = {
      '2026-06-17': row('2026-06-17'),
      '2026-06-18': row('2026-06-18'),
    };
    const hd = new HistoryData({ snapshot: stubSnapshot(data), dates, i18n });
    hd.build({});
    expect(hd.sliceSevenDay().length).toBe(2);
  });
});
