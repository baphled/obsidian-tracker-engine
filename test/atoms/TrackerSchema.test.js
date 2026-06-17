// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { TrackerSchema } from '../../src/atoms/TrackerSchema.js';
import { ConfigDefaults } from '../../src/atoms/ConfigDefaults.js';
import { ConfigStore } from '../../src/components/ConfigStore.js';
import { MockFileSystemAdapter } from '../mocks/MockFileSystemAdapter.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';

describe('TrackerSchema', () => {
  let schema;

  beforeEach(() => {
    schema = new TrackerSchema();
  });

  it('returns config map for all trackers', () => {
    const cfg = schema.config();
    expect(cfg).toBeDefined();
    expect(Object.keys(cfg).length).toBeGreaterThan(5);
    expect(cfg['type/caffeine-log']).toBeDefined();
    expect(cfg['type/caffeine-log'].label).toBe('Caffeine');
  });

  it('lists all tags', () => {
    const tags = schema.tags();
    expect(tags).toContain('type/caffeine-log');
    expect(tags).toContain('type/nicotine-log');
  });

  it('returns required fields for a known tag', () => {
    expect(schema.requiredFor('type/caffeine-log')).toEqual(['mg_estimated']);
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

  it('returns missing required fields for a page', () => {
    const page = { mg_estimated: null, product: 'Coffee' };
    const missing = schema.missingFor('type/caffeine-log', page);
    expect(missing).toEqual(['mg_estimated']);
  });

  it('returns empty missing when page has all required', () => {
    const page = { mg_estimated: 100 };
    const missing = schema.missingFor('type/caffeine-log', page);
    expect(missing).toEqual([]);
  });

  it('checks isComplete correctly', () => {
    const incomplete = { mg_estimated: null };
    expect(schema.isComplete('type/caffeine-log', incomplete)).toBe(false);

    const complete = { mg_estimated: 100 };
    expect(schema.isComplete('type/caffeine-log', complete)).toBe(true);
  });

  it('accepts constructor overrides', () => {
    const overridden = new TrackerSchema({
      overrides: { 'type/caffeine-log': { label: 'Custom Caffeine' } }
    });
    expect(overridden.config()['type/caffeine-log'].label).toBe('Custom Caffeine');
    // Other fields should remain from ConfigDefaults
    expect(overridden.config()['type/caffeine-log'].icon).toBe('☕');
  });
});

describe('TrackerSchema with ConfigStore', () => {
  let fs;
  let dv;
  let configStore;
  let schema;

  beforeEach(async () => {
    fs = new MockFileSystemAdapter();
    dv = new MockDataviewAdapter();
    configStore = new ConfigStore({ fsAdapter: fs, dvAdapter: dv, defaults: ConfigDefaults });
    // Seed a config note that overrides caffeine-log
    dv._setPageResult("#type/tracker-config", [
      {
        tracker: "type/caffeine-log",
        label: "ConfigStore Caffeine",
        icon: "⚡",
        required: ["mg_estimated", "custom_field"],
        file: { path: "_config/trackers/caffeine.md", name: "caffeine.md" },
        type: ["tracker-config"],
        tags: ["type/tracker-config"],
      },
      {
        tracker: "type/sleep",
        icon: "😴",
        required: [],
        file: { path: "_config/trackers/sleep.md", name: "sleep.md" },
        type: ["tracker-config"],
        tags: ["type/tracker-config"],
      },
    ]);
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
    // Caffeine-log has a config note; nicotine-log still has ConfigDefaults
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

  it('falls back to ConfigDefaults when ConfigStore has no entry', () => {
    // nicotine-log has no config note, so it uses ConfigDefaults
    expect(schema.requiredFor('type/nicotine-log')).toEqual(ConfigDefaults['type/nicotine-log'].required);
  });

  it('isComplete works with tag that has no required fields', () => {
    // sleep was overridden with required: [] in the config note
    expect(schema.isComplete('type/sleep', {})).toBe(true);
  });

  it('falls back to original behavior when ConfigStore is not initialized', () => {
    const uninitStore = new ConfigStore({ fsAdapter: fs, dvAdapter: dv, defaults: ConfigDefaults });
    const uninitSchema = new TrackerSchema({ configStore: uninitStore });
    // Before init, ConfigStore is not initialized, so TrackerSchema falls back
    expect(uninitSchema.config()['type/caffeine-log'].label).toBe(ConfigDefaults['type/caffeine-log'].label);
  });
});
