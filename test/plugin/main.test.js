// @ts-check
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import TrackerEnginePlugin from '../../src/plugin/main.js';
import { PickerRegistry } from '../../src/plugin/PickerRegistry.js';
import * as Engine from '../../src/index.js';

/**
 * Creates a mock settings tab constructor for testing.
 * @returns {{ SettingsTab: Function, instances: Array<any> }}
 */
function createMockSettingsTab() {
  const instances = [];
  function SettingsTab(app, plugin) {
    this.app = app;
    this.plugin = plugin;
    instances.push(this);
  }
  SettingsTab.prototype.display = vi.fn();
  return { SettingsTab, instances };
}

/**
 * Creates a mock ExplorerView constructor for testing.
 * @returns {{ ExplorerView: Function, instances: Array<any> }}
 */
function createMockExplorerView() {
  const instances = [];
  function ExplorerView(leaf) {
    this.leaf = leaf;
    instances.push(this);
  }
  ExplorerView.prototype.getViewType = () => 'tracker-engine-explorer';
  ExplorerView.prototype.onOpen = vi.fn();
  ExplorerView.prototype.onClose = vi.fn();
  return { ExplorerView, instances };
}

/**
 * Creates a plugin instance with sensible defaults for testing.
 * @param {Object} [overrides]
 * @returns {{ plugin: TrackerEnginePlugin, app: any, pickerRegistry: PickerRegistry }}
 */
function createPlugin(overrides = {}) {
  const app = {
    vault: { read: vi.fn(), modify: vi.fn() },
    workspace: { getActiveFile: vi.fn(), getLeavesOfType: vi.fn(() => []) },
    metadataCache: { getFileCache: vi.fn() },
  };

  const pickerRegistry = overrides.pickerRegistry || new PickerRegistry();
  const { SettingsTab } = createMockSettingsTab();
  const { ExplorerView } = createMockExplorerView();

  const plugin = new TrackerEnginePlugin(app, {
    pickerRegistry,
    settingsTabCtor: overrides.settingsTabCtor || SettingsTab,
    explorerViewCtor: overrides.explorerViewCtor || ExplorerView,
    ...overrides,
  });

  return { plugin, app, pickerRegistry };
}

