// @ts-check
/**
 * Templater helper: FileClassReader option sourcing with fallback.
 * British English throughout.
 */

/**
 * Creates an options reader function for use in templates.
 * The returned function reads options from FileClassReader, falling back
 * to the provided default list if unavailable or empty.
 * @param {object} fileClassReader - Injected FileClassReader instance
 * @returns {(fc: string, field: string, fallback: *[]) => *[]}
 */
export function createOptionsReader(fileClassReader) {
  return (fc, field, fallback) => {
    try {
      const opts = fileClassReader.options(fc, field);
      return (opts && opts.length) ? opts : fallback;
    } catch {
      return fallback;
    }
  };
}
