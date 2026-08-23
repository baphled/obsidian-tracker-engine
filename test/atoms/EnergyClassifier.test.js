// @ts-check
/**
 * EnergyClassifier atom tests — pure-function daily energy classification.
 *
 * Classifies a DailyRow into 'HIGH' | 'MEDIUM' | 'LOW' based on four
 * lifestyle pillars: sleep, movement, daylight, and caloric deficit.
 *
 * British English throughout.
 */
import { describe, it, expect } from 'vitest';
import { classify } from '../../src/atoms/EnergyClassifier.js';

// ── Helpers ────────────────────────────────────────────────────────────────

/** Build a DailyRow where every pillar is satisfied (HIGH baseline). */
function allHigh() {
  return {
    date: '2026-06-18',
    caloriesEaten: 2000,
    exerciseBurn: 300,
    deficit: 950,
    slept7h: true,
    daylightOutside: true,
    restorativeMovement: true,
    hydration: 2500,
    mealCount: 3,
  };
}

// ── Defensive inputs ───────────────────────────────────────────────────────

describe('EnergyClassifier — defensive inputs', () => {
  it('returns LOW for null input', () => {
    expect(classify(null)).toBe('LOW');
  });

  it('returns LOW for undefined input', () => {
    expect(classify(undefined)).toBe('LOW');
  });

  it('returns LOW for an empty object (all fields missing)', () => {
    expect(classify({})).toBe('LOW');
  });

  it('does not throw for unexpected types', () => {
    expect(() => classify(42)).not.toThrow();
    expect(() => classify('string')).not.toThrow();
    expect(() => classify([])).not.toThrow();
  });
});

// ── HIGH classification ────────────────────────────────────────────────────

describe('EnergyClassifier — HIGH', () => {
  it('returns HIGH when all four pillars are met', () => {
    expect(classify(allHigh())).toBe('HIGH');
  });
});

// ── MEDIUM classification ──────────────────────────────────────────────────

describe('EnergyClassifier — MEDIUM (partial)', () => {
  it('returns MEDIUM when only one pillar is met (sleep)', () => {
    const row = { ...allHigh(), restorativeMovement: false, daylightOutside: false, deficit: -100 };
    expect(classify(row)).toBe('MEDIUM');
  });

  it('returns MEDIUM when only one pillar is met (movement)', () => {
    const row = { ...allHigh(), slept7h: false, daylightOutside: false, deficit: -100 };
    expect(classify(row)).toBe('MEDIUM');
  });

  it('returns MEDIUM when only one pillar is met (daylight)', () => {
    const row = { ...allHigh(), slept7h: false, restorativeMovement: false, deficit: -100 };
    expect(classify(row)).toBe('MEDIUM');
  });

  it('returns MEDIUM when three of four pillars are met', () => {
    const row = { ...allHigh(), daylightOutside: false };
    expect(classify(row)).toBe('MEDIUM');
  });
});

// ── LOW classification ─────────────────────────────────────────────────────

describe('EnergyClassifier — LOW (no pillars)', () => {
  it('returns LOW when no pillars are met', () => {
    const row = {
      date: '2026-06-18',
      slept7h: false,
      daylightOutside: false,
      restorativeMovement: false,
      deficit: -500,
    };
    expect(classify(row)).toBe('LOW');
  });

  it('returns LOW when all boolean pillars are null (unmeasured)', () => {
    const row = {
      date: '2026-06-18',
      slept7h: null,
      daylightOutside: null,
      restorativeMovement: null,
      deficit: null,
    };
    expect(classify(row)).toBe('LOW');
  });
});

// ── Healthy deficit logic ──────────────────────────────────────────────────

describe('EnergyClassifier — healthy deficit', () => {
  it('positive deficit counts as a healthy pillar', () => {
    const row = {
      date: '2026-06-18',
      slept7h: true,
      daylightOutside: true,
      restorativeMovement: true,
      deficit: 500,
    };
    expect(classify(row)).toBe('HIGH');
  });

  it('null deficit does not count as healthy (3 pillars → MEDIUM)', () => {
    const row = {
      date: '2026-06-18',
      slept7h: true,
      daylightOutside: true,
      restorativeMovement: true,
      deficit: null,
    };
    expect(classify(row)).toBe('MEDIUM');
  });

  it('negative deficit (surplus) does not count as healthy (3 pillars → MEDIUM)', () => {
    const row = {
      date: '2026-06-18',
      slept7h: true,
      daylightOutside: true,
      restorativeMovement: true,
      deficit: -200,
    };
    expect(classify(row)).toBe('MEDIUM');
  });
});
