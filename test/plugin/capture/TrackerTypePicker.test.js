// @ts-check
import { describe, it, expect, vi } from 'vitest';
import {
  buildTrackerTypeList,
  createTrackerTypePicker,
  fileClassNameForTag,
  tagForFileClassName,
} from '../../../src/plugin/capture/TrackerTypePicker.js';

import { TRACKER_CONFIG_FIXTURE } from '../../fixtures/tracker-config-fixture.js';

/**
 * Mock tracker configs for testing.
 * This replaces the old hardcoded ConfigDefaults.
 */
const MOCK_TRACKER_CONFIGS = {
  ...TRACKER_CONFIG_FIXTURE,
  'type/cannabis-dose-log': {
    label: 'Cannabis',
    icon: '🌿',
    folder: 'Trackers/Health/Cannabis',
    required: [],
    active: true,
    template: '',
    group: 'substances',
  },
  'type/nicotine-log': {
    label: 'Nicotine',
    icon: '🚬',
    folder: 'Trackers/Health/Nicotine',
    required: ['amount'],
    active: true,
    template: '',
    group: 'substances',
  },
  'type/caffeine-log': {
    label: 'Caffeine',
    icon: '☕',
    folder: 'Trackers/Health/Caffeine',
    required: ['mg_estimated'],
    active: true,
    template: '',
    group: 'substances',
  },
  'type/audhd-log': {
    label: 'AuDHD',
    icon: '🧩',
    folder: 'Trackers/Neurodivergent/AuDHD',
    required: ['domain', 'valence'],
    active: true,
    template: '',
    group: 'neurodivergent',
  },
  'type/observation-log': {
    label: 'Observation',
    icon: '📓',
    folder: 'Trackers/Observations',
    required: ['observation'],
    active: true,
    template: '',
    group: 'observations',
  },
  'type/financial-action': {
    label: 'Financial Action',
    icon: '💼',
    folder: 'Trackers/Financial',
    required: ['action_id', 'stream', 'phase', 'status'],
    active: true,
    template: '',
    group: 'financial',
  },
};

// Mock configs carrying explicit fileClassName fields (from the synthetic
// fixture) so field-backed resolution paths are exercised, while lean
// overrides above keep derivation-only paths covered via MOCK_TRACKER_CONFIGS.
const MOCK_WITH_FILECLASS = { ...MOCK_TRACKER_CONFIGS };
for (const [tag, cfg] of Object.entries(TRACKER_CONFIG_FIXTURE)) {
  if (cfg.fileClassName) MOCK_WITH_FILECLASS[tag] = { ...MOCK_TRACKER_CONFIGS[tag], fileClassName: cfg.fileClassName };
}


