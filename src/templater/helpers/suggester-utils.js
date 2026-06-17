// @ts-check
/**
 * Templater helper: suggester utilities.
 * British English throughout.
 */

/**
 * Moves a default value to the front of a list for tp.system.suggester pre-selection.
 * @template T
 * @param {T[]} list
 * @param {T} [def]
 * @returns {T[]}
 */
export function withDefaultFirst(list, def) {
  if (!def || !list.includes(def)) return list;
  return [def, ...list.filter((x) => x !== def)];
}
