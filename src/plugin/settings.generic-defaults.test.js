// @ts-check
/**
 * Tests for generic DEFAULT_SETTINGS.trackerConfigs.
 *
 * Phase 5 of the three-layer tracker architecture refactor:
 *   1. DEFAULT_SETTINGS.trackerConfigs must contain only 3–5 generic examples
 *      with no personal vault paths.
 *   2. Personal tracker definitions are extracted from the repository
 *      entirely — they live only in the user's persisted plugin settings
 *      (data.json), never in code.
 *   3. The settings merge must preserve user entries over defaults.
 *
 * British English throughout.
 *
 * @module plugin/settings.generic-defaults.test
 */

import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS } from './settings.js';

describe('DEFAULT_SETTINGS.trackerConfigs — generic defaults (Phase 5)', () => {

  // ─── Size constraint ──────────────────────────────────────────────────────

  it('contains between 3 and 5 generic example trackers', () => {
    const keys = Object.keys(DEFAULT_SETTINGS.trackerConfigs);
    expect(keys.length).toBeGreaterThanOrEqual(3);
    expect(keys.length).toBeLessThanOrEqual(5);
  });

  // ─── No personal vault paths ──────────────────────────────────────────────

  it('has no personal vault paths in any folder field', () => {
    const configs = DEFAULT_SETTINGS.trackerConfigs;
    for (const [tag, cfg] of Object.entries(configs)) {
      const folder = cfg.folder || '';
      expect(
        folder,
        `tracker "${tag}" has personal path: "${folder}"`
      ).not.toMatch(/1\. Projects\/Personal Development/);
      expect(
        folder,
        `tracker "${tag}" has personal path: "${folder}"`
      ).not.toMatch(/1\. Projects\/Financial Stability Strategy/);
      expect(
        folder,
        `tracker "${tag}" has personal path: "${folder}"`
      ).not.toMatch(/Trackers\/Health\//);
    }
  });

  it('has no personal tracker tags (cannabis, nicotine, audhd, etc.)', () => {
    const keys = Object.keys(DEFAULT_SETTINGS.trackerConfigs);
    const personalTags = [
      'type/cannabis-dose-log',
      'type/nicotine-log',
      'type/caffeine-log',
      'type/supplement-log',
      'type/prescription-order',
      'type/observation-log',
      'type/food-log',
      'type/alcohol-log',
      'type/sleep',
      'type/hydration-log',
      'type/exercise-log',
      'type/audhd-log',
      'type/state-check-log',
      'type/morning-routine',
      'type/energy-restoration',
      'type/night-routine',
      'type/mental-floss',
      'type/self-care',
      'type/calorie-tracker',
      'type/quick-log',
      'self-care/panic',
      'type/financial-action',
      'type/revenue-pipeline',
      'type/financial-review',
    ];
    for (const personal of personalTags) {
      expect(
        keys,
        `personal tag "${personal}" should not be in defaults`
      ).not.toContain(personal);
    }
  });

  // ─── Generic example structure ────────────────────────────────────────────

  it('every generic entry has the required core fields', () => {
    const configs = DEFAULT_SETTINGS.trackerConfigs;
    for (const [tag, cfg] of Object.entries(configs)) {
      expect(cfg.label, `"${tag}" missing label`).toBeTypeOf('string');
      expect(cfg.icon, `"${tag}" missing icon`).toBeTypeOf('string');
      expect(cfg.folder, `"${tag}" missing folder`).toBeTypeOf('string');
      expect(cfg.active, `"${tag}" missing active`).toBeTypeOf('boolean');
      expect(cfg.group, `"${tag}" missing group`).toBeTypeOf('string');
    }
  });
});
