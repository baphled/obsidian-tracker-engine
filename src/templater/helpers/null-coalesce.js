// @ts-check
/**
 * Templater helper: null-coalescing for cancellable prompts.
 * British English throughout.
 */

/**
 * Returns "" for null/undefined, otherwise returns the value as-is.
 * Used in template prompts where user can cancel (returns null).
 * @param {*} v
 * @returns {*}
 */
export function orBlank(v) {
  return (v === null || v === undefined) ? "" : v;
}

/**
 * Like orBlank but also blanks out a skip token.
 * Used when suggester has a "(skip)" option.
 * @param {*} v
 * @param {string} [skipToken="(skip)"]
 * @returns {*}
 */
export function pickOrBlank(v, skipToken = "(skip)") {
  const r = orBlank(v);
  return (skipToken && r === skipToken) ? "" : r;
}
