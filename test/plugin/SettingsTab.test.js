// @ts-check

import { describe, it, expect, vi } from 'vitest';
import { Setting } from './mocks/ObsidianMock.js';
import { DEFAULT_SETTINGS } from '../../src/plugin/settings.js';
import { SettingsTab } from '../../src/plugin/SettingsTab.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Number of renderable settings (excludes widgetConfigs — an object). */
const SETTING_COUNT = Object.keys(DEFAULT_SETTINGS).length - 1;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Create a SettingsTab with a mocked plugin for testing.
 * The mock Setting is injected via constructor opts.
 *
 * @param {Object} [overrides] — settings overrides applied over DEFAULT_SETTINGS
 * @param {Object} [extras] — extra plugin properties (e.g. saveData, settings)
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
    it('renders 4 section headings as <h3> elements', () => {
      const { tab } = createTab();
      tab.display();

      const headings = tab.containerEl.querySelectorAll('h3');
      expect(headings).toHaveLength(4);
      expect(headings[0].textContent).toBe('General');
      expect(headings[1].textContent).toBe('Trackers');
      expect(headings[2].textContent).toBe('Dashboard');
      expect(headings[3].textContent).toBe('Advanced');
    });

    it('creates a Setting for each DEFAULT_SETTINGS key (excluding widgetConfigs)', () => {
      const setNameSpy = vi.spyOn(Setting.prototype, 'setName');
      const { tab } = createTab();
      tab.display();

      // Every Setting calls setName as part of its chain, so call count
      // equals the number of Setting instances created.
      expect(setNameSpy).toHaveBeenCalledTimes(SETTING_COUNT);
      setNameSpy.mockRestore();
    });

    it('sets the correct name for each setting via setName', () => {
      const setNameSpy = vi.spyOn(Setting.prototype, 'setName');
      const { tab } = createTab();
      tab.display();

      const expectedNames = [
        // General
        'Debug Logging',
        'Theme Mode',
        'Engine Log Level',
        // Trackers
        'Tracker Base Path',
        'File Class Path',
        'Recent Days Count',
        'Cannabis Cap (grams)',
        // Dashboard
        'Default Lens',
        'Show Completion Badge',
        'Insights Lookback Days',
        'Mobile Compact Mode',
        // Advanced
        'Config Path',
        'Settings Path',
        'Enable Auto Refresh',
        'Auto Refresh Interval (s)',
      ];

      const actualNames = setNameSpy.mock.calls.map((c) => c[0]);
      expect(actualNames).toEqual(expectedNames);
      setNameSpy.mockRestore();
    });

    it('sets the correct description for each setting via setDesc', () => {
      const setDescSpy = vi.spyOn(Setting.prototype, 'setDesc');
      const { tab } = createTab();
      tab.display();

      const expectedDescs = [
        'Enable verbose debug logging to the console',
        'Colour theme preference for the dashboard',
        'Verbosity of internal engine logging',
        'Base vault path for tracker notes',
        'Path for file class definitions',
        'Number of recent days to display',
        'Monthly cannabis consumption cap in grams',
        'Default view lens for the tracker dashboard',
        'Display a completion badge on the dashboard',
        'Number of days to look back for trend insights',
        'Use a compact layout when viewed on mobile devices',
        'Query path for tracker config notes (e.g. #type/tracker-config)',
        'Vault path for the tracker settings note',
        'Automatically refresh widget data on a timer',
        'Interval in seconds between auto-refresh cycles',
      ];

      const actualDescs = setDescSpy.mock.calls.map((c) => c[0]);
      expect(actualDescs).toEqual(expectedDescs);
      setDescSpy.mockRestore();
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

      // themeMode, engineLogLevel, defaultLens
      expect(addDropdownSpy).toHaveBeenCalledTimes(3);
      addDropdownSpy.mockRestore();
    });

    it('uses addText for text/path/number settings', () => {
      const addTextSpy = vi.spyOn(Setting.prototype, 'addText');
      const { tab } = createTab();
      tab.display();

      // trackerBasePath, fileClassPath, recentDaysCount, cannabisCapGrams,
      // insightsLookbackDays, configPath, settingsPath, autoRefreshInterval
      expect(addTextSpy).toHaveBeenCalledTimes(8);
      addTextSpy.mockRestore();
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

      // Third dropdown is defaultLens
      const dropdownCb = addDropdownSpy.mock.calls[2][0];
      const mockDropdown = createMockDropdown();
      dropdownCb(mockDropdown);

      expect(mockDropdown.addOption).toHaveBeenCalledTimes(4);
      expect(mockDropdown.addOption).toHaveBeenCalledWith('reflect', 'Reflect');
      expect(mockDropdown.addOption).toHaveBeenCalledWith('history', 'History');
      expect(mockDropdown.addOption).toHaveBeenCalledWith('day', 'Day');
      expect(mockDropdown.addOption).toHaveBeenCalledWith('week', 'Week');
      addDropdownSpy.mockRestore();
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

      // First text is trackerBasePath
      const textCb = addTextSpy.mock.calls[0][0];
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
