// @ts-check
/**
 * DailySnapshot — composite cross-tracker daily data snapshot.
 *
 * Aggregates data from component trackers (food, exercise, sleep, hydration,
 * self-care, morning-routine) into per-date composite rows. Replaces the
 * defunct CalorieTracker.lookup() with a fully derived approach: rather than
 * reading a manual daily-burn entry, every value is computed from its canonical
 * source tracker on-the-fly.
 *
 * Constructor injection: all dependencies are injected, enabling full
 * testability outside Obsidian.
 *
 * British English throughout.
 *
 * @module
 */

import { TrackerDates } from '../atoms/TrackerDates.js';

/** @typedef {{ date: string, caloriesEaten: number | null, exerciseBurn: number | null, deficit: number | null, slept7h: boolean | null, daylightOutside: boolean | null, restorativeMovement: boolean | null, hydration: number | null, mealCount: number }} DailyRow */

export class DailySnapshot {
  /**
   * @param {Object} deps
   * @param {Object} deps.derive - TrackerDerive instance (dateMapSum, dailyBasics)
   * @param {Object} deps.dates  - TrackerDates instance (or TrackerDates-like)
   * @param {Object} [deps.thresholdStore] - ThresholdStore instance for resolving defaults
   */
  constructor(deps) {
    if (!deps || !deps.derive) {
      throw new Error('DailySnapshot requires derive (TrackerDerive)');
    }
    /** @private */
    this._derive = deps.derive;
    /** @private */
    this._dates = deps.dates || new TrackerDates();
    /** @private */
    this._thresholdStore = deps.thresholdStore;
  }

  /**
   * Build a composite daily snapshot across all component trackers.
   *
   * Queries food-log, exercise-log, sleep-log, hydration-log, and optionally
   * self-care/morning-routine for daylight, then merges per date into a single
   * Map. Only dates present in at least one tracker log are included.
   *
    * @param {Object} dv - Dataview API
   * @param {Object} [opts]
    * @param {number} [opts.tdee=2650] - Baseline TDEE for deficit calculation
    * @param {number} [opts.sleepThreshold=7] - Hours threshold for "slept 7h+"
    * @param {number} [opts.hydrationThreshold=2000] - Ml threshold for adequate hydration
    * @returns {Map<string, DailyRow>} - date -> composite row
   */
  lookup(dv, opts = {}) {
    const tdee = opts.tdee ?? this._thresholdStore?.get('DEFAULT_TDEE_KCAL') ?? 2650;
    const sleepThreshold = opts.sleepThreshold ?? this._thresholdStore?.get('SLEEP_TARGET_H') ?? 7;
    const hydrationThreshold = opts.hydrationThreshold ?? this._thresholdStore?.get('HYDRATION_TARGET_ML') ?? 2000;
    void hydrationThreshold;

    // ── Gather date-keyed maps from component trackers ──────────────────
    const foodCals = this._derive.dateMapSum(dv, 'type/food-log', 'calories_estimated');
    const exerciseCals = this._derive.dateMapSum(dv, 'type/exercise-log', 'calories_burned');

    const basics = this._derive.dailyBasics(dv, {
      daylight: true,
      sleepThreshold,
      sleepAgg: 'max',
    });

    // ── Collect the union of all dates ──────────────────────────────────
    const allDates = /** @type {Set<string>} */ (new Set());

    for (const k of foodCals.keys()) allDates.add(k);
    for (const k of exerciseCals.keys()) allDates.add(k);
    for (const k of basics.slept.keys()) allDates.add(k);
    for (const k of basics.hydrated.keys()) allDates.add(k);
    for (const k of basics.moved.keys()) allDates.add(k);
    for (const k of basics.meals.keys()) allDates.add(k);
    if (basics.daylight) {
      for (const k of basics.daylight.keys()) allDates.add(k);
    }

    if (allDates.size === 0) {
      return new Map();
    }

    // ── Build composite rows ────────────────────────────────────────────
    /** @type {Map<string, DailyRow>} */
    const result = new Map();

    for (const date of allDates) {
      const hasFood = foodCals.has(date);
      const hasExercise = exerciseCals.has(date);
      const ce = foodCals.get(date) || 0;
      const eb = exerciseCals.get(date) || 0;

      // deficit: null when neither food nor exercise data exists for this date
      const deficit = (hasFood || hasExercise) ? tdee + eb - ce : null;

      const hydMl = basics.hydrated.get(date) || 0;

      result.set(date, {
        date,
        caloriesEaten: ce > 0 ? ce : null,
        exerciseBurn: eb > 0 ? eb : null,
        deficit,
        slept7h: basics.slept.get(date) ?? null,
        daylightOutside: basics.daylight ? (basics.daylight.get(date) ?? null) : null,
        restorativeMovement: basics.moved.get(date) ?? null,
        hydration: hydMl > 0 ? hydMl : null,
        mealCount: basics.meals.get(date) || 0,
      });
    }

    return result;
  }
}
