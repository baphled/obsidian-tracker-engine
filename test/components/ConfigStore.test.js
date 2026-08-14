// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigStore } from '../../src/components/ConfigStore.js';
import { ConfigDefaults } from '../../src/atoms/ConfigDefaults.js';
import { FileClassReader } from '../../src/components/FileClassReader.js';
import { MockFileSystemAdapter } from '../mocks/MockFileSystemAdapter.js';

/**
 * Helper: create a settings config object for a tracker.
 * Only sets fields explicitly provided — ConfigDefaults provides fallbacks.
 */
function settingsConfig(overrides = {}) {
  const base = {
    label: 'Test Tracker',
    icon: '📋',
    folder: '',
    required: [],
    active: true,
    template: '',
  };
  return { ...base, ...overrides };
}

describe('ConfigStore', () => {
  /** @type {ConfigStore} */
  let store;
  /** @type {Object<string, any>} */
  let trackerConfigs;

  beforeEach(() => {
    trackerConfigs = {
      'type/caffeine-log': settingsConfig({
        label: 'Caffeine',
        icon: '☕',
        folder: 'Trackers/Caffeine',
        required: ['mg_estimated'],
        active: true,
      }),
      'type/nicotine-log': settingsConfig({
        label: 'Nicotine',
        icon: '🚬',
        folder: 'Trackers/Nicotine',
        required: ['amount'],
        active: true,
      }),
      'type/custom-tracker': settingsConfig({
        label: 'Custom',
        icon: '✨',
        folder: 'Trackers/Custom',
        required: ['field1'],
        active: false,
      }),
    };

    store = new ConfigStore({
      trackerConfigs,
      defaults: ConfigDefaults,
    });
  });

  it('starts uninitialised', () => {
    expect(store.initialized).toBe(false);
  });

  it('initialises with settings configs (no ConfigDefaults fallback since empty)', async () => {
    await store.init();
    expect(store.initialized).toBe(true);

    // Should have all settings configs
    expect(store.config('type/caffeine-log')).not.toBeNull();
    expect(store.config('type/nicotine-log')).not.toBeNull();
    expect(store.config('type/custom-tracker')).not.toBeNull();

    // Since ConfigDefaults is now empty, tags should only come from settings
    expect(store.tags().length).toBe(Object.keys(trackerConfigs).length);
  });

  it('merges settings config with ConfigDefaults fallback (none since empty)', async () => {
    await store.init();

    const cfg = store.config('type/caffeine-log');
    expect(cfg).not.toBeNull();
    expect(cfg.label).toBe('Caffeine');
    expect(cfg.icon).toBe('☕');
    expect(cfg.folder).toBe('Trackers/Caffeine');
    expect(cfg.required).toEqual(['mg_estimated']);
    expect(cfg.active).toBe(true);
  });

  it('returns null for tags not in settings (ConfigDefaults is empty)', async () => {
    await store.init();

    // type/sleep is NOT in ConfigDefaults (now empty)
    const sleepCfg = store.config('type/sleep');
    expect(sleepCfg).toBeNull();
  });

  it('returns null for completely unknown tags', async () => {
    await store.init();
    expect(store.config('type/does-not-exist')).toBeNull();
  });

  it('returns all configs as a Map', async () => {
    await store.init();
    const all = store.allConfigs();
    expect(all).toBeInstanceOf(Map);
    expect(all.has('type/caffeine-log')).toBe(true);
    expect(all.has('type/nicotine-log')).toBe(true);
    expect(all.has('type/custom-tracker')).toBe(true);
    // ConfigDefaults is empty, so no fallback entries
    expect(all.size).toBe(Object.keys(trackerConfigs).length);
  });

  it('returns all known tags', async () => {
    await store.init();
    const tags = store.tags();
    expect(tags).toContain('type/caffeine-log');
    expect(tags).toContain('type/nicotine-log');
    expect(tags).toContain('type/custom-tracker');
  });

  it('reports active status correctly', async () => {
    await store.init();
    expect(store.isActive('type/caffeine-log')).toBe(true);
    expect(store.isActive('type/custom-tracker')).toBe(false);
    // Unknown tags default to active = true
    expect(store.isActive('type/unknown')).toBe(true);
  });

  it('returns required fields for a tag', async () => {
    await store.init();
    expect(store.requiredFor('type/caffeine-log')).toEqual(['mg_estimated']);
    expect(store.requiredFor('type/custom-tracker')).toEqual(['field1']);
    expect(store.requiredFor('type/unknown')).toEqual([]);
  });

  it('checks isComplete() against a Dataview page', async () => {
    await store.init();

    // type/caffeine-log requires mg_estimated
    const completePage = { mg_estimated: 95 };
    const incompletePage = { mg_estimated: '' };
    const missingPage = {};

    expect(store.isComplete('type/caffeine-log', completePage)).toBe(true);
    expect(store.isComplete('type/caffeine-log', incompletePage)).toBe(false);
    expect(store.isComplete('type/caffeine-log', missingPage)).toBe(false);

    // Tags with no required fields are always complete
    expect(store.isComplete('type/cannabis-dose-log', {})).toBe(true);
  });

  it('supports config change listeners', async () => {
    await store.init();
    const calls = [];
    const unsubscribe = store.onChange((s) => calls.push(s));
    expect(typeof unsubscribe).toBe('function');

    // Trigger a change
    await store.setConfig('type/caffeine-log', { label: 'Updated' });
    expect(calls.length).toBe(1);
    expect(calls[0]).toBe(store);

    // Unsubscribe
    unsubscribe();
    await store.setConfig('type/caffeine-log', { label: 'Updated Again' });
    expect(calls.length).toBe(1); // No more calls
  });

  it('updates config via setConfig and notifies listeners', async () => {
    await store.init();
    const original = store.config('type/caffeine-log');
    expect(original.label).toBe('Caffeine');

    await store.setConfig('type/caffeine-log', { label: 'Coffee', active: false });

    const updated = store.config('type/caffeine-log');
    expect(updated.label).toBe('Coffee');
    expect(updated.active).toBe(false);
    // Other fields preserved
    expect(updated.icon).toBe('☕');
    expect(updated.required).toEqual(['mg_estimated']);
  });

  it('adds new tracker via setConfig', async () => {
    await store.init();
    expect(store.config('type/new-tracker')).toBeNull();

    await store.setConfig('type/new-tracker', {
      label: 'New Tracker',
      icon: '🆕',
      folder: 'Trackers/New',
      required: ['field1'],
      active: true,
    });

    const cfg = store.config('type/new-tracker');
    expect(cfg).not.toBeNull();
    expect(cfg.label).toBe('New Tracker');
    expect(cfg.icon).toBe('🆕');
    expect(cfg.folder).toBe('Trackers/New');
    expect(cfg.required).toEqual(['field1']);
    expect(cfg.active).toBe(true);
  });

  it('deletes user-added tracker via deleteConfig', async () => {
    await store.init();
    // First add a custom tracker
    await store.setConfig('type/user-tracker', {
      label: 'User Tracker',
      icon: '👤',
      folder: 'Trackers/User',
      required: [],
      active: true,
    });
    expect(store.config('type/user-tracker')).not.toBeNull();

    // Delete it
    await store.deleteConfig('type/user-tracker');
    expect(store.config('type/user-tracker')).toBeNull();
  });

  it('prevents deletion of built-in trackers (those in initial settings)', async () => {
    await store.init();
    const builtinTag = 'type/caffeine-log';
    expect(store.config(builtinTag)).not.toBeNull();

    await store.deleteConfig(builtinTag);
    // Should still exist (deletion prevented)
    expect(store.config(builtinTag)).not.toBeNull();
  });

  it('refresh re-initialises from current settings', async () => {
    await store.init();
    expect(store.config('type/caffeine-log').label).toBe('Caffeine');

    // Simulate external settings change
    trackerConfigs['type/caffeine-log'] = settingsConfig({
      label: 'External Change',
      icon: '🔄',
      folder: 'Trackers/External',
      required: [],
      active: true,
    });

    await store.refresh();
    expect(store.config('type/caffeine-log').label).toBe('External Change');
  });

  it('destroy clears all state', async () => {
    await store.init();
    expect(store.initialized).toBe(true);
    expect(store.tags().length).toBeGreaterThan(0);

    store.destroy();

    expect(store.initialized).toBe(false);
    expect(store.tags()).toEqual([]);
    // After destroy, config() falls back to ConfigDefaults (uninitialized behavior)
    // Since ConfigDefaults is now empty, it returns null
    expect(store.config('type/caffeine-log')).toBeNull();
  });
});