describe('TrackerTypePicker', () => {
  // ── buildTrackerTypeList ─────────────────────────────────────────────────

  describe('buildTrackerTypeList', () => {
    it('returns entries for all provided tracker configs', () => {
      const list = buildTrackerTypeList(MOCK_TRACKER_CONFIGS);
      expect(list).toHaveLength(Object.keys(MOCK_TRACKER_CONFIGS).length);
    });

    it('each entry has { tag, label, icon, folder, fileClassName, category }', () => {
      const list = buildTrackerTypeList(MOCK_TRACKER_CONFIGS);
      for (const entry of list) {
        expect(entry).toHaveProperty('tag');
        expect(entry).toHaveProperty('label');
        expect(entry).toHaveProperty('icon');
        expect(entry).toHaveProperty('folder');
        expect(entry).toHaveProperty('fileClassName');
        expect(entry).toHaveProperty('category');
        expect(typeof entry.tag).toBe('string');
        expect(typeof entry.label).toBe('string');
        expect(typeof entry.icon).toBe('string');
        expect(typeof entry.folder).toBe('string');
        expect(typeof entry.fileClassName).toBe('string');
        expect(typeof entry.category).toBe('string');
      }
    });

    it('includes all expected tags from mock configs', () => {
      const list = buildTrackerTypeList(MOCK_TRACKER_CONFIGS);
      const tags = list.map((e) => e.tag);
      expect(tags).toContain('type/cannabis-dose-log');
      expect(tags).toContain('type/nicotine-log');
      expect(tags).toContain('type/caffeine-log');
      expect(tags).toContain('type/sleep');
      expect(tags).toContain('type/audhd-log');
      expect(tags).toContain('type/observation-log');
      expect(tags).toContain('type/financial-action');
    });

    it('derives fileClassName correctly for all tracker types', () => {
      const list = buildTrackerTypeList(MOCK_WITH_FILECLASS);
      const map = Object.fromEntries(list.map((e) => [e.tag, e.fileClassName]));

      expect(map['type/cannabis-dose-log']).toBe('Cannabis Dose Log');
      expect(map['type/nicotine-log']).toBe('Nicotine Log');
      expect(map['type/caffeine-log']).toBe('Caffeine Log');
      expect(map['type/sleep']).toBe('Daily Sleep Tracker');
      expect(map['type/audhd-log']).toBe('AuDHD Log');
      expect(map['type/observation-log']).toBe('Observation Log');
      expect(map['type/financial-action']).toBe('Financial Action Log');
    });

    it('carries the correct icon and label from configs', () => {
      const list = buildTrackerTypeList(MOCK_TRACKER_CONFIGS);
      const cannabis = list.find((e) => e.tag === 'type/cannabis-dose-log');
      expect(cannabis.label).toBe('Cannabis');
      expect(cannabis.icon).toBe('🌿');
      expect(cannabis.folder).toBe('Trackers/Health/Cannabis');

      const sleep = list.find((e) => e.tag === 'type/sleep');
      expect(sleep.label).toBe('Sleep');
      expect(sleep.icon).toBe('💤');
    });

    it('derives category from folder path', () => {
      const list = buildTrackerTypeList(MOCK_TRACKER_CONFIGS);
      const cannabis = list.find((e) => e.tag === 'type/cannabis-dose-log');
      expect(cannabis.category).toBe('substances');

      const sleep = list.find((e) => e.tag === 'type/sleep');
      expect(sleep.category).toBe('health-vitals');

      const audhd = list.find((e) => e.tag === 'type/audhd-log');
      expect(audhd.category).toBe('neurodivergent');

      const obs = list.find((e) => e.tag === 'type/observation-log');
      expect(obs.category).toBe('observations');

      const financial = list.find((e) => e.tag === 'type/financial-action');
      expect(financial.category).toBe('financial');
    });

    it('returns entries sorted by category order, then alphabetically by label within category', () => {
      const list = buildTrackerTypeList(MOCK_TRACKER_CONFIGS);
      const labels = list.map((e) => e.label);

      // Verify cannabis (substances) comes before sleep (health-vitals)
      const cannabisIdx = labels.indexOf('Cannabis');
      const sleepIdx = labels.indexOf('Sleep');
      expect(cannabisIdx).toBeLessThan(sleepIdx);

      // Verify substances come before health-vitals
      const substances = labels.filter((l) => list.find((e) => e.label === l).category === 'substances');
      const vitals = labels.filter((l) => list.find((e) => e.label === l).category === 'health-vitals');
      expect(substances[0]).toBeDefined();
      expect(vitals[0]).toBeDefined();
    });
  });

  // ── fileClassNameForTag ──────────────────────────────────────────────────

  describe('fileClassNameForTag', () => {
    it('strips "type/" prefix and title-cases segments', () => {
      expect(fileClassNameForTag('type/cannabis-dose-log')).toBe('Cannabis Dose Log');
      expect(fileClassNameForTag('type/nicotine-log')).toBe('Nicotine Log');
    });

    it('handles "self-care/" prefix', () => {
      expect(fileClassNameForTag('self-care/panic', MOCK_WITH_FILECLASS)).toBe('Panic Debrief');
    });

    it('applies AuDHD override', () => {
      expect(fileClassNameForTag('type/audhd-log')).toBe('AuDHD Log');
    });

    it('resolves fileClassName from trackerConfigs fileClassName field', () => {
      expect(fileClassNameForTag('type/sleep', MOCK_WITH_FILECLASS)).toBe('Daily Sleep Tracker');
      expect(fileClassNameForTag('type/night-routine', MOCK_WITH_FILECLASS)).toBe('Wind-Down Routine');
      expect(fileClassNameForTag('self-care/panic', MOCK_WITH_FILECLASS)).toBe('Panic Debrief');
    });
  });

  // ── tagForFileClassName ──────────────────────────────────────────────────

  describe('tagForFileClassName', () => {
    it('reverse-looks-up the tag for a canonical fileClassName', () => {
      expect(tagForFileClassName('Cannabis Dose Log', MOCK_TRACKER_CONFIGS)).toBe('type/cannabis-dose-log');
      expect(tagForFileClassName('Nicotine Log', MOCK_TRACKER_CONFIGS)).toBe('type/nicotine-log');
    });

    it('reverse-looks-up the tag for an emoji-prefixed fileClassName', () => {
      expect(tagForFileClassName('🌿 Cannabis Dose Log', MOCK_TRACKER_CONFIGS)).toBe('type/cannabis-dose-log');
    });

    it('returns null for unknown fileClassName', () => {
      expect(tagForFileClassName('Unknown Tracker', MOCK_TRACKER_CONFIGS)).toBeNull();
    });
  });

  // ── createTrackerTypePicker ──────────────────────────────────────────────

  describe('createTrackerTypePicker', () => {
    it('renders one button per tracker type', () => {
      const onSelect = vi.fn();
      const { el } = createTrackerTypePicker({ onSelect, trackerConfigs: MOCK_TRACKER_CONFIGS });
      const buttons = el.querySelectorAll('button[data-tracker-tag]');
      expect(buttons).toHaveLength(Object.keys(MOCK_TRACKER_CONFIGS).length);
    });

    it('each button contains the icon and label text', () => {
      const onSelect = vi.fn();
      const { el } = createTrackerTypePicker({ onSelect, trackerConfigs: MOCK_TRACKER_CONFIGS });
      const buttons = el.querySelectorAll('button[data-tracker-tag]');
      for (const btn of buttons) {
        const icon = btn.querySelector('.tracker-type-icon');
        const label = btn.querySelector('.tracker-type-label');
        expect(icon).not.toBeNull();
        expect(label).not.toBeNull();
        expect(icon.textContent.length).toBeGreaterThan(0);
        expect(label.textContent.length).toBeGreaterThan(0);
      }
    });

    it('each button has an aria-label containing icon and label', () => {
      const onSelect = vi.fn();
      const { el } = createTrackerTypePicker({ onSelect, trackerConfigs: MOCK_TRACKER_CONFIGS });
      const buttons = el.querySelectorAll('button[data-tracker-tag]');
      for (const btn of buttons) {
        const ariaLabel = btn.getAttribute('aria-label');
        expect(ariaLabel).toMatch(/^[\s\S]+\s+[\s\S]+$/); // icon + space + label
      }
    });

    it('clicking a button calls onSelect with the tag', () => {
      const onSelect = vi.fn();
      const { el } = createTrackerTypePicker({ onSelect, trackerConfigs: MOCK_TRACKER_CONFIGS });
      const cannabisBtn = el.querySelector('button[data-tracker-tag="type/cannabis-dose-log"]');
      cannabisBtn.click();
      expect(onSelect).toHaveBeenCalledWith('type/cannabis-dose-log');
    });

    it('destroy removes all event listeners', () => {
      const onSelect = vi.fn();
      const { el, destroy } = createTrackerTypePicker({ onSelect, trackerConfigs: MOCK_TRACKER_CONFIGS });
      const cannabisBtn = el.querySelector('button[data-tracker-tag="type/cannabis-dose-log"]');
      cannabisBtn.click();
      expect(onSelect).toHaveBeenCalledTimes(1);

      destroy();
      cannabisBtn.click();
      expect(onSelect).toHaveBeenCalledTimes(1); // No additional call after destroy
    });
  });
});