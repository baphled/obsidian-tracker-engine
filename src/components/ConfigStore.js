// @ts-check
/**
 * ConfigStore — reads #type/tracker-config notes as the central point of truth.
 *
 * Config notes are markdown notes in the user's vault, tagged #type/tracker-config,
 * with frontmatter defining per-tracker settings (label, icon, folder, required
 * fields, active flag, etc.). ConfigDefaults provides the fallback when no config
 * note exists for a given tag.
 *
 * Merge priority (highest to lowest):
 *   1. Config note frontmatter (tagged #type/tracker-config)
 *   2. ConfigDefaults atom (bundled fallback)
 *
 * Usage:
 *   import { ConfigStore } from './ConfigStore.js';
 *   import { ConfigDefaults } from '../atoms/ConfigDefaults.js';
 *
 *   const store = new ConfigStore({
 *     fsAdapter,      // FileSystemAdapter (injected)
 *     dvAdapter,      // DataviewAdapter (injected, for tag-based discovery)
 *     defaults: ConfigDefaults,
 *     configPath: "_config/trackers/",
 *   });
 *   await store.init();
 *   const cfg = store.config("type/caffeine-log");
 *   // → { folder, label, icon, required, active, template, ... }
 *
 * @module
 */

import { ConfigDefaults } from '../atoms/ConfigDefaults.js';

/** Default path for config notes directory. */
const DEFAULT_CONFIG_PATH = "_config/trackers/";

/** Dataview tag for tracker config notes. */
const CONFIG_NOTE_TAG = "#type/tracker-config";

export class ConfigStore {
  /**
   * @param {Object} opts
   * @param {Object} opts.fsAdapter — FileSystemAdapter instance
   * @param {Object} opts.dvAdapter — DataviewAdapter instance
   * @param {Object} [opts.defaults] — ConfigDefaults object (defaults to imported)
   * @param {string} [opts.configPath] — vault path for config notes
   * @param {Object} [opts.settingsStore] — optional SettingsStore (for path bootstrap)
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object} */
    this._fs = opts.fsAdapter;
    /** @type {Object} */
    this._dv = opts.dvAdapter;
    /** @type {Object<string, {folder:string, label:string, icon:string, required:string[]}>} */
    this._defaults = opts.defaults || ConfigDefaults;
    /** @type {string} */
    this._configPath = opts.configPath || DEFAULT_CONFIG_PATH;
    /** @type {Object|null} */
    this._settingsStore = opts.settingsStore || null;

    /** @type {Map<string, Object>} — tag → merged config */
    this._configs = new Map();

    /** @type {boolean} */
    this._initialized = false;

