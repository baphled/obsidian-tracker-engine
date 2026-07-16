// @ts-check
/**
 * Time utility functions for deriving duration-in-hours from two time fields.
 *
 * Provides a pure function to calculate the difference (in hours) between
 * two "HH:mm" time values. Handles overnight duration correctly (when end
 * time is earlier on the clock than start time).
 *
 * This is a generic utility — it is not specific to any tracker or field.
 * Trackers declare which fields to use via FileClass `tracker.derivedFields`
 * metadata; the engine merely executes that configuration.
 *
 * British English throughout.
 *
 * @module plugin/capture/timeUtils
 */

/**
 * Calculate duration in hours between a start time and an end time.
 *
 * Accepts "HH:mm" (24-hour) format. Either value may use single-digit hours
 * (e.g. "6:30" or "06:30"). When end time is earlier on the clock than
 * start time, the function assumes the duration crosses midnight (overnight).
 *
 * Returns a number rounded to 2 decimal places, or `null` when either input
 * is missing, empty, or unparseable.
 *
 * @param {string|null|undefined} startTime — "HH:mm" or "H:mm" format
 * @param {string|null|undefined} endTime — "HH:mm" or "H:mm" format
 * @returns {number|null}
 */
export function calculateDurationHours(startTime, endTime) {
  if (!startTime || !endTime) return null;

  const startParts = String(startTime).split(':').map(Number);
  const endParts = String(endTime).split(':').map(Number);

  if (startParts.length !== 2 || endParts.length !== 2) return null;
  const [startH, startM] = startParts;
  const [endH, endM] = endParts;

  if (!Number.isFinite(startH) || !Number.isFinite(startM) ||
      !Number.isFinite(endH) || !Number.isFinite(endM) ||
      startH < 0 || startH > 23 || endH < 0 || endH > 23 ||
      startM < 0 || startM > 59 || endM < 0 || endM > 59) {
    return null;
  }

  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  let diffMinutes;
  if (endMinutes >= startMinutes) {
    // Same day: end occurs after start on the clock
    diffMinutes = endMinutes - startMinutes;
  } else {
    // Crosses midnight: end is on the next calendar day
    diffMinutes = (24 * 60 - startMinutes) + endMinutes;
  }

  return Math.round((diffMinutes / 60) * 100) / 100;
}

/**
 * Apply configured derived-field rules onto a values object.
 * Invalid or incomplete source values leave the target unchanged.
 *
 * @param {Object<string, any>} values
 * @param {Array<{target: string, sources: string[], method: string}>|null|undefined} derivedFields
 * @returns {Object<string, any>}
 */
export function applyDerivedFields(values, derivedFields) {
  if (!Array.isArray(derivedFields) || derivedFields.length === 0) return values;

  for (const rule of derivedFields) {
    if (rule?.method !== 'timeDifference' || !Array.isArray(rule.sources) || rule.sources.length !== 2) {
      continue;
    }

    const derived = calculateDurationHours(values[rule.sources[0]], values[rule.sources[1]]);
    if (derived !== null) {
      values[rule.target] = derived;
    }
  }

  return values;
}

/**
 * Merge a partial update into a base values object, then apply configured
 * derived-field rules. Returns only the keys that should be written.
 *
 * @param {Object<string, any>} baseValues
 * @param {Object<string, any>} update
 * @param {Array<{target: string, sources: string[], method: string}>|null|undefined} derivedFields
 * @returns {Object<string, any>}
 */
export function buildDerivedFieldUpdate(baseValues, update, derivedFields) {
  const mergedValues = applyDerivedFields({ ...baseValues, ...update }, derivedFields);
  return Object.keys(mergedValues).reduce((acc, key) => {
    if (Object.prototype.hasOwnProperty.call(update, key) || mergedValues[key] !== baseValues[key]) {
      acc[key] = mergedValues[key];
    }
    return acc;
  }, /** @type {Object<string, any>} */ ({}));
}
