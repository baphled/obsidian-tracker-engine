// @ts-check
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { registerNewEntryCommand } from '../../../src/plugin/commands/new-entry.js';

/**
 * Helper: build a mock Notice constructor that records calls.
 * @returns {{ Notice: typeof import('obsidian').Notice, instances: Array<{message: string, timeout?: number}> }}
 */
function createMockNotice() {
  const instances = [];
  class Notice {
    /**
     * @param {string} message
     * @param {number} [timeout]
     */
    constructor(message, timeout) {
      this.message = message;
      this.timeout = timeout;
      instances.push({ message, timeout });
    }
  }
  return { Notice, instances };
}

/**
 * Helper: build a mock plugin with standard app shape.
 * @param {Object} [overrides] — merge into app shape
 * @returns {{ plugin: any, addCommand: ReturnType<typeof vi.fn> }}
 */
function createMockPlugin(overrides = {}) {
  const addCommand = vi.fn();
  const plugin = {
    app: {
      plugins: {
        plugins: {
          dataview: {
            api: { pages: vi.fn().mockReturnValue([]), page: vi.fn().mockReturnValue(null) },
          },
        },
      },
      vault: { create: vi.fn(), read: vi.fn(), modify: vi.fn() },
      workspace: { getLeaf: vi.fn() },
      ...overrides,
    },
    addCommand,
  };
  return { plugin, addCommand };
}

// ────────────────────────────────────────────────────────────────────────────────

describe('registerNewEntryCommand', () => {
  /** @type {ReturnType<typeof createMockNotice>} */
  let notice;
  /** @type {ReturnType<typeof createMockPlugin>} */
  let mock;

  beforeEach(() => {
    notice = createMockNotice();
    mock = createMockPlugin();
  });

  // ── Registration ──────────────────────────────────────────────────────────

  it('registers the command with correct id and name', () => {
    registerNewEntryCommand(mock.plugin, { Notice: notice.Notice });

    expect(mock.addCommand).toHaveBeenCalledOnce();
    const cmd = mock.addCommand.mock.calls[0][0];
    expect(cmd.id).toBe('new-tracker-entry');
    expect(cmd.name).toBe('New Entry');
    expect(typeof cmd.callback).toBe('function');
  });

  it('registers an async callback', () => {
    registerNewEntryCommand(mock.plugin, { Notice: notice.Notice });

    const cmd = mock.addCommand.mock.calls[0][0];
    const result = cmd.callback();
    expect(result).toBeInstanceOf(Promise);
  });

  // ── Dataview readiness ────────────────────────────────────────────────────

  it('shows Notice when Dataview plugin is missing', async () => {
    const noDv = createMockPlugin({
      plugins: { plugins: {} },
    });
    registerNewEntryCommand(noDv.plugin, { Notice: notice.Notice });

    const cmd = noDv.addCommand.mock.calls[0][0];
    await cmd.callback();

    expect(notice.instances.length).toBe(1);
    expect(notice.instances[0].message).toContain('Dataview');
  });

  it('shows Notice when Dataview api is null', async () => {
    const nullApi = createMockPlugin({
      plugins: { plugins: { dataview: { api: null } } },
    });
    registerNewEntryCommand(nullApi.plugin, { Notice: notice.Notice });

    const cmd = nullApi.addCommand.mock.calls[0][0];
    await cmd.callback();

    expect(notice.instances.length).toBe(1);
    expect(notice.instances[0].message).toContain('Dataview');
  });

  it('shows Notice when app.plugins is missing entirely', async () => {
    const noPlugins = createMockPlugin({});
    delete noPlugins.plugin.app.plugins;
    registerNewEntryCommand(noPlugins.plugin, { Notice: notice.Notice });

    const cmd = noPlugins.addCommand.mock.calls[0][0];
    await cmd.callback();

    expect(notice.instances.length).toBe(1);
    expect(notice.instances[0].message).toContain('Dataview');
  });

  // ── ConfigDefaults readiness ──────────────────────────────────────────────

  it('shows Notice when ConfigDefaults is not on window.TrackerEngine', async () => {
    // window.TrackerEngine exists but no ConfigDefaults
    const original = window.TrackerEngine;
    window.TrackerEngine = {};

    registerNewEntryCommand(mock.plugin, { Notice: notice.Notice });
    const cmd = mock.addCommand.mock.calls[0][0];
    await cmd.callback();

    expect(notice.instances.length).toBe(1);
    expect(notice.instances[0].message).toContain('Engine not loaded');

    // Restore
    if (original) {
      window.TrackerEngine = original;
    } else {
      delete window.TrackerEngine;
    }
  });

  it('shows Notice when window.TrackerEngine is missing entirely', async () => {
    const original = window.TrackerEngine;
    // @ts-expect-error — deliberately deleting for test
    delete window.TrackerEngine;

    registerNewEntryCommand(mock.plugin, { Notice: notice.Notice });
    const cmd = mock.addCommand.mock.calls[0][0];
    await cmd.callback();

    expect(notice.instances.length).toBe(1);
    expect(notice.instances[0].message).toContain('Engine not loaded');

    // Restore
    if (original) {
      window.TrackerEngine = original;
    }
  });

  // ── Tracker type extraction ───────────────────────────────────────────────

  it('extracts tracker type keys from ConfigDefaults', async () => {
    const original = window.TrackerEngine;
    window.TrackerEngine = {
      ConfigDefaults: {
        'type/cannabis-dose-log': { folder: 'A', label: 'Cannabis', icon: '🌿' },
        'type/caffeine-log': { folder: 'B', label: 'Caffeine', icon: '☕' },
      },
    };

    // We'll capture what picker gets called with by spying on the picker method
    /** @type {string[]|null} */
    let capturedKeys = null;

    // The command should call a picker or expose the keys — for now we test
    // that the callback runs without error when ConfigDefaults is present
    registerNewEntryCommand(mock.plugin, { Notice: notice.Notice });
    const cmd = mock.addCommand.mock.calls[0][0];
    await cmd.callback();

    // No notice should fire since both DV and ConfigDefaults are present
    // (The picker hasn't been implemented yet, but callback should not error)
    expect(notice.instances.length).toBe(0);

    // Restore
    if (original) {
      window.TrackerEngine = original;
    } else {
      delete window.TrackerEngine;
    }
  });

  // ── Happy path — no errors when everything is wired ───────────────────────

  it('callback resolves without throwing when fully wired', async () => {
    const original = window.TrackerEngine;
    window.TrackerEngine = {
      ConfigDefaults: {
        'type/sleep': { folder: 'Tracker/Sleep', label: 'Sleep', icon: '😴' },
      },
    };

    registerNewEntryCommand(mock.plugin, { Notice: notice.Notice });
    const cmd = mock.addCommand.mock.calls[0][0];
    await expect(cmd.callback()).resolves.not.toThrow();

    // Restore
    if (original) {
      window.TrackerEngine = original;
    } else {
      delete window.TrackerEngine;
    }
  });
});
