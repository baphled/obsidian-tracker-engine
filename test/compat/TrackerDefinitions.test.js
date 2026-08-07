import { describe, it, expect } from 'vitest';
import {
  CANNABIS_TRACKER,
  CANNABIS_TRACKER_NOTE_TEMPLATE,
  CANNABIS_TRACKER_DISPLAY_FILE_CLASS,
  CANNABIS_TRACKER_FILE_CLASS,
  CANNABIS_TRACKER_TAG,
  isCannabisDoseLogFileClassName,
} from '../../src/compat/TrackerDefinitions.js';
import { DEFAULT_SETTINGS } from '../../src/plugin/settings.js';
import { getTemplate } from '../../src/plugin/capture/NoteTemplates.js';
import { fileClassNameForTag, tagForFileClassName } from '../../src/plugin/capture/TrackerTypePicker.js';

describe('TrackerDefinitions cannabis compatibility layer', () => {
  it('declares the canonical Cannabis identity and defaults once', () => {
    expect(CANNABIS_TRACKER).toMatchObject({
      tag: 'type/cannabis-dose-log',
      label: 'Cannabis',
      icon: '🌿',
      folder: '1. Projects/Personal Development/Trackers/Health/Cannabis Dose',
      required: [],
      active: true,
      template: '',
      group: 'substances',
      fileClassName: 'Cannabis Dose Log',
      displayFileClassName: '🌿 Cannabis Dose Log',
      titlePrefix: '🌿 Cannabis Dose Log',
      templateTags: [
        'type/cannabis-dose-log',
        'type/tracker',
        'topic/cannabis',
        'resources/health',
      ],
      timeField: 'dose_time',
      placeholderFields: [],
      structuralFields: [],
      staticFormDefaults: { route: 'flower' },
    });

    expect(CANNABIS_TRACKER_NOTE_TEMPLATE.fallbackFields).toEqual([
      { name: 'product', label: 'Product', type: 'Select', options: [] },
      { name: 'device', label: 'Device', type: 'Select', options: [] },
      { name: 'route', label: 'Route', type: 'Select', options: [] },
      { name: 'amount_g', label: 'Amount (g)', type: 'Number', range: { min: 0, max: 5, step: 0.01 } },
      { name: 'amount_ml', label: 'Amount (ml)', type: 'Number', range: { min: 0, max: 1000, step: 0.1 } },
      { name: 'temp', label: 'Temperature', type: 'Input' },
    ]);
    expect(CANNABIS_TRACKER_NOTE_TEMPLATE.formConfig).toMatchObject({
      defaults: { route: 'flower' },
    });
  });

  it('matches existing shared plumbing outputs without changing behaviour', () => {
    expect(DEFAULT_SETTINGS.trackerConfigs[CANNABIS_TRACKER.tag]).toMatchObject({
      label: CANNABIS_TRACKER.label,
      icon: CANNABIS_TRACKER.icon,
      folder: CANNABIS_TRACKER.folder,
      required: CANNABIS_TRACKER.required,
      active: CANNABIS_TRACKER.active,
      template: CANNABIS_TRACKER.template,
      group: CANNABIS_TRACKER.group,
      fileClassName: CANNABIS_TRACKER.displayFileClassName,
    });

    const template = getTemplate(CANNABIS_TRACKER_FILE_CLASS, CANNABIS_TRACKER_TAG);
    expect(template.titlePrefix).toBe(CANNABIS_TRACKER.titlePrefix);
    expect(template.tags).toEqual(CANNABIS_TRACKER.templateTags);
    expect(template.timeField).toBe(CANNABIS_TRACKER.timeField);
    expect(template.placeholderFields).toEqual(CANNABIS_TRACKER.placeholderFields);
    expect(template.structuralFields).toEqual(CANNABIS_TRACKER.structuralFields);
    expect(template.formConfig?.defaults).toMatchObject(CANNABIS_TRACKER.staticFormDefaults);

    expect(fileClassNameForTag(CANNABIS_TRACKER_TAG)).toBe(CANNABIS_TRACKER_FILE_CLASS);
    expect(tagForFileClassName(CANNABIS_TRACKER_FILE_CLASS, DEFAULT_SETTINGS.trackerConfigs)).toBe(CANNABIS_TRACKER_TAG);
    expect(tagForFileClassName(CANNABIS_TRACKER_DISPLAY_FILE_CLASS, DEFAULT_SETTINGS.trackerConfigs)).toBe(CANNABIS_TRACKER_TAG);
    expect(isCannabisDoseLogFileClassName(CANNABIS_TRACKER_FILE_CLASS)).toBe(true);
    expect(isCannabisDoseLogFileClassName(CANNABIS_TRACKER_DISPLAY_FILE_CLASS)).toBe(true);
  });
});
