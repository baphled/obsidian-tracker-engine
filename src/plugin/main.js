// @ts-nocheck
/**
 * TrackerEnginePlugin — Obsidian plugin entry point.
 *
 * Manages the plugin lifecycle: loads settings, registers views, commands,
 * and the settings tab. Exposes engine barrel exports on `window.TrackerEngine`.
 *
 * Uses constructor injection via opts for testability while extending the
 * real obsidian.Plugin base class for production use. When called with a
 * plain pluginInstance (second arg has `.manifest`), the class acts as a
 * standard Obsidian plugin. When called with an opts object, it runs in
 * test mode with stub recording.
 *
 * @module
 */

import { Plugin, Notice } from 'obsidian';
import * as Engine from '../index.js';
import { LocalisationAdapter } from '../i18n/index.js';
import { PickerRegistry } from './PickerRegistry.js';
import { registerNewEntryCommand } from './commands/new-entry.js';
import { EntryModal } from './capture/EntryModal.js';

/**
 * Default settings merged with any saved data.
 * Also available as `TrackerEnginePlugin.DEFAULT_SETTINGS` (static) for
 * external access without importing the constant separately.
 * @type {{ debugLogging: boolean, themeMode: string, trackerBasePath: string, fileClassPath: string, recentDaysCount: number, defaultLens: string }}
 */
const DEFAULT_SETTINGS = Object.freeze({
  debugLogging: false,
  themeMode: 'auto',
  trackerBasePath: 'Tracker',
  fileClassPath: 'Class',
  recentDaysCount: 7,
  entryMode: 'modal',
  defaultLens: 'reflect',
});

/**
 * A minimal PluginManifest fallback for test environments where Obsidian
 * does not provide a real plugin manifest.
 *
 * The real obsidian.Plugin constructor receives the parsed manifest.json
 * content directly (NOT wrapped inside a `{ manifest: … }` object), so this
 * fallback mirrors that shape — a flat object with `id` and `version`.
 *
 * @type {{ id: string, version: string }}
 */
const TEST_MANIFEST = Object.freeze({
  id: 'tracker-engine',
  version: '0.1.0',
});

/**
 * Obsidian plugin class for Tracker Engine.
 *
 * Extends the real `obsidian.Plugin` base class so that Obsidian can load
 * and enable the plugin normally. Stub methods (`addCommand`, `registerView`,
 * `addSettingTab`) record to internal `_calls` arrays for test assertions
 * AND delegate to `super.*` for actual Obsidian registration in production.
 *
 * The constructor accepts either a production (app, manifest) signature or a
 * test-friendly (app, opts) signature, auto-detecting which is in use by
 * checking whether the second argument has an `id` property (every manifest
 * is guaranteed to have one).
 *
 * @example
 * // Production (Obsidian passes the manifest directly):
 * const plugin = new TrackerEnginePlugin(app, { id: 'tracker-engine', version: '0.1.0' });
 * await plugin.onload(); // registers views, commands, settings tab
 *
 * // Tests (with injected deps):
 * const plugin = new TrackerEnginePlugin(mockApp, { explorerViewCtor: MockView });
 * await plugin.onload();
 * expect(plugin._calls.registerView[0].type).toBe('tracker-engine-explorer');
 */
export default class TrackerEnginePlugin extends Plugin {
  /**
   * Static reference to default settings for external access.
   * @type {typeof DEFAULT_SETTINGS}
   */
  static DEFAULT_SETTINGS = DEFAULT_SETTINGS;

  /**
   * @param {any} app — Obsidian app instance (or mock)
   * @param {Object|{ id: string }} [secondArg] —
   *   In production, Obsidian passes the PluginManifest directly
   *   (parsed manifest.json content — always has `id`).
   *   In tests, an opts object with `pickerRegistry`, `settingsTabCtor`, etc.
   * @param {PickerRegistry} [secondArg.pickerRegistry] — custom PickerRegistry instance
   * @param {Function} [secondArg.explorerViewCtor] — ExplorerView constructor
   * @param {Function} [secondArg.settingsTabCtor] — PluginSettingTab constructor
   */
  constructor(app, secondArg = {}) {
    // Detect whether secondArg is a PluginManifest (has `id` — all manifests
    // must have this) or an opts object for test-injected dependencies.
    const isManifest = secondArg && typeof secondArg.id === 'string';

    if (isManifest) {
      // Production path — secondArg IS the PluginManifest directly.
      super(app, secondArg);
      /** @private @type {Object} */
      this._opts = {};
      /** @private @type {boolean} */
      this._testMode = false;
    } else {
      // Test path — use the minimal fallback manifest.
      super(app, TEST_MANIFEST);
      /** @private @type {Object} */
      this._opts = secondArg || {};
      /** @private @type {boolean} */
      this._testMode = true;
    }

    /** @type {{ addCommand: Array<any>, addSettingTab: Array<any>, registerView: Array<{ type: string, ctor: Function }> }} */
    this._calls = { addCommand: [], addSettingTab: [], registerView: [] };

    /** @private @type {any} */
    this._savedData = null;
    /** @private @type {boolean} */
    this._hasSaved = false;

    /** @type {PickerRegistry} */
    this.pickerRegistry = (secondArg && secondArg.pickerRegistry) || new PickerRegistry();

    /** @private @type {Function|null} */
    this._explorerViewCtor = (secondArg && secondArg.explorerViewCtor) || null;

    /** @private @type {Function|null} */
    this._settingsTabCtor = (secondArg && secondArg.settingsTabCtor) || null;

    /** @private @type {Object|null} */
    this._settings = null;
  }

