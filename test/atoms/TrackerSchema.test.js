// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { TrackerSchema } from '../../src/atoms/TrackerSchema.js';
import { ConfigDefaults } from '../../src/atoms/ConfigDefaults.js';
import { ConfigStore } from '../../src/components/ConfigStore.js';

describe('TrackerSchema', () => {
  let schema;

  beforeEach(() => {
    schema = new TrackerSchema();
  });

  it('returns config map for all trackers (empty when no overrides and no ConfigStore)', () => {
    const cfg = schema.config();
    expect(cfg).toBeDefined();
    // With empty ConfigDefaults and no ConfigStore, config is empty
    expect(Object.keys(cfg).length).toBe(0);
  });

  it('lists all tags (empty when no ConfigStore)', () => {
    const tags = schema.tags();
    expect(Array.isArray(tags)).toBe(true);
    // With empty ConfigDefaults and no ConfigStore, tags is empty
    expect(tags.length).toBe(0);
  });

  it('returns required fields for a known tag (empty when no ConfigDefaults)', () => {
    expect(schema.requiredFor('type/caffeine-log')).toEqual([]);
  });

  it('returns empty array for unknown tag', () => {
    expect(schema.requiredFor('type/nonexistent')).toEqual([]);
  });

  it('checks isAnswered correctly', () => {
    expect(schema.isAnswered('hello')).toBe(true);
    expect(schema.isAnswered(0)).toBe(true);
    expect(schema.isAnswered(false)).toBe(true);
    expect(schema.isAnswered('')).toBe(false);
    expect(schema.isAnswered('   ')).toBe(false);
    expect(schema.isAnswered(null)).toBe(false);
    expect(schema.isAnswered(undefined)).toBe(false);
  });

  it('returns missing required fields for a page (empty when no required)', () => {
    const page = { mg_estimated: null, product: 'Coffee' };
    const missing = schema.missingFor('type/caffeine-log', page);
    expect(missing).toEqual([]);
  });

  it('returns empty missing when page has all required (none by default)', () => {
    const page = { mg_estimated: 100 };
    const missing = schema.missingFor('type/caffeine-log', page);
    expect(missing).toEqual([]);
  });

  it('checks isComplete correctly (true when no required fields)', () => {
    const incomplete = { mg_estimated: null };
    // With no required fields, everything is complete
    expect(schema.isComplete('type/caffeine-log', incomplete)).toBe(true);

    const complete = { mg_estimated: 100 };
    expect(schema.isComplete('type/caffeine-log', complete)).toBe(true);
  });

  it('accepts constructor overrides', () => {
    const overridden = new TrackerSchema({
      overrides: { 'type/caffeine-log': { label: 'Custom Caffeine' } }
    });
    expect(overridden.config()['type/caffeine-log'].label).toBe('Custom Caffeine');
    // Other fields should remain from overrides (none in this case)
  });
});

describe('TrackerSchema with ConfigStore', () => {
  let configStore;
  let schema;
  const trackerConfigs = {
    'type/caffeine-log': {
      label: 'ConfigStore Caffeine',
      icon: '⚡',
      folder: 'Trackers/Caffeine',
      required: ['mg_estimated', 'custom_field'],
      active: true,
      template: '',
    },
    'type/sleep': {
      label: 'ConfigStore Sleep',
      icon: '😴',
      folder: 'Trackers/Sleep',
      required: [],
      active: true,
      template: '',
    },
    'type/nicotine-log': {
      label: 'Nicotine',
      icon: '🚬',
      folder: 'Trackers/Nicotine',
      required: ['amount'],
      active: true,
      template: '',
    },
  };

  beforeEach(async () => {
    configStore = new ConfigStore({
      trackerConfigs,
      defaults: ConfigDefaults,
    });
    await configStore.init();
    schema = new TrackerSchema({ configStore });
  });

  it('delegates config() to ConfigStore', () => {
    const cfg = schema.config();
    expect(cfg['type/caffeine-log'].label).toBe('ConfigStore Caffeine');
    expect(cfg['type/caffeine-log'].icon).toBe('⚡');
  });

  it('delegates tags() to ConfigStore', () => {
    const tags = schema.tags();
    expect(tags).toContain('type/caffeine-log');
    expect(tags).toContain('type/sleep');
    // nicotine-log also has a settings entry
    expect(tags).toContain('type/nicotine-log');
  });

  it('delegates requiredFor() to ConfigStore', () => {
    expect(schema.requiredFor('type/caffeine-log')).toEqual(['mg_estimated', 'custom_field']);
  });

  it('delegates isComplete() to ConfigStore', () => {
    const page = { mg_estimated: 100, custom_field: 'value' };
    expect(schema.isComplete('type/caffeine-log', page)).toBe(true);

    const incomplete = { mg_estimated: 100 }; // missing custom_field
    expect(schema.isComplete('type/caffeine-log', incomplete)).toBe(false);
  });

  it('falls back to ConfigDefaults (empty) when ConfigStore has no entry', () => {
    // unknown-tag has no settings entry, ConfigDefaults is empty, so required is empty
    expect(schema.requiredFor('type/unknown-tag')).toEqual([]);
  });

  it('isComplete works with tag that has no required fields', () => {
    // sleep was overridden with required: [] in the settings config
    expect(schema.isComplete('type/sleep', {})).toBe(true);
  });

  it('falls back to original behavior when ConfigStore is not initialized', () => {
    const uninitStore = new ConfigStore({ trackerConfigs: {}, defaults: ConfigDefaults });
    const uninitSchema = new TrackerSchema({ configStore: uninitStore });
    // Before init, ConfigStore is not initialized, so TrackerSchema falls back
    // Since ConfigDefaults is empty, config is empty
    expect(uninitSchema.config()['type/caffeine-log']).toBeUndefined();
  });
});