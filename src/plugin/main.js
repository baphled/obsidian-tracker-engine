// @ts-check
/**
 * TrackerEnginePlugin — Obsidian plugin entry point.
 *
 * Manages the plugin lifecycle: loads settings, registers views, commands,
 * and the settings tab. Exposes engine barrel exports on `window.TrackerEngine`.
 *
 * Uses constructor injection for testability: ExplorerView, SettingsTab,
 * and PickerRegistry are injectable via the `opts` parameter. In production,
 * these default to real implementations.
 *
 * @module
 */

import * as Engine from '../index.js';
import { PickerRegistry } from './PickerRegistry.js';

/**
 * Default settings merged with any saved data.
 * @type {{ debugLogging: boolean, themeMode: string, trackerBasePath: string, fileClassPath: string, recentDaysCount: number, defaultLens: string }}
 */
export const DEFAULT_SETTINGS = Object.freeze({
  debugLogging: false,
  themeMode: 'auto',
  trackerBasePath: 'Tracker',
  fileClassPath: 'Class',
  recentDaysCount: 7,
  defaultLens: 'reflect',
});

/**
 * Obsidian plugin class for Tracker Engine.
 *
 * Follows the `obsidian.Plugin` interface (onload/onunload, addCommand,
 * addSettingTab, registerView, loadData/saveData) but does not extend
 * it directly — the real Plugin base class is provided at runtime by Obsidian.
 *
 * @example
 * // Production (Obsidian provides Plugin base class):
 * class MyPlugin extends Plugin { ... }
 *
 * // Tests (standalone, with injected deps):
 * const plugin = new TrackerEnginePlugin(mockApp, { explorerViewCtor: MockView });
 * await plugin.onload();
 */
export class TrackerEnginePlugin {
  /**
   * Static reference to default settings for external access.
   * @type {typeof DEFAULT_SETTINGS}
   */
  static DEFAULT_SETTINGS = DEFAULT_SETTINGS;

  /**
   * @param {any} app — Obsidian app instance (or mock)
   * @param {Object} [opts] — injectable dependencies for testability
   * @param {PickerRegistry} [opts.pickerRegistry] — custom PickerRegistry instance
   * @param {Function} [opts.explorerViewCtor] — ExplorerView constructor (deferred until T11)
   * @param {Function} [opts.settingsTabCtor] — PluginSettingTab constructor (deferred until T8)
   */
  constructor(app, opts = {}) {
    /** @type {any} */
    this.app = app;
    /** @private @type {Object} */
    this._opts = opts;

    /** @type {{ addCommand: Array<any>, addSettingTab: Array<any>, registerView: Array<{ type: string, ctor: Function }> }} */
    this._calls = { addCommand: [], addSettingTab: [], registerView: [] };

    /** @private @type {any} */
    this._savedData = null;
    /** @private @type {boolean} */
    this._hasSaved = false;

    /** @type {PickerRegistry} */
    this.pickerRegistry = opts.pickerRegistry || new PickerRegistry();

    /** @private @type {Function|null} */
    this._explorerViewCtor = opts.explorerViewCtor || null;

    /** @private @type {Function|null} */
    this._settingsTabCtor = opts.settingsTabCtor || null;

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

    this._exposeGlobal();
  }

  /**
   * Plugin lifecycle: clean up global state and registered views.
   */
  onunload() {
    delete window.TrackerEngine;
  }

  /**
   * Record a command registration.
   * @param {Object} cmd
   */
  addCommand(cmd) {
    this._calls.addCommand.push(cmd);
  }

  /**
   * Record a settings tab registration.
   * @param {any} tab
   */
  addSettingTab(tab) {
    this._calls.addSettingTab.push(tab);
  }

  /**
   * Record a view registration.
   * @param {string} type
   * @param {Function} ctor
   */
  registerView(type, ctor) {
    this._calls.registerView.push({ type, ctor });
  }

  /**
   * Returns saved data or null if none saved.
   * @returns {Promise<any>}
   */
  async loadData() {
    return this._hasSaved ? this._savedData : null;
  }

  /**
   * Persist data for later retrieval via loadData.
   * @param {any} data
   * @returns {Promise<void>}
   */
  async saveData(data) {
    this._savedData = data;
    this._hasSaved = true;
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
   * Register the four stub commands for T12-T15.
   * @private
   */
  _registerCommands() {
    const commands = [
      { id: 'new-entry', name: 'New Entry', callback: () => {} },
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
  _exposeGlobal() {
    if (window.TrackerEngine) {
      console.warn(
        '[TrackerEnginePlugin] window.TrackerEngine already exists — overwriting.',
        window.TrackerEngine,
      );
    }

    window.TrackerEngine = { ...Engine, plugin: this };
  }
}