  /**
   * Plugin lifecycle: load settings, register views, commands, and expose engine.
   * @returns {Promise<void>}
   */
  async onload() {
    this._settings = await this._loadSettings();

    if (this._explorerViewCtor) {
      this.registerView('tracker-engine-explorer', this._explorerViewCtor);
    }

    this._registerCommands();

    if (this._settingsTabCtor) {
      this.addSettingTab(new this._settingsTabCtor(this.app, this));
    }

    await this._exposeGlobal();
  }

  /**
   * Plugin lifecycle: clean up global state and registered views.
   */
  onunload() {
    delete window.TrackerEngine;
    super.onunload();
  }

  /**
   * Register a command: records for test assertion AND delegates to
   * the real `obsidian.Plugin.addCommand()` in production.
   * @param {Object} cmd
   */
  addCommand(cmd) {
    this._calls.addCommand.push(cmd);
    super.addCommand(cmd);
  }

  /**
   * Register a settings tab: records for test assertion AND delegates
   * to the real `obsidian.Plugin.addSettingTab()` in production.
   * @param {any} tab
   */
  addSettingTab(tab) {
    this._calls.addSettingTab.push(tab);
    super.addSettingTab(tab);
  }

  /**
   * Register a view type: records for test assertion AND delegates
   * to the real `obsidian.Plugin.registerView()` in production.
   * @param {string} type
   * @param {Function} ctor
   */
  registerView(type, ctor) {
    this._calls.registerView.push({ type, ctor });
    super.registerView(type, ctor);
  }

  /**
   * Load persisted plugin data. In test mode uses the in-memory fallback;
   * in production delegates to the real `obsidian.Plugin.loadData()`.
   * @returns {Promise<any>}
   */
  async loadData() {
    if (this._hasSaved) return this._savedData;
    if (this._testMode) return null;
    return super.loadData();
  }

  /**
   * Persist plugin data. In test mode stores in memory; in production
   * delegates to the real `obsidian.Plugin.saveData()`.
   * @param {any} data
   * @returns {Promise<void>}
   */
  async saveData(data) {
    this._savedData = data;
    this._hasSaved = true;
    if (!this._testMode) {
      await super.saveData(data);
    }
  }

  /**
   * Load and merge settings from saved data over defaults.
   * @returns {Promise<Object>}
   * @private
   */
  async _loadSettings() {
    const saved = await this.loadData();
    return { ...DEFAULT_SETTINGS, ...(saved || {}) };
  }

  /**
   * Register commands. The new-entry command is wired to the real
   * implementation; the remaining three are stubs pending later milestones.
   * @private
   */
  _registerCommands() {
    registerNewEntryCommand(this, { Notice, EntryModal });

    const commands = [
      { id: 'open-dashboard', name: 'Open Dashboard', callback: () => {} },
      { id: 'rebuild-cache', name: 'Rebuild Cache', callback: () => {} },
      { id: 'create-tracker-type', name: 'Create Tracker Type', callback: () => {} },
    ];

    for (const cmd of commands) {
      this.addCommand(cmd);
    }
  }

  /**
   * Expose engine barrel exports and plugin reference on window.TrackerEngine.
   * Logs a warning if already set (double-load guard).
   * @private
   */
  async _exposeGlobal() {
    if (window.TrackerEngine) {
      console.warn(
        '[TrackerEnginePlugin] window.TrackerEngine already exists — overwriting.',
        window.TrackerEngine,
      );
    }

    // Create + initialise the default i18n singleton. The plugin bundles
    // the en locale JSON at build time (esbuild resolves the dynamic import).
    let i18n = null;
    try {
      i18n = new LocalisationAdapter({ locale: 'en' });
      await i18n.init();
    } catch (e) {
      console.warn('[TrackerEnginePlugin] i18n init failed:', e);
    }

    window.TrackerEngine = {
      ...Engine,
      EntryModal,
      plugin: this,
      i18n,
      deriveFns: this._buildDeriveFns(),
    };
  }

  /**
   * Build the map of derive-function names → callable functions consumed by
   * OverrideBridge (via EntryModal) to resolve FileClass `derived-default` and
   * `re-derive` override patterns at runtime.
   *
   * Each entry must match the calling convention of OverrideBridge:
   *  - derived-default (single source):  fn(sourceValue)
   *  - derived-default (array source):   fn({ field1: v1, field2: v2 })
   *  - re-derive:                         fn({ sibling1: v1, sibling2: v2 })
   *
   * The atom methods that accept positional args are wrapped to accept the
   * object calling convention used by OverrideBridge.
   *
   * @returns {Object<string, Function>}
   * @private
   */
  _buildDeriveFns() {
    const derive = new Engine.TrackerDerive();
    return {
      caffeineMgForSource: (source) => derive.caffeineMgForSource(source),
      exerciseCaloriesBurned: (args) => derive.exerciseCaloriesBurned(args),
      alcoholUnits: (vals) => derive.alcoholUnits(vals?.volume_ml, vals?.abv_pct),
      hydrationCaloriesForType: (args) => derive.hydrationCaloriesForType(args?.type, args?.volume),
    };
  }
}
