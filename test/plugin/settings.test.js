// @ts-check
import { describe, it, expect } from 'vitest';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
} from '../../src/plugin/settings.js';

/**
 * Creates a mock plugin with loadData/saveData.
 * @param {any} [savedData] — data to return from loadData
 * @returns {{ loadData: () => Promise<any>, saveData: (data: any) => Promise<void>, _savedData: any }}
 */
function createMockPlugin(savedData = null) {
  let _saved = savedData;
  return {
    async loadData() {
      return _saved;
    },
    async saveData(data) {
      _saved = data;
    },
    get _savedData() {
      return _saved;
    },
  };
}

describe('settings', () => {
  describe('DEFAULT_SETTINGS', () => {
    it('is a frozen object', () => {
      expect(Object.isFrozen(DEFAULT_SETTINGS)).toBe(true);
    });

    it('contains all expected general settings', () => {
      expect(DEFAULT_SETTINGS).toHaveProperty('debugLogging', false);
      expect(DEFAULT_SETTINGS).toHaveProperty('themeMode', 'auto');
      expect(DEFAULT_SETTINGS).toHaveProperty('engineLogLevel', 'warn');
    });

    it('contains all expected tracker settings', () => {
      expect(DEFAULT_SETTINGS).toHaveProperty('trackerBasePath', 'Tracker');
      expect(DEFAULT_SETTINGS).toHaveProperty('fileClassPath', 'Class');
      expect(DEFAULT_SETTINGS).toHaveProperty('recentDaysCount', 7);
      expect(DEFAULT_SETTINGS).toHaveProperty('cannabisCapGrams', 28);
    });

    it('contains all expected dashboard settings', () => {
      expect(DEFAULT_SETTINGS).toHaveProperty('defaultLens', 'reflect');
      expect(DEFAULT_SETTINGS).toHaveProperty('showCompletionBadge', true);
      expect(DEFAULT_SETTINGS).toHaveProperty('insightsLookbackDays', 30);
      expect(DEFAULT_SETTINGS).toHaveProperty('mobileCompactMode', false);
    });

    it('contains all expected advanced settings', () => {
      expect(DEFAULT_SETTINGS).toHaveProperty('configPath', '#type/tracker-config');
      expect(DEFAULT_SETTINGS).toHaveProperty('settingsPath', 'Settings/Tracker Settings');
      expect(DEFAULT_SETTINGS).toHaveProperty('widgetConfigs');
      expect(DEFAULT_SETTINGS).toHaveProperty('enableAutoRefresh', true);
      expect(DEFAULT_SETTINGS).toHaveProperty('autoRefreshInterval', 300);
    });

    it('has between 15 and 25 keys', () => {
      const keys = Object.keys(DEFAULT_SETTINGS);
      expect(keys.length).toBeGreaterThanOrEqual(15);
      expect(keys.length).toBeLessThanOrEqual(25);
    });

    it('widgetConfigs defaults to an empty object', () => {
      expect(DEFAULT_SETTINGS.widgetConfigs).toEqual({});
    });
  });

  describe('loadSettings', () => {
    it('returns defaults when loadData returns null', async () => {
      const plugin = createMockPlugin(null);
      const settings = await loadSettings(plugin);
      expect(settings).toEqual(DEFAULT_SETTINGS);
    });

    it('returns defaults when loadData returns undefined', async () => {
      const plugin = createMockPlugin(undefined);
      const settings = await loadSettings(plugin);
      expect(settings).toEqual(DEFAULT_SETTINGS);
    });

    it('returns defaults when loadData returns an empty object', async () => {
      const plugin = createMockPlugin({});
      const settings = await loadSettings(plugin);
      expect(settings).toEqual(DEFAULT_SETTINGS);
    });

    it('overrides only the provided keys (partial data)', async () => {
      const plugin = createMockPlugin({ debugLogging: true });
      const settings = await loadSettings(plugin);
      expect(settings.debugLogging).toBe(true);
      expect(settings.themeMode).toBe('auto');
      expect(settings.trackerBasePath).toBe('Tracker');
    });

    it('handles corrupt data — string', async () => {
      const plugin = createMockPlugin('corrupt');
      const settings = await loadSettings(plugin);
      expect(settings).toEqual(DEFAULT_SETTINGS);
    });

    it('handles corrupt data — number', async () => {
      const plugin = createMockPlugin(42);
      const settings = await loadSettings(plugin);
      expect(settings).toEqual(DEFAULT_SETTINGS);
    });

    it('handles corrupt data — boolean', async () => {
      const plugin = createMockPlugin(true);
      const settings = await loadSettings(plugin);
      expect(settings).toEqual(DEFAULT_SETTINGS);
    });

    it('handles corrupt data — array', async () => {
      const plugin = createMockPlugin([1, 2, 3]);
      const settings = await loadSettings(plugin);
      expect(settings).toEqual(DEFAULT_SETTINGS);
    });

    it('deep merges widgetConfigs with defaults', async () => {
      const plugin = createMockPlugin({
        widgetConfigs: { moodChart: { enabled: true } },
      });
      const settings = await loadSettings(plugin);
      expect(settings.widgetConfigs).toEqual({
        moodChart: { enabled: true },
      });
    });

    it('preserves other keys when widgetConfigs is provided', async () => {
      const plugin = createMockPlugin({
        widgetConfigs: { sleep: { colour: 'blue' } },
        debugLogging: true,
      });
      const settings = await loadSettings(plugin);
      expect(settings.widgetConfigs).toEqual({ sleep: { colour: 'blue' } });
      expect(settings.debugLogging).toBe(true);
      expect(settings.themeMode).toBe('auto');
    });

    it('returns a new object (not DEFAULT_SETTINGS reference)', async () => {
      const plugin = createMockPlugin(null);
      const settings = await loadSettings(plugin);
      expect(settings).not.toBe(DEFAULT_SETTINGS);
    });
  });

  describe('saveSettings', () => {
    it('calls plugin.saveData with the provided settings', async () => {
      const plugin = createMockPlugin();
      const settings = { ...DEFAULT_SETTINGS, debugLogging: true };
      await saveSettings(plugin, settings);
      expect(plugin._savedData).toEqual(settings);
    });

    it('persists settings for round-trip', async () => {
      const plugin = createMockPlugin();
      const custom = {
        ...DEFAULT_SETTINGS,
        debugLogging: true,
        themeMode: 'dark',
        cannabisCapGrams: 14,
      };
      await saveSettings(plugin, custom);
      const loaded = await loadSettings(plugin);
      expect(loaded.debugLogging).toBe(true);
      expect(loaded.themeMode).toBe('dark');
      expect(loaded.cannabisCapGrams).toBe(14);
    });

    it('round-trip preserves all default keys', async () => {
      const plugin = createMockPlugin();
      await saveSettings(plugin, { ...DEFAULT_SETTINGS });
      const loaded = await loadSettings(plugin);
      expect(Object.keys(loaded).sort()).toEqual(
        Object.keys(DEFAULT_SETTINGS).sort(),
      );
    });

    it('round-trip with widgetConfigs deep merge', async () => {
      const plugin = createMockPlugin();
      const custom = {
        ...DEFAULT_SETTINGS,
        widgetConfigs: { moodChart: { enabled: true, colour: 'green' } },
      };
      await saveSettings(plugin, custom);
      const loaded = await loadSettings(plugin);
      expect(loaded.widgetConfigs).toEqual({
        moodChart: { enabled: true, colour: 'green' },
      });
    });
  });
});
