// @ts-check
/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isObject(value) {
  return value !== null && typeof value === 'object';
}

/**
 * Deep-clone plain threshold values so callers cannot mutate the source.
 * @param {unknown} value
 * @returns {unknown}
 */
function cloneValue(value) {
  if (Array.isArray(value)) {
    return value.map((item) => cloneValue(item));
  }

  if (isObject(value)) {
    /** @type {Record<string, unknown>} */
    const clone = {};
    for (const [key, entry] of Object.entries(value)) {
      clone[key] = cloneValue(entry);
    }
    return clone;
  }

  return value;
}

/**
 * Read a nested value using dot-path notation.
 * @param {Record<string, unknown>} source
 * @param {string} path
 * @returns {unknown}
 */
function getPathValue(source, path) {
  if (!path) {
    return undefined;
  }

  if (Object.prototype.hasOwnProperty.call(source, path)) {
    return source[path];
  }

  const segments = path.split('.');
  /** @type {unknown} */
  let current = source;

  for (const segment of segments) {
    if (!isObject(current) || !Object.prototype.hasOwnProperty.call(current, segment)) {
      return undefined;
    }
    current = current[segment];
  }

  return current;
}

/**
 * Set a nested value using dot-path notation.
 * @param {Record<string, unknown>} target
 * @param {string} path
 * @param {unknown} value
 */
function setPathValue(target, path, value) {
  if (!path) {
    return;
  }

  const segments = path.split('.');
  /** @type {Record<string, unknown>} */
  let current = target;

  for (let index = 0; index < segments.length - 1; index += 1) {
    const segment = segments[index];
    const next = current[segment];
    if (!isObject(next)) {
      current[segment] = {};
    }
    current = /** @type {Record<string, unknown>} */ (current[segment]);
  }

  current[segments[segments.length - 1]] = cloneValue(value);
}

/**
 * ThresholdStore — resolves canonical threshold values from layered sources.
 *
 * Priority order:
 *   1. MetaMenu tracker thresholds (per FileClass)
 *   2. Settings note frontmatter (Properties)
 *   3. Plugin settings
 *
 * @module
 */
export class ThresholdStore {
  /**
   * @type {Record<string, string|undefined>}
   */
  static THRESHOLD_SETTINGS_MAP = Object.freeze({
    SLEEP_SHORT_H: 'capacity_shortSleepH',
    SLEEP_VERY_SHORT_H: undefined,
    HEAVY_CANNABIS_THRESHOLD: 'capacity_heavyCannabis',
    HEAVY_CANNABIS_DAY_G: 'capacity_heavyCannabisDayG',
    HEAVY_NICOTINE_THRESHOLD: 'capacity_heavyNicotine',
    STATE_ENERGY_DIP_THRESHOLD: 'capacity_energyDip',
    CAPACITY_HISTORY_DAYS: 'capacity_historyDays',
    CANNABIS_FLOWER_CAP_G: 'cannabis_flower_cap_g',
    CANNABIS_OIL_CAP_ML: 'cannabis_oil_cap_ml',
    CANNABIS_ALLOWANCE_CYCLE_END_DAY: 'cannabis_allowance_cycle_end_day',
    WEEKLY_REVIEW_MAX_LOOKBACK_DAYS: 'weeklyReviewMaxLookbackDays',
    FORECAST_HORIZON_DAYS: 'forecastHorizonDays',
    WEEKLY_REVIEW_SLICE_LIMIT: 'weeklyReviewSliceLimit',
    DEFAULT_TDEE_KCAL: 'snapshot_tdee',
    SLEEP_TARGET_H: 'snapshot_sleepThreshold',
    HYDRATION_TARGET_ML: 'snapshot_hydrationMl',
    CAFFEINE_MG_COFFEE_DEFAULT: 'caffeineMg',
    EXERCISE_MET_LOW: 'exerciseMetLow',
    EXERCISE_MET_MODERATE: 'exerciseMetModerate',
    EXERCISE_MET_HIGH: 'exerciseMetHigh',
    DEFAULT_WEIGHT_KG: 'defaultWeightKg',
    'HYDRATION_VOLUMES.sip': 'hydrationVolumeSip',
    'HYDRATION_VOLUMES.glass': 'hydrationVolumeGlass',
    'HYDRATION_VOLUMES.mug': 'hydrationVolumeMug',
    'HYDRATION_VOLUMES.bottle': 'hydrationVolumeBottle',
    'HYDRATION_VOLUMES.pint': 'hydrationVolumePint',
    'HYDRATION_KCAL_PER_100ML.water': 'hydrationKcalWater',
    'HYDRATION_KCAL_PER_100ML.dilute': 'hydrationKcalDilute',
    'HYDRATION_KCAL_PER_100ML.juice': 'hydrationKcalJuice',
    'HYDRATION_KCAL_PER_100ML.tea': 'hydrationKcalTea',
    'HYDRATION_KCAL_PER_100ML.coffee': 'hydrationKcalCoffee',
    'HYDRATION_KCAL_PER_100ML.milk': 'hydrationKcalMilk',
    'HYDRATION_KCAL_PER_100ML.soft drink': 'hydrationKcalSoftDrink',
  });

