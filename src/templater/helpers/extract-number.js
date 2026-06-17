// @ts-check
/**
 * Templater helper: extract integer from labelled scale strings like "3 - Moderate".
 * British English throughout.
 */

/**
 * Extracts the leading integer from a labelled scale value.
 * Returns "" if no number found or if value is skip token.
 * @param {string} label
 * @param {string} [skipToken="(skip)"]
 * @returns {string}
 */
function extractValue(label, skipToken = "(skip)") {
  const v = label;
  if (v === "" || v === skipToken) return "";
  const m = String(v).match(/^(\d+)/);
  return m ? m[1] : "";
}

/** Extracts intensity value (AuDHD Log variant — uses "intensity" naming). */
export function intensityValue(label) {
  return extractValue(label);
}

/** Extracts energy value (State Check variant — uses "energy" naming). */
export function energyValue(label) {
  return extractValue(label);
}
