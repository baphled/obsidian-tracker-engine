// @ts-check
/**
 * ConfigStore — reads per-tracker UI configuration from plugin settings,
 * vault notes, and bundled defaults.
 *
 * Tracker configs are stored in the plugin's settings under `trackerConfigs`
 * (an object keyed by tag). ConfigDefaults provides the fallback for unknown tags.
 *
 * Merge priority (highest to lowest):
 *   1. Plugin settings trackerConfigs (user-editable via Settings → Tracker Configs)
 *   2. Vault layer — config notes tagged `type/tracker-config` under `configPath`
 *      (Feed B), overriding `tracker:` manifest blocks from FileClass notes (Feed A)
 *   3. ConfigDefaults atom (bundled fallback for built-in trackers)
 *
 * Vault discovery (optional — skipped silently when neither `fsAdapter` nor
 * `fileClassReader` is supplied, e.g. headless tests):
 *   - Feed A: for each settings/defaults entry with a `fileClassName`, the
 *     FileClassReader's `tracker()` manifest block is merged, keyed by
 *     `tagFor(fileClassName)` when non-null.
 *   - Feed B: `.md` notes under `configPath` (default `_config/trackers/`)
 *     whose frontmatter includes the `type/tracker-config` tag and a string
 *     `tag` field. Frontmatter fields other than `tags` pass through as config
 *     fields (including extended fields such as `timeField`, `bodySnippet`,
 *     `formDefaults`, `dashboard`, …).
 *
 * Tags discovered from either feed are treated as built-in: `deleteConfig()`
 * refuses them, and `discoveredTags()` reports them.
 *
 * Unknown/extra fields on any layer are preserved; the standard fields
 * (label/icon/folder/template/required/active) are normalised as before.
 *
 * Usage:
 *   import { ConfigStore } from './ConfigStore.js';
 *   import { ConfigDefaults } from '../atoms/ConfigDefaults.js';
 *
 *   const store = new ConfigStore({
 *     trackerConfigs: plugin.settings.trackerConfigs,
 *     defaults: ConfigDefaults,
 *     fsAdapter: app.vault,           // optional — enables Feed B
 *     fileClassReader: reader,        // optional — enables Feed A
 *   });
 *   await store.init();
 *   const cfg = store.config("type/caffeine-log");
 *   // → { tag, folder, label, icon, required, active, template, ... }
 *
 * @module
 */

import { ConfigDefaults } from '../atoms/ConfigDefaults.js';

/** Standard config fields that receive explicit normalisation. */
const STANDARD_FIELDS = ['tag', 'label', 'icon', 'folder', 'template', 'required', 'active'];

/** Frontmatter tag identifying a tracker config note. */
const CONFIG_NOTE_TAG = 'type/tracker-config';

export class ConfigStore {
  /**
   * @param {Object} opts
   * @param {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} opts.trackerConfigs — tracker configs from plugin settings
   * @param {Object<string, {folder:string, label:string, icon:string, required:string[]}>} [opts.defaults] — ConfigDefaults object (defaults to imported)
   * @param {Object} [opts.fileClassReader] — FileClassReader instance for `tracker:` manifest blocks (Feed A)
   * @param {Object} [opts.fsAdapter] — vault-shaped adapter ({getAbstractFileByPath, getFiles, getFileCache}) for config notes (Feed B)
   * @param {string} [opts.configPath] — vault folder holding config notes (default `_config/trackers/`)
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object<string, {folder:string, label:string, icon:string, required:string[]}>} */
    this._defaults = opts.defaults || ConfigDefaults;
    /** @type {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} */
    this._settingsConfigs = opts.trackerConfigs || {};
    // Track which tags were in the initial settings to prevent their deletion
    this._builtinTags = new Set(Object.keys(this._settingsConfigs));

    /** @type {Object|null} — FileClassReader for Feed A discovery */
    this._fileClassReader = opts.fileClassReader || null;
    /** @type {Object|null} — vault-shaped adapter for Feed B discovery */
    this._fsAdapter = opts.fsAdapter || null;
    /** @type {string} */
    this._configPath = opts.configPath || '_config/trackers/';

    /** @type {Set<string>} — tags introduced by vault discovery (subset of _builtinTags) */
    this._discoveredTags = new Set();

    /** @type {Map<string, Object>} — tag → merged config */
    this._configs = new Map();

    /** @type {boolean} */
    this._initialized = false;

