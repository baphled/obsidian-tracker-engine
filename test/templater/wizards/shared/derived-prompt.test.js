// @ts-check

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DerivedPrompt } from '../../../../src/templater/wizards/shared/derived-prompt.js';

/**
 * Creates a mock TrackerDerive with overridable method return values.
 * @param {object} [overrides]
 * @returns {ReturnType<typeof vi.fn>}
 */
function mockTrackerDerive(overrides = {}) {
  return {
    caffeineMgForSource: overrides.caffeineMgForSource ?? vi.fn(),
    exerciseCaloriesBurned: overrides.exerciseCaloriesBurned ?? vi.fn(),
    alcoholUnits: overrides.alcoholUnits ?? vi.fn(),
  };
}

describe('DerivedPrompt', () => {
  describe('with no dependencies (inline fallback)', () => {
    let prompt;

    beforeEach(() => {
      prompt = new DerivedPrompt();
    });

    describe('caffeineMgForSource', () => {
      it('returns 95 for "coffee"', () => {
        expect(prompt.caffeineMgForSource('coffee')).toBe(95);
      });

      it('returns 47 for "tea"', () => {
        expect(prompt.caffeineMgForSource('tea')).toBe(47);
      });

      it('returns null for unknown source', () => {
        expect(prompt.caffeineMgForSource('unknown')).toBeNull();
      });

      it('returns null for null source', () => {
        expect(prompt.caffeineMgForSource(null)).toBeNull();
      });
    });

    describe('exerciseCaloriesBurned', () => {
      it('returns 315 for a moderate 30-minute run at 70 kg', () => {
        const result = prompt.exerciseCaloriesBurned({
          type: 'run',
          duration_min: 30,
          intensity: 'moderate',
          weight_kg: 70,
        });
        expect(result).toBe(315); // MET 9 * 70 * 0.5
      });

      it('returns 184 for a low-intensity 60-minute walk using default weight', () => {
        const result = prompt.exerciseCaloriesBurned({
          type: 'walk',
          duration_min: 60,
          intensity: 'low',
        });
        expect(result).toBe(184); // MET 3.5 * 0.75 = 2.625 * 70 * 1 = 183.75 -> 184
      });

      it('returns null for unknown exercise type', () => {
        const result = prompt.exerciseCaloriesBurned({
          type: 'unknown',
          duration_min: 30,
        });
        expect(result).toBeNull();
      });

      it('returns null when no duration provided', () => {
        const result = prompt.exerciseCaloriesBurned({});
        expect(result).toBeNull();
      });
    });

    describe('alcoholUnits', () => {
      it('returns 2.1 for 175 ml at 12% ABV', () => {
        expect(prompt.alcoholUnits(175, 12)).toBe(2.1);
      });

      it('returns null when volume is null', () => {
        expect(prompt.alcoholUnits(null, 12)).toBeNull();
      });

      it('returns null when ABV is null', () => {
        expect(prompt.alcoholUnits(175, null)).toBeNull();
      });
    });
  });

  describe('with TrackerDerive injection', () => {
    let prompt;
    let trackerDerive;

    beforeEach(() => {
      trackerDerive = mockTrackerDerive({
        caffeineMgForSource: vi.fn().mockReturnValue(200),
        exerciseCaloriesBurned: vi.fn().mockReturnValue(500),
        alcoholUnits: vi.fn().mockReturnValue(3.5),
      });
      prompt = new DerivedPrompt({ trackerDerive });
    });

    it('delegates caffeineMgForSource to injected trackerDerive', () => {
      const result = prompt.caffeineMgForSource('espresso');
      expect(result).toBe(200);
      expect(trackerDerive.caffeineMgForSource).toHaveBeenCalledWith('espresso');
    });

    it('delegates exerciseCaloriesBurned to injected trackerDerive', () => {
      const args = { type: 'swim', duration_min: 45, intensity: 'high', weight_kg: 80 };
      const result = prompt.exerciseCaloriesBurned(args);
      expect(result).toBe(500);
      expect(trackerDerive.exerciseCaloriesBurned).toHaveBeenCalledWith(args);
    });

    it('delegates alcoholUnits to injected trackerDerive', () => {
      const result = prompt.alcoholUnits(250, 5);
      expect(result).toBe(3.5);
      expect(trackerDerive.alcoholUnits).toHaveBeenCalledWith(250, 5);
    });
  });
});
