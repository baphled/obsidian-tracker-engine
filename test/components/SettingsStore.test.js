// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsStore } from '../../src/components/SettingsStore.js';
import { MockFileSystemAdapter } from '../mocks/MockFileSystemAdapter.js';

const SETTINGS_NOTE = `---
cannabis_oil_cap_ml: 30
cannabis_flower_cap_g: 60
cannabis_allowance_cycle_end_day: 23
cannabis_oil_price_per_ml: 3.99
cannabis_flower_price_per_g: 7.99
default_dashboard_window: 14
insights_enabled: true
custom_key: custom_value
---
`;

const MINIMAL_SETTINGS = `---
default_dashboard_window: 7
---
`;

describe('SettingsStore', () => {
  /** @type {SettingsStore} */
  let store;
  /** @type {MockFileSystemAdapter} */
  let fs;

  beforeEach(() => {
    fs = new MockFileSystemAdapter();
    fs._addFile('_config/tracker-settings.md', SETTINGS_NOTE);
    store = new SettingsStore({ fsAdapter: fs });
  });

  it('starts uninitialised', () => {
    expect(store.initialized).toBe(false);
  });

  it('initialises and reads settings from the settings note', async () => {
    await store.init();
    expect(store.initialized).toBe(true);
    expect(store.get('cannabis_oil_cap_ml')).toBe(30);
    expect(store.get('cannabis_flower_cap_g')).toBe(60);
    expect(store.get('cannabis_allowance_cycle_end_day')).toBe(23);
  });

  it('returns settings from the note with proper types', async () => {
    await store.init();
    expect(store.get('default_dashboard_window')).toBe(14);
    expect(store.get('insights_enabled')).toBe(true);
    expect(typeof store.get('insights_enabled')).toBe('boolean');
    expect(store.get('cannabis_oil_price_per_ml')).toBe(3.99);
  });

  it('returns all() merged with defaults', async () => {
    await store.init();
    const all = store.all();
    expect(all.cannabis_oil_cap_ml).toBe(30);
    expect(all.cannabis_flower_cap_g).toBe(60);
    expect(all.cannabis_allowance_cycle_end_day).toBe(23);
    expect(all.default_dashboard_window).toBe(14);
  });

  it('handles missing settings note gracefully', async () => {
    const emptyFs = new MockFileSystemAdapter();
    const emptyStore = new SettingsStore({ fsAdapter: emptyFs });
    await emptyStore.init();
    expect(emptyStore.initialized).toBe(true);
    // Should return null for unknown keys (no fallback for these)
    expect(emptyStore.get('nonexistent_key')).toBeNull();
  });

  it('returns null for unknown keys after init with a minimal note', async () => {
    const minFs = new MockFileSystemAdapter();
    minFs._addFile('_config/tracker-settings.md', MINIMAL_SETTINGS);
    const minStore = new SettingsStore({ fsAdapter: minFs });
    await minStore.init();
    expect(minStore.get('nonexistent')).toBeNull();
  });

  it('coerces numeric-looking frontmatter values to numbers', async () => {
    const numFs = new MockFileSystemAdapter();
    numFs._addFile('_config/tracker-settings.md', `---
some_number: 42
---
`);
    const numStore = new SettingsStore({ fsAdapter: numFs });
    await numStore.init();
    expect(numStore.get('some_number')).toBe(42);
    expect(typeof numStore.get('some_number')).toBe('number');
  });

  it('re-reads on refresh()', async () => {
    await store.init();
    expect(store.get('custom_key')).toBe('custom_value');

    // Simulate a change by updating the file and refreshing.
    fs._addFile('_config/tracker-settings.md', `---
custom_key: updated_value
---
`);
    await store.refresh();

    expect(store.get('custom_key')).toBe('updated_value');
  });

  it('supports change listeners', async () => {
    await store.init();
    let called = false;
    const unsub = store.onSettingChange(() => { called = true; });
    await store.refresh();
    expect(called).toBe(true);
    unsub();
  });

  it('supports unsubscribing from change listeners', async () => {
    await store.init();
    let callCount = 0;
    const unsub = store.onSettingChange(() => { callCount++; });
    unsub();
    await store.refresh();
    expect(callCount).toBe(0);
  });

  it('destroys cleanly', async () => {
    await store.init();
    store.destroy();
    expect(store.initialized).toBe(false);
  });

  it('returns fallback defaults after destroy (graceful degradation)', () => {
    store.destroy();
    // After destroy, known keys still return fallback defaults
    expect(store.get('cannabis_oil_cap_ml')).toBe(30);
  });
});
