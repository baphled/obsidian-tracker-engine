// @ts-check
import { describe, it, expect } from 'vitest';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';

describe('TrackerDates', () => {
  const td = new TrackerDates();

  it('todayISO returns YYYY-MM-DD format', () => {
    const today = td.todayISO();
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('daysAgoISO returns correct format', () => {
    const ago = td.daysAgoISO(7);
    expect(ago).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('pageDateISO handles null page', () => {
    expect(td.pageDateISO(null)).toBeNull();
  });

  it('pageDateISO reads file.day', () => {
    const page = {
      file: { day: { toISODate: () => '2026-06-01' } },
    };
    expect(td.pageDateISO(page)).toBe('2026-06-01');
  });

  it('pageDateISO falls back to filename regex', () => {
    const page = { file: { name: '2026-06-01 My Note' } };
    expect(td.pageDateISO(page)).toBe('2026-06-01');
  });

  it('parseLeadingNum handles labelled scales', () => {
    expect(td.parseLeadingNum('3 — heavy')).toBe(3);
    expect(td.parseLeadingNum('not measured')).toBeNull();
    expect(td.parseLeadingNum(42)).toBe(42);
    expect(td.parseLeadingNum(null)).toBeNull();
  });

  it('timeToMinutes converts HH:mm', () => {
    expect(td.timeToMinutes('14:30')).toBe(870);
    expect(td.timeToMinutes('00:00')).toBe(0);
    expect(td.timeToMinutes(null)).toBe(Number.POSITIVE_INFINITY);
  });

  it('lastNDays returns correct number of days', () => {
    const days = td.lastNDays(7, '2026-06-07');
    expect(days).toHaveLength(7);
    expect(days[0]).toBe('2026-06-01');
    expect(days[6]).toBe('2026-06-07');
  });

  it('allowancePeriod defaults to the 24th→23rd cycle', () => {
    const period = td.allowancePeriod('2026-06-22');
    expect(period).toEqual({
      start: '2026-05-24',
      end: '2026-06-23',
      label: '24 May → 23 Jun',
    });
  });

  it('allowancePeriod honours a custom cycle end day', () => {
    const period = td.allowancePeriod('2026-06-22', 15);
    expect(period).toEqual({
      start: '2026-06-16',
      end: '2026-07-15',
      label: '16 Jun → 15 Jul',
    });
  });

  it('weekStartISO returns Monday', () => {
    const monday = td.weekStartISO('2026-06-04'); // Thursday
    expect(monday).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

// ── fmtSpanMinutes ──────────────────────────────────────────────────────────

it('fmtSpanMinutes formats hours and minutes', () => {
  expect(td.fmtSpanMinutes(130)).toBe('2h 10m');
  expect(td.fmtSpanMinutes(42)).toBe('42m');
  expect(td.fmtSpanMinutes(0)).toBe('0m');
});

it('fmtSpanMinutes returns em-dash for null/negative/non-finite', () => {
  expect(td.fmtSpanMinutes(null)).toBe('—');
  expect(td.fmtSpanMinutes(-5)).toBe('—');
  expect(td.fmtSpanMinutes(Number.NaN)).toBe('—');
  expect(td.fmtSpanMinutes(Number.POSITIVE_INFINITY)).toBe('—');
});

// ── daysUntilSunday ─────────────────────────────────────────────────────────

it('daysUntilSunday returns days until next Sunday', () => {
  expect(td.daysUntilSunday('2026-06-04')).toBe(3);
  expect(td.daysUntilSunday('2026-06-07')).toBe(0);
  expect(td.daysUntilSunday('2026-06-01')).toBe(6);
  expect(td.daysUntilSunday('2026-06-06')).toBe(1);
});

// ── streakEndingToday ───────────────────────────────────────────────────────

it('streakEndingToday counts consecutive days ending at todayISO', () => {
  const set1 = new Set(['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05']);
  expect(td.streakEndingToday(set1, '2026-06-05')).toBe(5);
  const set2 = new Set(['2026-06-04', '2026-06-05']);
  expect(td.streakEndingToday(set2, '2026-06-06')).toBe(2);
  const set3 = new Set(['2026-06-01', '2026-06-03', '2026-06-05']);
  expect(td.streakEndingToday(set3, '2026-06-05')).toBe(1);
});

it('streakEndingToday returns 0 for empty set', () => {
  expect(td.streakEndingToday(new Set(), '2026-06-05')).toBe(0);
});

it('streakEndingToday returns 0 for non-Set input', () => {
  expect(td.streakEndingToday(null, '2026-06-05')).toBe(0);
  expect(td.streakEndingToday([], '2026-06-05')).toBe(0);
});

// ── last7Strip ──────────────────────────────────────────────────────────────

it('last7Strip returns filled/empty markers for trailing week', () => {
  const set = new Set(['2026-06-01', '2026-06-03', '2026-06-05']);
  const strip = td.last7Strip(set, '2026-06-07');
  expect(strip).toBe('●○●○●○○');
});

it('last7Strip returns all empty for empty set', () => {
  expect(td.last7Strip(new Set(), '2026-06-07')).toBe('○○○○○○○');
});

it('last7Strip returns all filled for full set', () => {
  const set = new Set(['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05', '2026-06-06', '2026-06-07']);
  expect(td.last7Strip(set, '2026-06-07')).toBe('●●●●●●●');
});

it('last7Strip handles null daysSet gracefully', () => {
  expect(td.last7Strip(null, '2026-06-07')).toBe('○○○○○○○');
});

// ── pageDateISO extra cases ─────────────────────────────────────────────────

it('pageDateISO reads p.created as string', () => {
  const page = { created: '2026-06-15T10:30:00' };
  expect(td.pageDateISO(page)).toBe('2026-06-15');
});

it('pageDateISO reads p.created as luxon-like object', () => {
  const page = { created: { toISODate: () => '2026-06-20' } };
  expect(td.pageDateISO(page)).toBe('2026-06-20');
});

it('pageDateISO returns null when no date can be derived', () => {
  const page = { file: { name: 'My Note' } };
  expect(td.pageDateISO(page)).toBeNull();
});

// ── timeToMinutes with HH:mm:ss ─────────────────────────────────────────────

it('timeToMinutes handles HH:mm:ss format', () => {
  expect(td.timeToMinutes('14:30:00')).toBe(870);
  expect(td.timeToMinutes('00:15:30')).toBe(15);
});

// ── entryTime (static) ──────────────────────────────────────────────────────

it('entryTime returns formatted dose_time', () => {
  const page = { dose_time: '14:30', consumed_time: null, check_time: null };
  expect(TrackerDates.entryTime(page)).toBe('14:30');
});

it('entryTime returns first 5 chars of dose_time with seconds', () => {
  const page = { dose_time: '09:15:00', consumed_time: null, check_time: null };
  expect(TrackerDates.entryTime(page)).toBe('09:15');
});

it('entryTime falls back to consumed_time when dose_time is null', () => {
  const page = { dose_time: null, consumed_time: '11:45', check_time: null };
  expect(TrackerDates.entryTime(page)).toBe('11:45');
});

it('entryTime falls back to check_time when earlier fields are null', () => {
  const page = { dose_time: null, consumed_time: null, check_time: '08:00' };
  expect(TrackerDates.entryTime(page)).toBe('08:00');
});

it('entryTime extracts HH:mm from filename with HHmm pattern', () => {
  const page = {
    dose_time: null,
    consumed_time: null,
    check_time: null,
    file: { name: '2026-06-01 Cannabis Dose Log *1430' },
  };
  expect(TrackerDates.entryTime(page)).toBe('14:30');
});

it('entryTime returns null for page with no matching fields', () => {
  const page = { dose_time: null, consumed_time: null, check_time: null, file: { name: 'some note' } };
  expect(TrackerDates.entryTime(page)).toBeNull();
});

it('entryTime returns null for page with no file', () => {
  const page = { dose_time: null, consumed_time: null, check_time: null };
  expect(TrackerDates.entryTime(page)).toBeNull();
});

it('entryTime returns null for null page', () => {
  expect(TrackerDates.entryTime(null)).toBeNull();
});

it('entryTime skips invalid time field values', () => {
  const page = { dose_time: 'not a time', consumed_time: '', check_time: 'noon' };
  expect(TrackerDates.entryTime(page)).toBeNull();
});

it('entryTime skips filename digits that are not valid HHmm', () => {
  const page = {
    dose_time: null,
    consumed_time: null,
    check_time: null,
    file: { name: '2026-06-01 Log *2599' },
  };
  expect(TrackerDates.entryTime(page)).toBeNull();
});

// ── Home check-in helpers (hasTag, dayISOSet, streak, loggedToday, isLogged,
//    lastDayInfo, lastLabel, countInRange) — ported from Home.md L46–92 ─────

// ── hasTag (static) ─────────────────────────────────────────────────────────

it('hasTag returns true when the page carries the tag', () => {
  const page = { file: { etags: ['#type/sleep', '#type/night-routine'] } };
  expect(TrackerDates.hasTag(page, '#type/sleep')).toBe(true);
  expect(TrackerDates.hasTag(page, '#type/night-routine')).toBe(true);
});

it('hasTag returns false when the tag is absent', () => {
  const page = { file: { etags: ['#type/sleep'] } };
  expect(TrackerDates.hasTag(page, '#type/food-log')).toBe(false);
});

it('hasTag reads the Luxon-style .values array wrapper', () => {
  const page = { file: { etags: { values: ['#type/sleep', '#type/foo'] } } };
  expect(TrackerDates.hasTag(page, '#type/sleep')).toBe(true);
  expect(TrackerDates.hasTag(page, '#type/missing')).toBe(false);
});

it('hasTag handles nullish / malformed pages', () => {
  expect(TrackerDates.hasTag(null, '#x')).toBe(false);
  expect(TrackerDates.hasTag({}, '#x')).toBe(false);
  expect(TrackerDates.hasTag({ file: {} }, '#x')).toBe(false);
  expect(TrackerDates.hasTag({ file: { etags: null } }, '#x')).toBe(false);
});

// ── dayISOSet ───────────────────────────────────────────────────────────────

it('dayISOSet reduces pages to a Set of ISO date keys', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } } },
    { file: { day: { toISODate: () => '2026-06-03' } } },
    { file: { day: { toISODate: () => '2026-06-01' } } }, // dup date
    { file: { name: 'no date here' } },                   // no date → skipped
  ];
  const set = td.dayISOSet(pages);
  expect(set).toBeInstanceOf(Set);
  expect(set.has('2026-06-01')).toBe(true);
  expect(set.has('2026-06-03')).toBe(true);
  expect(set.size).toBe(2);
});

it('dayISOSet returns an empty set for null / non-iterable input', () => {
  expect(td.dayISOSet(/** @type {any} */ (null)).size).toBe(0);
  expect(td.dayISOSet(/** @type {any} */ (undefined)).size).toBe(0);
});

// ── streak (zero-arg convenience over streakEndingToday) ────────────────────

it('streak counts consecutive days ending today', () => {
  // Build a set relative to today so the test is date-stable.
  const today = td.todayISO();
  const y1 = td.daysAgoISO(1);
  const y2 = td.daysAgoISO(2);
  const set = new Set([y2, y1, today]);
  expect(td.streak(set)).toBe(3);
});

it('streak counts back from yesterday when today is missing', () => {
  const today = td.todayISO();
  const y1 = td.daysAgoISO(1);
  const y2 = td.daysAgoISO(2);
  const set = new Set([y2, y1]); // no today
  expect(td.streak(set)).toBe(2);
});

it('streak returns 0 for an empty set', () => {
  expect(td.streak(new Set())).toBe(0);
});

// ── loggedToday ─────────────────────────────────────────────────────────────

it('loggedToday returns true when today is in the set', () => {
  const today = td.todayISO();
  expect(td.loggedToday(new Set([today]))).toBe(true);
});

it('loggedToday returns false when today is absent', () => {
  expect(td.loggedToday(new Set(['1999-01-01']))).toBe(false);
});

it('loggedToday returns false for null / non-Set input', () => {
  expect(td.loggedToday(/** @type {any} */ (null))).toBe(false);
  expect(td.loggedToday(/** @type {any} */ (undefined))).toBe(false);
});

// ── isLogged (nightBefore handling) ─────────────────────────────────────────

it('isLogged checks today for a normal tracker', () => {
  const today = td.todayISO();
  const tracker = { nightBefore: false };
  expect(td.isLogged(tracker, new Set([today]))).toBe(true);
  expect(td.isLogged(tracker, new Set())).toBe(false);
});

it('isLogged checks YESTERDAY for a nightBefore tracker (sleep)', () => {
  const yesterday = td.daysAgoISO(1);
  const today = td.todayISO();
  const tracker = { nightBefore: true };
  // Sleep logs cover the night before — "done" uses yesterday's date.
  expect(td.isLogged(tracker, new Set([yesterday]))).toBe(true);
  expect(td.isLogged(tracker, new Set([today]))).toBe(false);
});

it('isLogged returns false for null set', () => {
  expect(td.isLogged({ nightBefore: false }, /** @type {any} */ (null))).toBe(false);
});

// ── lastDayInfo ─────────────────────────────────────────────────────────────

it('lastDayInfo returns days-ago for the most recent dated page', () => {
  const y3 = td.daysAgoISO(3);
  const y10 = td.daysAgoISO(10);
  const pages = [
    { file: { day: { toISODate: () => y10 } } },
    { file: { day: { toISODate: () => y3 } } }, // most recent
    { file: { name: 'undated' } },
  ];
  expect(td.lastDayInfo(pages)).toEqual({ days: 3 });
});

it('lastDayInfo returns { days: null } when no pages have a date', () => {
  expect(td.lastDayInfo([{ file: { name: 'undated' } }])).toEqual({ days: null });
  expect(td.lastDayInfo([])).toEqual({ days: null });
  expect(td.lastDayInfo(/** @type {any} */ (null))).toEqual({ days: null });
});

// ── lastLabel ───────────────────────────────────────────────────────────────

it('lastLabel formats info into human text', () => {
  expect(td.lastLabel({ days: null })).toBe('never');
  expect(td.lastLabel({ days: 0 })).toBe('today');
  expect(td.lastLabel({ days: 1 })).toBe('yesterday');
  expect(td.lastLabel({ days: 5 })).toBe('5d ago');
  expect(td.lastLabel({ days: 42 })).toBe('42d ago');
});

it('lastLabel treats undefined info as never', () => {
  expect(td.lastLabel(/** @type {any} */ (null))).toBe('never');
  expect(td.lastLabel(/** @type {any} */ (undefined))).toBe('never');
  expect(td.lastLabel(/** @type {any} */ ({}))).toBe('never');
});

// ── countInRange ────────────────────────────────────────────────────────────

it('countInRange counts pages on or after the start date', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } } },
    { file: { day: { toISODate: () => '2026-06-05' } } },
    { file: { day: { toISODate: () => '2026-06-10' } } },
    { file: { name: 'undated' } },
  ];
  expect(td.countInRange(pages, '2026-06-05')).toBe(2); // 06-05, 06-10
  expect(td.countInRange(pages, '2026-06-01')).toBe(3);
  expect(td.countInRange(pages, '2026-06-11')).toBe(0);
});

it('countInRange returns 0 for null / missing start', () => {
  expect(td.countInRange(/** @type {any} */ (null), '2026-06-01')).toBe(0);
  expect(td.countInRange([], '2026-06-01')).toBe(0);
  expect(td.countInRange([{ file: { day: { toISODate: () => '2026-06-01' } } }], '')).toBe(0);
});

});
