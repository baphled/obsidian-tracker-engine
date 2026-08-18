// @ts-check
/**
 * Personal settings seed — single source for personal (cannabis/sleep/AuDHD)
 * scalar settings and thresholds, following the same seed-merge pattern as
 * seedPersonalConfigs (personal-tracker-definitions.js).
 *
 * The engine's DEFAULT_SETTINGS and constants/thresholds.js stay generic /
 * generic-safe.  On load, loadSettings() merges this seed UNDER persisted
 * data.json values — user values always win, the seed only fills gaps.  The
 * seed is never merged over a user-set key, so user edits survive upgrades.
 *
 * Absence of this module degrades gracefully: the engine falls back to
 * generic defaults for every key listed here.
 *
 * @module personal/settings
 */

/**
 * Personal scalar settings + personal threshold overrides.
 *
 * Keys map either to plugin settings keys consumed by SettingsTab.js
 * (cannabisCapGrams, capacity_*, snapshot_*, weeklyReview_*) or to
 * ThresholdStore.THRESHOLD_SETTINGS_MAP keys (cannabis_flower_cap_g,
 * cannabis_oil_cap_ml, capacity_heavyCannabisDayG, defaultWeightKg) so the
 * personal values flow into analytics via plugin settings.
 *
 * @type {Readonly<Object<string, number>>}
 */
export const PERSONAL_SETTINGS_SEED = Object.freeze({
  // ── Personal substance thresholds ────────────────────────────────────
  cannabisCapGrams: 28,
  cannabis_flower_cap_g: 60,
  cannabis_oil_cap_ml: 30,
  capacity_heavyCannabisDayG: 2.0,

  // ── Personal capacity thresholds ─────────────────────────────────────
  capacity_shortSleepH: 6.5,
  capacity_heavyCannabis: 18,
  capacity_heavyNicotine: 12,
  capacity_energyDip: 2,
  capacity_historyDays: 28,

  // ── Personal snapshot thresholds ─────────────────────────────────────
  snapshot_tdee: 2650,
  snapshot_sleepThreshold: 7,
  snapshot_hydrationMl: 2000,
  defaultWeightKg: 70,

  // ── Personal weekly-review thresholds ────────────────────────────────
  weeklyReview_predWindowDays: 7,
  weeklyReview_predMinN: 2,
  weeklyReview_minEnergyDays: 1,
  weeklyReview_minSleepNights: 1,
});

/**
 * Personal THC product names (cannabis flower/oil varieties in the vault).
 * Extracted from THRESHOLDS.CANNABIS_PRODUCTS — product names are personal
 * data, not engine constants.
 *
 * @type {ReadonlyArray<string>}
 */
export const PERSONAL_CANNABIS_PRODUCTS = Object.freeze([
  'SOMAÍ T10:C10',
  'Blackberry CBG',
  'Tangerine Boost',
  'Apple Gelato',
]);

/**
 * Seed personal settings, merging the seed UNDER user/persisted values —
 * every personal key present in `userValues` (i.e. persisted data.json
 * data) wins; the seed only fills gaps.  Keys in `base` that are personal
 * seed keys are used when the user has no value, so the result always
 * carries a personal default.
 *
 * @param {Object<string, any>} [base] — settings blob the seed merges into (e.g. merged DEFAULT_SETTINGS + saved data)
 * @param {Object<string, any>} [userValues] — persisted/user settings whose values always win
 * @returns {Object<string, any>} a new object with personal seeds filling gaps
 */
export function seedPersonalSettings(base, userValues) {
  const result = { ...base };
  for (const key of Object.keys(PERSONAL_SETTINGS_SEED)) {
    const userVal = userValues?.[key];
    if (userVal !== undefined) {
      result[key] = userVal;
    } else {
      result[key] = PERSONAL_SETTINGS_SEED[key];
    }
  }
  return result;
}
