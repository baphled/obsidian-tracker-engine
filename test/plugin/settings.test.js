// @ts-check
import { describe, it, expect } from 'vitest';
import {
  DEFAULT_SETTINGS,
  EXAMPLE_TRACKER_IDS,
  loadSettings,
  pruneExampleTrackers,
  saveSettings,
  seedPersonalConfigs,
} from '../../src/plugin/settings.js';
import { PERSONAL_SETTINGS_SEED, seedPersonalSettings } from '../../src/personal/settings.js';
import { PERSONAL_TRACKER_DEFINITIONS } from '../../src/plugin/capture/personal-tracker-definitions.js';

/**
 * Expected tracker configs after loadSettings() on first load / corrupt data:
 * generic shipping defaults plus the seeded personal tracker definitions
 * (see seedPersonalConfigs in src/plugin/settings.js).
 */
const SEEDED_DEFAULT_TRACKER_CONFIGS = seedPersonalConfigs(DEFAULT_SETTINGS).trackerConfigs;
/** Personal-key view of the defaults: seedPersonalSettings(DEFAULT_SETTINGS). */
const SEEDED = seedPersonalSettings(DEFAULT_SETTINGS);

/**
 * Creates a mock plugin with loadData/saveData.
 * @param {any} [savedData] - data to return from loadData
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

    describe('General', () => {
      it('debugLogging defaults to false', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('debugLogging', false);
      });

      it('themeMode defaults to auto', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('themeMode', 'auto');
      });

      it('engineLogLevel defaults to warn', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('engineLogLevel', 'warn');
      });
    });

    describe('Trackers', () => {
      it('trackerBasePath defaults to Tracker', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('trackerBasePath', 'Tracker');
      });

      it('fileClassPath defaults to Class', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('fileClassPath', 'Class');
      });

      it('recentDaysCount defaults to 7', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('recentDaysCount', 7);
      });

      it('cannabisCapGrams defaults to 28 (personal seed)', () => {
        expect(SEEDED).toHaveProperty('cannabisCapGrams', 28);
        expect(DEFAULT_SETTINGS).not.toHaveProperty('cannabisCapGrams');
      });

      it('entryMode defaults to modal', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('entryMode', 'modal');
      });
    });

    describe('Dashboard', () => {
      it('defaultLens defaults to reflect', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('defaultLens', 'reflect');
      });

      it('showCompletionBadge defaults to true', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('showCompletionBadge', true);
      });

      it('insightsLookbackDays defaults to 30', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('insightsLookbackDays', 30);
      });

      it('mobileCompactMode defaults to false', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('mobileCompactMode', false);
      });
    });

    describe('Advanced', () => {
      it('settingsPath defaults to Settings/Tracker Settings', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('settingsPath', 'Settings/Tracker Settings');
      });

      it('widgetConfigs defaults to an empty object', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('widgetConfigs');
        expect(DEFAULT_SETTINGS.widgetConfigs).toEqual({});
      });

      it('enableAutoRefresh defaults to true', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('enableAutoRefresh', true);
      });

      it('autoRefreshInterval defaults to 300', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('autoRefreshInterval', 300);
      });
    });

    describe('Tracker Configs', () => {
      it('trackerConfigs is empty — only seeded personal definitions exist', () => {
        expect(DEFAULT_SETTINGS).toHaveProperty('trackerConfigs');
        expect(DEFAULT_SETTINGS.trackerConfigs).toEqual({});
      });

      it('no example tracker IDs remain in defaults', () => {
        for (const tag of EXAMPLE_TRACKER_IDS) {
          expect(DEFAULT_SETTINGS.trackerConfigs).not.toHaveProperty(tag);
        }
      });

      it('generic defaults contain no personal vault paths', () => {
        const folders = Object.values(DEFAULT_SETTINGS.trackerConfigs)
          .map((c) => c.folder)
          .join('\n');
        expect(folders).not.toContain('1. Projects/Personal Development/');
      });

      it('user can add custom trackers', () => {
        // This is just verifying the structure allows additions
        expect(typeof DEFAULT_SETTINGS.trackerConfigs).toBe('object');
      });
    });

    describe('Capacity Thresholds', () => {
      it('capacity_shortSleepH defaults to 6.5', () => {
        expect(SEEDED).toHaveProperty('capacity_shortSleepH', 6.5);
      });

      it('capacity_heavyCannabis defaults to 18', () => {
        expect(SEEDED).toHaveProperty('capacity_heavyCannabis', 18);
      });

      it('capacity_heavyNicotine defaults to 12', () => {
        expect(SEEDED).toHaveProperty('capacity_heavyNicotine', 12);
      });

      it('capacity_energyDip defaults to 2', () => {
        expect(SEEDED).toHaveProperty('capacity_energyDip', 2);
      });

      it('capacity_historyDays defaults to 28', () => {
        expect(SEEDED).toHaveProperty('capacity_historyDays', 28);
      });
    });

    describe('Snapshot Thresholds', () => {
      it('snapshot_tdee defaults to 2650', () => {
        expect(SEEDED).toHaveProperty('snapshot_tdee', 2650);
      });

      it('snapshot_sleepThreshold defaults to 7', () => {
        expect(SEEDED).toHaveProperty('snapshot_sleepThreshold', 7);
      });

      it('snapshot_hydrationMl defaults to 2000', () => {
        expect(SEEDED).toHaveProperty('snapshot_hydrationMl', 2000);
      });
    });

    describe('Weekly Thresholds', () => {
      it('weeklyReview_predWindowDays defaults to 7', () => {
        expect(SEEDED).toHaveProperty('weeklyReview_predWindowDays', 7);
      });

      it('weeklyReview_predMinN defaults to 2', () => {
        expect(SEEDED).toHaveProperty('weeklyReview_predMinN', 2);
      });

      it('weeklyReview_minEnergyDays defaults to 1', () => {
        expect(SEEDED).toHaveProperty('weeklyReview_minEnergyDays', 1);
      });

      it('weeklyReview_minSleepNights defaults to 1', () => {
        expect(SEEDED).toHaveProperty('weeklyReview_minSleepNights', 1);
      });
    });

  });

  describe('seedPersonalSettings', () => {
    it('persisted user value wins over the seed', () => {
      const seeded = seedPersonalSettings({ debugLogging: false }, { cannabisCapGrams: 14, capacity_shortSleepH: 5 });
      expect(seeded.cannabisCapGrams).toBe(14);
      expect(seeded.capacity_shortSleepH).toBe(5);
      expect(seeded.snapshot_tdee).toBe(PERSONAL_SETTINGS_SEED.snapshot_tdee);
    });

    it('seed fills missing personal keys', () => {
      const seeded = seedPersonalSettings({ debugLogging: true });
      for (const [key, value] of Object.entries(PERSONAL_SETTINGS_SEED)) {
        expect(seeded[key]).toBe(value);
      }
      expect(seeded.debugLogging).toBe(true);
    });

    it('does not mutate the base object', () => {
      const base = Object.freeze({ debugLogging: false });
      const seeded = seedPersonalSettings(base, { cannabisCapGrams: 7 });
      expect(seeded).not.toBe(base);
      expect(base).not.toHaveProperty('cannabisCapGrams');
      expect(seeded.cannabisCapGrams).toBe(7);
    });
  });

  describe('loadSettings', () => {
    it('returns defaults when loadData returns null', async () => {
      const plugin = createMockPlugin(null);
      const settings = await loadSettings(plugin);
      expect(settings).toEqual(seedPersonalConfigs(seedPersonalSettings(DEFAULT_SETTINGS)));
    });

    it('returns defaults when loadData returns undefined', async () => {
      const plugin = createMockPlugin(undefined);
      const settings = await loadSettings(plugin);
      expect(settings).toEqual(seedPersonalConfigs(seedPersonalSettings(DEFAULT_SETTINGS)));
    });

    it('returns defaults when loadData returns an empty object', async () => {
      const plugin = createMockPlugin({});
      const settings = await loadSettings(plugin);
      expect(settings.trackerConfigs).toEqual(SEEDED_DEFAULT_TRACKER_CONFIGS);
      expect(settings.debugLogging).toBe(false);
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
      expect(settings.debugLogging).toBe(false);
      expect(settings.trackerConfigs).toEqual(SEEDED_DEFAULT_TRACKER_CONFIGS);
    });

    it('handles corrupt data — number', async () => {
      const plugin = createMockPlugin(42);
      const settings = await loadSettings(plugin);
      expect(settings.debugLogging).toBe(false);
      expect(settings.trackerConfigs).toEqual(SEEDED_DEFAULT_TRACKER_CONFIGS);
    });

    it('handles corrupt data — boolean', async () => {
      const plugin = createMockPlugin(true);
      const settings = await loadSettings(plugin);
      expect(settings.debugLogging).toBe(false);
      expect(settings.trackerConfigs).toEqual(SEEDED_DEFAULT_TRACKER_CONFIGS);
    });

    it('handles corrupt data — array', async () => {
      const plugin = createMockPlugin([1, 2, 3]);
      const settings = await loadSettings(plugin);
      expect(settings.debugLogging).toBe(false);
      expect(settings.trackerConfigs).toEqual(SEEDED_DEFAULT_TRACKER_CONFIGS);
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

    it('deep merges trackerConfigs with defaults (user entries override defaults)', async () => {
      const plugin = createMockPlugin({
        trackerConfigs: { 'type/my-custom': { label: 'My Custom', icon: '🎯', folder: 'Trackers/Custom', required: [], active: true, template: '', group: 'other', fileClassName: '🎯 My Custom' } },
      });
      const settings = await loadSettings(plugin);
      expect(settings.trackerConfigs['type/my-custom']).toBeDefined();
      expect(settings.trackerConfigs['type/my-custom'].label).toBe('My Custom');
    });

    it('prunes example tracker IDs from saved data (migration-safe)', async () => {
      const legacy = {
        trackerConfigs: {
          'type/example-substance': { label: 'Example Substance Tracker', icon: '☕', folder: 'Tracker/Example', required: [], active: true, template: '', group: 'substances', fileClassName: '☕ Example Substance Tracker' },
          'type/example-routine': { label: 'Example Routine', icon: '🔁', folder: 'Tracker/Example', required: [], active: true, template: '', group: 'routines', fileClassName: '🔁 Example Routine' },
        },
      };
      const settings = await loadSettings(createMockPlugin(legacy));
      for (const tag of EXAMPLE_TRACKER_IDS) {
        expect(settings.trackerConfigs[tag]).toBeUndefined();
      }
      // personal seeds still land after pruning
      expect(Object.keys(settings.trackerConfigs).length).toBeGreaterThan(0);
    });

    it('pruneExampleTrackers is idempotent and preserves non-example entries', () => {
      const configs = {
        'type/my-custom': { label: 'Mine' },
        'type/example-health-vital': { label: 'Legacy' },
      };
      const once = pruneExampleTrackers(configs);
      const twice = pruneExampleTrackers(once);
      expect(once).toEqual({ 'type/my-custom': { label: 'Mine' } });
      expect(twice).toEqual(once);
    });

    it('restores seed group when a persisted personal config lost its group', () => {
      const seeded = seedPersonalConfigs({
        trackerConfigs: {
          'type/self-care': { label: 'Self-Care' },
        },
      }).trackerConfigs;
      const seedGroup = PERSONAL_TRACKER_DEFINITIONS['type/self-care'].group;
      expect(seeded['type/self-care'].group).toBe(seedGroup);
    });

    it('migrates legacy self-care tracker key onto type/self-care', async () => {
      const plugin = createMockPlugin({
        trackerConfigs: {
          'type/self-care-tracker': {
            label: 'Self-Care',
            icon: '🌱',
            folder: 'Legacy/Self Care',
            required: ['grounding'],
            active: true,
            template: '',
            group: 'routines',
            fileClassName: '🌱 Self-Care Tracker',
          },
        },
      });

      const settings = await loadSettings(plugin);

      expect(settings.trackerConfigs['type/self-care']).toMatchObject({
        folder: 'Legacy/Self Care',
        required: ['grounding'],
        fileClassName: '🌱 Self-Care Tracker',
      });
      expect(settings.trackerConfigs['type/self-care-tracker']).toBeUndefined();
    });

    it('normalises legacy panic debrief metadata to the actual vault class name', async () => {
      const plugin = createMockPlugin({
        trackerConfigs: {
          'self-care/panic': {
            label: 'Panic Debrief',
            icon: '🚨',
            folder: 'Trackers/Experiments',
            required: ['peak_intensity', 'recovery_state'],
            active: true,
            template: '',
            group: 'regulation',
            fileClassName: '🚨 Panic Debrief',
          },
        },
      });

      const settings = await loadSettings(plugin);

      expect(settings.trackerConfigs['self-care/panic']).toMatchObject({
        icon: '🧠',
        fileClassName: '🧠 Panic Debrief',
      });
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
        Object.keys(seedPersonalSettings(DEFAULT_SETTINGS)).sort(),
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
