// @ts-check

import { describe, it, expect, vi } from 'vitest';
import { Setting } from './mocks/ObsidianMock.js';
import { DEFAULT_SETTINGS } from '../../src/plugin/settings.js';
import { SettingsTab, SETTING_META } from '../../src/plugin/SettingsTab.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Create a SettingsTab with a mocked plugin for testing.
 * The mock Setting is injected via constructor opts.
 *
 * @param {Object} [overrides] - settings overrides applied over DEFAULT_SETTINGS
 * @param {Object} [extras] - extra plugin properties (e.g. saveData, settings)
 * @returns {{ tab: SettingsTab, plugin: { _settings: Object, saveData: ReturnType<typeof vi.fn>, settings?: Object }, app: Object }}
 */
function createTab(overrides = {}, extras = {}) {
  const plugin = {
    _settings: { ...DEFAULT_SETTINGS, ...overrides },
    saveData: vi.fn(),
    ...extras,
  };
  const app = {};
  const tab = new SettingsTab(app, plugin, { Setting });
  return { tab, plugin, app };
}

/**
 * Build a mock toggle component for testing onChange wiring.
 *
 * @returns {Object}
 */
function createMockToggle() {
  /** @type {(val: boolean) => void} */
  let _onChangeCb = () => {};
  return {
    setValue: vi.fn(function () { return this; }),
    onChange: vi.fn(function (cb) { _onChangeCb = cb; return this; }),
    triggerChange(val) { _onChangeCb(val); },
  };
}

/**
 * Build a mock dropdown component for testing option registration and onChange.
 *
 * @returns {Object}
 */
function createMockDropdown() {
  /** @type {(val: string) => void} */
  let _onChangeCb = () => {};
  return {
    addOption: vi.fn(function () { return this; }),
    setValue: vi.fn(function () { return this; }),
    onChange: vi.fn(function (cb) { _onChangeCb = cb; return this; }),
    triggerChange(val) { _onChangeCb(val); },
  };
}

/**
 * Build a mock text component for testing onChange wiring.
 *
 * @returns {Object}
 */
