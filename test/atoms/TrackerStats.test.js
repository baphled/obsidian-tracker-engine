// @ts-check
import { describe, it, expect } from 'vitest';
import { TrackerStats } from '../../src/atoms/TrackerStats.js';

// ── avg ──────────────────────────────────────────────────────────────────────

describe('TrackerStats.avg', () => {
  it('returns the mean of normal values', () => {
    expect(TrackerStats.avg([2, 4, 6, 8])).toBe(5);
  });

  it('returns null for an empty array', () => {
    expect(TrackerStats.avg([])).toBeNull();
  });

  it('returns null when all values are non-finite', () => {
    expect(TrackerStats.avg([null, undefined, NaN, Infinity])).toBeNull();
  });

  it('filters to finite numbers and averages them', () => {
    expect(TrackerStats.avg([1, 'hello', null, 3, undefined, 5])).toBe(3);
  });
});

// ── stdDev ────────────────────────────────────────────────────────────────────

describe('TrackerStats.stdDev', () => {
  it('returns sample standard deviation for known values', () => {
    // [2, 4, 4, 4, 5, 5, 7, 9] — known result: 2.138...
    const result = TrackerStats.stdDev([2, 4, 4, 4, 5, 5, 7, 9]);
    expect(result).toBeCloseTo(2.138, 2);
  });

  it('returns null for a single element', () => {
    expect(TrackerStats.stdDev([42])).toBeNull();
  });

  it('returns 0 for two identical elements', () => {
    expect(TrackerStats.stdDev([5, 5])).toBe(0);
  });

  it('returns correct std dev for two different elements', () => {
    // sample std dev of [3, 7] = sqrt(((3-5)^2 + (7-5)^2) / 1) = sqrt(8) ≈ 2.828
    const result = TrackerStats.stdDev([3, 7]);
    expect(result).toBeCloseTo(2.828, 2);
  });

  it('returns null for fewer than 2 finite numbers', () => {
    expect(TrackerStats.stdDev([])).toBeNull();
    expect(TrackerStats.stdDev([NaN, null])).toBeNull();
  });
});

// ── percentile ────────────────────────────────────────────────────────────────

describe('TrackerStats.percentile', () => {
  const data = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  it('returns median (50th percentile)', () => {
    expect(TrackerStats.percentile(data, 50)).toBeCloseTo(5.5, 5);
  });

  it('returns minimum (0th percentile)', () => {
    expect(TrackerStats.percentile(data, 0)).toBe(1);
  });

  it('returns maximum (100th percentile)', () => {
    expect(TrackerStats.percentile(data, 100)).toBe(10);
  });

  it('returns 25th percentile', () => {
    expect(TrackerStats.percentile(data, 25)).toBeCloseTo(3.25, 5);
  });

  it('returns 75th percentile', () => {
    expect(TrackerStats.percentile(data, 75)).toBeCloseTo(7.75, 5);
  });

  it('returns the value for a single element at any percentile', () => {
    expect(TrackerStats.percentile([42], 0)).toBe(42);
    expect(TrackerStats.percentile([42], 50)).toBe(42);
    expect(TrackerStats.percentile([42], 100)).toBe(42);
  });

  it('returns null for empty array', () => {
    expect(TrackerStats.percentile([], 50)).toBeNull();
  });

  it('filters non-finite values', () => {
    expect(TrackerStats.percentile([1, null, 3, undefined, 5], 50)).toBeCloseTo(3, 5);
  });
});

// ── fmtNum ────────────────────────────────────────────────────────────────────

describe('TrackerStats.fmtNum', () => {
  it('formats a number with default 1 decimal place', () => {
    expect(TrackerStats.fmtNum(3.14159)).toBe('3.1');
  });

  it('formats with specified decimal places', () => {
    expect(TrackerStats.fmtNum(3.14159, 3)).toBe('3.142');
  });

  it('returns em dash for null', () => {
    expect(TrackerStats.fmtNum(null)).toBe('—');
  });

  it('returns em dash for undefined', () => {
    expect(TrackerStats.fmtNum(undefined)).toBe('—');
  });

  it('returns em dash for NaN', () => {
    expect(TrackerStats.fmtNum(NaN)).toBe('—');
  });

  it('returns String(n) for non-number input', () => {
    expect(TrackerStats.fmtNum('hello')).toBe('hello');
  });

  it('formats zero correctly', () => {
    expect(TrackerStats.fmtNum(0)).toBe('0.0');
  });

  it('formats negative numbers', () => {
    expect(TrackerStats.fmtNum(-2.5)).toBe('-2.5');
  });
});
