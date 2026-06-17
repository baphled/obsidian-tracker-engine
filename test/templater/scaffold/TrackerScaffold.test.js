// @ts-check
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TrackerScaffold } from '../../../src/templater/scaffold/TrackerScaffold.js';

/**
 * Factory for a fresh mock Templater tp object.
 * Each test gets its own instance so vi.fn() call counts are isolated.
 */
function createMockTp() {
  return {
    date: {
      now: (fmt) => {
        if (fmt === 'YYYY-MM-DD HHmm') return '2026-06-09 1430';
        if (fmt === 'YYYY-MM-DD') return '2026-06-09';
        return '2026-06-09';
      },
    },
    file: {
      exists: vi.fn(),
      rename: vi.fn(),
      move: vi.fn(),
      folder: vi.fn(),
    },
  };
}

// ── create() ─────────────────────────────────────────────────────────────

describe('TrackerScaffold.create', () => {
  let tp;

  beforeEach(() => {
    tp = createMockTp();
  });

  const opts = { prefix: '🌿 Cannabis Dose Log', dest: 'Trackers/Health/Cannabis' };

  it('renames and moves when target does not exist', async () => {
    tp.file.exists.mockResolvedValue(false);
    tp.file.folder.mockReturnValue('Templates');

    await TrackerScaffold.create(tp, opts);

    expect(tp.file.rename).toHaveBeenCalledWith('🌿 Cannabis Dose Log - 2026-06-09 1430');
    expect(tp.file.move).toHaveBeenCalledWith('Trackers/Health/Cannabis/🌿 Cannabis Dose Log - 2026-06-09 1430');
  });

  it('opens existing file when target already exists', async () => {
    const target = 'Trackers/Health/Cannabis/🌿 Cannabis Dose Log - 2026-06-09 1430.md';
    tp.file.exists.mockResolvedValue(true);
    // Mock the global app.workspace.openLinkText used inside create()
    const openSpy = vi.fn();
    global.app = { workspace: { openLinkText: openSpy } };

    await TrackerScaffold.create(tp, opts);

    expect(openSpy).toHaveBeenCalledWith(target, '', false);
    expect(tp.file.rename).not.toHaveBeenCalled();
    expect(tp.file.move).not.toHaveBeenCalled();
  });

  it('increments dedup counter when file with same title exists', async () => {
    // First call (TARGET check) → false (exact title doesn't exist yet)
    // Second call (dedup loop) → true for "title.md" → n becomes 2
    // Third call → false for "title - 2.md" → loop exits
    tp.file.exists
      .mockResolvedValueOnce(false)   // TARGET check
      .mockResolvedValueOnce(true)    // title.md exists → n=2
      .mockResolvedValueOnce(false);  // title - 2.md doesn't exist
    tp.file.folder.mockReturnValue('Templates');

    await TrackerScaffold.create(tp, opts);

    expect(tp.file.rename).toHaveBeenCalledWith('🌿 Cannabis Dose Log - 2026-06-09 1430 - 2');
    expect(tp.file.move).toHaveBeenCalledWith('Trackers/Health/Cannabis/🌿 Cannabis Dose Log - 2026-06-09 1430 - 2');
  });

  it('skips move when file is already in the destination folder', async () => {
    tp.file.exists.mockResolvedValue(false);
    tp.file.folder.mockReturnValue('Trackers/Health/Cannabis');

    await TrackerScaffold.create(tp, opts);

    expect(tp.file.rename).toHaveBeenCalled();
    expect(tp.file.move).not.toHaveBeenCalled();
  });

  it('increments to higher counter when multiple files exist', async () => {
    tp.file.exists
      .mockResolvedValueOnce(false)   // TARGET check
      .mockResolvedValueOnce(true)    // title.md exists → n=2
      .mockResolvedValueOnce(true)    // title - 2.md exists → n=3
      .mockResolvedValueOnce(false);  // title - 3.md doesn't exist
    tp.file.folder.mockReturnValue('Templates');

    await TrackerScaffold.create(tp, opts);

    expect(tp.file.rename).toHaveBeenCalledWith('🌿 Cannabis Dose Log - 2026-06-09 1430 - 3');
  });
});

// ── createSimple() ─────────────────────────────────────────────────────────

describe('TrackerScaffold.createSimple', () => {
  let tp;

  beforeEach(() => {
    tp = createMockTp();
  });

  const opts = { prefix: '🪞 Weekly Check-in', dest: 'Trackers/Weekly Check-in' };

  it('renames and moves to destination', async () => {
    tp.file.folder.mockReturnValue('Templates');

    await TrackerScaffold.createSimple(tp, opts);

    expect(tp.file.rename).toHaveBeenCalledWith('🪞 Weekly Check-in - 2026-06-09');
    expect(tp.file.move).toHaveBeenCalledWith('Trackers/Weekly Check-in/🪞 Weekly Check-in - 2026-06-09');
  });

  it('skips move when already in the destination folder', async () => {
    tp.file.folder.mockReturnValue('Trackers/Weekly Check-in');

    await TrackerScaffold.createSimple(tp, opts);

    expect(tp.file.rename).toHaveBeenCalledWith('🪞 Weekly Check-in - 2026-06-09');
    expect(tp.file.move).not.toHaveBeenCalled();
  });
});

// ── createRenameOnly() ─────────────────────────────────────────────────────

describe('TrackerScaffold.createRenameOnly', () => {
  let tp;

  beforeEach(() => {
    tp = createMockTp();
  });

  it('renames the file without moving', async () => {
    await TrackerScaffold.createRenameOnly(tp, { prefix: '🌪️ Archetype' });

    expect(tp.file.rename).toHaveBeenCalledWith('🌪️ Archetype - 2026-06-09');
    expect(tp.file.move).not.toHaveBeenCalled();
  });
});
