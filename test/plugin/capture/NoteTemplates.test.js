// @ts-check
import { describe, it, expect } from 'vitest';
import { getTemplate } from '../../../src/plugin/capture/NoteTemplates.js';
import { DEFAULT_SETTINGS } from '../../../src/plugin/settings.js';
import { TRACKER_CONFIG_FIXTURE } from '../../fixtures/tracker-config-fixture.js';

/**
 * Combined tracker configs: shipping generic defaults merged with the
 * synthetic full-config fixture so every tracker resolves through the
 * extended schema surface (fileClassName, topicTag, timeField,
 * fallbackFields, formDefaults, ...) exactly as a configured vault would.
 */
const ALL_TRACKER_CONFIGS = {
  ...DEFAULT_SETTINGS.trackerConfigs,
  ...TRACKER_CONFIG_FIXTURE,
};

  describe('getTemplate — Cannabis Dose Log', () => {
    it('returns the cannabis template for "Cannabis Dose Log"', () => {
      const tpl = getTemplate('Cannabis Dose Log', 'type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      expect(tpl.titlePrefix).toBe('🌿 Cannabis Dose Log');
    });

    it('returns the four canonical cannabis tags', () => {
      const tpl = getTemplate('Cannabis Dose Log', 'type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      expect(tpl.tags).toEqual([
        'type/cannabis-dose-log',
        'type/tracker',
        'topic/cannabis',
        'resources/health',
      ]);
    });

    it('has no deferred placeholder fields for trimmed Cannabis schema', () => {
      const tpl = getTemplate('Cannabis Dose Log', 'type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      expect(tpl.placeholderFields).toEqual([]);
    });

    it('has no structural fields for trimmed Cannabis schema', () => {
      const tpl = getTemplate('Cannabis Dose Log', 'type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      expect(tpl.structuralFields).toEqual([]);
    });

    it('body contains the H1 title heading', () => {
      const tpl = getTemplate('Cannabis Dose Log', 'type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      const body = tpl.body('🌿 Cannabis Dose Log - 2026-06-19 1427');
      expect(body).toContain('# 🌿 Cannabis Dose Log - 2026-06-19 1427');
    });

    it('body contains the plugin dataviewjs render block', () => {
      const tpl = getTemplate('Cannabis Dose Log', 'type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      const body = tpl.body('Test Title');
      expect(body).toContain('app.plugins.plugins["tracker-engine"].renderView(dv);');
    });

    it('body contains the Observations section heading', () => {
      const tpl = getTemplate('Cannabis Dose Log', 'type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      const body = tpl.body('Test Title');
      expect(body).toContain('## 📝 Observations');
    });

    it('body contains the plugin observation button block', () => {
      const tpl = getTemplate('Cannabis Dose Log', 'type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      const body = tpl.body('Test Title');
      expect(body).toContain('app.plugins.plugins["tracker-engine"].renderObservationButton(dv, dv.container);');
    });

    it('body contains the edit-raw callout with exact syntax', () => {
      const tpl = getTemplate('Cannabis Dose Log', 'type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      const body = tpl.body('Test Title');
      expect(body).toContain('> [!example]- 🔧 Edit raw (escape hatch — bypass forms)');
      expect(body).toContain('> Or use Metadata Menu: right-click → Metadata Menu → Update value');
    });

    it('normalises a tag with leading hash', () => {
      const tpl = getTemplate('Cannabis Dose Log', '#type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      expect(tpl.tags[0]).toBe('type/cannabis-dose-log');
    });

    it('returns the same canonical template object for repeated lookups', () => {
      const a = getTemplate('Cannabis Dose Log', 'type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      const b = getTemplate('Cannabis Dose Log', 'type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      expect(a).toBe(b);
    });
  });

  describe('getTemplate — generic trackers', () => {
    it('returns a generic template for unknown fileClass names', () => {
      const tpl = getTemplate('Sleep', 'type/sleep', ALL_TRACKER_CONFIGS);
      expect(tpl.titlePrefix).toBe('💤 Sleep');
      expect(tpl.placeholderFields).toEqual([]);
      expect(tpl.structuralFields).toEqual([]);
    });

    it('derives tags from the tracker tag plus type/tracker', () => {
      const tpl = getTemplate('Sleep', 'type/sleep', ALL_TRACKER_CONFIGS);
      expect(tpl.tags).toEqual(['type/sleep', 'type/tracker']);
    });

    it('strips leading hash from the tag before building tags array', () => {
      const tpl = getTemplate('Caffeine Log', '#type/caffeine-log', ALL_TRACKER_CONFIGS);
      expect(tpl.tags).toEqual([
        'type/caffeine-log',
        'type/tracker',
        'topic/caffeine',
        'resources/health',
      ]);
    });

    it('falls back to raw fileClassName when tag is unknown', () => {
      const tpl = getTemplate('Custom Tracker');
      expect(tpl.titlePrefix).toBe('Custom Tracker');
    });

    it('generic body uses the plugin composable renderer', () => {
      const tpl = getTemplate('Sleep', 'type/sleep', ALL_TRACKER_CONFIGS);
      const body = tpl.body('💤 Sleep - 2026-06-19 1427');
      expect(body).toContain('# 💤 Sleep - 2026-06-19 1427');
      expect(body).toContain("app.plugins.plugins['tracker-engine']");
      expect(body).toContain('if (plugin) plugin.renderView(dv);');
    });

    it('returns only type/tracker when no tag provided', () => {
      const tpl = getTemplate('Custom');
      expect(tpl.tags).toEqual(['type/tracker']);
    });

    it('produces correct prefix for each known tracker type', () => {
      expect(getTemplate('Nicotine Log', 'type/nicotine-log', ALL_TRACKER_CONFIGS).titlePrefix).toBe('🚬 Nicotine Log');
      expect(getTemplate('Caffeine Log', 'type/caffeine-log', ALL_TRACKER_CONFIGS).titlePrefix).toBe('☕ Caffeine Log');
      expect(getTemplate('Sleep', 'type/sleep', ALL_TRACKER_CONFIGS).titlePrefix).toBe('💤 Sleep');
      expect(getTemplate('AuDHD Log', 'type/audhd-log', ALL_TRACKER_CONFIGS).titlePrefix).toBe('🧩 AuDHD Log');
    });
  });

  describe('getTemplate — all 21 registered trackers', () => {
    it('returns correct timeField for Cannabis (dose_time)', () => {
      const tpl = getTemplate('Cannabis Dose Log', 'type/cannabis-dose-log', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBe('dose_time');
    });

    it('returns correct timeField for Caffeine (consumed_time)', () => {
      const tpl = getTemplate('Caffeine Log', 'type/caffeine-log', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBe('consumed_time');
      expect(tpl.tags).toContain('type/caffeine-log');
      expect(tpl.placeholderFields).toEqual([]);
    });

    it('returns correct timeField for Nicotine (consumed_time)', () => {
      const tpl = getTemplate('Nicotine Log', 'type/nicotine-log', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBe('consumed_time');
      expect(tpl.tags).toContain('type/nicotine-log');
      expect(tpl.placeholderFields).toEqual([]);
    });

    it('returns correct timeField for Supplement (consumed_time)', () => {
      const tpl = getTemplate('Supplement Log', 'type/supplement-log', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBe('consumed_time');
      expect(tpl.tags).toContain('type/supplement-log');
      expect(tpl.tags).toContain('topic/supplements');
      expect(tpl.placeholderFields).toEqual([]);
    });

    it('returns null timeField for Prescription Order', () => {
      const tpl = getTemplate('Prescription Order Log', 'type/prescription-order', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBeNull();
      expect(tpl.tags).toContain('type/prescription-order');
      expect(tpl.placeholderFields).toEqual(['status', 'received_date', 'amount_left', 'cost_gbp']);
      expect(tpl.fallbackFields?.map((field) => field.name)).toEqual(['status', 'received_date', 'amount_left', 'cost_gbp']);
      expect(tpl.formConfig?.defaults).toMatchObject({ status: 'ordered' });
    });

    it('returns observed_time for Observation Log', () => {
      const tpl = getTemplate('Observation Log', 'type/observation-log', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBe('observed_time');
      expect(tpl.tags).toContain('type/observation-log');
      expect(tpl.tags).toContain('topic/observations');
      const body = tpl.body('Test');
      expect(body).toContain('## 📝 Detail');
      expect(body).not.toContain('## 📝 Observations');
    });

    it('returns consumed_time for Food Log', () => {
      const tpl = getTemplate('Food Log', 'type/food-log', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBe('consumed_time');
      expect(tpl.placeholderFields).toContain('portion');
      expect(tpl.placeholderFields).toContain('recipe_uri');
    });

    it('returns consumed_time for Alcohol Log', () => {
      const tpl = getTemplate('Alcohol Log', 'type/alcohol-log', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBe('consumed_time');
      expect(tpl.placeholderFields).toEqual(['context']);
    });

    it('returns null timeField for Daily Sleep Tracker', () => {
      const tpl = getTemplate('Daily Sleep Tracker', 'type/sleep', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBeNull();
      expect(tpl.tags).toEqual(['type/sleep', 'type/tracker']);
      expect(tpl.placeholderFields.length).toBe(13);
      expect(tpl.placeholderFields).toContain('hours_slept');
      expect(tpl.placeholderFields).toContain('restedness');
      expect(tpl.placeholderFields).toContain('quality');
      expect(tpl.placeholderFields).toContain('bedtime');
      expect(tpl.placeholderFields).toContain('wake_time');
      const body = tpl.body('Test');
      expect(body).toContain('🚨 Safety signals');
    });

    it('returns consumed_time for Hydration Log', () => {
      const tpl = getTemplate('Hydration Log', 'type/hydration-log', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBe('consumed_time');
      expect(tpl.tags).toContain('type/hydration-log');
      expect(tpl.placeholderFields).toEqual(['context']);
    });

    it('returns exercise_time for Exercise Log', () => {
      const tpl = getTemplate('Exercise Log', 'type/exercise-log', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBe('exercise_time');
      expect(tpl.tags).toContain('type/exercise-log');
      expect(tpl.placeholderFields).toEqual([]);
    });

    it('returns check_time for AuDHD Log', () => {
      const tpl = getTemplate('AuDHD Log', 'type/audhd-log', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBe('check_time');
      expect(tpl.tags).toContain('type/audhd-log');
      expect(tpl.tags).toContain('topic/audhd');
      expect(tpl.placeholderFields).toEqual(['trigger']);
    });

    it('returns check_time for State Check', () => {
      const tpl = getTemplate('State Check', 'type/state-check-log', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBe('check_time');
      expect(tpl.tags).toContain('type/state-check-log');
      expect(tpl.tags).toContain('topic/state-check');
      expect(tpl.placeholderFields).toEqual(['mood', 'focus']);
      const body = tpl.body('Test');
      expect(body).toContain('app.plugins.plugins["tracker-engine"].renderView(dv);');
      expect(body).toContain('## 📝 Observations');
    });

    it('returns null timeField for Morning Routine', () => {
      const tpl = getTemplate('Morning Routine', 'type/morning-routine', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBeNull();
      expect(tpl.tags).toContain('type/morning-routine');
      expect(tpl.fallbackFields.length).toBe(13);
      expect(tpl.fallbackFields[0].name).toBe('wake_no_phone');
    });

    it('exposes a date-only filename policy for Wind-Down Routine', () => {
      const tpl = getTemplate('🌙 Wind-Down Routine', 'type/night-routine', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBeNull();
      expect(tpl.filenameMode).toBe('date');
    });

    it('returns null timeField for Energy Restoration', () => {
      const tpl = getTemplate('Energy Restoration Tracker', 'type/energy-restoration', ALL_TRACKER_CONFIGS);
      expect(tpl.timeField).toBeNull();
      expect(tpl.tags).toContain('type/energy-restoration');
      expect(tpl.fallbackFields.length).toBe(13);
      expect(tpl.fallbackFields[0].name).toBe('sleep');
    });

    it('Daily Sleep Tracker has fallbackFields', () => {
      const tpl = getTemplate('Daily Sleep Tracker', 'type/sleep', ALL_TRACKER_CONFIGS);
      expect(tpl.fallbackFields).toBeDefined();
      expect(tpl.fallbackFields.length).toBe(13);
      expect(tpl.fallbackFields[0].name).toBe('hours_slept');
    });

    it('generic fallback uses consumed_time', () => {
      const tpl = getTemplate('Custom Tracker');
      expect(tpl.timeField).toBe('consumed_time');
    });
  });
