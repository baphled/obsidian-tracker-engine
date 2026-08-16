import { describe, it, expect } from 'vitest';
import {
  isCannabisDoseLogFileClassName,
  isCannabisDoseLogTag,
} from '../../src/compat/TrackerDefinitions.js';
import { DEFAULT_SETTINGS } from '../../src/plugin/settings.js';
import { TRACKER_CONFIG_FIXTURE } from '../fixtures/tracker-config-fixture.js';
import { getTemplate } from '../../src/plugin/capture/NoteTemplates.js';
import { fileClassNameForTag, tagForFileClassName } from '../../src/plugin/capture/TrackerTypePicker.js';

/**
 * Combined tracker configs mirroring NoteTemplates.ALL_TRACKER_CONFIGS.
 * Personal definitions are merged over the shipping generic defaults so that
 * compatibility-layer assertions can resolve every tracker (including personal
 * entries extracted in Phase 5).
 */
const ALL_TRACKER_CONFIGS = {
  ...DEFAULT_SETTINGS.trackerConfigs,
  ...TRACKER_CONFIG_FIXTURE,
};

const CANNABIS_TAG = 'type/cannabis-dose-log';
const CANNABIS_FILE_CLASS = 'Cannabis Dose Log';
const CANNABIS_DISPLAY_FILE_CLASS = '🌿 Cannabis Dose Log';

describe('TrackerDefinitions cannabis compatibility layer', () => {
  it('cannabis identity is unified in trackerConfigs', () => {
    expect(ALL_TRACKER_CONFIGS[CANNABIS_TAG]).toMatchObject({
      label: 'Cannabis',
      icon: '🌿',
      active: true,
      template: '',
      group: 'substances',
      fileClassName: CANNABIS_DISPLAY_FILE_CLASS,
    });
  });

  it('cannabis template tags include topic and resources/health', () => {
    const template = getTemplate(CANNABIS_FILE_CLASS, CANNABIS_TAG, ALL_TRACKER_CONFIGS);
    expect(template.tags).toEqual([
      'type/cannabis-dose-log',
      'type/tracker',
      'topic/cannabis',
      'resources/health',
    ]);
  });

  it('cannabis fallback fields are declared in trackerConfigs', () => {
    expect(ALL_TRACKER_CONFIGS[CANNABIS_TAG].fallbackFields).toEqual([
      { name: 'product', label: 'Product', type: 'Select', options: [] },
      { name: 'device', label: 'Device', type: 'Select', options: [] },
      { name: 'route', label: 'Route', type: 'Select', options: ['flower', 'oil'] },
      { name: 'amount_g', label: 'Amount (g)', type: 'Number', range: { min: 0, max: 5, step: 0.01 } },
      { name: 'amount_ml', label: 'Amount (ml)', type: 'Number', range: { min: 0, max: 1000, step: 0.1 } },
      { name: 'temp', label: 'Temperature', type: 'Input' },
    ]);
  });

  it('cannabis form defaults match trackerConfigs', () => {
    expect(ALL_TRACKER_CONFIGS[CANNABIS_TAG].formDefaults).toMatchObject({
      route: 'flower',
    });
  });

  it('matches existing shared plumbing outputs without changing behaviour', () => {
    const template = getTemplate(CANNABIS_FILE_CLASS, CANNABIS_TAG, ALL_TRACKER_CONFIGS);
    expect(template.titlePrefix).toBe(CANNABIS_DISPLAY_FILE_CLASS);
    expect(template.timeField).toBe('dose_time');
    expect(template.placeholderFields).toEqual([]);
    expect(template.structuralFields).toEqual([]);
    expect(template.formConfig?.defaults).toMatchObject({ route: 'flower' });

    expect(fileClassNameForTag(CANNABIS_TAG)).toBe(CANNABIS_FILE_CLASS);
    expect(tagForFileClassName(CANNABIS_FILE_CLASS, ALL_TRACKER_CONFIGS)).toBe(CANNABIS_TAG);
    expect(tagForFileClassName(CANNABIS_DISPLAY_FILE_CLASS, ALL_TRACKER_CONFIGS)).toBe(CANNABIS_TAG);
    expect(isCannabisDoseLogFileClassName(CANNABIS_FILE_CLASS)).toBe(true);
    expect(isCannabisDoseLogFileClassName(CANNABIS_DISPLAY_FILE_CLASS)).toBe(true);
    expect(isCannabisDoseLogTag(CANNABIS_TAG)).toBe(true);
    expect(isCannabisDoseLogTag('#' + CANNABIS_TAG)).toBe(true);
  });
});
