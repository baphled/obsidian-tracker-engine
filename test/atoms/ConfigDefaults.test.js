// @ts-check
import { describe, it, expect } from 'vitest';
import { ConfigDefaults, TRACKER_BASE_PATH } from '../../src/atoms/ConfigDefaults.js';

describe('ConfigDefaults', () => {
  it('exports an empty object (trackers are now user-defined via settings)', () => {
    expect(ConfigDefaults).toBeDefined();
    expect(Object.keys(ConfigDefaults).length).toBe(0);
  });

  it('exports TRACKER_BASE_PATH', () => {
    expect(TRACKER_BASE_PATH).toBe('Tracker');
  });

  it('has no Obsidian API references', () => {
    const serialized = JSON.stringify(ConfigDefaults);
    expect(serialized).not.toContain('obsidian');
    expect(serialized).not.toContain('require(');
    expect(serialized).not.toContain('customJS');
  });
});
