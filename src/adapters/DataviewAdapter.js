// @ts-check

import { ADAPTER_PREFIXES } from "../constants/messages.js";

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
    * @param {Object} [dv] - The Dataview API object (from dataviewjs context).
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
      // Coerce to string — Dataview's pagePaths() calls query.trim() internally
      // and throws "query.trim is not a function" on non-string input.
      const q = String(query);
      const r = this._dv.pages(q);
      return r ? Array.from(r) : [];
    } catch (e) {
      console.warn(`${ADAPTER_PREFIXES.DATAVIEW} pages failed:`, query, e);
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
    * @param {boolean} [embed] - whether to embed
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
      console.warn(`${ADAPTER_PREFIXES.DATAVIEW} paragraph failed:`, e);
    }
  }

  /**
   * Render a markdown heading. Wraps `dv.header(level, text)`.
   * @param {number} level — heading level (1-6)
   * @param {string} text
   */
  header(level, text) {
    try {
      if (this._dv && typeof this._dv.header === "function") {
        this._dv.header(level, text);
      }
    } catch (e) {
      console.warn(`${ADAPTER_PREFIXES.DATAVIEW} header failed:`, e);
    }
  }

  /**
   * Render a markdown table. Wraps `dv.table(headers, rows)`.
   * @param {string[]} headers — column headers
   * @param {Array<Array<string|number>>} rows — table rows
   */
  table(headers, rows) {
    try {
      if (this._dv && typeof this._dv.table === "function") {
        this._dv.table(headers, rows);
      }
    } catch (e) {
      console.warn(`${ADAPTER_PREFIXES.DATAVIEW} table failed:`, e);
    }
  }

  /**
   * Render a markdown list. Wraps `dv.list(values)`.
   * @param {Array<string>} values — list items
   */
  list(values) {
    try {
      if (this._dv && typeof this._dv.list === "function") {
        this._dv.list(values);
      }
    } catch (e) {
      console.warn(`${ADAPTER_PREFIXES.DATAVIEW} list failed:`, e);
    }
  }
}
