// @ts-check
/**
 * EnergyClassifier — pure-function daily energy classification.
 *
 * Classifies a DailyRow snapshot into one of three energy bands — 'HIGH',
 * 'MEDIUM', or 'LOW' — based on four lifestyle pillars:
 *   1. Sleep          — `slept7h` is true
 *   2. Movement       — `restorativeMovement` is true
 *   3. Daylight       — `daylightOutside` is true
 *   4. Healthy deficit — `deficit` is a positive finite number
 *
 * Banding:
 *   - HIGH   — all four pillars met
 *   - MEDIUM — one to three pillars met (partial)
 *   - LOW    — no pillars met, or input missing / null / undefined
 *
 * Defensive by design: null, undefined, and objects with missing fields
 * never throw; they collapse to LOW. No constructor state, no dependencies.
 *
 * British English throughout.
 *
 * @module
 */

/**
 * Determine whether a deficit value counts as a healthy pillar.
 * Only positive, finite deficits qualify.
 *
 * @param {number | null | undefined} deficit
 * @returns {boolean}
 */
function isHealthyDeficit(deficit) {
  return typeof deficit === 'number' && Number.isFinite(deficit) && deficit > 0;
}

/**
 * Classify a daily row into an energy band.
 *
 * @param {Record<string, unknown> | null | undefined} dayRow
 * @returns {'HIGH' | 'MEDIUM' | 'LOW'}
 */
export function classify(dayRow) {
  if (!dayRow || typeof dayRow !== 'object') return 'LOW';

  const pillars = [
    dayRow.slept7h === true,
    dayRow.restorativeMovement === true,
    dayRow.daylightOutside === true,
    isHealthyDeficit(/** @type {number | null | undefined} */ (dayRow.deficit)),
  ];

  const count = pillars.filter(Boolean).length;

  if (count === 4) return 'HIGH';
  if (count >= 1) return 'MEDIUM';
  return 'LOW';
}
