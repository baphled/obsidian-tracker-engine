// @ts-check
/**
 * TrackerSchema — single source of truth for the "unified log UX" completion model.
 *
 * Provides the authoritative tag → tracker config map, plus predicate helpers
 * for the deferred-completion model. Defaults come from ConfigDefaults; can
 * be overridden at construction time.
 *
 * **ConfigStore integration:**
 * Pass a ConfigStore instance to the constructor:
 *   const store = new ConfigStore({ fsAdapter, dvAdapter });
 *   await store.init();
 *   const schema = new TrackerSchema({ configStore: store });
 *   schema.config("type/caffeine-log"); // reads from ConfigStore (with fallback)
 *
 * Without a ConfigStore, TrackerSchema falls back to ConfigDefaults directly
 * (original behavior, preserved for backward compatibility).
 *
 * Invoke via:
 *   import { TrackerSchema } from './TrackerSchema.js';
 *   const schema = new TrackerSchema();
 *   const cfg = schema.config();
 *   const missing = schema.requiredFor("type/cannabis-dose-log");
 *
 * The model (per tracker):
 *   - Essential fields are captured by the creation wizard (Templater preamble).
 *   - Required-for-complete fields are deferred — left blank at creation, then
 *     filled later via the in-entry "Complete this entry" button / Captured table.
 *   - Everything else is optional and never blocks "complete".
 *
 * British English throughout.
 *
 * @module
 */

import { ConfigDefaults } from './ConfigDefaults.js';

class TrackerSchema {
  /**
   * @param {Object} [opts]
   * @param {Object<string, {folder:string, label:string, icon:string, required:string[]}>} [opts.overrides]
   *   Optional config overrides (merged on top of ConfigDefaults).
   * @param {Object} [opts.configStore]
   *   Optional ConfigStore instance. When provided, `config()` and related
   *   methods delegate to the ConfigStore instead of ConfigDefaults.
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object<string, {folder:string, label:string, icon:string, required:string[]}>} */
    this._config = { ...ConfigDefaults };
    this._configStore = opts.configStore || null;

    if (opts.overrides && typeof opts.overrides === "object") {
      for (const [k, v] of Object.entries(opts.overrides)) {
        if (v && typeof v === "object") {
          this._config[k] = { ...(this._config[k] || {}), ...v };
        } else {
          this._config[k] = v;
        }
      }
    }
  }

  /**
   * Authoritative tag -> tracker config map.
   * When a ConfigStore is available, delegates to it (ConfigStore merges
   * config note frontmatter over ConfigDefaults). Otherwise uses the
   * bundled ConfigDefaults directly.
   * @returns {Object<string, {folder:string, label:string, icon:string, required:string[]}>}
   */
  config() {
    if (this._configStore && this._configStore.initialized) {
      const all = this._configStore.allConfigs();
      const out = {};
      for (const [tag, cfg] of all) {
        out[tag] = cfg;
      }
      return out;
    }
    return this._config;
  }

  /**
   * Ordered list of tags (for stable widget iteration).
   * @returns {string[]}
   */
  tags() {
    if (this._configStore && this._configStore.initialized) {
      return this._configStore.tags();
    }
    return Object.keys(this._config);
  }

  /**
   * The required-for-complete field names for a given tag (or [] if unknown).
   * @param {string} tag
   * @returns {string[]}
   */
  requiredFor(tag) {
    if (this._configStore && this._configStore.initialized) {
      return this._configStore.requiredFor(tag);
    }
    const c = this._config[tag];
    return c ? c.required : [];
  }

  /**
   * A field is "answered" when it is not null/undefined and, if a string, not blank.
   * @param {*} v
   * @returns {boolean}
   */
  isAnswered(v) {
    if (v === null || v === undefined) return false;
    if (typeof v === "string" && v.trim() === "") return false;
    return true;
  }

  /**
   * The subset of required fields still unanswered on a given Dataview page.
   * @param {string} tag
   * @param {Object} [page]
   * @returns {string[]}
   */
  missingFor(tag, page) {
    if (!page) return this.requiredFor(tag);
    return this.requiredFor(tag).filter((k) => !this.isAnswered(page[k]));
  }

  /**
   * True when every required field on the page is answered.
   * @param {string} tag
   * @param {Object} [page]
   * @returns {boolean}
   */
  isComplete(tag, page) {
    if (this._configStore && this._configStore.initialized) {
      return this._configStore.isComplete(tag, page);
    }
    return this.missingFor(tag, page).length === 0;
  }
}

export { TrackerSchema };
