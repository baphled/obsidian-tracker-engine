// @ts-check

/**
 * DataviewAdapter — wraps the Dataview plugin API behind an injectable interface.
 *
 * Real implementation delegates to the `dv` object passed to dataviewjs blocks.
 * Mock implementations can return predetermined page arrays for testing.
 *
 * Usage (real):
 *   const dvAdapter = new DataviewAdapter(dv);
 *   const pages = dvAdapter.pages("#type/caffeine-log");
 *
 * Usage (mock):
 *   const dvAdapter = new MockDataviewAdapter({ pages: [mockPage1] });
 *   const result = dvAdapter.pages("#type/caffeine-log");
 */
export class DataviewAdapter {
  /**
   * @param {Object} [dv] — The Dataview API object (from dataviewjs context).
   */
  constructor(dv) {
    /** @type {Object|null} */
    this._dv = dv || null;
  }

  /**
   * Query Dataview pages. Wraps `dv.pages(query)`.
   * @param {string} query — e.g. "#type/caffeine-log" or '"folder/path"'
   * @returns {Array<Object>} — materialised array of page objects
   */
  pages(query) {
    try {
      if (!this._dv || typeof this._dv.pages !== "function") return [];
      const r = this._dv.pages(query);
      return r ? Array.from(r) : [];
    } catch (e) {
      console.warn("[DataviewAdapter] pages failed:", query, e);
      return [];
    }
  }

  /**
   * Get the current page (the note the dataviewjs block is on).
   * @returns {Object|null}
   */
  current() {
    try {
      if (!this._dv || typeof this._dv.current !== "function") return null;
      return this._dv.current();
    } catch (e) {
      return null;
    }
  }

  /**
   * Create an Obsidian file link.
   * @param {string} path — file path
   * @param {boolean} [embed] — whether to embed
   * @returns {string}
   */
  fileLink(path, embed) {
    try {
      if (!this._dv || typeof this._dv.fileLink !== "function") return `[[${path}]]`;
      return this._dv.fileLink(path, embed);
    } catch (e) {
      return `[[${path}]]`;
    }
  }

  /**
   * Render a markdown paragraph (used by some widgets for rendering).
   * @param {string} text
   */
  paragraph(text) {
    try {
      if (this._dv && typeof this._dv.paragraph === "function") {
        this._dv.paragraph(text);
      }
    } catch (e) {
      console.warn("[DataviewAdapter] paragraph failed:", e);
    }
  }
}
