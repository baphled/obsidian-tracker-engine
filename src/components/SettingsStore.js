// @ts-check
/**
 * SettingsStore — reads the #type/tracker-settings note as the global prefs source.
 *
 * The settings note is a markdown note with typed frontmatter, stored at a
 * user-defined vault path (default: "_config/tracker-settings.md"). It contains
 * global preferences shared across all trackers: monthly caps, prices, display
 * defaults, etc.
 *
 * Merge priority (highest to lowest):
 *   1. Settings note frontmatter
 *   2. ConfigDefaults (bundled defaults object's fallback values)
 *
 * Usage:
 *   import { SettingsStore } from './SettingsStore.js';
 *   import { ConfigDefaults } from '../atoms/ConfigDefaults.js';
 *
 *   const store = new SettingsStore({
 *     fsAdapter,           // FileSystemAdapter (injected)
 *     defaults: ConfigDefaults,
 *     settingsPath: "_config/tracker-settings.md",
 *   });
 *   await store.init();
 *   const cap = store.get("cannabis_oil_cap_ml"); // → 30 (from settings note or fallback)
 *
 * @module
 */

/** Default vault path for the tracker settings note. */
const DEFAULT_SETTINGS_PATH = "_config/tracker-settings.md";

/** @type {Object<string, *>} */
const DEFAULT_SETTINGS = {
  cannabis_oil_cap_ml: 30,
  cannabis_flower_cap_g: 60,
  cannabis_oil_price_per_ml: 3.99,
  cannabis_flower_price_per_g: 7.99,
  default_dashboard_window: 7,
  insights_enabled: true,
  tracker_config_path: "_config/trackers/",
};

export class SettingsStore {
  /**
   * @param {Object} opts
   * @param {Object} opts.fsAdapter — FileSystemAdapter instance
   * @param {Object} [opts.defaults] — fallback settings object
   * @param {string} [opts.settingsPath] — vault path to the settings note
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object} */
    this._fs = opts.fsAdapter;
    /** @type {Object<string, *>} */
    this._fallback = opts.defaults ? opts.defaults : DEFAULT_SETTINGS;
    /** @type {string} */
    this._settingsPath = opts.settingsPath || DEFAULT_SETTINGS_PATH;

    /** @type {Object<string, *>} */
    this._settings = {};
    /** @type {boolean} */
    this._initialized = false;
    /** @type {Array<Function>} */
    this._listeners = [];
  }

  /**
   * Initialise: read the settings note and parse its frontmatter.
   * Safe to call multiple times (re-reads from scratch).
   * @returns {Promise<SettingsStore>}
   */
  async init() {
    this._settings = {};

    try {
      const file = this._fs.getAbstractFileByPath(this._settingsPath);
      if (file) {
        const cache = this._fs.getFileCache(file);
        const fm = (cache && cache.frontmatter) || {};

        // Copy all frontmatter values (any type, any key).
        for (const [k, v] of Object.entries(fm)) {
          if (v !== null && v !== undefined) {
            // Coerce numeric strings to numbers (Obsidian frontmatter sometimes
            // stores numbers as strings depending on the editor).
            if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim())) {
              this._settings[k] = Number(v);
            } else {
              this._settings[k] = v;
            }
          }
        }
      }
    } catch (e) {
      console.warn("[SettingsStore] init failed, using defaults:", e);
    }

    this._initialized = true;
    return this;
  }

  // ─── Public API ──────────────────────────────────────────────────────────

  /** Whether init() has completed. */
  get initialized() { return this._initialized; }

  /**
   * Get a setting value by key.
   * Returns the settings note value, then ConfigDefaults fallback, then null.
   * @param {string} key
   * @returns {*}
   */
  get(key) {
    if (this._settings.hasOwnProperty(key)) {
      return this._settings[key];
    }
    // Check the fallback object (ConfigDefaults or built-in defaults).
    if (this._fallback.hasOwnProperty(key)) {
      return this._fallback[key];
    }
    return null;
  }

  /**
   * Get all settings merged with fallback defaults.
   * Settings note values take priority.
   * @returns {Object<string, *>}
   */
  all() {
    // Merged: fallback defaults first, then settings note values override.
    const merged = {};
    for (const [k, v] of Object.entries(this._fallback)) {
      if (this._fallback.hasOwnProperty(k)) merged[k] = v;
    }
    for (const [k, v] of Object.entries(this._settings)) {
      if (this._settings.hasOwnProperty(k)) merged[k] = v;
    }
    return merged;
  }

  /**
   * Subscribe to setting changes.
   * @param {Function} callback — called when settings are refreshed
   * @returns {Function} — unsubscribe function
   */
  onSettingChange(callback) {
    this._listeners.push(callback);
    return () => {
      const idx = this._listeners.indexOf(callback);
      if (idx >= 0) this._listeners.splice(idx, 1);
    };
  }

  /**
   * Re-read settings (e.g. after a file change event).
   * @returns {Promise<SettingsStore>}
   */
  async refresh() {
    await this.init();
    for (const cb of this._listeners) {
      try { cb(this); } catch (e) { console.warn("[SettingsStore] listener error:", e); }
    }
    return this;
  }

  /**
   * Detach all listeners and clear state.
   */
  destroy() {
    this._listeners = [];
    this._settings = {};
    this._initialized = false;
  }
}