/**
 * Helper: build a config-note (Feed B) markdown body with the given frontmatter.
 * Frontmatter values are JSON-encoded the same way FileClassReader tests do.
 */
function configNote(fmEntries) {
  const lines = fmEntries.map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
  return `---\n${lines.join('\n')}\n---\nbody`;
}

/**
 * Helper: build a FileClass (Feed A) markdown body.
 */
function fileClassNote(fields, extras = {}) {
  const fm = { fields, ...extras };
  const lines = Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
  return `---\n${lines.join('\n')}\n---\nbody`;
}

describe('ConfigStore vault discovery', () => {
  /** @type {Object<string, any>} */
  let trackerConfigs;
  /** @type {MockFileSystemAdapter} */
  let fs;

  beforeEach(() => {
    trackerConfigs = {
      'type/caffeine-log': settingsConfig({
        label: 'Caffeine',
        icon: '☕',
        folder: 'Trackers/Caffeine',
        required: ['mg_estimated'],
        active: true,
        fileClassName: 'Caffeine Log',
      }),
    };
    fs = new MockFileSystemAdapter();
  });

  it('discovers tracker config notes under the default config path', async () => {
    fs._addFile('_config/trackers/mood.md', configNote([
      ['tags', 'type/tracker-config'],
      ['tag', 'type/mood'],
      ['label', 'Mood'],
      ['icon', '🧠'],
      ['folder', 'Trackers/Mood'],
      ['required', ['mood_score']],
      ['timeField', 'logged_at'],
    ]));

    const store = new ConfigStore({ trackerConfigs, fsAdapter: fs });
    await store.init();

    const cfg = store.config('type/mood');
    expect(cfg).not.toBeNull();
    expect(cfg.label).toBe('Mood');
    expect(cfg.icon).toBe('🧠');
    expect(cfg.folder).toBe('Trackers/Mood');
    expect(cfg.required).toEqual(['mood_score']);
    expect(cfg.tag).toBe('type/mood');
    expect(cfg.active).toBe(true);

    // Extra fields pass through untouched (e.g. timeField)
    expect(cfg.timeField).toBe('logged_at');

    // Discovered tag is known and tracked
    expect(store.tags()).toContain('type/mood');
    expect(store.discoveredTags()).toEqual(['type/mood']);
  });

  it('handles array-form tags in config notes', async () => {
    fs._addFile('_config/trackers/energy.md', configNote([
      ['tags', ['type/tracker-config', 'config/internal']],
      ['tag', 'type/energy'],
      ['label', 'Energy'],
      ['icon', '⚡'],
    ]));

    const store = new ConfigStore({ trackerConfigs, fsAdapter: fs });
    await store.init();

    expect(store.config('type/energy')).not.toBeNull();
    expect(store.config('type/energy').label).toBe('Energy');
  });

  it('ignores config notes without the type/tracker-config tag', async () => {
    fs._addFile('_config/trackers/not-a-config.md', configNote([
      ['tags', 'type/journal'],
      ['tag', 'type/journal'],
      ['label', 'Journal'],
    ]));
    fs._addFile('_config/trackers/no-tag-field.md', configNote([
      ['tags', 'type/tracker-config'],
      ['label', 'Missing Tag Field'],
    ]));

    const store = new ConfigStore({ trackerConfigs, fsAdapter: fs });
    await store.init();

    expect(store.config('type/journal')).toBeNull();
    expect(store.tags()).not.toContain('type/journal');
    expect(store.tags().length).toBe(1); // only settings tag
  });

  it('ignores tagged notes outside the config path', async () => {
    fs._addFile('Notes/elsewhere.md', configNote([
      ['tags', 'type/tracker-config'],
      ['tag', 'type/elsewhere'],
      ['label', 'Elsewhere'],
    ]));

    const store = new ConfigStore({ trackerConfigs, fsAdapter: fs });
    await store.init();

    expect(store.config('type/elsewhere')).toBeNull();
    expect(store.tags()).not.toContain('type/elsewhere');
  });

  it('honours a custom configPath', async () => {
    fs._addFile('Vault/Configs/mood.md', configNote([
      ['tags', 'type/tracker-config'],
      ['tag', 'type/mood'],
      ['label', 'Mood'],
    ]));

    const store = new ConfigStore({ trackerConfigs, fsAdapter: fs, configPath: 'Vault/Configs/' });
    await store.init();

    expect(store.config('type/mood')).not.toBeNull();
  });

  it('falls back to getFiles() when the config folder is not a vault folder object', async () => {
    fs._addFile('_config/trackers/sleep.md', configNote([
      ['tags', 'type/tracker-config'],
      ['tag', 'type/sleep'],
      ['label', 'Sleep'],
    ]));
    // Break the folder lookup so the getFiles() fallback path is exercised
    const origGetAbstract = fs.getAbstractFileByPath.bind(fs);
    fs.getAbstractFileByPath = (path) => (path === '_config/trackers/' ? null : origGetAbstract(path));

    const store = new ConfigStore({ trackerConfigs, fsAdapter: fs });
    await store.init();

    expect(store.config('type/sleep')).not.toBeNull();
    expect(store.config('type/sleep').label).toBe('Sleep');
  });

  it('settings win over vault config notes for conflicting fields', async () => {
    fs._addFile('_config/trackers/caffeine.md', configNote([
      ['tags', 'type/tracker-config'],
      ['tag', 'type/caffeine-log'],
      ['label', 'Vault Label'],
      ['icon', '🫗'],
      ['folder', 'Trackers/VaultCaffeine'],
      ['bodySnippet', 'caffeine'],
    ]));

    const store = new ConfigStore({ trackerConfigs, fsAdapter: fs });
    await store.init();

    const cfg = store.config('type/caffeine-log');
    // Settings values win
    expect(cfg.label).toBe('Caffeine');
    expect(cfg.icon).toBe('☕');
    expect(cfg.folder).toBe('Trackers/Caffeine');
    // Vault-only extra field still passes through
    expect(cfg.bodySnippet).toBe('caffeine');
  });

  it('vault config notes override defaults for the same tag', async () => {
    const defaults = {
      'type/caffeine-log': { label: 'Default Caffeine', icon: '🥤', folder: 'Trackers/DefaultCaffeine', required: ['default_field'] },
    };
    fs._addFile('_config/trackers/caffeine.md', configNote([
      ['tags', 'type/tracker-config'],
      ['tag', 'type/caffeine-log'],
      ['label', 'Vault Caffeine'],
    ]));

    const store = new ConfigStore({ trackerConfigs: {}, defaults, fsAdapter: fs });
    await store.init();

    const cfg = store.config('type/caffeine-log');
    expect(cfg.label).toBe('Vault Caffeine');
    // Non-overridden defaults still fill in
    expect(cfg.icon).toBe('🥤');
    expect(cfg.folder).toBe('Trackers/DefaultCaffeine');
    expect(cfg.required).toEqual(['default_field']);
  });

  it('discovers tracker blocks from FileClass notes (Feed A) filling settings gaps', async () => {
    fs._addFile('Class/Caffeine Log.md', fileClassNote([], {
      tagNames: ['type/caffeine-log'],
      tracker: { icon: '⚡', folder: 'Trackers/FromVault', timeField: 'logged_at' },
    }));

    // Settings entry deliberately lacks icon/folder so the vault block fills them
    const leanConfigs = { 'type/caffeine-log': { label: 'Caffeine', fileClassName: 'Caffeine Log' } };
    const reader = new FileClassReader({ fsAdapter: fs, trackerConfigs: leanConfigs });
    const store = new ConfigStore({ trackerConfigs: leanConfigs, fileClassReader: reader });
    await store.init();

    const cfg = store.config('type/caffeine-log');
    // Label comes from settings; vault block fills icon/folder and extras
    expect(cfg.label).toBe('Caffeine');
    expect(cfg.icon).toBe('⚡');
    expect(cfg.folder).toBe('Trackers/FromVault');
    expect(cfg.timeField).toBe('logged_at');
  });

  it('settings win over FileClass tracker blocks on conflicts', async () => {
    fs._addFile('Class/Caffeine Log.md', fileClassNote([], {
      tagNames: ['type/caffeine-log'],
      tracker: { label: 'Vault Label', icon: '⚡', folder: 'Trackers/FromVault' },
    }));

    const reader = new FileClassReader({ fsAdapter: fs, trackerConfigs });
    const store = new ConfigStore({ trackerConfigs, fileClassReader: reader });
    await store.init();

    const cfg = store.config('type/caffeine-log');
    expect(cfg.label).toBe('Caffeine');
    expect(cfg.icon).toBe('☕');
    expect(cfg.folder).toBe('Trackers/Caffeine');
  });

  it('key Feed A entries by reader.tagFor when it differs from the settings tag', async () => {
    // Settings tag says "type/wrong-tag" but the FileClass declares "type/right-tag"
    fs._addFile('Class/Caffeine Log.md', fileClassNote([], {
      tagNames: ['type/right-tag'],
      tracker: { label: 'Relabelled', icon: '♻️' },
    }));

    const mismatchConfigs = { 'type/wrong-tag': settingsConfig({ label: 'Wrong', fileClassName: 'Caffeine Log' }) };
    const reader = new FileClassReader({ fsAdapter: fs, trackerConfigs: mismatchConfigs });
    const store = new ConfigStore({ trackerConfigs: mismatchConfigs, fileClassReader: reader });
    await store.init();

    expect(store.config('type/right-tag')).not.toBeNull();
    expect(store.config('type/right-tag').label).toBe('Relabelled');
    expect(store.tags()).toContain('type/right-tag');
    expect(store.discoveredTags()).toContain('type/right-tag');
  });

  it('skips FileClass entries with an empty tracker block or no tag', async () => {
    fs._addFile('Class/No Tracker.md', fileClassNote([], { tagNames: ['type/no-block'] }));
    fs._addFile('Class/No Tag.md', fileClassNote([], { tracker: { label: 'Untagged' } }));

    const reader = new FileClassReader({ fsAdapter: fs, trackerConfigs });
    const store = new ConfigStore({ trackerConfigs, fileClassReader: reader });
    await store.init();

    expect(store.config('type/no-block')).toBeNull();
    expect(store.tags().length).toBe(1);
  });

  it('config-note feed overrides FileClass feed within the vault layer', async () => {
    fs._addFile('Class/Caffeine Log.md', fileClassNote([], {
      tagNames: ['type/caffeine-log'],
      tracker: { label: 'FileClass Label', icon: '📁' },
    }));
    fs._addFile('_config/trackers/caffeine.md', configNote([
      ['tags', 'type/tracker-config'],
      ['tag', 'type/caffeine-log'],
      ['label', 'Config Note Label'],
    ]));

    // Anchor Feed A via defaults (settings empty) so both feeds target the same tag
    const defaults = { 'type/caffeine-log': { label: 'Default', icon: '🥤', fileClassName: 'Caffeine Log' } };
    const reader = new FileClassReader({ fsAdapter: fs, trackerConfigs: {} });
    const store = new ConfigStore({ trackerConfigs: {}, defaults, fileClassReader: reader, fsAdapter: fs });
    await store.init();

    const cfg = store.config('type/caffeine-log');
    expect(cfg.label).toBe('Config Note Label');
    // Feed A field survives where Feed B is silent
    expect(cfg.icon).toBe('📁');
  });

  it('resolves settings > vault > defaults across one conflicting field', async () => {
    const defaults = {
      'type/sleep': { label: 'Default Sleep', icon: '😴', folder: 'Trackers/DefaultSleep', required: ['default_field'] },
    };
    fs._addFile('_config/trackers/sleep.md', configNote([
      ['tags', 'type/tracker-config'],
      ['tag', 'type/sleep'],
      ['label', 'Vault Sleep'],
    ]));
    // Settings entry deliberately lacks icon so the defaults icon survives
    const settings = { 'type/sleep': { label: 'Settings Sleep', folder: 'Trackers/SettingsSleep' } };

    const store = new ConfigStore({ trackerConfigs: settings, defaults, fsAdapter: fs });
    await store.init();

    const cfg = store.config('type/sleep');
    expect(cfg.label).toBe('Settings Sleep');
    expect(cfg.folder).toBe('Trackers/SettingsSleep');
    expect(cfg.icon).toBe('😴'); // from defaults
  });

  it('discovered tags are refused by deleteConfig', async () => {
    fs._addFile('_config/trackers/mood.md', configNote([
      ['tags', 'type/tracker-config'],
      ['tag', 'type/mood'],
      ['label', 'Mood'],
    ]));

    const store = new ConfigStore({ trackerConfigs, fsAdapter: fs });
    await store.init();

    expect(store.config('type/mood')).not.toBeNull();
    await store.deleteConfig('type/mood');
    // Refused — still present
    expect(store.config('type/mood')).not.toBeNull();
  });

  it('headless (no adapters): discovery silently skipped, behaviour unchanged', async () => {
    const store = new ConfigStore({ trackerConfigs, defaults: ConfigDefaults });
    await store.init();

    expect(store.config('type/caffeine-log')).not.toBeNull();
    expect(store.config('type/mood')).toBeNull();
    expect(store.tags().length).toBe(1);
    expect(store.discoveredTags()).toEqual([]);
  });

  it('discovery re-runs cleanly on refresh', async () => {
    fs._addFile('_config/trackers/mood.md', configNote([
      ['tags', 'type/tracker-config'],
      ['tag', 'type/mood'],
      ['label', 'Mood'],
    ]));

    const store = new ConfigStore({ trackerConfigs, fsAdapter: fs });
    await store.init();
    expect(store.discoveredTags()).toEqual(['type/mood']);

    fs._addFile('_config/trackers/energy.md', configNote([
      ['tags', 'type/tracker-config'],
      ['tag', 'type/energy'],
      ['label', 'Energy'],
    ]));
    await store.refresh();

    expect(store.discoveredTags().sort()).toEqual(['type/energy', 'type/mood']);
    expect(store.tags().length).toBe(3);
  });
});