    /** @type {Array<Function>} */
    this._listeners = [];
  }

  /**
   * Initialise: resolve config path, discover config notes, merge with defaults.
   * Safe to call multiple times (re-reads from scratch).
   * @returns {Promise<ConfigStore>}
   */
  async init() {
    this._configs.clear();

    // 1. Resolve the config path (settings note > constructor arg > default).
    const configPath = await this._resolveConfigPath();

    // 2. Discover config notes via Dataview tag query.
    //    Each note's frontmatter fields become the per-tracker config.
    let configNotes = this._dv.pages(CONFIG_NOTE_TAG);

    // Scope discovery to the configured config path.
    if (configPath) {
      const normalized = configPath.endsWith('/') ? configPath : configPath + '/';
      configNotes = configNotes.filter(n => n && n.file && n.file.path && n.file.path.startsWith(normalized));
    }

    for (const note of configNotes) {
      const tag = note && note.tracker;
      if (!tag || typeof tag !== "string") continue;

      const defaults = this._defaults[tag] || {};

      /** @type {Object} */
      const merged = {
        tag,
        label: note.label || defaults.label || tag,
        icon: note.icon || defaults.icon || "📋",
        folder: note.folder || defaults.folder || "",
        template: note.template || "",
        required: Array.isArray(note.required)
          ? note.required
          : (Array.isArray(defaults.required) ? defaults.required : []),
        active: note.active !== false, // default to active
        // Capture any additional custom fields from the config note.
        ...this._extras(note),
      };

      this._configs.set(tag, merged);
    }

    // 3. Ensure all ConfigDefaults entries are represented (even without a note).
    for (const [tag, defaults] of Object.entries(this._defaults)) {
      if (!this._configs.has(tag)) {
        this._configs.set(tag, {
          tag,
          label: defaults.label || tag,
          icon: defaults.icon || "📋",
          folder: defaults.folder || "",
          template: "",
          required: Array.isArray(defaults.required) ? defaults.required : [],
          active: true,
        });
      }
    }

    this._initialized = true;
    return this;
  }

  /**
   * Resolve the config notes directory path.
   * Priority: settings note's tracker_config_path > constructor arg > default.
   * @returns {Promise<string>}
   */
  async _resolveConfigPath() {
    // If a SettingsStore is provided, try reading tracker_config_path from it.
    if (this._settingsStore && this._settingsStore._initialized) {
      const path = this._settingsStore.get("tracker_config_path");
      if (path && typeof path === "string") return path;
    }

    // Fall back to constructor arg, then default.
    return this._configPath || DEFAULT_CONFIG_PATH;
  }

  /**
   * Extract extra fields from a config note beyond the standard schema.
   * This allows config notes to carry custom per-tracker fields (e.g. color,
   * default_dashboard, enabled_widgets) that the engine doesn't know about
   * explicitly but passes through for widget-level use.
   * @param {Object} note — Dataview page for the config note
   * @returns {Object}
   */
  _extras(note) {
    const standard = new Set(["tag", "label", "icon", "folder", "template", "required", "active", "type", "file", "tags"]);
    const extras = {};
    if (!note || typeof note !== "object") return extras;
    for (const [k, v] of Object.entries(note)) {
      if (!standard.has(k) && v !== undefined && v !== null) {
        extras[k] = v;
      }
    }
    return extras;
  }

  // ─── Public API ──────────────────────────────────────────────────────────

  /** Whether init() has completed. */
  get initialized() { return this._initialized; }

  /**
   * Get merged configuration for a specific tracker tag.
   * Falls back to ConfigDefaults if no config note was found.
   * @param {string} tag — e.g. "type/caffeine-log"
   * @returns {Object|null} — config object, or null if unknown tag
   */
  config(tag) {
    if (!this._initialized) {
      // Fall back to ConfigDefaults if not yet initialised.
      const c = this._defaults[tag];
      return c ? { tag, ...c, active: true, template: "" } : null;
    }
    return this._configs.get(tag) || null;
  }

  /**
   * All known configs (merged).
   * @returns {Map<string, Object>}
   */
  allConfigs() {
    return new Map(this._configs);
  }

  /**
   * All known tracker tags (active only).
   * @returns {string[]}
   */
  tags() {
    return Array.from(this._configs.keys());
  }

  /**
   * Whether a tracker is active (not disabled by config).
   * @param {string} tag
   * @returns {boolean}
   */
  isActive(tag) {
    const c = this.config(tag);
    return c ? c.active !== false : true;
  }

  /**
   * Required-for-complete field names for a tracker.
   * @param {string} tag
   * @returns {string[]}
   */
  requiredFor(tag) {
    const c = this.config(tag);
    return c && Array.isArray(c.required) ? c.required : [];
  }

  /**
   * Whether a given entry page is "complete" (all required fields answered).
   * A field is answered when it is not null/undefined/blank-string.
   * @param {string} tag
   * @param {Object} page — Dataview page object
   * @returns {boolean}
   */
  isComplete(tag, page) {
    const required = this.requiredFor(tag);
    if (!required.length) return true;
    return required.every((field) => {
      const v = page[field];
      if (v === null || v === undefined) return false;
      if (typeof v === "string" && v.trim() === "") return false;
      return true;
    });
  }

  /**
   * Subscribe to config changes.
   * @param {Function} callback — called when config notes change
   * @returns {Function} — unsubscribe function
   */
  onConfigChange(callback) {
    this._listeners.push(callback);
    return () => {
      const idx = this._listeners.indexOf(callback);
      if (idx >= 0) this._listeners.splice(idx, 1);
    };
  }

  /**
   * Re-read configs (e.g. after a file change event).
   * @returns {Promise<ConfigStore>}
   */
  async refresh() {
    await this.init();
    for (const cb of this._listeners) {
      try { cb(this); } catch (e) { console.warn("[ConfigStore] listener error:", e); }
    }
    return this;
  }

  /**
   * Detach all listeners and clear state.
   */
  destroy() {
    this._listeners = [];
    this._configs.clear();
    this._initialized = false;
  }
}
