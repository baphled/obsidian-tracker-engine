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

  it('all folders start with the base path or a known project path', () => {
    // Health/personal trackers live under TRACKER_BASE_PATH.
    // Domain-specific trackers (e.g. financial) may live under their own
    // project directory — they still follow the 1. Projects/ convention.
    const ALLOWED_PREFIXES = [
      TRACKER_BASE_PATH,
      '1. Projects/Financial Stability Strategy',
    ];
    for (const cfg of Object.values(ConfigDefaults)) {
      const startsWithAllowed = ALLOWED_PREFIXES.some((prefix) =>
        cfg.folder.startsWith(prefix)
      );
      expect(startsWithAllowed).toBe(true);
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