    /** @type {Array<Function>} */
    this._listeners = [];
  }

  /**
   * Initialise: merge settings configs, vault-discovered configs, and ConfigDefaults.
   * Safe to call multiple times (re-reads from scratch).
   * @returns {Promise<ConfigStore>}
   */
  async init() {
    this._configs.clear();
    this._discoveredTags.clear();

    const vaultLayer = this._discoverVaultConfigs();

    // Merge each settings config with vault + ConfigDefaults fallbacks
    for (const [tag, settingsCfg] of Object.entries(this._settingsConfigs)) {
      this._configs.set(tag, this._mergeConfig(tag, this._defaults[tag], vaultLayer[tag], settingsCfg));
    }

    // Ensure all ConfigDefaults entries are represented (even without settings entry)
    for (const tag of Object.keys(this._defaults)) {
      if (!this._configs.has(tag)) {
        this._configs.set(tag, this._mergeConfig(tag, this._defaults[tag], vaultLayer[tag]));
      }
    }

    // Ensure vault-discovered tags are represented (even without settings/defaults entry)
    for (const tag of Object.keys(vaultLayer)) {
      if (!this._configs.has(tag)) {
        this._configs.set(tag, this._mergeConfig(tag, this._defaults[tag], vaultLayer[tag]));
      }
    }

    this._initialized = true;
    return this;
  }

  /**
   * Merge one tag's config across layers: defaults < vault < settings.
   * Standard fields are normalised; extra fields pass through with the same precedence.
   * @param {string} tag
   * @param {Object} [defaults] — ConfigDefaults entry
   * @param {Object} [vault] — vault-discovered config (Feed B over Feed A)
   * @param {Object} [settingsCfg] — plugin settings entry (highest priority)
   * @returns {Object}
   * @private
   */
  _mergeConfig(tag, defaults, vault, settingsCfg) {
    defaults = defaults || {};
    vault = vault || {};

    const extras = {};
    for (const src of [defaults, vault, settingsCfg]) {
      if (!src) continue;
      for (const [key, value] of Object.entries(src)) {
        if (STANDARD_FIELDS.includes(key)) continue;
        if (value === undefined) continue;
        extras[key] = value;
      }
    }

    const source = settingsCfg || vault;

    return {
      tag,
      label: (settingsCfg && settingsCfg.label) || vault.label || defaults.label || tag,
      icon: (settingsCfg && settingsCfg.icon) || vault.icon || defaults.icon || '📋',
      folder: (settingsCfg && settingsCfg.folder) || vault.folder || defaults.folder || '',
      template: (settingsCfg && settingsCfg.template) || vault.template || '',
      required: Array.isArray(source && source.required)
        ? source.required
        : (Array.isArray(vault.required)
          ? vault.required
          : (Array.isArray(defaults.required) ? defaults.required : [])),
      active: source ? source.active !== false : true,
      ...extras,
    };
  }

  /**
   * Discover vault-layer configs. Feed A reads `tracker:` manifest blocks via
   * the FileClassReader; Feed B reads `type/tracker-config` notes under
   * `configPath`. Feed B overrides Feed A per tag. Returns {} when no
   * adapters were supplied (headless).
   * @returns {Object<string, Object>} — tag → raw vault config
   * @private
   */
  _discoverVaultConfigs() {
    /** @type {Object<string, Object>} */
    const vaultLayer = {};

    if (this._fileClassReader) {
      try {
        for (const cfg of Object.values({ ...this._defaults, ...this._settingsConfigs })) {
          if (!cfg || !cfg.fileClassName) continue;
          const block = this._fileClassReader.tracker(cfg.fileClassName);
          if (!block || !Object.keys(block).length) continue;
          const tag = this._fileClassReader.tagFor(cfg.fileClassName);
          if (!tag) continue;
          vaultLayer[tag] = { ...block };
        }
      } catch (e) {
        console.warn('[ConfigStore] FileClass discovery failed:', e);
      }
    }

    if (this._fsAdapter) {
      try {
        for (const cfg of this._configNoteConfigs()) {
          vaultLayer[cfg.tag] = { ...vaultLayer[cfg.tag], ...cfg };
        }
      } catch (e) {
        console.warn('[ConfigStore] config-note discovery failed:', e);
      }
    }

    for (const tag of Object.keys(vaultLayer)) {
      if (this._settingsConfigs[tag] || this._defaults[tag]) continue;
      this._discoveredTags.add(tag);
    }
    for (const tag of this._discoveredTags) {
      this._builtinTags.add(tag);
    }
    return vaultLayer;
  }

  /**
   * Enumerate tracker config notes under `configPath` (Feed B).
   * A note qualifies when its frontmatter tags include `type/tracker-config`
   * (string or array form) and it declares a non-empty string `tag`.
   * @returns {Array<Object>} — config objects keyed by their `tag` field
   * @private
   */
  _configNoteConfigs() {
    const files = this._configNoteFiles();
    const configs = [];
    for (const file of files) {
      const cache = this._fsAdapter.getFileCache(file);
      const fm = cache && cache.frontmatter;
      if (!fm) continue;

      const tags = Array.isArray(fm.tags) ? fm.tags : (typeof fm.tags === 'string' ? [fm.tags] : []);
      if (!tags.includes(CONFIG_NOTE_TAG)) continue;
      if (typeof fm.tag !== 'string' || !fm.tag) continue;

      const cfg = { ...fm };
      delete cfg.tags;
      configs.push(cfg);
    }
    return configs;
  }

  /**
   * List `.md` files under the config path — the vault folder's children when
   * resolvable, else all files filtered by path prefix.
   * @returns {Array<Object>}
   * @private
   */
  _configNoteFiles() {
    const folder = this._fsAdapter.getAbstractFileByPath(this._configPath);
    if (folder && Array.isArray(folder.children)) {
      return folder.children.filter((f) => f && typeof f.path === 'string' && f.path.endsWith('.md'));
    }
    const all = this._fsAdapter.getFiles() || [];
    return all.filter((f) => f && typeof f.path === 'string'
      && f.path.startsWith(this._configPath)
      && f.path.endsWith('.md'));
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
   * Tags introduced by vault discovery (not present in settings or defaults).
   * These are protected from deletion like built-in tags.
   * @returns {string[]}
   */
  discoveredTags() {
    return Array.from(this._discoveredTags);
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