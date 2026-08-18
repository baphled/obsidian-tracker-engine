// @ts-check
import { describe, it, expect } from 'vitest';
import {
  PERSONAL_SETTINGS_SEED,
  PERSONAL_CANNABIS_PRODUCTS,
  seedPersonalSettings,
} from '../../src/personal/settings.js';
import { DEFAULT_SETTINGS } from '../../src/plugin/settings.js';
import { THRESHOLDS } from '../../src/constants/thresholds.js';

describe('personal/settings seed', () => {
  it('seed fills all personal keys on a bare base', () => {
    const seeded = seedPersonalSettings({ debugLogging: false });
    for (const [key, value] of Object.entries(PERSONAL_SETTINGS_SEED)) {
      expect(seeded[key]).toBe(value);
    }
    // Non-personal base keys pass through untouched
    expect(seeded.debugLogging).toBe(false);
  });

  it('persisted user values win over the seed', () => {
    const seeded = seedPersonalSettings(
      { debugLogging: true },
      { cannabisCapGrams: 14, snapshot_tdee: 2400, defaultWeightKg: 89 },
    );
    expect(seeded.cannabisCapGrams).toBe(14);
    expect(seeded.snapshot_tdee).toBe(2400);
    expect(seeded.defaultWeightKg).toBe(89);
    // Un-set personal keys still seed
    expect(seeded.capacity_shortSleepH).toBe(PERSONAL_SETTINGS_SEED.capacity_shortSleepH);
    expect(seeded.weeklyReview_predMinN).toBe(PERSONAL_SETTINGS_SEED.weeklyReview_predMinN);
  });

  it('undefined user values do not override the seed', () => {
    const seeded = seedPersonalSettings({}, { cannabisCapGrams: undefined });
    expect(seeded.cannabisCapGrams).toBe(28);
  });

  it('does not mutate base or userValues', () => {
    const base = Object.freeze({ debugLogging: false });
    const user = Object.freeze({ cannabisCapGrams: 7 });
    const seeded = seedPersonalSettings(base, user);
    expect(seeded).not.toBe(base);
    expect(base).not.toHaveProperty('cannabisCapGrams');
    expect(seeded.cannabisCapGrams).toBe(7);
  });

  it('core DEFAULT_SETTINGS contains none of the personal keys', () => {
    for (const key of Object.keys(PERSONAL_SETTINGS_SEED)) {
      expect(DEFAULT_SETTINGS).not.toHaveProperty(key);
    }
  });

  it('core THRESHOLDS contains no personal constants', () => {
    expect(THRESHOLDS).not.toHaveProperty('DEFAULT_TDEE_KCAL');
    expect(THRESHOLDS).not.toHaveProperty('DEFAULT_WEIGHT_KG');
    expect(THRESHOLDS).not.toHaveProperty('CANNABIS_FLOWER_CAP_G');
    expect(THRESHOLDS).not.toHaveProperty('HEAVY_CANNABIS_DAY_G');
    expect(THRESHOLDS).not.toHaveProperty('CANNABIS_PRODUCTS');
  });

  it('PERSONAL_CANNABIS_PRODUCTS holds the extracted product names', () => {
    expect(PERSONAL_CANNABIS_PRODUCTS).toEqual([
      'SOMAÍ T10:C10',
      'Blackberry CBG',
      'Tangerine Boost',
      'Apple Gelato',
    ]);
  });
});
