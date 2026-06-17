// @ts-check
/**
 * Templater helper: render arrays as YAML inline lists.
 * British English throughout.
 */

/**
 * Renders an array as a YAML inline list string.
 * Returns "" for null/undefined/empty arrays.
 * @param {*[]} arr
 * @returns {string}
 */
export function yamlList(arr) {
  if (!arr || !arr.length) return "";
  return `[${arr.map((v) => JSON.stringify(v)).join(", ")}]`;
}
