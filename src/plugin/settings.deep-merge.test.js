// @ts-check
/**
 * BDD tests for deepMergeTrackerConfig — Phase 0 of the Settings UI
 * Registration Architecture.
 *
 * Scenario: the user edits a tracker's `formDefaults`, `formVisibility`,
 * or `snippetOpts` from the UI and saves. On reload, the partial user
 * object should be deep-merged over the default tracker config so that
 * nested keys the user did NOT touch are preserved, while keys the user
 * DID set override the defaults.
 *
 * British English throughout.
 *
 * @module plugin/settings.deep-merge.test
 */

import { describe, it, expect } from 'vitest';
import {
  loadSettings,
  DEFAULT_SETTINGS,
  deepMergeTrackerConfig,
} from './settings.js';

// ─── Helpers ─────────────────────────────────────────────────────────────

/** Minimal fake plugin whose loadData() resolves to the given object. */
function fakePlugin(savedData) {
  return { loadData: async () => savedData };
}

// ─── Scenarios ───────────────────────────────────────────────────────────

describe('Phase 0 — deepMergeTrackerConfig (via loadSettings)', () => {

  // ── formDefaults ─────────────────────────────────────────────────────

  it('Tracker config with formDefaults deep-merges on load', async () => {
    // Use deepMergeTrackerConfig directly so we control the default shape.
    const defaultCfg = {
      label: 'Test',
      icon: '🧪',
      folder: 'Trackers/Test',
      required: [],
      active: true,
      formDefaults: { colour: 'blue', size: 'medium' },
    };
    const userCfg = {
      formDefaults: { colour: 'red' },
    };

    const merged = deepMergeTrackerConfig(defaultCfg, userCfg);

    // User override wins
    expect(merged.formDefaults.colour).toBe('red');
    // Untouched nested key survives from default
    expect(merged.formDefaults.size).toBe('medium');
    // Core fields from default preserved
    expect(merged.label).toBe('Test');
    expect(merged.icon).toBe('🧪');
  });

  // ── snippetOpts ──────────────────────────────────────────────────────

  it('Tracker config with snippetOpts preserves nested keys', () => {
    const defaultSnippetOpts = {
      heading: 'Default Heading',
      placeholder: 'Default placeholder',
      columns: 3,
    };

    const defaultCfg = {
      label: 'Test',
      snippetOpts: { ...defaultSnippetOpts },
    };
    const userCfg = {
      snippetOpts: { heading: 'Custom Heading' },
    };

    const merged = deepMergeTrackerConfig(defaultCfg, userCfg);

    expect(merged.snippetOpts.heading).toBe('Custom Heading');
    expect(merged.snippetOpts.placeholder).toBe('Default placeholder');
    expect(merged.snippetOpts.columns).toBe(3);
  });

  // ── formVisibility ───────────────────────────────────────────────────

  it('Tracker config with formVisibility deep-merges nested keys', () => {
    const defaultCfg = {
      label: 'Test',
      formVisibility: {
        fieldA: { when: 'type', equals: 'x' },
        fieldB: { when: 'mode', equals: 'quick' },
      },
    };
    const userCfg = {
      formVisibility: {
        fieldA: { when: 'type', equals: 'y' },
      },
    };

    const merged = deepMergeTrackerConfig(defaultCfg, userCfg);

    // User override wins for fieldA
    expect(merged.formVisibility.fieldA.equals).toBe('y');
    // Untouched fieldB survives from default
    expect(merged.formVisibility.fieldB).toEqual({ when: 'mode', equals: 'quick' });
  });

  // ── No extended fields ───────────────────────────────────────────────

  it('Tracker config without extended fields still merges correctly', () => {
    const defaultCfg = {
      label: 'Default Label',
      icon: '📊',
      folder: 'Trackers/Default',
      required: ['amount'],
      active: true,
    };
    const userCfg = {
      label: 'User Label',
      active: false,
    };

    const merged = deepMergeTrackerConfig(defaultCfg, userCfg);

    expect(merged.label).toBe('User Label');
    expect(merged.active).toBe(false);
    // Untouched primitives survive from default
    expect(merged.icon).toBe('📊');
    expect(merged.folder).toBe('Trackers/Default');
    expect(merged.required).toEqual(['amount']);
  });

  // ── Immutability ─────────────────────────────────────────────────────

  it('deepMergeTrackerConfig does not mutate inputs', () => {
    const defaultCfg = {
      label: 'Test',
      formDefaults: { colour: 'blue', size: 'medium' },
      snippetOpts: { heading: 'H' },
    };
    const userCfg = {
      formDefaults: { colour: 'red' },
    };

    // Snapshot the inputs
    const defaultCopy = JSON.parse(JSON.stringify(defaultCfg));
    const userCopy = JSON.parse(JSON.stringify(userCfg));

    deepMergeTrackerConfig(defaultCfg, userCfg);

    // Inputs must be unchanged
    expect(defaultCfg).toEqual(defaultCopy);
    expect(userCfg).toEqual(userCopy);
  });

  // ── Integration: loadSettings round-trip ─────────────────────────────

  it('loadSettings deep-merges formDefaults over a shipped default tracker', async () => {
    // The shipped DEFAULT_SETTINGS does not include formDefaults on example
    // trackers, but user-saved configs commonly will. Verify the full
    // loadSettings → mergeSettings → deepMergeTrackerConfig path handles a
    // tracker that carries formDefaults.
    const saved = {
      trackerConfigs: {
        'type/example-substance': {
          formDefaults: { amount: 5 },
        },
      },
    };

    const result = await loadSettings(fakePlugin(saved));
    const cfg = result.trackerConfigs['type/example-substance'];

    expect(cfg.formDefaults).toBeDefined();
    expect(cfg.formDefaults.amount).toBe(5);
    expect(cfg.label).toBe(
      DEFAULT_SETTINGS.trackerConfigs['type/example-substance'].label
    );
  });
});
