// @ts-check
import { describe, it, expect } from 'vitest';
import { ConfigDefaults, TRACKER_BASE_PATH } from '../../src/atoms/ConfigDefaults.js';

describe('ConfigDefaults', () => {
  it('exports tracker configurations', () => {
    expect(ConfigDefaults).toBeDefined();
    expect(Object.keys(ConfigDefaults).length).toBeGreaterThanOrEqual(12);
  });

  it('each tracker has required fields', () => {
    for (const [tag, cfg] of Object.entries(ConfigDefaults)) {
      expect(cfg).toHaveProperty('folder');
      expect(cfg).toHaveProperty('label');
      expect(cfg).toHaveProperty('icon');
      expect(cfg).toHaveProperty('required');
      expect(Array.isArray(cfg.required)).toBe(true);
    }
  });

  it('all folders start with the base path', () => {
    for (const cfg of Object.values(ConfigDefaults)) {
      expect(cfg.folder).toContain(TRACKER_BASE_PATH);
    }
  });

  it('exports TRACKER_BASE_PATH', () => {
    expect(TRACKER_BASE_PATH).toBe('1. Projects/Personal Development/Trackers');
  });

  it('has no Obsidian API references', () => {
    const serialized = JSON.stringify(ConfigDefaults);
    expect(serialized).not.toContain('obsidian');
    expect(serialized).not.toContain('require(');
    expect(serialized).not.toContain('customJS');
  });
});
