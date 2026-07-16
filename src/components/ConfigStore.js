// @ts-check
/**
 * ConfigStore — reads per-tracker UI configuration from plugin settings.
 *
 * Tracker configs are stored in the plugin's settings under `trackerConfigs`
 * (an object keyed by tag). ConfigDefaults provides the fallback for unknown tags.
 *
 * Merge priority (highest to lowest):
 *   1. Plugin settings trackerConfigs (user-editable via Settings → Tracker Configs)
 *   2. ConfigDefaults atom (bundled fallback for built-in trackers)
 *
 * Usage:
 *   import { ConfigStore } from './ConfigStore.js';
 *   import { ConfigDefaults } from '../atoms/ConfigDefaults.js';
 *
 *   const store = new ConfigStore({
 *     trackerConfigs: plugin.settings.trackerConfigs,
 *     defaults: ConfigDefaults,
 *   });
 *   await store.init();
 *   const cfg = store.config("type/caffeine-log");
 *   // → { tag, folder, label, icon, required, active, template, ... }
 *
 * @module
 */

import { ConfigDefaults } from '../atoms/ConfigDefaults.js';

export class ConfigStore {
  /**
   * @param {Object} opts
   * @param {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} opts.trackerConfigs — tracker configs from plugin settings
   * @param {Object<string, {folder:string, label:string, icon:string, required:string[]}>} [opts.defaults] — ConfigDefaults object (defaults to imported)
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object<string, {folder:string, label:string, icon:string, required:string[]}>} */
    this._defaults = opts.defaults || ConfigDefaults;
    /** @type {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} */
    this._settingsConfigs = opts.trackerConfigs || {};
    // Track which tags were in the initial settings to prevent their deletion
    this._builtinTags = new Set(Object.keys(this._settingsConfigs));

    /** @type {Map<string, Object>} — tag → merged config */
    this._configs = new Map();

    /** @type {boolean} */
    this._initialized = false;

    /** @type {Array<Function>} */
    this._listeners = [];
  }

  /**
   * Initialise: merge settings configs with ConfigDefaults.
   * Safe to call multiple times (re-reads from scratch).
   * @returns {Promise<ConfigStore>}
   */
  async init() {
    this._configs.clear();

    // Merge each settings config with its ConfigDefaults fallback
    for (const [tag, settingsCfg] of Object.entries(this._settingsConfigs)) {
      const defaults = this._defaults[tag] || {};

      /** @type {Object} */
      const merged = {
        tag,
        label: settingsCfg.label || defaults.label || tag,
        icon: settingsCfg.icon || defaults.icon || '📋',
        folder: settingsCfg.folder || defaults.folder || '',
        template: settingsCfg.template || '',
        required: Array.isArray(settingsCfg.required)
          ? settingsCfg.required
          : (Array.isArray(defaults.required) ? defaults.required : []),
        active: settingsCfg.active !== false, // default to active
      };

      this._configs.set(tag, merged);
    }

    // Ensure all ConfigDefaults entries are represented (even without settings entry)
    for (const [tag, defaults] of Object.entries(this._defaults)) {
      if (!this._configs.has(tag)) {
        this._configs.set(tag, {
          tag,
          label: defaults.label || tag,
          icon: defaults.icon || '📋',
          folder: defaults.folder || '',
          template: '',
          required: Array.isArray(defaults.required) ? defaults.required : [],
          active: true,
        });
      }
    }

    this._initialized = true;
    return this;
  }

  // ─── Public API ──────────────────────────────────────────────────────────

  /** Whether init() has completed. */
  get initialized() { return this._initialized; }

  /**
   * Get merged configuration for a specific tracker tag.
   * Falls back to ConfigDefaults if no settings entry exists.
   * @param {string} tag — e.g. "type/caffeine-log"
   * @returns {Object|null} — config object, or null if unknown tag
   */
  config(tag) {
    if (!this._initialized) {
      // Fall back to ConfigDefaults if not yet initialised.
      const c = this._defaults[tag];
      return c ? { tag, ...c, active: true, template: '' } : null;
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
   * All known tracker tags.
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
      if (typeof v === 'string' && v.trim() === '') return false;
      return true;
    });
  }

  /**
   * Subscribe to config changes.
   * @param {Function} callback — called when settings change
   * @returns {Function} — unsubscribe function
   */
  onChange(callback) {
    this._listeners.push(callback);
    return () => {
      const idx = this._listeners.indexOf(callback);
      if (idx >= 0) this._listeners.splice(idx, 1);
    };
  }

  /**
   * Update a tracker's configuration (called from SettingsTab).
   * @param {string} tag
   * @param {Object} config — partial config to merge
   * @returns {Promise<void>}
   */
  async setConfig(tag, config) {
    const existing = this._configs.get(tag) || {};
    const merged = { ...existing, ...config, tag };
    this._configs.set(tag, merged);

    // Also update the source settings object so it persists
    if (this._settingsConfigs) {
      this._settingsConfigs[tag] = { ...this._settingsConfigs[tag], ...config };
    }

    // Notify listeners
    for (const cb of this._listeners) {
      try { cb(this); } catch (e) { console.warn('[ConfigStore] listener error:', e); }
    }
  }

  /**
   * Delete a tracker configuration (for user-added trackers).
   * @param {string} tag
   * @returns {Promise<void>}
   */
  async deleteConfig(tag) {
    // Only allow deletion of non-builtin trackers (those not in initial settings)
    if (this._builtinTags.has(tag)) {
      console.warn(`[ConfigStore] Cannot delete built-in tracker: ${tag}`);
      return;
    }

    this._configs.delete(tag);
    if (this._settingsConfigs) {
      delete this._settingsConfigs[tag];
    }

    // Notify listeners
    for (const cb of this._listeners) {
      try { cb(this); } catch (e) { console.warn('[ConfigStore] listener error:', e); }
    }
  }

  /**
   * Re-read configs from settings (e.g. after external settings change).
   * @returns {Promise<ConfigStore>}
   */
  async refresh() {
    await this.init();
    for (const cb of this._listeners) {
      try { cb(this); } catch (e) { console.warn('[ConfigStore] listener error:', e); }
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