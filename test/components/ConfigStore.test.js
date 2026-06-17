// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigStore } from '../../src/components/ConfigStore.js';
import { ConfigDefaults } from '../../src/atoms/ConfigDefaults.js';
import { MockFileSystemAdapter } from '../mocks/MockFileSystemAdapter.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';
import { SettingsStore } from '../../src/components/SettingsStore.js';

/**
 * Helper: create a mock Dataview page object for a config note.
 * Only sets fields that were explicitly provided — does NOT supply defaults
 * for folder/icon/label/template/required/active so that tests can verify
 * ConfigDefaults fallback behavior.
 */
function configPage(overrides) {
  const base = {
    tag: "type/test-tracker",
    file: { path: "_config/trackers/test-config.md", name: "test-config.md" },
    type: ["tracker-config"],
    tags: ["type/tracker-config"],
  };
  return { ...base, ...overrides };
}

describe('ConfigStore', () => {
  /** @type {ConfigStore} */
  let store;
  /** @type {MockFileSystemAdapter} */
  let fs;
  /** @type {MockDataviewAdapter} */
  let dv;

  beforeEach(() => {
    fs = new MockFileSystemAdapter();
    dv = new MockDataviewAdapter();
    store = new ConfigStore({
      fsAdapter: fs,
      dvAdapter: dv,
      defaults: ConfigDefaults,
    });
  });

  it('starts uninitialised', () => {
    expect(store.initialized).toBe(false);
  });

  it('initialises with empty configs when no notes exist', async () => {
    dv._setPageResult("#type/tracker-config", []);
    await store.init();
    expect(store.initialized).toBe(true);
    // Should still have ConfigDefaults entries even without notes
    expect(store.tags().length).toBeGreaterThan(0);
    expect(store.tags()).toContain("type/caffeine-log");
  });

  it('merges config note frontmatter over ConfigDefaults', async () => {
    dv._setPageResult("#type/tracker-config", [
      configPage({
        tracker: "type/caffeine-log",
        label: "My Custom Caffeine",
        icon: "⚡",
        // NOT setting folder — should fall back to ConfigDefaults
        NOT_setting_required: true,
      }),
    ]);

    await store.init();

    const cfg = store.config("type/caffeine-log");
    expect(cfg).not.toBeNull();
    expect(cfg.label).toBe("My Custom Caffeine");
    expect(cfg.icon).toBe("⚡");
    // folder should fall back to ConfigDefaults since note didn't set it
    expect(cfg.folder).toBe(ConfigDefaults["type/caffeine-log"].folder);
    // required should fall back too since note didn't set it
    expect(cfg.required).toEqual(ConfigDefaults["type/caffeine-log"].required);
  });

  it('returns ConfigDefaults values for tags without config notes', async () => {
    dv._setPageResult("#type/tracker-config", [
      configPage({ tracker: "type/caffeine-log", label: "Caffeine", icon: "☕" }),
    ]);

    await store.init();

    // This tag has a config note
    expect(store.config("type/caffeine-log")).not.toBeNull();
    // This tag does NOT have a config note — should still be in the store
    expect(store.config("type/nicotine-log")).not.toBeNull();
    expect(store.config("type/nicotine-log").label).toBe("Nicotine");
  });

  it('returns null for completely unknown tags', async () => {
    dv._setPageResult("#type/tracker-config", []);
    await store.init();
    expect(store.config("type/does-not-exist")).toBeNull();
  });

  it('returns all configs as a Map', async () => {
    dv._setPageResult("#type/tracker-config", [
      configPage({ tracker: "type/caffeine-log", label: "Caffeine", icon: "☕" }),
      configPage({ tracker: "type/nicotine-log", label: "Nicotine", icon: "🚬" }),
    ]);

    await store.init();

    const all = store.allConfigs();
    expect(all instanceof Map).toBe(true);
    expect(all.has("type/caffeine-log")).toBe(true);
    expect(all.has("type/nicotine-log")).toBe(true);
  });

  it('reports active status correctly', async () => {
    dv._setPageResult("#type/tracker-config", [
      configPage({ tracker: "type/active-tracker", label: "Active", icon: "✅", active: true }),
      configPage({ tracker: "type/inactive-tracker", label: "Inactive", icon: "❌", active: false }),
    ]);

    await store.init();

    expect(store.isActive("type/active-tracker")).toBe(true);
    expect(store.isActive("type/inactive-tracker")).toBe(false);
    // Default (no note): should be active
    expect(store.isActive("type/caffeine-log")).toBe(true);
  });

  it('provides requiredFor() from config', async () => {
    dv._setPageResult("#type/tracker-config", [
      configPage({
        tracker: "type/caffeine-log",
        label: "Caffeine",
        icon: "☕",
        required: ["mg_estimated"],
      }),
    ]);

    await store.init();

    expect(store.requiredFor("type/caffeine-log")).toEqual(["mg_estimated"]);
    // Default fallback
    expect(store.requiredFor("type/nicotine-log")).toEqual(ConfigDefaults["type/nicotine-log"].required);
  });

  it('checks isComplete() against a Dataview page', async () => {
    dv._setPageResult("#type/tracker-config", [
      configPage({
        tracker: "type/test-complete-tracker",
        label: "Complete Test",
        icon: "✅",
        required: ["field_a", "field_b"],
      }),
    ]);

    await store.init();

    // Page missing required fields
    const incompletePage = { field_a: "value" }; // missing field_b
    expect(store.isComplete("type/test-complete-tracker", incompletePage)).toBe(false);

    // Page with all required fields
    const completePage = { field_a: "value", field_b: "value" };
    expect(store.isComplete("type/test-complete-tracker", completePage)).toBe(true);

    // Empty strings count as incomplete
    const blankPage = { field_a: "value", field_b: "" };
    expect(store.isComplete("type/test-complete-tracker", blankPage)).toBe(false);

    // Tags with empty required array → always complete
    // hydration-log has required: [] in ConfigDefaults
    expect(store.isComplete("type/hydration-log", {})).toBe(true);
  });

  it('captures extra/custom fields from config notes', async () => {
    dv._setPageResult("#type/tracker-config", [
      configPage({
        tracker: "type/test-tracker",
        label: "Test",
        icon: "🧪",
        color: "#ff0000",
        default_dashboard: "compact",
        enabled_widgets: ["today", "insights"],
      }),
    ]);

    await store.init();

    const cfg = store.config("type/test-tracker");
    expect(cfg.color).toBe("#ff0000");
    expect(cfg.default_dashboard).toBe("compact");
    expect(cfg.enabled_widgets).toEqual(["today", "insights"]);
  });

  it('supports config change listeners', async () => {
    dv._setPageResult("#type/tracker-config", [configPage({ tracker: "type/foo", label: "Foo", icon: "F" })]);
    await store.init();

    let called = false;
    const unsub = store.onConfigChange(() => { called = true; });
    await store.refresh();
    expect(called).toBe(true);
    unsub();
  });

  it('supports unsubscribing from change listeners', async () => {
    dv._setPageResult("#type/tracker-config", []);
    await store.init();

    let callCount = 0;
    const unsub = store.onConfigChange(() => { callCount++; });
    unsub();
    await store.refresh();
    expect(callCount).toBe(0);
  });

  it('reflects refreshed config after source update', async () => {
    dv._setPageResult("#type/tracker-config", [
      configPage({ tracker: "type/test-tracker", label: "Original", icon: "O" }),
    ]);
    await store.init();
    expect(store.config("type/test-tracker").label).toBe("Original");

    // Simulate updating the config note by changing mock data
    dv._setPageResult("#type/tracker-config", [
      configPage({ tracker: "type/test-tracker", label: "Updated", icon: "U" }),
    ]);
    await store.refresh();

    expect(store.config("type/test-tracker").label).toBe("Updated");
  });

  it('destroys cleanly', async () => {
    await store.init();
    store.destroy();
    expect(store.initialized).toBe(false);
    expect(store.tags().length).toBe(0);
  });

  it('returns ConfigDefaults from config() before init', () => {
    // Before init, config should still work using ConfigDefaults
    const cfg = store.config("type/caffeine-log");
    expect(cfg).not.toBeNull();
    expect(cfg.label).toBe(ConfigDefaults["type/caffeine-log"].label);
    expect(cfg.active).toBe(true);
  });

  it('handles config notes with missing required tag field', async () => {
    dv._setPageResult("#type/tracker-config", [
      { label: "No Tag", icon: "❌", file: { path: "x.md" } },  // missing tag — should be skipped
      configPage({ tracker: "type/valid", label: "Valid", icon: "✅" }),
    ]);

    await store.init();

    // Only the valid entry should be in configs
    expect(store.config("type/valid")).not.toBeNull();
    // The tag-less note should NOT create an entry
    expect(store.tags()).not.toContain(undefined);
  });

  it('hierarchical merge: note fields override defaults', async () => {
    dv._setPageResult("#type/tracker-config", [
      configPage({
        tracker: "type/sleep",
        label: "Custom Sleep",
        // NOT setting folder, icon, required — should fall back to ConfigDefaults
      }),
    ]);

    await store.init();

    const cfg = store.config("type/sleep");
    expect(cfg.label).toBe("Custom Sleep"); // from note
    expect(cfg.folder).toBe(ConfigDefaults["type/sleep"].folder); // from defaults
    expect(cfg.icon).toBe(ConfigDefaults["type/sleep"].icon); // from defaults
    expect(cfg.required).toEqual(ConfigDefaults["type/sleep"].required); // from defaults
  });

  // ─── Config path resolution tests ─────────────────────────────────────────

  describe('config path resolution', () => {
    it('uses default config path when no SettingsStore or constructor path given', async () => {
      dv._setPageResult("#type/tracker-config", [
        { tracker: 'type/in-path', file: { path: '_config/trackers/valid.md' }, label: 'In Path', icon: '✅' },
        { tracker: 'type/outside', file: { path: 'somewhere/else/config.md' }, label: 'Outside', icon: '❌' },
      ]);

      const defaultStore = new ConfigStore({
        fsAdapter: fs,
        dvAdapter: dv,
        defaults: {},
      });
      await defaultStore.init();

      expect(defaultStore.config('type/in-path')).not.toBeNull();
      expect(defaultStore.config('type/in-path').label).toBe('In Path');
      expect(defaultStore.config('type/outside')).toBeNull();
    });

    it('uses constructor configPath when provided', async () => {
      dv._setPageResult("#type/tracker-config", [
        { tracker: 'type/in-custom', file: { path: 'custom/trackers/note.md' }, label: 'Custom', icon: '🎯' },
        { tracker: 'type/in-default', file: { path: '_config/trackers/default.md' }, label: 'Default Path', icon: '📋' },
      ]);

      const customStore = new ConfigStore({
        fsAdapter: fs,
        dvAdapter: dv,
        defaults: {},
        configPath: 'custom/trackers/',
      });
      await customStore.init();

      expect(customStore.config('type/in-custom')).not.toBeNull();
      expect(customStore.config('type/in-custom').label).toBe('Custom');
      expect(customStore.config('type/in-default')).toBeNull();
    });

    it('uses SettingsStore tracker_config_path when available', async () => {
      const settingsFs = new MockFileSystemAdapter({
        '_config/tracker-settings.md': '---\ntracker_config_path: custom/settings-trackers/\n---\n',
      });
      dv._setPageResult("#type/tracker-config", [
        { tracker: 'type/from-settings', file: { path: 'custom/settings-trackers/a.md' }, label: 'Settings Path', icon: '⚙️' },
        { tracker: 'type/from-default', file: { path: '_config/trackers/b.md' }, label: 'Default Path', icon: '📋' },
      ]);

      const settingsStore = new SettingsStore({ fsAdapter: settingsFs });
      await settingsStore.init();

      const settingsCfgStore = new ConfigStore({
        fsAdapter: settingsFs,
        dvAdapter: dv,
        defaults: {},
        settingsStore,
      });
      await settingsCfgStore.init();

      expect(settingsCfgStore.config('type/from-settings')).not.toBeNull();
      expect(settingsCfgStore.config('type/from-settings').label).toBe('Settings Path');
      expect(settingsCfgStore.config('type/from-default')).toBeNull();
    });

    it('uses SettingsStore fallback default when no explicit tracker_config_path', async () => {
      const settingsFs = new MockFileSystemAdapter({
        '_config/tracker-settings.md': '---\nsome_other_key: value\n---\n',
      });
      dv._setPageResult("#type/tracker-config", [
        { tracker: 'type/in-default', file: { path: '_config/trackers/note.md' }, label: 'Default', icon: '✅' },
        { tracker: 'type/outside', file: { path: 'fallback/dir/note.md' }, label: 'Outside', icon: '❌' },
      ]);

      const settingsStore = new SettingsStore({ fsAdapter: settingsFs });
      await settingsStore.init();

      const fallbackStore = new ConfigStore({
        fsAdapter: settingsFs,
        dvAdapter: dv,
        defaults: {},
        settingsStore,
        configPath: 'fallback/dir/',
      });
      await fallbackStore.init();

      expect(fallbackStore.config('type/in-default')).not.toBeNull();
      expect(fallbackStore.config('type/in-default').label).toBe('Default');
      expect(fallbackStore.config('type/outside')).toBeNull();
    });

    it('SettingsStore path overrides constructor configPath when both set', async () => {
      const settingsFs = new MockFileSystemAdapter({
        '_config/tracker-settings.md': '---\ntracker_config_path: settings/wins/\n---\n',
      });
      dv._setPageResult("#type/tracker-config", [
        { tracker: 'type/settings-wins', file: { path: 'settings/wins/note.md' }, label: 'Settings Wins', icon: '👑' },
        { tracker: 'type/constructor-loses', file: { path: 'constructor/path/note.md' }, label: 'Constructor Loses', icon: '❌' },
      ]);

      const settingsStore = new SettingsStore({ fsAdapter: settingsFs });
      await settingsStore.init();

      const overrideStore = new ConfigStore({
        fsAdapter: settingsFs,
        dvAdapter: dv,
        defaults: {},
        settingsStore,
        configPath: 'constructor/path/',
      });
      await overrideStore.init();

      expect(overrideStore.config('type/settings-wins')).not.toBeNull();
      expect(overrideStore.config('type/settings-wins').label).toBe('Settings Wins');
      expect(overrideStore.config('type/constructor-loses')).toBeNull();
    });
  });
});
