// @ts-check
import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/plugin/settings.js';
import { PERSONAL_TRACKER_DEFINITIONS } from '../../src/plugin/capture/personal-tracker-definitions.js';
import * as SmartDefaultsRegistry from '../../src/plugin/capture/SmartDefaultsRegistry.js';

/**
 * Tests for the extended trackerConfigs schema.
 *
 * After Phase 5 (extraction of personal definitions), DEFAULT_SETTINGS
 * contains only 3–5 generic example trackers.  All 24 personal entries
 * live in personal-tracker-definitions.js and are tested here.
 */

describe('settings — extended trackerConfigs schema', () => {
  describe('DEFAULT_SETTINGS contains generic examples only', () => {
    it('has 3–5 generic example trackers', () => {
      const count = Object.keys(DEFAULT_SETTINGS.trackerConfigs).length;
      expect(count).toBeGreaterThanOrEqual(3);
      expect(count).toBeLessThanOrEqual(5);
    });

    it('generic defaults contain no personal vault paths', () => {
      const folders = Object.values(DEFAULT_SETTINGS.trackerConfigs)
        .map((/** @type {any} */ c) => c.folder)
        .join('\n');
      expect(folders).not.toContain('1. Projects/');
    });
  });

  describe('PERSONAL_TRACKER_DEFINITIONS — all 24 entries', () => {
    it('contains exactly 24 entries', () => {
      expect(Object.keys(PERSONAL_TRACKER_DEFINITIONS).length).toBe(24);
    });

    it('cannabis-dose-log still has core fields', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/cannabis-dose-log'];
      expect(cfg.label).toBe('Cannabis');
      expect(cfg.icon).toBe('🌿');
      expect(cfg.required).toEqual([]);
      expect(cfg.active).toBe(true);
      expect(cfg.group).toBe('substances');
    });

    it('all 24 personal entries retain their label and icon', () => {
      const entries = Object.entries(PERSONAL_TRACKER_DEFINITIONS);
      expect(entries.length).toBe(24);
      for (const [, cfg] of entries) {
        expect(typeof cfg.label).toBe('string');
        expect(typeof cfg.icon).toBe('string');
      }
    });
  });

  describe('optional extended fields are accepted', () => {
    it('cannabis-dose-log has topicTag', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/cannabis-dose-log'];
      expect(cfg.topicTag).toBe('topic/cannabis');
    });

    it('cannabis-dose-log has timeField', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/cannabis-dose-log'];
      expect(cfg.timeField).toBe('dose_time');
    });

    it('cannabis-dose-log has bodySnippet', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/cannabis-dose-log'];
      expect(cfg.bodySnippet).toBe('cannabis');
    });

    it('cannabis-dose-log has fallbackFields', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/cannabis-dose-log'];
      expect(Array.isArray(cfg.fallbackFields)).toBe(true);
      expect(cfg.fallbackFields.length).toBeGreaterThan(0);
    });

    it('cannabis-dose-log has formDefaults', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/cannabis-dose-log'];
      expect(cfg.formDefaults).toEqual({ route: 'flower' });
    });

    it('caffeine-log has topicTag', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/caffeine-log'];
      expect(cfg.topicTag).toBe('topic/caffeine');
    });

    it('caffeine-log has bodySnippet', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/caffeine-log'];
      expect(cfg.bodySnippet).toBe('observations');
    });

    it('caffeine-log has timeField', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/caffeine-log'];
      expect(cfg.timeField).toBe('consumed_time');
    });

    it('caffeine-log has formDefaults', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/caffeine-log'];
      expect(cfg.formDefaults).toEqual({ source: 'coffee' });
    });

    it('nicotine-log has topicTag and formDefaults', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/nicotine-log'];
      expect(cfg.topicTag).toBe('topic/nicotine');
      expect(cfg.formDefaults).toEqual({ form: 'spray' });
    });

    it('sleep has bodySnippet and no timeField', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/sleep'];
      expect(cfg.bodySnippet).toBe('sleep');
      expect(cfg.timeField).toBeNull();
    });

    it('sleep has fallbackFields', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/sleep'];
      expect(Array.isArray(cfg.fallbackFields)).toBe(true);
      expect(cfg.fallbackFields.length).toBeGreaterThan(0);
    });

    it('observation-log has bodySnippet detail', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/observation-log'];
      expect(cfg.bodySnippet).toBe('detail');
    });

    it('hydration-log has formDefaults', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/hydration-log'];
      expect(cfg.formDefaults).toEqual({ type: 'water' });
    });

    it('state-check-log has formDefaults and formVisibility', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/state-check-log'];
      expect(cfg.formDefaults).toEqual({
        mode: 'Quick state',
        energy_source: 'logged',
      });
      expect(typeof cfg.formVisibility).toBe('object');
      expect(cfg.formVisibility.sensations).toEqual({
        when: 'mode',
        equals: 'Effect check-in',
      });
    });

    it('daily-burn has formDefaults', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/calorie-tracker'];
      expect(cfg.formDefaults).toEqual({
        caffeine_limited_after_2pm: true,
      });
    });

    it('night-routine has filenameMode date', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/night-routine'];
      expect(cfg.filenameMode).toBe('date');
    });

    it('quick-log has formDefaults', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/quick-log'];
      expect(cfg.formDefaults).toEqual({ outcome: '' });
    });

    it('energy-restoration has formDefaults', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/energy-restoration'];
      expect(cfg.formDefaults).toEqual({
        recovery_pocket_protected: false,
      });
    });
  });

  describe('optional fields are genuinely optional', () => {
    it('entries without extended fields do not have them defined', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/financial-action'];
      expect(cfg.topicTag).toBeUndefined();
      expect(cfg.bodySnippet).toBeUndefined();
      expect(cfg.timeField).toBeUndefined();
      expect(cfg.formDefaults).toBeUndefined();
    });
  });

  describe('formSmartDefaults references', () => {
    it('cannabis-dose-log has a smart-default string key', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/cannabis-dose-log'];
      expect(typeof cfg.formSmartDefaults).toBe('string');
      expect(cfg.formSmartDefaults).toBe('cannabisLastDose');
    });

    it('supplement-log has a smart-default string key', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/supplement-log'];
      expect(typeof cfg.formSmartDefaults).toBe('string');
      expect(cfg.formSmartDefaults).toBe('supplementLast');
    });

    it('food-log has a smart-default string key', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/food-log'];
      expect(typeof cfg.formSmartDefaults).toBe('string');
      expect(cfg.formSmartDefaults).toBe('foodLast');
    });

    it('cannabis smart-defaults returns product and device from last entry', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/cannabis-dose-log'];
      const fn = SmartDefaultsRegistry.resolve(cfg.formSmartDefaults);
      const recentEntries = {
        mostRecent: () => ({ dayISO: '2026-08-09', fields: { product: 'Bedrocan', device: 'Mighty+' } }),
      };
      expect(fn(null, recentEntries)).toEqual({ product: 'Bedrocan', device: 'Mighty+' });
    });

    it('cannabis smart-defaults returns empty object when no last entry', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/cannabis-dose-log'];
      const fn = SmartDefaultsRegistry.resolve(cfg.formSmartDefaults);
      const recentEntries = { mostRecent: () => null };
      expect(fn(null, recentEntries)).toEqual({});
    });

    it('supplement smart-defaults returns supplement and unit from last entry', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/supplement-log'];
      const fn = SmartDefaultsRegistry.resolve(cfg.formSmartDefaults);
      const recentEntries = {
        mostRecent: () => ({ dayISO: '2026-08-09', fields: { supplement: 'Magnesium', unit: 'tablet' } }),
      };
      expect(fn(null, recentEntries)).toEqual({ supplement: 'Magnesium', unit: 'tablet' });
    });

    it('supplement smart-defaults returns empty object when no last entry', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/supplement-log'];
      const fn = SmartDefaultsRegistry.resolve(cfg.formSmartDefaults);
      const recentEntries = { mostRecent: () => null };
      expect(fn(null, recentEntries)).toEqual({});
    });

    it('food smart-defaults returns item and recipe fields from last entry', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/food-log'];
      const fn = SmartDefaultsRegistry.resolve(cfg.formSmartDefaults);
      const recentEntries = {
        mostRecent: () => ({ dayISO: '2026-08-09', fields: { item: 'Oats', recipe_uri: 'x', recipe_name: 'Porridge' } }),
      };
      expect(fn(null, recentEntries)).toEqual({ item: 'Oats', recipe_uri: 'x', recipe_name: 'Porridge' });
    });

    it('food smart-defaults returns empty object when no last entry', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/food-log'];
      const fn = SmartDefaultsRegistry.resolve(cfg.formSmartDefaults);
      const recentEntries = { mostRecent: () => null };
      expect(fn(null, recentEntries)).toEqual({});
    });
  });

  describe('cannabis edit-raw callout', () => {
    it('cannabis-dose-log delegates callout to bodySnippet (no bodyExtras)', () => {
      const cfg = PERSONAL_TRACKER_DEFINITIONS['type/cannabis-dose-log'];
      expect(cfg.bodySnippet).toBe('cannabis');
      expect(cfg.bodyExtras).toBeUndefined();
    });
  });
});
