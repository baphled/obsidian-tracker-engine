// @ts-check
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import TrackerEnginePlugin from '../../src/plugin/main.js';
import { PickerRegistry } from '../../src/plugin/PickerRegistry.js';
import * as Engine from '../../src/index.js';
import { seedPersonalConfigs } from '../../src/plugin/settings.js';
import { seedPersonalSettings } from '../../src/personal/settings.js';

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

    it('registers ExplorerView with a creator callback that instantiates the view for a leaf', async () => {
      const { ExplorerView } = createMockExplorerView();
      const p = new TrackerEnginePlugin(app, { explorerViewCtor: ExplorerView });
      await p.onload();
      const registrations = p._calls.registerView;
      const leaf = { id: 'leaf-1' };

      expect(registrations).toHaveLength(1);
      expect(registrations[0].type).toBe('tracker-engine-explorer');

      const view = registrations[0].ctor(leaf);

      expect(typeof registrations[0].ctor).toBe('function');
      expect(view).toBeInstanceOf(ExplorerView);
      expect(view.leaf).toBe(leaf);
    });

    it('always registers a view (falls back to imported ExplorerView when no ctor provided)', async () => {
      const p = new TrackerEnginePlugin(app, { explorerViewCtor: null });
      await p.onload();
      expect(p._calls.registerView).toHaveLength(1);
      expect(p._calls.registerView[0].type).toBe('tracker-engine-explorer');
    });

    it('adds a settings tab', async () => {
      await plugin.onload();
      expect(plugin._calls.addSettingTab).toHaveLength(1);
    });

    it('registers 4 commands: new-tracker-entry, open-tracker-dashboard, rebuild-tracker-cache, create-tracker-type', async () => {
      await plugin.onload();
      const commands = plugin._calls.addCommand;
      expect(commands).toHaveLength(4);

      const ids = commands.map((c) => c.id);
      expect(ids).toContain('new-tracker-entry');
      expect(ids).toContain('open-tracker-dashboard');
      expect(ids).toContain('rebuild-tracker-cache');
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

    it('sets renderView as a function on plugin instance after onload', async () => {
      await plugin.onload();
      expect(plugin.renderView).toBeDefined();
      expect(typeof plugin.renderView).toBe('function');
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

    it('sets renderObservationButton as a function on plugin instance after onload', async () => {
      await plugin.onload();
      expect(plugin.renderObservationButton).toBeDefined();
      expect(typeof plugin.renderObservationButton).toBe('function');
    });

    it('sets openEntryModal as a function on plugin instance after onload', async () => {
      await plugin.onload();
      expect(plugin.openEntryModal).toBeDefined();
      expect(typeof plugin.openEntryModal).toBe('function');
    });

    it('exposes trackerHelper on plugin after onload', async () => {
      await plugin.onload();
      expect(plugin.trackerHelper).toBeDefined();
      expect(typeof plugin.trackerHelper).toBe('function');
    });

    it('exposes listTrackers on plugin after onload', async () => {
      await plugin.onload();
      expect(plugin.listTrackers).toBeDefined();
      expect(typeof plugin.listTrackers).toBe('function');
    });

    it('listTrackers returns array of tracker descriptors', async () => {
      // Provide tracker configs in saved data before onload
      plugin._hasSaved = true;
      plugin._savedData = {
        trackerConfigs: {
          'type/cannabis-dose-log': { label: 'Cannabis', icon: '🌿', folder: 'Trackers/Cannabis', required: [], active: true, template: '' },
          'type/sleep': { label: 'Sleep', icon: '💤', folder: 'Trackers/Sleep', required: ['restedness'], active: true, template: '' },
        },
      };
      await plugin.onload();
      const trackers = plugin.listTrackers();
      expect(Array.isArray(trackers)).toBe(true);
      expect(trackers.length).toBeGreaterThan(0);
      const first = trackers[0];
      expect(first).toHaveProperty('tag');
      expect(first).toHaveProperty('label');
      expect(first).toHaveProperty('icon');
      expect(first).toHaveProperty('folder');
      expect(first).toHaveProperty('fileClassName');
    });

    it('exposes createEntry and openEntryTemplate on plugin after onload', async () => {
      await plugin.onload();
      expect(plugin.createEntry).toBeDefined();
      expect(typeof plugin.createEntry).toBe('function');
      expect(plugin.openEntryTemplate).toBeDefined();
      expect(typeof plugin.openEntryTemplate).toBe('function');
    });

    it('createEntry returns null when suggester is cancelled', async () => {
      await plugin.onload();
      const tp = {
        system: { suggester: vi.fn(() => null), prompt: vi.fn() },
        date: { now: vi.fn(() => '2026-01-01 1200') },
        file: { exists: vi.fn(() => false), rename: vi.fn(), move: vi.fn(), folder: vi.fn(() => '') },
      };
      const result = await plugin.createEntry(tp);
      expect(result).toBeNull();
    });

    it('trackerHelper returns descriptor API with fields, range, type, tag, manifest', async () => {
      await plugin.onload();
      const h = plugin.trackerHelper('Test Log');
      const result = h;
      expect(result.options).toBeDefined();
      expect(result.fields).toBeDefined();
      expect(result.range).toBeDefined();
      expect(result.type).toBeDefined();
      expect(result.tag).toBeDefined();
      expect(result.manifest).toBeDefined();
      expect(result.derive).toBeDefined();
      // fields() should return an array (empty if FileClass not found, but callable)
      expect(Array.isArray(h.fields())).toBe(true);
      // tag() should return null for non-existent FileClass
      expect(h.tag()).toBeNull();
      // manifest() should return {} for non-existent FileClass
      expect(h.manifest()).toEqual({});
      // derive should be a TrackerDerive instance
      expect(result.derive).toBeInstanceOf(Engine.TrackerDerive);
    });

    it('renderView catches errors and shows graceful error in dv.container', async () => {
      await plugin.onload();
      const container = document.createElement('div');
      // Deliberately break the dv by making current() throw
      const dv = {
        current: () => { throw new Error('BOOM'); },
        container,
      };
      await plugin.renderView(dv);
      expect(container.textContent).toContain('Could not render');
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
      expect(settings).toEqual(
        expect.objectContaining({
          debugLogging: false,
          themeMode: 'auto',
          trackerBasePath: 'Tracker',
          fileClassPath: 'Class',
          recentDaysCount: 7,
          entryMode: 'modal',
          defaultLens: 'reflect',
          locale: 'en',
        })
      );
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

  // ─── getDashboardWidget ────────────────────────────────────────────

  describe('getDashboardWidget', () => {
    it('returns null when Dataview API is unavailable (graceful degradation)', async () => {
      await plugin.onload();
      const w = plugin.getDashboardWidget('today-board');
      expect(w).toBeNull();
    });

    it('returns a renderable widget when Dataview is available', async () => {
      // Set up a mock Dataview API on the app
      const mockDvApi = {
        pages: vi.fn(() => []),
        current: vi.fn(() => ({ field: [] })),
        container: document.createElement('div'),
      };
      plugin.app.plugins = {
        plugins: {
          dataview: { api: mockDvApi },
        },
      };

      await plugin.onload();
      const w = plugin.getDashboardWidget('today-board');
      expect(w).not.toBeNull();
      expect(typeof w.render).toBe('function');
    });

    it('wires Dataview into today-board cannabis rendering', async () => {
      const mockDvApi = {
        pages: vi.fn(() => []),
        current: vi.fn(() => ({ field: [] })),
        container: document.createElement('div'),
      };
      plugin.app.plugins = {
        plugins: {
          dataview: { api: mockDvApi },
        },
      };
      const container = document.createElement('div');

      await plugin.onload();
      const w = plugin.getDashboardWidget('today-board');
      await w.render(mockDvApi, container);

      expect(container.textContent).toContain('Cannabis treatment');
      expect(container.textContent).not.toContain('Cannabis unavailable');
      expect(mockDvApi.pages).toHaveBeenCalledWith('#type/cannabis-dose-log');
    });

    it('returns null for an unknown widget name', async () => {
      plugin.app.plugins = {
        plugins: {
          dataview: { api: { pages: vi.fn(() => []) } },
        },
      };
      await plugin.onload();
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const w = plugin.getDashboardWidget('nonexistent-widget');
      expect(w).toBeNull();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Unknown dashboard widget'),
      );
      warnSpy.mockRestore();
    });

    it('caches dashboard deps after first call', async () => {
      plugin.app.plugins = {
        plugins: {
          dataview: { api: { pages: vi.fn(() => []) } },
        },
      };
      await plugin.onload();
      expect(plugin._dashboardDeps).toBeUndefined();
      plugin.getDashboardWidget('forecast');
      expect(plugin._dashboardDeps).not.toBeNull();
      const deps = plugin._dashboardDeps;
      plugin.getDashboardWidget('inventory');
      expect(plugin._dashboardDeps).toBe(deps);
    });

    it('returns a forecast widget with render method', async () => {
      plugin.app.plugins = {
        plugins: {
          dataview: { api: { pages: vi.fn(() => []) } },
        },
      };
      await plugin.onload();
      const w = plugin.getDashboardWidget('forecast');
      expect(w).not.toBeNull();
      expect(typeof w.render).toBe('function');
    });

    it('returns an inventory widget with render method', async () => {
      plugin.app.plugins = {
        plugins: {
          dataview: { api: { pages: vi.fn(() => []) } },
        },
      };
      await plugin.onload();
      const w = plugin.getDashboardWidget('inventory');
      expect(w).not.toBeNull();
      expect(typeof w.render).toBe('function');
    });

    it('returns a quick-capture widget with render method', async () => {
      plugin.app.plugins = {
        plugins: {
          dataview: { api: { pages: vi.fn(() => []) } },
        },
      };
      await plugin.onload();
      const w = plugin.getDashboardWidget('quick-capture');
      expect(w).not.toBeNull();
      expect(typeof w.render).toBe('function');
    });

    it('wires weekly-board with a TrackerViz instance', async () => {
      plugin.app.plugins = {
        plugins: {
          dataview: { api: { pages: vi.fn(() => []) } },
        },
      };
      await plugin.onload();
      const w = plugin.getDashboardWidget('weekly-board');
      expect(w).not.toBeNull();
      expect(typeof w.render).toBe('function');
      expect(typeof w._viz.hasCharts).toBe('function');
    });

    it('wires monthly-board with a MonthlyReview instance', async () => {
      plugin.app.plugins = {
        plugins: {
          dataview: { api: { pages: vi.fn(() => []) } },
        },
      };
      await plugin.onload();
      const w = plugin.getDashboardWidget('monthly-board');
      expect(w).not.toBeNull();
      expect(typeof w.render).toBe('function');
      expect(plugin._dashboardDeps.monthlyReview).toBeInstanceOf(Engine.MonthlyReview);
      expect(plugin._dashboardDeps.yearlyReview).toBeInstanceOf(Engine.YearlyReview);
      expect(plugin._dashboardDeps.thresholdStore.get('CANNABIS_ALLOWANCE_CYCLE_END_DAY')).toBe(23);
      expect(w._review).toBe(plugin._dashboardDeps.monthlyReview);
      expect(typeof w._viz.hasCharts).toBe('function');
    });

    it('wires yearly-board with a YearlyReview instance', async () => {
      plugin.app.plugins = {
        plugins: {
          dataview: { api: { pages: vi.fn(() => []) } },
        },
      };
      await plugin.onload();
      const w = plugin.getDashboardWidget('yearly-board');
      expect(w).not.toBeNull();
      expect(typeof w.render).toBe('function');
      expect(plugin._dashboardDeps.monthlyReview).toBeInstanceOf(Engine.MonthlyReview);
      expect(plugin._dashboardDeps.yearlyReview).toBeInstanceOf(Engine.YearlyReview);
      expect(w._review).toBe(plugin._dashboardDeps.yearlyReview);
      expect(typeof w._viz.hasCharts).toBe('function');
    });
  });

  // ─── DEFAULT_SETTINGS ───────────────────────────────────────────────

  describe('DEFAULT_SETTINGS', () => {
    it('contains all expected keys with correct defaults (seeded)', () => {
      const defaults = seedPersonalConfigs(seedPersonalSettings(TrackerEnginePlugin.DEFAULT_SETTINGS));
      expect(defaults).toEqual(
        expect.objectContaining({
          debugLogging: false,
          themeMode: 'auto',
          engineLogLevel: 'warn',
          locale: 'en',
          trackerBasePath: 'Tracker',
          fileClassPath: 'Class',
          recentDaysCount: 7,
          cannabisCapGrams: 28,
          entryMode: 'modal',
          defaultLens: 'reflect',
          showCompletionBadge: true,
          insightsLookbackDays: 30,
          mobileCompactMode: false,
          capacity_shortSleepH: 6.5,
          capacity_heavyCannabis: 18,
          capacity_heavyNicotine: 12,
          capacity_energyDip: 2,
          capacity_historyDays: 28,
          snapshot_tdee: 2650,
          snapshot_sleepThreshold: 7,
          snapshot_hydrationMl: 2000,
          weeklyReview_predWindowDays: 7,
          weeklyReview_predMinN: 2,
          weeklyReview_minEnergyDays: 1,
          weeklyReview_minSleepNights: 1,
          settingsPath: 'Settings/Tracker Settings',
          widgetConfigs: {},
          enableAutoRefresh: true,
          autoRefreshInterval: 300,
          trackerConfigs: expect.any(Object),
        })
      );
    });

    it('trackerConfigs has no generic example trackers (removed — settings-only)', () => {
      const defaults = TrackerEnginePlugin.DEFAULT_SETTINGS;
      expect(defaults.trackerConfigs).toBeDefined();
      const count = Object.keys(defaults.trackerConfigs).length;
      expect(count).toBe(0);
    });

    it('trackerGroups has 8 built-in groups', () => {
      const defaults = TrackerEnginePlugin.DEFAULT_SETTINGS;
      expect(defaults.trackerGroups).toBeDefined();
      expect(defaults.trackerGroups.length).toBe(8);
    });
  });
});
