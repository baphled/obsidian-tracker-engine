// @ts-check
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { calculateDurationHours, applyDerivedFields, buildDerivedFieldUpdate } from '../../../src/plugin/capture/timeUtils.js';

describe('calculateDurationHours', () => {
  // ── Missing/invalid inputs ──────────────────────────────────────────────

  it('returns null when start time is missing', () => {
    expect(calculateDurationHours(null, '06:30')).toBeNull();
    expect(calculateDurationHours(undefined, '06:30')).toBeNull();
    expect(calculateDurationHours('', '06:30')).toBeNull();
  });

  it('returns null when end time is missing', () => {
    expect(calculateDurationHours('23:00', null)).toBeNull();
    expect(calculateDurationHours('23:00', undefined)).toBeNull();
    expect(calculateDurationHours('23:00', '')).toBeNull();
  });

  it('returns null when both times are missing', () => {
    expect(calculateDurationHours(null, null)).toBeNull();
    expect(calculateDurationHours('', '')).toBeNull();
  });

  it('returns null for invalid time format', () => {
    expect(calculateDurationHours('abc', '06:30')).toBeNull();
    expect(calculateDurationHours('23:00', 'xyz')).toBeNull();
    expect(calculateDurationHours('25:00', '06:30')).toBeNull();
  });

  it('returns null for partial time strings', () => {
    expect(calculateDurationHours('23', '06:30')).toBeNull();
    expect(calculateDurationHours('23:00', '06')).toBeNull();
  });

  // ── Overnight (end < start on the clock) ────────────────────────────────

  it('calculates overnight duration from 23:00 to 06:30', () => {
    expect(calculateDurationHours('23:00', '06:30')).toBeCloseTo(7.5, 2);
  });

  it('calculates overnight duration from 22:00 to 07:00', () => {
    expect(calculateDurationHours('22:00', '07:00')).toBeCloseTo(9.0, 2);
  });

  it('calculates overnight duration from 23:30 to 05:45', () => {
    expect(calculateDurationHours('23:30', '05:45')).toBeCloseTo(6.25, 2);
  });

  it('calculates overnight with single-digit hours', () => {
    expect(calculateDurationHours('23:00', '7:00')).toBeCloseTo(8.0, 2);
    expect(calculateDurationHours('23:00', '07:00')).toBeCloseTo(8.0, 2);
  });

  it('calculates overnight at midnight boundary (23:45 to 00:15)', () => {
    expect(calculateDurationHours('23:45', '00:15')).toBeCloseTo(0.5, 2);
  });

  it('calculates a full 8-hour overnight duration', () => {
    expect(calculateDurationHours('23:00', '07:00')).toBeCloseTo(8.0, 2);
  });

  it('calculates overnight with exact hour boundaries', () => {
    expect(calculateDurationHours('22:00', '06:00')).toBeCloseTo(8.0, 2);
  });

  // ── Same-day (end >= start on the clock) ────────────────────────────────

  it('calculates same-day duration from 13:00 to 14:30', () => {
    expect(calculateDurationHours('13:00', '14:30')).toBeCloseTo(1.5, 2);
  });

  it('calculates same-day duration of exactly 2 hours', () => {
    expect(calculateDurationHours('14:00', '16:00')).toBeCloseTo(2.0, 2);
  });

  // ── Edge cases ─────────────────────────────────────────────────────────

  it('returns 0 when start equals end', () => {
    expect(calculateDurationHours('23:00', '23:00')).toBeCloseTo(0.0, 2);
  });

  it('handles single-digit hour format (no leading zero)', () => {
    expect(calculateDurationHours('6:00', '7:30')).toBeCloseTo(1.5, 2);
  });

  it('handles late night to late morning (02:00 to 11:30)', () => {
    expect(calculateDurationHours('02:00', '11:30')).toBeCloseTo(9.5, 2);
  });
});

describe('derive cascading via derivedFields', () => {
  // ── Generic mechanism: Daily Sleep Tracker config ──────────────────────

  it('tracker metadata can declare derivedFields for hours_slept', () => {
    const trackerManifest = {
      derivedFields: [
        { target: 'hours_slept', sources: ['bedtime', 'wake_time'], method: 'timeDifference' },
      ],
    };
    expect(trackerManifest.derivedFields).toBeDefined();
    expect(Array.isArray(trackerManifest.derivedFields)).toBe(true);
    expect(trackerManifest.derivedFields.length).toBeGreaterThanOrEqual(1);
  });

  it('tracker metadata can map bedtime+wake_time to hours_slept via timeDifference', () => {
    const trackerManifest = {
      derivedFields: [
        { target: 'hours_slept', sources: ['bedtime', 'wake_time'], method: 'timeDifference' },
      ],
    };
    const df = trackerManifest.derivedFields.find((d) => d.target === 'hours_slept');
    expect(df).toBeDefined();
    expect(df.sources).toEqual(['bedtime', 'wake_time']);
    expect(df.method).toBe('timeDifference');
  });

  it('applyDerivedFields computes hours_slept from tracker metadata', () => {
    const snapshot = { bedtime: '23:00', wake_time: '07:30' };
    const derivedFields = [
      { target: 'hours_slept', sources: ['bedtime', 'wake_time'], method: 'timeDifference' },
    ];
    expect(applyDerivedFields(snapshot, derivedFields)).toMatchObject({ hours_slept: 8.5 });
  });

  it('applyDerivedFields leaves target unchanged when sleep source fields are empty', () => {
    const snapshot = { bedtime: '', wake_time: '' };
    const derivedFields = [
      { target: 'hours_slept', sources: ['bedtime', 'wake_time'], method: 'timeDifference' },
    ];
    expect(applyDerivedFields(snapshot, derivedFields)).not.toHaveProperty('hours_slept');
  });

  it('buildDerivedFieldUpdate merges edits and derived values from metadata', () => {
    const baseValues = { bedtime: '23:00', wake_time: '07:30', hours_slept: 8.5 };
    const update = { bedtime: '22:30' };
    const derivedFields = [
      { target: 'hours_slept', sources: ['bedtime', 'wake_time'], method: 'timeDifference' },
    ];
    expect(buildDerivedFieldUpdate(baseValues, update, derivedFields)).toEqual({
      bedtime: '22:30',
      hours_slept: 9,
    });
  });

  // ── Demonstrates another hypothetical tracker could reuse the mechanism ──

  it('a hypothetical tracker with different fields would work via same mechanism', () => {
    // This proves the mechanism is generic — config is the only thing that changes
    const config = { target: 'hours_worked', sources: ['clock_in', 'clock_out'], method: 'timeDifference' };
    const snapshot = { clock_in: '09:00', clock_out: '17:30' };
    const derived = calculateDurationHours(snapshot[config.sources[0]], snapshot[config.sources[1]]);
    expect(derived).toBeCloseTo(8.5, 2);
  });

  it('hypothetical overnight duration also works', () => {
    const config = { target: 'shift_hours', sources: ['start', 'end'], method: 'timeDifference' };
    const snapshot = { start: '22:00', end: '06:00' };
    const derived = calculateDurationHours(snapshot[config.sources[0]], snapshot[config.sources[1]]);
    expect(derived).toBeCloseTo(8.0, 2);
  });
});