function createMockText() {
  /** @type {(val: string) => void} */
  let _onChangeCb = () => {};
  return {
    setValue: vi.fn(function () { return this; }),
    onChange: vi.fn(function (cb) { _onChangeCb = cb; return this; }),
    triggerChange(val) { _onChangeCb(val); },
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('SettingsTab', () => {
  // ─── Construction ──────────────────────────────────────────────────────────

  describe('construction', () => {
    it('stores app and plugin references', () => {
      const { tab, plugin, app } = createTab();
      expect(tab.app).toBe(app);
      expect(tab.plugin).toBe(plugin);
    });

    it('has a containerEl DOM element', () => {
      const { tab } = createTab();
      expect(tab.containerEl).toBeInstanceOf(HTMLElement);
    });

    it('stores the injected Setting class', () => {
      const { tab } = createTab();
      expect(tab._Setting).toBe(Setting);
    });
  });

  // ─── Display — structure ───────────────────────────────────────────────────

  describe('display — structure', () => {
    it('renders 12 section headings as <h3> elements', () => {
      const { tab } = createTab();
      tab.display();

      const containerEl = tab.containerEl;
      if (!containerEl) throw new Error('containerEl missing');
      const headings = containerEl.querySelectorAll('h3');
      expect(headings).toHaveLength(12);
      expect(headings[0].textContent).toBe('General');
      expect(headings[1].textContent).toBe('Caffeine Content');
      expect(headings[2].textContent).toBe('Trackers');
      expect(headings[3].textContent).toBe('Capacity Thresholds');
      expect(headings[4].textContent).toBe('Snapshot Thresholds');
      expect(headings[5].textContent).toBe('Hydration');
      expect(headings[6].textContent).toBe('Weekly Thresholds');
      expect(headings[7].textContent).toBe('Exercise & Metabolism');
      expect(headings[8].textContent).toBe('Tracker Configs');
      expect(headings[9].textContent).toBe('Tracker Groups');
      expect(headings[10].textContent).toBe('Dashboard');
      expect(headings[11].textContent).toBe('Advanced');
    });

    it('creates a Setting for each DEFAULT_SETTINGS key (excluding widgetConfigs and trackerConfigs)', () => {
      const setNameSpy = vi.spyOn(Setting.prototype, 'setName');
      const { tab } = createTab();
      tab.display();

      // Every Setting calls setName as part of its chain, so call count
      // equals the number of Setting instances created.
      const renderableCount = Object.keys(SETTING_META).length;
      expect(setNameSpy).toHaveBeenCalledTimes(renderableCount);
      setNameSpy.mockRestore();
    });

    it('reads settings from plugin._settings when plugin.settings is absent', () => {
      const addToggleSpy = vi.spyOn(Setting.prototype, 'addToggle');
      const { tab } = createTab({ debugLogging: true });
      tab.display();

      // First toggle is debugLogging — the callback should setValue(true)
      const toggleCb = addToggleSpy.mock.calls[0][0];
      const mockToggle = createMockToggle();
      toggleCb(mockToggle);
      expect(mockToggle.setValue).toHaveBeenCalledWith(true);

      addToggleSpy.mockRestore();
    });
  });

  // ─── Display — control types ───────────────────────────────────────────────

  describe('display — control types', () => {
    it('uses addToggle for boolean settings', () => {
      const addToggleSpy = vi.spyOn(Setting.prototype, 'addToggle');
      const { tab } = createTab();
      tab.display();

      // debugLogging, showCompletionBadge, mobileCompactMode, enableAutoRefresh
      expect(addToggleSpy).toHaveBeenCalledTimes(4);
      addToggleSpy.mockRestore();
    });

    it('uses addDropdown for dropdown settings', () => {
      const addDropdownSpy = vi.spyOn(Setting.prototype, 'addDropdown');
      const { tab } = createTab();
      tab.display();

      // themeMode, engineLogLevel, locale, entryMode, defaultLens
      expect(addDropdownSpy).toHaveBeenCalledTimes(5);
      addDropdownSpy.mockRestore();
    });

    it('registers dropdown options for themeMode', () => {
      const addDropdownSpy = vi.spyOn(Setting.prototype, 'addDropdown');
      const { tab } = createTab();
      tab.display();

      // First dropdown is themeMode
      const dropdownCb = addDropdownSpy.mock.calls[0][0];
      const mockDropdown = createMockDropdown();
      dropdownCb(mockDropdown);

      expect(mockDropdown.addOption).toHaveBeenCalledTimes(3);
      expect(mockDropdown.addOption).toHaveBeenCalledWith('auto', 'Auto');
      expect(mockDropdown.addOption).toHaveBeenCalledWith('light', 'Light');
      expect(mockDropdown.addOption).toHaveBeenCalledWith('dark', 'Dark');
      addDropdownSpy.mockRestore();
    });

    it('registers dropdown options for engineLogLevel', () => {
      const addDropdownSpy = vi.spyOn(Setting.prototype, 'addDropdown');
      const { tab } = createTab();
      tab.display();

      // Second dropdown is engineLogLevel
      const dropdownCb = addDropdownSpy.mock.calls[1][0];
      const mockDropdown = createMockDropdown();
      dropdownCb(mockDropdown);

      expect(mockDropdown.addOption).toHaveBeenCalledTimes(4);
      expect(mockDropdown.addOption).toHaveBeenCalledWith('debug', 'Debug');
      expect(mockDropdown.addOption).toHaveBeenCalledWith('info', 'Info');
      expect(mockDropdown.addOption).toHaveBeenCalledWith('warn', 'Warn');
      expect(mockDropdown.addOption).toHaveBeenCalledWith('error', 'Error');
      addDropdownSpy.mockRestore();
    });

    it('registers dropdown options for defaultLens', () => {
      const addDropdownSpy = vi.spyOn(Setting.prototype, 'addDropdown');
      const { tab } = createTab();
      tab.display();

      // Fifth dropdown is defaultLens (after locale)
      const dropdownCb = addDropdownSpy.mock.calls[4][0];
      const mockDropdown = createMockDropdown();
      dropdownCb(mockDropdown);

      expect(mockDropdown.addOption).toHaveBeenCalledTimes(4);
      expect(mockDropdown.addOption).toHaveBeenCalledWith('reflect', 'Reflect');
      expect(mockDropdown.addOption).toHaveBeenCalledWith('history', 'History');
      expect(mockDropdown.addOption).toHaveBeenCalledWith('day', 'Day');
      expect(mockDropdown.addOption).toHaveBeenCalledWith('week', 'Week');
      addDropdownSpy.mockRestore();
    });

    it('registers dropdown options for entryMode', () => {
      const addDropdownSpy = vi.spyOn(Setting.prototype, 'addDropdown');
      const { tab } = createTab();
      tab.display();

      // Fourth dropdown is entryMode (after locale)
      const dropdownCb = addDropdownSpy.mock.calls[3][0];
      const mockDropdown = createMockDropdown();
      dropdownCb(mockDropdown);

      expect(mockDropdown.addOption).toHaveBeenCalledTimes(2);
      expect(mockDropdown.addOption).toHaveBeenCalledWith('modal', 'Modal');
      expect(mockDropdown.addOption).toHaveBeenCalledWith('lens', 'Lens (coming soon)');
      addDropdownSpy.mockRestore();
    });
  });

  // ─── Setting metadata ─────────────────────────────────────────────────────

  describe('setting metadata', () => {
    describe('General', () => {
      it('debugLogging', () => {
        expect(SETTING_META.debugLogging).toMatchObject({
          section: 'General',
          name: 'Debug Logging',
          desc: 'Enable verbose debug logging to the console',
          type: 'toggle',
        });
      });

      it('themeMode', () => {
        expect(SETTING_META.themeMode).toMatchObject({
          section: 'General',
          name: 'Theme Mode',
          desc: 'Colour theme preference for the dashboard',
          type: 'dropdown',
          options: { auto: 'Auto', light: 'Light', dark: 'Dark' },
        });
      });

      it('engineLogLevel', () => {
        expect(SETTING_META.engineLogLevel).toMatchObject({
          section: 'General',
          name: 'Engine Log Level',
          desc: 'Verbosity of internal engine logging',
          type: 'dropdown',
          options: { debug: 'Debug', info: 'Info', warn: 'Warn', error: 'Error' },
        });
      });
    });

    describe('Trackers', () => {
      it('trackerBasePath', () => {
        expect(SETTING_META.trackerBasePath).toMatchObject({
          section: 'Trackers',
          name: 'Tracker Base Path',
          desc: 'Base vault path for tracker notes',
          type: 'text',
        });
      });

      it('fileClassPath', () => {
        expect(SETTING_META.fileClassPath).toMatchObject({
          section: 'Trackers',
          name: 'File Class Path',
          desc: 'Path for file class definitions',
          type: 'text',
        });
      });

      it('recentDaysCount', () => {
        expect(SETTING_META.recentDaysCount).toMatchObject({
          section: 'Trackers',
          name: 'Recent Days Count',
          desc: 'Number of recent days to display',
          type: 'text',
        });
      });

      it('cannabisCapGrams', () => {
        expect(SETTING_META.cannabisCapGrams).toMatchObject({
          section: 'Trackers',
          name: 'Cannabis Cap (grams)',
          desc: 'Monthly cannabis consumption cap in grams',
          type: 'text',
        });
      });
    });

    describe('Capacity Thresholds', () => {
      it('capacity_shortSleepH', () => {
        expect(SETTING_META.capacity_shortSleepH).toMatchObject({
          section: 'Capacity Thresholds',
          name: 'Short Sleep (hours)',
          desc: 'Sleep at or under this many hours is flagged as short sleep',
          type: 'text',
        });
      });

      it('capacity_heavyCannabis', () => {
        expect(SETTING_META.capacity_heavyCannabis).toMatchObject({
          section: 'Capacity Thresholds',
          name: 'Heavy Cannabis (sessions)',
          desc: 'Prior-day cannabis session count threshold for heavy-load flag',
          type: 'text',
        });
      });

      it('capacity_heavyNicotine', () => {
        expect(SETTING_META.capacity_heavyNicotine).toMatchObject({
          section: 'Capacity Thresholds',
          name: 'Heavy Nicotine (uses)',
          desc: 'Prior-day nicotine use count threshold for heavy-load flag',
          type: 'text',
        });
      });

      it('capacity_energyDip', () => {
        expect(SETTING_META.capacity_energyDip).toMatchObject({
          section: 'Capacity Thresholds',
          name: 'Energy Dip',
          desc: "Today's energy must be this far below baseline to flag an energy dip",
          type: 'text',
        });
      });

      it('capacity_historyDays', () => {
        expect(SETTING_META.capacity_historyDays).toMatchObject({
          section: 'Capacity Thresholds',
          name: 'Capacity History (days)',
          desc: 'Number of days to include in the capacity history view',
          type: 'text',
        });
      });
    });

    describe('Snapshot Thresholds', () => {
      it('snapshot_tdee', () => {
        expect(SETTING_META.snapshot_tdee).toMatchObject({
          section: 'Snapshot Thresholds',
          name: 'TDEE (calories)',
          desc: 'Estimated total daily energy expenditure in calories',
          type: 'text',
        });
      });

      it('snapshot_sleepThreshold', () => {
        expect(SETTING_META.snapshot_sleepThreshold).toMatchObject({
          section: 'Snapshot Thresholds',
          name: 'Sleep Target (hours)',
          desc: 'Minimum hours of sleep to meet the daily target',
          type: 'text',
        });
      });

      it('snapshot_hydrationMl', () => {
        expect(SETTING_META.snapshot_hydrationMl).toMatchObject({
          section: 'Snapshot Thresholds',
          name: 'Hydration Target (ml)',
          desc: 'Daily hydration goal in millilitres',
          type: 'text',
        });
      });
    });

    describe('Weekly Thresholds', () => {
      it('weeklyReview_predWindowDays', () => {
        expect(SETTING_META.weeklyReview_predWindowDays).toMatchObject({
          section: 'Weekly Thresholds',
          name: 'Prediction Window (days)',
          desc: 'Lookback window for recent-mean predictions in weekly review',
          type: 'text',
        });
      });

      it('weeklyReview_predMinN', () => {
        expect(SETTING_META.weeklyReview_predMinN).toMatchObject({
          section: 'Weekly Thresholds',
          name: 'Prediction Min Samples',
          desc: 'Minimum data points required before generating a prediction',
          type: 'text',
        });
      });

      it('weeklyReview_minEnergyDays', () => {
        expect(SETTING_META.weeklyReview_minEnergyDays).toMatchObject({
          section: 'Weekly Thresholds',
          name: 'Min Energy Days',
          desc: 'Minimum days with energy data to report a trend figure',
          type: 'text',
        });
      });

      it('weeklyReview_minSleepNights', () => {
        expect(SETTING_META.weeklyReview_minSleepNights).toMatchObject({
          section: 'Weekly Thresholds',
          name: 'Min Sleep Nights',
          desc: 'Minimum nights with sleep data to report a sleep trend figure',
          type: 'text',
        });
      });
    });

    describe('Dashboard', () => {
      it('defaultLens', () => {
        expect(SETTING_META.defaultLens).toMatchObject({
          section: 'Dashboard',
          name: 'Default Lens',
          desc: 'Default view lens for the tracker dashboard',
          type: 'dropdown',
          options: { reflect: 'Reflect', history: 'History', day: 'Day', week: 'Week' },
        });
      });

      it('showCompletionBadge', () => {
        expect(SETTING_META.showCompletionBadge).toMatchObject({
          section: 'Dashboard',
          name: 'Show Completion Badge',
          desc: 'Display a completion badge on the dashboard',
          type: 'toggle',
        });
      });

      it('insightsLookbackDays', () => {
        expect(SETTING_META.insightsLookbackDays).toMatchObject({
          section: 'Dashboard',
          name: 'Insights Lookback Days',
          desc: 'Number of days to look back for trend insights',
          type: 'text',
        });
      });

      it('mobileCompactMode', () => {
        expect(SETTING_META.mobileCompactMode).toMatchObject({
          section: 'Dashboard',
          name: 'Mobile Compact Mode',
          desc: 'Use a compact layout when viewed on mobile devices',
          type: 'toggle',
        });
      });
    });

    describe('Advanced', () => {
      it('settingsPath', () => {
        expect(SETTING_META.settingsPath).toMatchObject({
          section: 'Advanced',
          name: 'Settings Path',
          desc: 'Vault path for the tracker settings note',
          type: 'text',
        });
      });

      it('enableAutoRefresh', () => {
        expect(SETTING_META.enableAutoRefresh).toMatchObject({
          section: 'Advanced',
          name: 'Enable Auto Refresh',
          desc: 'Automatically refresh widget data on a timer',
          type: 'toggle',
        });
      });

      it('autoRefreshInterval', () => {
        expect(SETTING_META.autoRefreshInterval).toMatchObject({
          section: 'Advanced',
          name: 'Auto Refresh Interval (s)',
          desc: 'Interval in seconds between auto-refresh cycles',
          type: 'text',
        });
      });
    });
  });

  // ─── Display — change handler wiring ───────────────────────────────────────

  describe('display — onChange', () => {
    it('calls plugin.saveData when a toggle is changed', () => {
      const addToggleSpy = vi.spyOn(Setting.prototype, 'addToggle');
      const { tab, plugin } = createTab({ debugLogging: false });
      tab.display();

      // First addToggle call is for debugLogging
      const toggleCb = addToggleSpy.mock.calls[0][0];
      const mockToggle = createMockToggle();
      toggleCb(mockToggle);

      // Simulate toggling the value to true
      mockToggle.triggerChange(true);

      expect(plugin.saveData).toHaveBeenCalledWith(
        expect.objectContaining({ debugLogging: true }),
      );
      addToggleSpy.mockRestore();
    });

    it('calls plugin.saveData when a dropdown value is changed', () => {
      const addDropdownSpy = vi.spyOn(Setting.prototype, 'addDropdown');
      const { tab, plugin } = createTab({ themeMode: 'auto' });
      tab.display();

      // First dropdown is themeMode
      const dropdownCb = addDropdownSpy.mock.calls[0][0];
      const mockDropdown = createMockDropdown();
      dropdownCb(mockDropdown);

      // Simulate changing the value to 'dark'
      mockDropdown.triggerChange('dark');

      expect(plugin.saveData).toHaveBeenCalledWith(
        expect.objectContaining({ themeMode: 'dark' }),
      );
      addDropdownSpy.mockRestore();
    });

    it('calls plugin.saveData when a text value is changed', () => {
      const addTextSpy = vi.spyOn(Setting.prototype, 'addText');
      const { tab, plugin } = createTab({ trackerBasePath: 'Tracker' });
      tab.display();

      // trackerBasePath is the second text control after caffeineMg
      const textCb = addTextSpy.mock.calls[1][0];
      const mockText = createMockText();
      textCb(mockText);

      // Simulate changing the value
      mockText.triggerChange('Health');

      expect(plugin.saveData).toHaveBeenCalledWith(
        expect.objectContaining({ trackerBasePath: 'Health' }),
      );
      addTextSpy.mockRestore();
    });

    it('uses plugin.saveSettings when available instead of saveData', () => {
      const saveSettings = vi.fn();
      const { tab } = createTab({}, { saveSettings });

      const addToggleSpy = vi.spyOn(Setting.prototype, 'addToggle');
      tab.display();

      const toggleCb = addToggleSpy.mock.calls[0][0];
      const mockToggle = createMockToggle();
      toggleCb(mockToggle);

      mockToggle.triggerChange(true);

      expect(saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({ debugLogging: true }),
      );
      addToggleSpy.mockRestore();
    });
  });

  // ─── Display — reads from the right settings source ────────────────────────

  describe('display — settings source', () => {
    it('prefers plugin.settings over plugin._settings', () => {
      const plugin = {
        _settings: { ...DEFAULT_SETTINGS, debugLogging: false },
        settings: { ...DEFAULT_SETTINGS, debugLogging: true },
        saveData: vi.fn(),
      };
      const tab = new SettingsTab({}, plugin, { Setting });

      const addToggleSpy = vi.spyOn(Setting.prototype, 'addToggle');
      tab.display();

      // First toggle is debugLogging — should use plugin.settings value
      const toggleCb = addToggleSpy.mock.calls[0][0];
      const mockToggle = createMockToggle();
      toggleCb(mockToggle);
      expect(mockToggle.setValue).toHaveBeenCalledWith(true);

      addToggleSpy.mockRestore();
    });

    it('falls back to DEFAULT_SETTINGS when neither plugin.settings nor _settings has the key', () => {
      const plugin = {
        _settings: {},
        saveData: vi.fn(),
      };
      const tab = new SettingsTab({}, plugin, { Setting });

      const addToggleSpy = vi.spyOn(Setting.prototype, 'addToggle');
      tab.display();

      // First toggle is debugLogging — should fall back to DEFAULT_SETTINGS (false)
      const toggleCb = addToggleSpy.mock.calls[0][0];
      const mockToggle = createMockToggle();
      toggleCb(mockToggle);
      expect(mockToggle.setValue).toHaveBeenCalledWith(false);

      addToggleSpy.mockRestore();
    });

    it('works when both plugin.settings and plugin._settings are absent', () => {
      const plugin = { saveData: vi.fn() };
      const tab = new SettingsTab({}, plugin, { Setting });

      expect(() => tab.display()).not.toThrow();
    });
  });
});
