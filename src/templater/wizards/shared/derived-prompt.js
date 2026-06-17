// @ts-check

/**
 * Shared derived-value prompt helpers for Caffeine Log, Exercise Log,
 * and Alcohol Log templates.
 *
 * Wraps TrackerDerive integration so each method can delegate when the
 * dependency is available or fall back to an inline implementation
 * when it is not.
 *
 * @module DerivedPrompt
 */

/** Caffeine source to milligram mapping. Byte-identical to TrackerDerive. */
const CAFFEINE_MG_MAP = {
  coffee: 95,
  tea: 47,
  cola: 34,
  'energy drink': 80,
  supplement: 100,
};

/** Base MET values per exercise type. */
const MET_MAP = {
  walk: 3.5,
  run: 9,
  cycle: 7,
  gym: 5,
  swim: 7,
  yoga: 2.8,
  sport: 7,
  other: 4,
};

/** Intensity multiplier applied to the base MET. */
const INTENSITY_SCALE = {
  low: 0.75,
  moderate: 1,
  high: 1.25,
};

/** Default body weight in kilograms when none provided. */
const DEFAULT_WEIGHT_KG = 70;

/** Safe own-property guard. */
const has = (map, key) => Object.prototype.hasOwnProperty.call(map, key);

export class DerivedPrompt {
  /**
   * @param {object} [opts]
   * @param {object} [opts.trackerDerive] - Optional TrackerDerive instance
   */
  constructor({ trackerDerive } = {}) {
    this._trackerDerive = trackerDerive ?? null;
  }

  /**
   * Returns the caffeine milligrams for a named source.
   *
   * @param {string|null} source
   * @returns {number|null}
   */
  caffeineMgForSource(source) {
    if (this._trackerDerive) {
      return this._trackerDerive.caffeineMgForSource(source);
    }

    if (!source) return null;
    if (!has(CAFFEINE_MG_MAP, source)) return null;
    return CAFFEINE_MG_MAP[source];
  }

  /**
   * Returns the estimated calories burned for an exercise session.
   *
   * Formula: MET (from type, scaled by intensity) * weight_kg * (duration_min / 60)
   *
   * @param {object} opts
   * @param {string} [opts.type]
   * @param {number} [opts.duration_min]
   * @param {string} [opts.intensity]
   * @param {number} [opts.weight_kg]
   * @returns {number|null}
   */
  exerciseCaloriesBurned({ type, duration_min, intensity, weight_kg } = {}) {
    if (this._trackerDerive) {
      return this._trackerDerive.exerciseCaloriesBurned({
        type, duration_min, intensity, weight_kg,
      });
    }

    if (!type || !has(MET_MAP, type)) return null;
    if (typeof duration_min !== 'number' || !Number.isFinite(duration_min)) return null;

    const baseMet = MET_MAP[type];
    const intensityMultiplier = has(INTENSITY_SCALE, intensity)
      ? INTENSITY_SCALE[intensity]
      : 1;
    const weight = (typeof weight_kg === 'number' && Number.isFinite(weight_kg))
      ? weight_kg
      : DEFAULT_WEIGHT_KG;

    const calories = baseMet * intensityMultiplier * weight * (duration_min / 60);
    return Math.round(calories);
  }

  /**
   * Returns the number of UK alcohol units for a given volume and ABV.
   *
   * Formula: (volumeMl * abvPct) / 1000, rounded to 1 decimal place.
   *
   * @param {number|null} volumeMl
   * @param {number|null} abvPct
   * @returns {number|null}
   */
  alcoholUnits(volumeMl, abvPct) {
    if (this._trackerDerive) {
      return this._trackerDerive.alcoholUnits(volumeMl, abvPct);
    }

    if (typeof volumeMl !== 'number' || !Number.isFinite(volumeMl)) return null;
    if (typeof abvPct !== 'number' || !Number.isFinite(abvPct)) return null;

    return Math.round(((volumeMl * abvPct) / 1000) * 10) / 10;
  }
}
