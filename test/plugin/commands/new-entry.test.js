// @ts-check
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { registerNewEntryCommand } from '../../../src/plugin/commands/new-entry.js';

/**
 * Helper: build a mock Notice constructor that records calls.
 * @returns {{ Notice: any, instances: Array<{message: string, timeout?: number}> }}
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

/** Mock EntryModal that records open() calls. */
function createMockEntryModal() {
  const opened = [];
  class MockEntryModal {
    constructor(app, opts) {
      this.app = app;
      this.opts = opts;
      opened.push({ app, opts });
    }
    open() {
      opened.push({ opened: true });
    }
  }
  return { EntryModal: MockEntryModal, opened };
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
    const original = window.TrackerEngine;
    window.TrackerEngine = {};

    registerNewEntryCommand(mock.plugin, { Notice: notice.Notice });
    const cmd = mock.addCommand.mock.calls[0][0];
    await cmd.callback();

    expect(notice.instances.length).toBe(1);
    expect(notice.instances[0].message).toContain('Engine not loaded');

    if (original) window.TrackerEngine = original;
    else delete window.TrackerEngine;
  });

  it('shows Notice when window.TrackerEngine is missing entirely', async () => {
    const original = window.TrackerEngine;
    delete window.TrackerEngine;

    registerNewEntryCommand(mock.plugin, { Notice: notice.Notice });
    const cmd = mock.addCommand.mock.calls[0][0];
    await cmd.callback();

    expect(notice.instances.length).toBe(1);
    expect(notice.instances[0].message).toContain('Engine not loaded');

    if (original) window.TrackerEngine = original;
  });

  // ── Modal mode (default) ──────────────────────────────────────────────────

  it('opens EntryModal when entryMode is modal (default)', async () => {
    const original = window.TrackerEngine;
    window.TrackerEngine = {
      ConfigDefaults: { 'type/cannabis-dose-log': {} },
    };

    const { EntryModal: MockModal, opened } = createMockEntryModal();
    mock.plugin.settings = { entryMode: 'modal' };

    registerNewEntryCommand(mock.plugin, {
      Notice: notice.Notice,
      EntryModal: MockModal,
      fsAdapter: {},
      fileClassReader: { fields: () => ({}), options: () => [], range: () => ({}), type: () => null },
    });

    const cmd = mock.addCommand.mock.calls[0][0];
    await cmd.callback();

    expect(notice.instances.length).toBe(0);
    expect(opened.length).toBeGreaterThan(0);

    // M4: modal should NOT receive a hardcoded fileClassName so the picker shows
    const modalOpts = opened.find((o) => o.opts)?.opts;
    expect(modalOpts?.fileClassName).toBeFalsy();

    if (original) window.TrackerEngine = original;
    else delete window.TrackerEngine;
  });

  // ── Lens mode (deferred) ──────────────────────────────────────────────────

  it('passes recentDoses to EntryModal when RecentDosePicker is available', async () => {
    const original = window.TrackerEngine;
    const mockDoses = [
      { label: 'Test Dose', dayISO: '2026-06-01', doseTime: '10:00', product: 'Test', sessionRole: 'fresh' },
    ];
    window.TrackerEngine = {
      ConfigDefaults: { 'type/cannabis-dose-log': {} },
      RecentDosePicker: class {
        constructor(opts) { this._opts = opts; }
        recentDoses() { return mockDoses; }
      },
    };

    const { EntryModal: MockModal, opened } = createMockEntryModal();
    mock.plugin.settings = { entryMode: 'modal' };

    registerNewEntryCommand(mock.plugin, {
      Notice: notice.Notice,
      EntryModal: MockModal,
      fsAdapter: {},
      fileClassReader: { fields: () => ({}), options: () => [], range: () => ({}), type: () => null },
    });

    const cmd = mock.addCommand.mock.calls[0][0];
    await cmd.callback();

    const modalOpts = opened.find((o) => o.opts)?.opts;
    expect(modalOpts?.recentDoses).toEqual(mockDoses);

    if (original) window.TrackerEngine = original;
    else delete window.TrackerEngine;
  });

  it('passes null recentDoses when RecentDosePicker is not available', async () => {
    const original = window.TrackerEngine;
    window.TrackerEngine = {
      ConfigDefaults: { 'type/cannabis-dose-log': {} },
    };

    const { EntryModal: MockModal, opened } = createMockEntryModal();
    mock.plugin.settings = { entryMode: 'modal' };

    registerNewEntryCommand(mock.plugin, {
      Notice: notice.Notice,
      EntryModal: MockModal,
      fsAdapter: {},
      fileClassReader: { fields: () => ({}), options: () => [], range: () => ({}), type: () => null },
    });

    const cmd = mock.addCommand.mock.calls[0][0];
    await cmd.callback();

    const modalOpts = opened.find((o) => o.opts)?.opts;
    expect(modalOpts?.recentDoses).toBeNull();

    if (original) window.TrackerEngine = original;
    else delete window.TrackerEngine;
  });

  it('shows Notice "Lens mode coming soon" when entryMode is lens', async () => {
    const original = window.TrackerEngine;
    window.TrackerEngine = {
      ConfigDefaults: { 'type/cannabis-dose-log': {} },
    };

    mock.plugin.settings = { entryMode: 'lens' };

    registerNewEntryCommand(mock.plugin, { Notice: notice.Notice });
    const cmd = mock.addCommand.mock.calls[0][0];
    await cmd.callback();

    expect(notice.instances.length).toBe(1);
    expect(notice.instances[0].message).toContain('Lens mode coming soon');

    if (original) window.TrackerEngine = original;
    else delete window.TrackerEngine;
  });

  // ── Happy path ────────────────────────────────────────────────────────────

  it('callback resolves without throwing when fully wired with modal', async () => {
    const original = window.TrackerEngine;
    window.TrackerEngine = {
      ConfigDefaults: { 'type/sleep': { folder: 'Tracker/Sleep', label: 'Sleep' } },
    };

    const { EntryModal: MockModal, opened } = createMockEntryModal();
    mock.plugin.settings = { entryMode: 'modal' };

    registerNewEntryCommand(mock.plugin, {
      Notice: notice.Notice,
      EntryModal: MockModal,
      fsAdapter: {},
      fileClassReader: { fields: () => ({}), options: () => [], range: () => ({}), type: () => null },
    });

    const cmd = mock.addCommand.mock.calls[0][0];
    await expect(cmd.callback()).resolves.not.toThrow();
    expect(opened.length).toBeGreaterThan(0);

    if (original) window.TrackerEngine = original;
    else delete window.TrackerEngine;
  });

  it('shows Notice when EntryModal is unavailable on engine', async () => {
    const original = window.TrackerEngine;
    window.TrackerEngine = {
      ConfigDefaults: { 'type/sleep': {} },
    };

    mock.plugin.settings = { entryMode: 'modal' };

    registerNewEntryCommand(mock.plugin, { Notice: notice.Notice });
    const cmd = mock.addCommand.mock.calls[0][0];
    await cmd.callback();

    expect(notice.instances.length).toBe(1);
    expect(notice.instances[0].message).toContain('Entry modal unavailable');

    if (original) window.TrackerEngine = original;
    else delete window.TrackerEngine;
  });
});
