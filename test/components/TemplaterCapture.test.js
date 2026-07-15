// @ts-check
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TemplaterCapture } from '../../src/components/TemplaterCapture.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Purpose-built ObsidianAdapter test double for TemplaterCapture.
 * Tracks every call so assertions can verify notify / templater / vault /
 * workspace / fileManager interactions precisely. captureBackfill needs richer
 * file/processFrontMatter behaviour than the generic MockObsidianAdapter
 * provides, so this factory builds exactly the surface the component uses.
 *
 * @param {Object} [opts]
 * @returns {Object}
 */
function makeAdapter(opts = {}) {
  const calls = [];
  const notifications = [];
  const files = opts.files ? opts.files.slice() : [];
  const fmStore = opts.fmStore || {}; // path -> frontmatter object (for processFrontMatter)

  const adapter = {
    calls,
    notifications,
    notify(msg) { calls.push(['notify', msg]); notifications.push(msg); },
    get templater() {
      if (opts.templater === false) return null;
      return {
        create_new_note_from_template: async (tmpl, folder, vars, open) => {
          calls.push(['create_new_note_from_template', tmpl && tmpl.path, folder, vars, open]);
          if (opts.createThrows) throw new Error(opts.createThrows);
          // Simulate Templater opening a new note: set it as the active file.
          // Distinguish "explicitly null" (no active file) from "not provided"
          // (use a sensible default) so the no-active-file test path is reachable.
          adapter._activeFile = (opts.newActiveFile === undefined)
            ? {
                path: 'Tracker/New Note.md',
                basename: 'New Note',
                name: 'New Note.md',
                parent: { path: 'Tracker' },
              }
            : opts.newActiveFile;
          return adapter._activeFile;
        },
      };
    },
    get vault() {
      return {
        getFiles: () => files,
      };
    },
    get workspace() {
      const self = adapter;
      return {
        getActiveFile: () => self._activeFile,
        openLinkText: async (path, leaf, open) => {
          calls.push(['openLinkText', path, leaf, open]);
        },
      };
    },
    get fileManager() {
      const self = adapter;
      return {
        renameFile: async (file, newPath) => {
          calls.push(['renameFile', file && file.path, newPath]);
          if (opts.renameThrows) throw new Error(opts.renameThrows);
          // Reflect the rename in the file object + files list, AND migrate the
          // frontmatter store: real Obsidian preserves frontmatter across a
          // rename (the file carries it), so processFrontMatter on the renamed
          // file reads the carried-over fm.
          if (file) {
            const oldPath = file.path;
            file.path = newPath;
            file.basename = newPath.replace(/.*\//, '').replace(/\.md$/, '');
            const idx = files.findIndex((f) => f.path === oldPath);
            if (idx >= 0) files[idx] = file;
            if (oldPath && oldPath !== newPath && fmStore[oldPath] !== undefined) {
              fmStore[newPath] = fmStore[oldPath];
              delete fmStore[oldPath];
            }
          }
        },
        processFrontMatter: async (file, mutator) => {
          calls.push(['processFrontMatter', file && file.path]);
          const fm = fmStore[file && file.path] || {};
          mutator(fm);
          fmStore[file && file.path] = fm;
        },
      };
    },
    _activeFile: opts.activeFile || null,
    _setActiveFile(f) { this._activeFile = f; },
  };
  return adapter;
}

describe('TemplaterCapture', () => {
  let promptSpy;
  let originalWarn;
  let originalError;
  let i18n;

  beforeEach(() => {
    // Silence console.error/console.warn noise from intentional failure paths.
    originalWarn = console.warn;
    originalError = console.error;
    console.warn = () => {};
    console.error = () => {};
    promptSpy = null;
    i18n = createTestI18n();
  });

  afterEach(() => {
    console.warn = originalWarn;
    console.error = originalError;
    if (promptSpy) promptSpy.mockRestore();
    window["TrackerEngine"] = undefined;
    window["_audhdPrefill"] = undefined;
  });

  // ── construction ────────────────────────────────────────────────────────

  it('throws when constructed without obsAdapter', () => {
    expect(() => new TemplaterCapture(/** @type {any} */ ({}))).toThrow(/obsAdapter/);
    expect(() => new TemplaterCapture(/** @type {any} */ (undefined))).toThrow(/obsAdapter/);
  });

  // ── extractEmoji ────────────────────────────────────────────────────────

  it('extractEmoji returns the leading token', () => {
    const t = new TemplaterCapture({ obsAdapter: makeAdapter(), i18n });
    expect(t.extractEmoji('🌿 Cannabis dose')).toBe('🌿');
    expect(t.extractEmoji('🧩 AuDHD moment')).toBe('🧩');
  });

  it('extractEmoji falls back to bullet for blank / whitespace label', () => {
    const t = new TemplaterCapture({ obsAdapter: makeAdapter(), i18n });
    expect(t.extractEmoji('')).toBe('•');
    expect(t.extractEmoji(null)).toBe('•');
    expect(t.extractEmoji(undefined)).toBe('•');
    expect(t.extractEmoji('   ')).toBe('•');
  });

  // ── captureToday ────────────────────────────────────────────────────────

  it('captureToday creates a note from the template (mobile-safe path)', async () => {
    const adapter = makeAdapter({
      files: [{ path: 'templates/TrackerEngineTemplate.md', basename: 'TrackerEngineTemplate' }],
    });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureToday('TrackerEngineTemplate');

    expect(adapter.calls.some((c) => c[0] === 'create_new_note_from_template')).toBe(true);
    expect(adapter.notifications).toEqual([]); // success → no notice
  });

  it('captureToday prefers the plugin entry modal and skips legacy template lookup when available', async () => {
    const openEntryModal = vi.fn().mockResolvedValue(undefined);
    window["TrackerEngine"] = {
      plugin: { openEntryModal },
    };
    const adapter = makeAdapter({ files: [] });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    const findTemplateSpy = vi.spyOn(t, '_findTemplate');

    await t.captureToday('Daily Log');

    expect(openEntryModal).toHaveBeenCalledWith({ fileClassName: 'Daily Log' });
    expect(findTemplateSpy).not.toHaveBeenCalled();
    expect(adapter.calls.some((c) => c[0] === 'create_new_note_from_template')).toBe(false);
    expect(adapter.notifications).toEqual([]);
  });

  it('captureToday falls back to legacy template lookup when the plugin entry modal is unavailable', async () => {
    window["TrackerEngine"] = { plugin: {} };
    const adapter = makeAdapter({
      files: [{ path: 'templates/Daily Log.md', basename: 'Daily Log' }],
    });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    const findTemplateSpy = vi.spyOn(t, '_findTemplate');

    await t.captureToday('Daily Log');

    expect(findTemplateSpy).toHaveBeenCalledWith('Daily Log');
    expect(adapter.calls.some((c) => c[0] === 'create_new_note_from_template')).toBe(true);
    expect(adapter.notifications).toEqual([]);
  });

  it('captureToday notifies when Templater is unavailable', async () => {
    const adapter = makeAdapter({ templater: false });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureToday('Any');
    expect(adapter.notifications).toEqual(['Templater plugin not available']);
    expect(adapter.calls.some((c) => c[0] === 'create_new_note_from_template')).toBe(false);
  });

  it('captureToday notifies when the template is not found', async () => {
    const adapter = makeAdapter({ files: [] });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureToday('🌿 Missing');
    expect(adapter.notifications).toEqual(['Template not found: 🌿 Missing']);
  });

  it('captureToday notifies when create throws', async () => {
    const adapter = makeAdapter({
      files: [{ path: 'templates/T.md', basename: 'T' }],
      createThrows: 'boom',
    });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureToday('T');
    expect(adapter.notifications).toEqual(['Failed to create from T: boom']);
  });

  // ── captureBackfill ─────────────────────────────────────────────────────

  it('captureBackfill notifies when Templater is unavailable', async () => {
    const adapter = makeAdapter({ templater: false });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureBackfill('Label', 'T');
    expect(adapter.notifications).toEqual(['Templater plugin not available']);
  });

  it('captureBackfill returns silently when prompt is cancelled', async () => {
    promptSpy = vi.spyOn(window, 'prompt').mockReturnValue(null);
    const adapter = makeAdapter();
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureBackfill('Label', 'T');
    expect(adapter.notifications).toEqual([]);
    expect(adapter.calls.some((c) => c[0] === 'create_new_note_from_template')).toBe(false);
  });

  it('captureBackfill does nothing when window.prompt is unavailable (mobile)', async () => {
    // Simulate a mobile environment with no window.prompt.
    const original = window.prompt;
    window.prompt = /** @type {any} */ (undefined);
    try {
      const adapter = makeAdapter();
      const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
      await t.captureBackfill('Label', 'T');
      expect(adapter.notifications).toEqual([]);
      expect(adapter.calls.some((c) => c[0] === 'create_new_note_from_template')).toBe(false);
    } finally {
      window.prompt = original;
    }
  });

  it('captureBackfill rejects an invalid date format', async () => {
    promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('2026/06/10');
    const adapter = makeAdapter();
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureBackfill('Label', 'T');
    expect(adapter.notifications).toEqual(['Invalid date format — expected YYYY-MM-DD']);
  });

  it('captureBackfill rejects a future date', async () => {
    const future = '2999-01-01';
    promptSpy = vi.spyOn(window, 'prompt').mockReturnValue(future);
    const adapter = makeAdapter();
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureBackfill('Label', 'T');
    expect(adapter.notifications).toEqual(['Date is in the future']);
  });

  it('captureBackfill notifies when template is not found', async () => {
    promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('2026-06-10');
    const adapter = makeAdapter({ files: [] });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureBackfill('Label', 'T');
    expect(adapter.notifications).toEqual(['Template not found: T']);
  });

  it('captureBackfill opens the existing entry when one already exists for that date', async () => {
    promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('2026-06-10');
    const existingPath = 'Tracker/T - 2026-06-10.md';
    const adapter = makeAdapter({
      files: [
        { path: 'templates/T.md', basename: 'T' },
        { path: existingPath, basename: 'T - 2026-06-10' },
      ],
    });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureBackfill('Label', 'T');
    expect(adapter.calls.some((c) => c[0] === 'openLinkText' && c[1] === existingPath)).toBe(true);
    expect(adapter.notifications).toEqual(['Opened existing backfill: T - 2026-06-10']);
    expect(adapter.calls.some((c) => c[0] === 'create_new_note_from_template')).toBe(false);
  });

  it('captureBackfill refuses when today\'s entry already exists', async () => {
    promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('2026-06-10');
    // Build files so "T - <today>" exists. Use the no-moment path so _todayStr
    // falls back to the local Date — compute the matching basename.
    const todayStr = (() => {
      const d = new Date();
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    })();
    const adapter = makeAdapter({
      files: [
        { path: 'templates/T.md', basename: 'T' },
        { path: `Tracker/T - ${todayStr}.md`, basename: `T - ${todayStr}` },
      ],
    });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureBackfill('Label', 'T');
    expect(adapter.notifications[0]).toMatch(/Cannot backfill.*already exists/);
    expect(adapter.calls.some((c) => c[0] === 'create_new_note_from_template')).toBe(false);
  });

  it('captureBackfill happy path: create, rename, processFrontMatter, notify', async () => {
    promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('2026-06-10');
    const fmStore = { 'Tracker/New Note.md': { created: '2026-06-17T00:00', title: 'T - 2026-06-17', aliases: ['T 2026-06-17'] } };
    const adapter = makeAdapter({
      files: [{ path: 'templates/T.md', basename: 'T' }],
      fmStore,
      newActiveFile: {
        path: 'Tracker/New Note.md',
        basename: 'New Note',
        name: 'New Note.md',
        parent: { path: 'Tracker' },
      },
    });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureBackfill('Label', 'T');

    // create → wait → rename to dated basename → processFrontMatter → notify
    expect(adapter.calls.some((c) => c[0] === 'create_new_note_from_template')).toBe(true);
    expect(adapter.calls.some((c) => c[0] === 'renameFile' && c[2] === 'Tracker/T - 2026-06-10.md')).toBe(true);
    expect(adapter.calls.some((c) => c[0] === 'processFrontMatter')).toBe(true);
    expect(adapter.notifications).toEqual(['Backfilled Label for 2026-06-10']);
    // Frontmatter was mutated to the backfill date. The file was renamed BEFORE
    // processFrontMatter ran, so the fm lands under the renamed path (this
    // mirrors real Obsidian: processFrontMatter writes to the renamed file).
    expect(fmStore['Tracker/T - 2026-06-10.md'].created).toBe('2026-06-10T00:00');
    expect(fmStore['Tracker/T - 2026-06-10.md'].title).toBe('T - 2026-06-10');
  });

  it('captureBackfill rewrites string aliases containing today\'s date', async () => {
    promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('2026-06-10');
    const todayStr = (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
    const fmStore = { 'Tracker/New Note.md': { aliases: `Alias ${todayStr}` } };
    const adapter = makeAdapter({
      files: [{ path: 'templates/T.md', basename: 'T' }],
      fmStore,
      newActiveFile: { path: 'Tracker/New Note.md', basename: 'New Note', name: 'New Note.md', parent: { path: 'Tracker' } },
    });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureBackfill('Label', 'T');
    // Aliases rewritten under the renamed path (see happy-path test note).
    expect(fmStore['Tracker/T - 2026-06-10.md'].aliases).toBe('Alias 2026-06-10');
  });

  it('captureBackfill notifies when create throws', async () => {
    promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('2026-06-10');
    const adapter = makeAdapter({
      files: [{ path: 'templates/T.md', basename: 'T' }],
      createThrows: 'templater broke',
    });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureBackfill('Label', 'T');
    expect(adapter.notifications).toEqual(['Failed to create from T: templater broke']);
  });

  it('captureBackfill notifies when rename throws (note created but not renamed)', async () => {
    promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('2026-06-10');
    const adapter = makeAdapter({
      files: [{ path: 'templates/T.md', basename: 'T' }],
      renameThrows: 'rename denied',
      newActiveFile: { path: 'Tracker/New Note.md', basename: 'New Note', name: 'New Note.md', parent: { path: 'Tracker' } },
    });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureBackfill('Label', 'T');
    expect(adapter.notifications).toEqual(['Created entry but rename failed: rename denied']);
    expect(adapter.calls.some((c) => c[0] === 'processFrontMatter')).toBe(false);
  });

  it('captureBackfill notifies when no active file exists after create', async () => {
    promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('2026-06-10');
    const adapter = makeAdapter({
      files: [{ path: 'templates/T.md', basename: 'T' }],
      newActiveFile: null, // workspace.getActiveFile returns null
    });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    await t.captureBackfill('Label', 'T');
    expect(adapter.notifications).toEqual(['Could not get active file after template creation']);
    expect(adapter.calls.some((c) => c[0] === 'renameFile')).toBe(false);
  });

  // ── captureLink ─────────────────────────────────────────────────────────

  it('captureLink renders an em-dash span when templateName is empty', () => {
    const t = new TemplaterCapture({ obsAdapter: makeAdapter(), i18n });
    const span = t.captureLink('Label', '', false);
    expect(span.textContent).toBe('—');
    expect(span.querySelectorAll('a').length).toBe(0);
  });

  it('captureLink renders a ✅ when logged and no today-link', () => {
    const t = new TemplaterCapture({ obsAdapter: makeAdapter(), i18n });
    const span = t.captureLink('🌿 Cannabis', '🌿 Cannabis Dose Log', true);
    expect(span.textContent).toContain('✅');
    // logged → no captureToday link, but backfill link is still present
    const links = span.querySelectorAll('a');
    expect(links.length).toBe(1);
    expect(links[0].textContent).toBe('↶');
  });

  it('captureLink renders an emoji today-link + backfill link when not logged', () => {
    const t = new TemplaterCapture({ obsAdapter: makeAdapter(), i18n });
    const span = t.captureLink('🌿 Cannabis dose', '🌿 Cannabis Dose Log', false);
    const links = span.querySelectorAll('a');
    expect(links.length).toBe(2);
    expect(links[0].textContent).toBe('🌿'); // emoji today-link
    expect(links[0].title).toBe('Log 🌿 Cannabis dose for today');
    expect(links[1].textContent).toBe('↶'); // backfill link
    expect(links[1].title).toBe('Backfill 🌿 Cannabis dose for a past date');
  });

  it('captureLink today-link calls captureToday on click', async () => {
    const adapter = makeAdapter({
      files: [{ path: 'templates/T.md', basename: 'T' }],
    });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    const span = t.captureLink('🌿 Label', 'T', false);
    const link = span.querySelectorAll('a')[0];
    const handler = /** @type {Function} */ (/** @type {any} */ (link).onclick);
    await handler({ preventDefault: () => {} });
    expect(adapter.calls.some((c) => c[0] === 'create_new_note_from_template')).toBe(true);
  });

  it('captureLink backfill link calls captureBackfill on click', async () => {
    promptSpy = vi.spyOn(window, 'prompt').mockReturnValue(null); // cancel immediately
    const adapter = makeAdapter({
      files: [{ path: 'templates/T.md', basename: 'T' }],
    });
    const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
    const span = t.captureLink('🌿 Label', 'T', false);
    const backfillLink = span.querySelectorAll('a')[1];
    const handler = /** @type {Function} */ (/** @type {any} */ (backfillLink).onclick);
    await handler({ preventDefault: () => {} });
    // prompt was invoked (captureBackfill reached the prompt); cancelled → no create
    expect(promptSpy).toHaveBeenCalled();
    expect(adapter.calls.some((c) => c[0] === 'create_new_note_from_template')).toBe(false);
  });

  // ── moment fallback ─────────────────────────────────────────────────────

  it('captureBackfill uses window.moment for date math when available', async () => {
    // Stub a minimal moment so _todayStr/_shiftDayStr take the moment branch.
    const moment = (input) => ({
      format: () => '2026-06-15',
      add: () => ({ format: () => '2026-06-14' }),
      isValid: () => true,
    });
    window["moment"] = moment;
    try {
      promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('2026-06-10');
      const adapter = makeAdapter({
        files: [{ path: 'templates/T.md', basename: 'T' }],
        newActiveFile: { path: 'Tracker/New Note.md', basename: 'New Note', name: 'New Note.md', parent: { path: 'Tracker' } },
      });
      const t = new TemplaterCapture({ obsAdapter: adapter, i18n });
      await t.captureBackfill('Label', 'T');
      // 2026-06-10 < 2026-06-15 (moment today) → not future → proceeds to create.
      expect(adapter.calls.some((c) => c[0] === 'create_new_note_from_template')).toBe(true);
    } finally {
      window["moment"] = undefined;
    }
  });
});