  /**
   * @param {{ fileClassReader?: Object, settingsStore?: Object, pluginSettings?: Record<string, unknown>, defaults?: Record<string, unknown> }} [opts]
   */
  constructor(opts = {}) {
    opts = opts || {};

    /** @type {Object|undefined} */
    this._fileClassReader = opts.fileClassReader;
    /** @type {Object|undefined} */
    this._settingsStore = opts.settingsStore;
    /** @type {Record<string, unknown>} */
    this._pluginSettings = opts.pluginSettings || {};
    /** @type {Record<string, unknown>} */
    this._defaults = opts.defaults || {};
  }

  /**
   * Late-bind a source after construction.
   * @param {'fileClassReader'|'settingsStore'|'pluginSettings'|'defaults'} name
   * @param {Object|Record<string, unknown>} instance
   */
  setSource(name, instance) {
    if (name === 'pluginSettings' || name === 'defaults') {
      this[name === 'pluginSettings' ? '_pluginSettings' : '_defaults'] = /** @type {Record<string, unknown>} */ (instance);
      return;
    }

    if (name === 'fileClassReader' || name === 'settingsStore') {
      this[name === 'fileClassReader' ? '_fileClassReader' : '_settingsStore'] = instance;
    }
  }

  /**
   * Resolve a canonical threshold key from the configured sources.
   * @param {string} key
   * @returns {unknown}
   */
  get(key) {
    const mappedKey = ThresholdStore.THRESHOLD_SETTINGS_MAP[key];

    const settingsValue = this._readFromSettingsStore(key, mappedKey);
    if (settingsValue !== undefined) {
      return settingsValue;
    }

    const pluginValue = this._readFromObject(this._pluginSettings, key, mappedKey);
    if (pluginValue !== undefined) {
      return pluginValue;
    }

    return this._readFromObject(this._defaults, key, undefined);
  }

  /**
   * Resolve a threshold for a specific FileClass before falling back to get().
   * @param {string} fileClassName
   * @param {string} key
   * @returns {unknown}
   */
  getForTracker(fileClassName, key) {
    const thresholds = this._getTrackerThresholds(fileClassName);
    if (thresholds) {
      const mappedKey = ThresholdStore.THRESHOLD_SETTINGS_MAP[key];
      const trackerValue = this._readFromObject(thresholds, key, mappedKey);
      if (trackerValue !== undefined) {
        return trackerValue;
      }
    }

    return this.get(key);
  }

  /**
   * Return all known thresholds merged from the configured sources.
   * @returns {Record<string, unknown>}
   */
  all() {
    const merged = /** @type {Record<string, unknown>} */ (cloneValue(this._defaults) || {});

    for (const key of Object.keys(ThresholdStore.THRESHOLD_SETTINGS_MAP)) {
      const value = this.get(key);
      if (value !== undefined) {
        setPathValue(merged, key, value);
      }
    }

    return merged;
  }

  /**
   * @param {string} fileClassName
   * @returns {Record<string, unknown>|undefined}
   */
  _getTrackerThresholds(fileClassName) {
    if (!this._fileClassReader || typeof this._fileClassReader.tracker !== 'function') {
      return undefined;
    }

    const tracker = this._fileClassReader.tracker(fileClassName);
    if (!isObject(tracker) || !isObject(tracker.thresholds)) {
      return undefined;
    }

    return /** @type {Record<string, unknown>} */ (tracker.thresholds);
  }

  /**
   * @param {string} key
   * @param {string|undefined} mappedKey
   * @returns {unknown}
   */
  _readFromSettingsStore(key, mappedKey) {
    if (!this._settingsStore || typeof this._settingsStore.get !== 'function') {
      return undefined;
    }

    const directValue = this._settingsStore.get(key);
    if (directValue !== undefined && directValue !== null) {
      return directValue;
    }

    if (mappedKey) {
      const mappedValue = this._settingsStore.get(mappedKey);
      if (mappedValue !== undefined && mappedValue !== null) {
        return mappedValue;
      }
    }

    return undefined;
  }

  /**
   * @param {Record<string, unknown>} source
   * @param {string} key
   * @param {string|undefined} mappedKey
   * @returns {unknown}
   */
  _readFromObject(source, key, mappedKey) {
    if (!isObject(source)) {
      return undefined;
    }

    const directValue = getPathValue(source, key);
    if (directValue !== undefined) {
      return directValue;
    }

    if (mappedKey) {
      const mappedValue = getPathValue(source, mappedKey);
      if (mappedValue !== undefined) {
        return mappedValue;
      }
    }

    return undefined;
  }
}
