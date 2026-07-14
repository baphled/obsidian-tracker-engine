// @ts-check
/**
 * RecentEntriesQuery — generic recent-entries query for smart defaults.
 *
 * Queries Dataview for recent entries of a given tag and returns the most
 * recent entry's frontmatter as a plain object. Used by NoteTemplate
 * smartDefaults functions to pre-fill fields from the last entry.
 *
 * @module plugin/capture/RecentEntriesQuery
 */

/**
 * @typedef {Object} RecentEntry
 * @property {string} dayISO - ISO date "YYYY-MM-DD"
 * @property {Object<string, *>} fields - frontmatter fields as key-value pairs
 */

export class RecentEntriesQuery {
  /**
   * @param {Object} opts
   * @param {Object} [opts.dataviewApi] - Dataview API
   * @param {Object} [opts.vault] - Obsidian vault for fallback
   */
  constructor({ dataviewApi, vault } = {}) {
    this._dv = dataviewApi || null;
    this._vault = vault || null;
  }

  /**
   * Fetch the most recent entry for a tag.
   *
   * @param {string} tag - Dataview tag query (e.g., '#type/supplement-log')
   * @returns {RecentEntry|null} the most recent entry, or null if none/Dataview unavailable
   */
  mostRecent(tag) {
    const entries = this.recent(tag, 1);
    return entries.length > 0 ? entries[0] : null;
  }

  /**
   * Fetch recent entries for a tag, sorted newest first.
   *
   * @param {string} tag - Dataview tag query (e.g., '#type/supplement-log')
   * @param {number} [limit=5] - max entries to return
   * @returns {RecentEntry[]} array of entries, newest first
   */
  recent(tag, limit = 5) {
    if (!this._dv) return [];
    try {
      const dvTag = tag.startsWith('#') ? tag : `#${tag}`;
      const pages = Array.from(this._dv.pages(dvTag));

      const entries = pages.map((p) => {
        const iso = (p.file && p.file.day && p.file.day.toISODate)
          ? p.file.day.toISODate()
          : '';
        return { dayISO: iso || '', page: p };
      });

      entries.sort((a, b) => {
        if (a.dayISO !== b.dayISO) return a.dayISO < b.dayISO ? 1 : -1;
        return 0;
      });

      return entries.slice(0, limit).map(({ dayISO, page }) => {
        /** @type {Object<string, *>} */
        const fields = {};
        // Extract all frontmatter fields from the page
        if (page) {
          for (const key of Object.keys(page)) {
            // Skip Dataview-internal fields
            if (key === 'file' || key.startsWith('__')) continue;
            const val = page[key];
            if (val !== undefined && val !== null) {
              fields[key] = val;
            }
          }
        }
        return { dayISO, fields };
      });
    } catch (_err) {
      return [];
    }
  }
}