describe('TrackerEnginePlugin', () => {
  /** @type {TrackerEnginePlugin} */
  let plugin;
  /** @type {any} */
  let app;

  beforeEach(() => {
    ({ plugin, app } = createPlugin());
  });

  afterEach(() => {
    // Clean up window.TrackerEngine between tests
    delete window.TrackerEngine;
  });

  // ─── Constructor ────────────────────────────────────────────────────

  describe('constructor', () => {
    it('stores the app reference', () => {
      expect(plugin.app).toBe(app);
    });

    it('creates a PickerRegistry if none provided', () => {
      const bare = new TrackerEnginePlugin(app);
      expect(bare.pickerRegistry).toBeInstanceOf(PickerRegistry);
    });

    it('uses injected PickerRegistry when provided', () => {
      const registry = new PickerRegistry();
      const p = new TrackerEnginePlugin(app, { pickerRegistry: registry });
      expect(p.pickerRegistry).toBe(registry);
    });

    it('stores injected explorer view constructor', () => {
      const { ExplorerView } = createMockExplorerView();
      const p = new TrackerEnginePlugin(app, { explorerViewCtor: ExplorerView });
      expect(p._explorerViewCtor).toBe(ExplorerView);
    });

    it('stores injected settings tab constructor', () => {
      const { SettingsTab } = createMockSettingsTab();
      const p = new TrackerEnginePlugin(app, { settingsTabCtor: SettingsTab });
      expect(p._settingsTabCtor).toBe(SettingsTab);
    });

    it('initialises settings to null', () => {
      expect(plugin._settings).toBeNull();
    });
  });

  // ─── onload ─────────────────────────────────────────────────────────

  describe('onload', () => {
    it('loads settings via loadData', async () => {
      await plugin.onload();
      // Settings should be loaded (defaults merged with saved data)
      expect(plugin._settings).not.toBeNull();
      expect(plugin._settings).toHaveProperty('debugLogging');
    });

    it('merges saved data over defaults', async () => {
      plugin._hasSaved = true;
      plugin._savedData = { debugLogging: true, themeMode: 'dark' };
      await plugin.onload();
      expect(plugin._settings.debugLogging).toBe(true);
      expect(plugin._settings.themeMode).toBe('dark');
      // Other defaults should still be present
      expect(plugin._settings).toHaveProperty('trackerBasePath');
    });

    it('creates PickerRegistry on this.pickerRegistry', async () => {
      await plugin.onload();
      expect(plugin.pickerRegistry).toBeInstanceOf(PickerRegistry);
    });

    it('registers ExplorerView with correct view type', async () => {
      const { ExplorerView } = createMockExplorerView();
      const p = new TrackerEnginePlugin(app, { explorerViewCtor: ExplorerView });
      await p.onload();
      const registrations = p._calls.registerView;
      expect(registrations).toHaveLength(1);
      expect(registrations[0].type).toBe('tracker-engine-explorer');
      expect(registrations[0].ctor).toBe(ExplorerView);
    });

    it('skips view registration when no explorerViewCtor provided', async () => {
      const p = new TrackerEnginePlugin(app, { explorerViewCtor: null });
      await p.onload();
      expect(p._calls.registerView).toHaveLength(0);
    });

    it('adds a settings tab', async () => {
      await plugin.onload();
      expect(plugin._calls.addSettingTab).toHaveLength(1);
    });

    it('registers 4 commands: new-tracker-entry, open-dashboard, rebuild-cache, create-tracker-type', async () => {
      await plugin.onload();
      const commands = plugin._calls.addCommand;
      expect(commands).toHaveLength(4);

      const ids = commands.map((c) => c.id);
      expect(ids).toContain('new-tracker-entry');
      expect(ids).toContain('open-dashboard');
      expect(ids).toContain('rebuild-cache');
      expect(ids).toContain('create-tracker-type');
    });

    it('each command has an id, name, and callback', async () => {
      await plugin.onload();
      for (const cmd of plugin._calls.addCommand) {
        expect(cmd).toHaveProperty('id');
        expect(cmd).toHaveProperty('name');
        expect(cmd).toHaveProperty('callback');
        expect(typeof cmd.callback).toBe('function');
      }
    });

    it('sets window.TrackerEngine with engine exports and plugin reference', async () => {
      await plugin.onload();
      expect(window.TrackerEngine).toBeDefined();
      expect(window.TrackerEngine.plugin).toBe(plugin);
      // Check a few representative engine exports are present
      expect(window.TrackerEngine.ConfigDefaults).toBe(Engine.ConfigDefaults);
      expect(window.TrackerEngine.TrackerDates).toBe(Engine.TrackerDates);
      expect(window.TrackerEngine.TrackerDashboard).toBe(Engine.TrackerDashboard);
    });

    it('exposes deriveFns map on window.TrackerEngine', async () => {
      await plugin.onload();
      expect(window.TrackerEngine.deriveFns).toBeDefined();
      expect(typeof window.TrackerEngine.deriveFns).toBe('object');
    });

    it('deriveFns contains caffeineMgForSource (derived-default for Caffeine Log)', async () => {
      await plugin.onload();
      const fn = window.TrackerEngine.deriveFns.caffeineMgForSource;
      expect(typeof fn).toBe('function');
      // Single-source derived-default passes the source value directly
      expect(fn('coffee')).toBe(95);
      expect(fn('tea')).toBe(47);
    });

    it('deriveFns contains exerciseCaloriesBurned (derived-default for Exercise Log)', async () => {
      await plugin.onload();
      const fn = window.TrackerEngine.deriveFns.exerciseCaloriesBurned;
      expect(typeof fn).toBe('function');
      // Multi-source derived-default passes an object of {field: value}
      const result = fn({ type: 'run', duration_min: 30, intensity: 'high' });
      expect(typeof result).toBe('number');
      expect(result).toBeGreaterThan(0);
    });

    it('deriveFns contains alcoholUnits (re-derive for Alcohol Log)', async () => {
      await plugin.onload();
      const fn = window.TrackerEngine.deriveFns.alcoholUnits;
      expect(typeof fn).toBe('function');
      // re-derive passes an object of {siblingField: value}
      // alcoholUnits atom takes (volumeMl, abvPct) positionally,
      // so the deriveFns wrapper must adapt the object call convention
      const result = fn({ volume_ml: 175, abv_pct: 12 });
      expect(result).toBe(2.1);
    });
  });

  // ─── Double-load guard ──────────────────────────────────────────────

  describe('double-load guard', () => {
    it('logs warning when window.TrackerEngine already exists', async () => {
      window.TrackerEngine = { existing: true };
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      await plugin.onload();

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('[TrackerEnginePlugin]'),
        expect.anything(),
      );

      warnSpy.mockRestore();
    });

    it('overwrites existing window.TrackerEngine even when warned', async () => {
      window.TrackerEngine = { existing: true };
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      await plugin.onload();

      expect(window.TrackerEngine.plugin).toBe(plugin);
      expect(window.TrackerEngine.existing).toBeUndefined();
    });
  });

  // ─── onunload ───────────────────────────────────────────────────────

  describe('onunload', () => {
    it('clears window.TrackerEngine', async () => {
      await plugin.onload();
      expect(window.TrackerEngine).toBeDefined();

      plugin.onunload();
      expect(window.TrackerEngine).toBeUndefined();
    });

    it('handles onunload when window.TrackerEngine is not set', () => {
      // Should not throw
      expect(() => plugin.onunload()).not.toThrow();
    });
  });

  // ─── loadSettings ───────────────────────────────────────────────────

  describe('loadSettings', () => {
    it('returns defaults when no saved data', async () => {
      await plugin.onload();
      const settings = plugin._settings;
      expect(settings).toEqual({
        debugLogging: false,
        themeMode: 'auto',
        trackerBasePath: 'Tracker',
        fileClassPath: 'Class',
        recentDaysCount: 7,
        entryMode: 'modal',
        defaultLens: 'reflect',
      });
    });

    it('merges partial saved data over defaults', async () => {
      plugin._hasSaved = true;
      plugin._savedData = { trackerBasePath: 'Custom/Tracker' };
      await plugin.onload();
      expect(plugin._settings.trackerBasePath).toBe('Custom/Tracker');
      expect(plugin._settings.debugLogging).toBe(false);
      expect(plugin._settings.themeMode).toBe('auto');
    });
  });

  // ─── DEFAULT_SETTINGS ───────────────────────────────────────────────

  describe('DEFAULT_SETTINGS', () => {
    it('contains all expected keys with correct defaults', () => {
      const defaults = TrackerEnginePlugin.DEFAULT_SETTINGS;
      expect(defaults).toEqual({
        debugLogging: false,
        themeMode: 'auto',
        trackerBasePath: 'Tracker',
        fileClassPath: 'Class',
        recentDaysCount: 7,
        entryMode: 'modal',
        defaultLens: 'reflect',
      });
    });
  });
});
