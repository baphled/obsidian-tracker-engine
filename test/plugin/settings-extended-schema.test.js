// @ts-check
import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/plugin/settings.js';

/**
 * Tests for the extended trackerConfigs schema (Phase 1 of the three-layer
 * tracker architecture refactor). The new optional fields must be accepted
 * on existing entries without breaking their current behaviour, and must
 * be purely optional (entries without them continue to work).
 */

describe('settings — extended trackerConfigs schema', () => {
  describe('existing entries remain unchanged', () => {
    it('cannabis-dose-log still has core fields', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/cannabis-dose-log'];
      expect(cfg.label).toBe('Cannabis');
      expect(cfg.icon).toBe('🌿');
      expect(cfg.required).toEqual([]);
      expect(cfg.active).toBe(true);
      expect(cfg.group).toBe('substances');
    });

    it('all 24 existing entries retain their label and icon', () => {
      const entries = Object.entries(DEFAULT_SETTINGS.trackerConfigs);
      expect(entries.length).toBe(24);
      for (const [, cfg] of entries) {
        expect(typeof cfg.label).toBe('string');
        expect(typeof cfg.icon).toBe('string');
      }
    });
  });

  describe('optional extended fields are accepted', () => {
    it('cannabis-dose-log has topicTag', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/cannabis-dose-log'];
      expect(cfg.topicTag).toBe('topic/cannabis');
    });

    it('cannabis-dose-log has timeField', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/cannabis-dose-log'];
      expect(cfg.timeField).toBe('dose_time');
    });

    it('cannabis-dose-log has bodySnippet', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/cannabis-dose-log'];
      expect(cfg.bodySnippet).toBe('cannabis');
    });

    it('cannabis-dose-log has fallbackFields', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/cannabis-dose-log'];
      expect(Array.isArray(cfg.fallbackFields)).toBe(true);
      expect(cfg.fallbackFields.length).toBeGreaterThan(0);
    });

    it('cannabis-dose-log has formDefaults', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/cannabis-dose-log'];
      expect(cfg.formDefaults).toEqual({ route: 'flower' });
    });

    it('caffeine-log has topicTag', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/caffeine-log'];
      expect(cfg.topicTag).toBe('topic/caffeine');
    });

    it('caffeine-log has bodySnippet', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/caffeine-log'];
      expect(cfg.bodySnippet).toBe('observations');
    });

    it('caffeine-log has timeField', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/caffeine-log'];
      expect(cfg.timeField).toBe('consumed_time');
    });

    it('caffeine-log has formDefaults', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/caffeine-log'];
      expect(cfg.formDefaults).toEqual({ source: 'coffee' });
    });

    it('nicotine-log has topicTag and formDefaults', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/nicotine-log'];
      expect(cfg.topicTag).toBe('topic/nicotine');
      expect(cfg.formDefaults).toEqual({ form: 'spray' });
    });

    it('sleep has bodySnippet and no timeField', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/sleep'];
      expect(cfg.bodySnippet).toBe('sleep');
      expect(cfg.timeField).toBeNull();
    });

    it('sleep has fallbackFields', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/sleep'];
      expect(Array.isArray(cfg.fallbackFields)).toBe(true);
      expect(cfg.fallbackFields.length).toBeGreaterThan(0);
    });

    it('observation-log has bodySnippet detail', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/observation-log'];
      expect(cfg.bodySnippet).toBe('detail');
    });

    it('hydration-log has formDefaults', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/hydration-log'];
      expect(cfg.formDefaults).toEqual({ type: 'water' });
    });

    it('state-check-log has formDefaults and formVisibility', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/state-check-log'];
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
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/calorie-tracker'];
      expect(cfg.formDefaults).toEqual({
        caffeine_limited_after_2pm: true,
      });
    });

    it('night-routine has filenameMode date', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/night-routine'];
      expect(cfg.filenameMode).toBe('date');
    });

    it('quick-log has formDefaults', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/quick-log'];
      expect(cfg.formDefaults).toEqual({ outcome: '' });
    });

    it('energy-restoration has formDefaults', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/energy-restoration'];
      expect(cfg.formDefaults).toEqual({
        recovery_pocket_protected: false,
      });
    });
  });

  describe('optional fields are genuinely optional', () => {
    it('entries without extended fields do not have them defined', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/financial-action'];
      expect(cfg.topicTag).toBeUndefined();
      expect(cfg.bodySnippet).toBeUndefined();
      expect(cfg.timeField).toBeUndefined();
      expect(cfg.formDefaults).toBeUndefined();
    });
  });

  describe('formSmartDefaults references', () => {
    it('cannabis-dose-log has a smart-default function', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/cannabis-dose-log'];
      expect(typeof cfg.formSmartDefaults).toBe('function');
    });

    it('supplement-log has a smart-default function', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/supplement-log'];
      expect(typeof cfg.formSmartDefaults).toBe('function');
    });

    it('food-log has a smart-default function', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/food-log'];
      expect(typeof cfg.formSmartDefaults).toBe('function');
    });

    it('cannabis smart-defaults returns product and device from last entry', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/cannabis-dose-log'];
      const recentEntries = {
        mostRecent: () => ({ dayISO: '2026-08-09', fields: { product: 'Bedrocan', device: 'Mighty+' } }),
      };
      expect(cfg.formSmartDefaults(null, recentEntries)).toEqual({ product: 'Bedrocan', device: 'Mighty+' });
    });

    it('cannabis smart-defaults returns empty object when no last entry', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/cannabis-dose-log'];
      const recentEntries = { mostRecent: () => null };
      expect(cfg.formSmartDefaults(null, recentEntries)).toEqual({});
    });

    it('supplement smart-defaults returns supplement and unit from last entry', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/supplement-log'];
      const recentEntries = {
        mostRecent: () => ({ dayISO: '2026-08-09', fields: { supplement: 'Magnesium', unit: 'tablet' } }),
      };
      expect(cfg.formSmartDefaults(null, recentEntries)).toEqual({ supplement: 'Magnesium', unit: 'tablet' });
    });

    it('supplement smart-defaults returns empty object when no last entry', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/supplement-log'];
      const recentEntries = { mostRecent: () => null };
      expect(cfg.formSmartDefaults(null, recentEntries)).toEqual({});
    });

    it('food smart-defaults returns item and recipe fields from last entry', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/food-log'];
      const recentEntries = {
        mostRecent: () => ({ dayISO: '2026-08-09', fields: { item: 'Oats', recipe_uri: 'x', recipe_name: 'Porridge' } }),
      };
      expect(cfg.formSmartDefaults(null, recentEntries)).toEqual({ item: 'Oats', recipe_uri: 'x', recipe_name: 'Porridge' });
    });

    it('food smart-defaults returns empty object when no last entry', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/food-log'];
      const recentEntries = { mostRecent: () => null };
      expect(cfg.formSmartDefaults(null, recentEntries)).toEqual({});
    });
  });

  describe('cannabis edit-raw callout', () => {
    it('cannabis-dose-log delegates callout to bodySnippet (no bodyExtras)', () => {
      const cfg = DEFAULT_SETTINGS.trackerConfigs['type/cannabis-dose-log'];
      expect(cfg.bodySnippet).toBe('cannabis');
      expect(cfg.bodyExtras).toBeUndefined();
    });
  });
});
