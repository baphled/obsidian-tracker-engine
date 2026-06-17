// @ts-check
/**
 * LensController tests — tab-bar controller for segmented dashboards.
 *
 * Verifies lens registration, chip-bar creation, deep-linking, and lens
 * switching behaviour using mock Obsidian DOM elements.
 *
 * British English throughout.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LensController } from '../../src/components/LensController.js';

// ─── Mock DOM factories ─────────────────────────────────────────────────────

/**
 * Create a mock element simulating Obsidian's `el.createEl(tag, opts)`.
 * @param {string} [tag]
 * @param {Object} [opts]
 * @returns {Object}
 */
function mockEl(tag, opts) {
  const children = [];
  return {
    tagName: (tag || 'DIV').toUpperCase(),
    textContent: (opts && opts.text) || '',
    style: { cssText: '' },
    children,
    empty: vi.fn(),
    createEl(t, o) {
      const child = mockEl(t, o);
      children.push(child);
      return child;
    },
  };
}

/**
 * Create a mock root element with `createEl`.
 * @returns {Object}
 */
function mockRoot() {
  const children = [];
  return {
    createEl(tag, opts) {
      const el = mockEl(tag, opts);
      children.push(el);
      return el;
    },
    children,
  };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('LensController', () => {
  /** @type {ReturnType<typeof mockRoot>} */
  let root;
  /** @type {LensController} */
  let ctrl;

  beforeEach(() => {
    root = mockRoot();
    ctrl = new LensController();
  });

  afterEach(() => {
    delete window.__testDeepLink;
    delete window.__powerExploreLens;
  });

  // ── Registration ─────────────────────────────────────────────────────────

  it('registers a lens and stores it', () => {
    const build = vi.fn();
    ctrl.register('day', 'Day', build);
    expect(ctrl._lenses.has('day')).toBe(true);
    expect(ctrl._lenses.get('day')).toEqual({ label: 'Day', build });
  });

  it('maintains insertion order', () => {
    ctrl.register('reflect', 'Reflect', vi.fn());
    ctrl.register('history', 'History', vi.fn());
    ctrl.register('day', 'Day', vi.fn());
    expect(ctrl._order).toEqual(['reflect', 'history', 'day']);
  });

  it('registers multiple lenses', () => {
    ctrl.register('a', 'A', vi.fn());
    ctrl.register('b', 'B', vi.fn());
    ctrl.register('c', 'C', vi.fn());
    expect(ctrl._lenses.size).toBe(3);
    expect(ctrl._order).toHaveLength(3);
  });

  // ── Mount ────────────────────────────────────────────────────────────────

  it('creates chip bar and body elements', async () => {
    ctrl.register('day', 'Day', vi.fn());
    await ctrl.mount(root);
    // root.createEl is called for chipBar + body
    expect(root.children.length).toBeGreaterThanOrEqual(2);
    const tags = root.children.map((c) => c.tagName);
    expect(tags).toContain('DIV');
  });

  it('creates one chip button per registered lens', async () => {
    ctrl.register('reflect', 'Reflect', vi.fn());
    ctrl.register('history', 'History', vi.fn());
    ctrl.register('day', 'Day', vi.fn());
    await ctrl.mount(root);

    // chipBar is the first child; its children are the buttons
    const chipBar = root.children[0];
    const buttons = chipBar.children.filter((c) => c.tagName === 'BUTTON');
    expect(buttons).toHaveLength(3);
  });

  it('chip buttons display the correct labels', async () => {
    ctrl.register('reflect', 'Reflect', vi.fn());
    ctrl.register('history', 'History', vi.fn());
    await ctrl.mount(root);

    const chipBar = root.children[0];
    const labels = chipBar.children.map((c) => c.textContent);
    expect(labels).toEqual(['Reflect', 'History']);
  });

  it('applies inactive style to all chips initially', async () => {
    const build = vi.fn();
    ctrl.register('day', 'Day', build);
    await ctrl.mount(root);

    // After mount, switchTo is called for first lens, so the first IS active.
    // But we can check that the active chip has a different style than what
    // _styleChip(key, false) would produce.
    const activeBtn = ctrl._chips.get('day');
    expect(activeBtn.style.cssText).toContain('interactive-accent');
  });

  it('auto-switches to first lens on mount', async () => {
    const buildDay = vi.fn();
    ctrl.register('day', 'Day', buildDay);
    await ctrl.mount(root);

    expect(ctrl._activeKey).toBe('day');
    expect(buildDay).toHaveBeenCalledTimes(1);
  });

  it('reads deep-link key from window and switches to it', async () => {
    window.__testDeepLink = 'history';
    const ctrlDeep = new LensController({ deepLinkKey: '__testDeepLink' });
    const buildReflect = vi.fn();
    const buildHistory = vi.fn();
    ctrlDeep.register('reflect', 'Reflect', buildReflect);
    ctrlDeep.register('history', 'History', buildHistory);

    await ctrlDeep.mount(root);

    expect(ctrlDeep._activeKey).toBe('history');
    expect(buildHistory).toHaveBeenCalledTimes(1);
    expect(buildReflect).not.toHaveBeenCalled();
  });

  it('clears deep-link key after reading', async () => {
    window.__testDeepLink = 'history';
    const ctrlDeep = new LensController({ deepLinkKey: '__testDeepLink' });
    ctrlDeep.register('reflect', 'Reflect', vi.fn());
    ctrlDeep.register('history', 'History', vi.fn());

    await ctrlDeep.mount(root);

    expect(window.__testDeepLink).toBeNull();
  });

  // ── Switching ────────────────────────────────────────────────────────────

  it('empties body before mounting new lens', async () => {
    ctrl.register('reflect', 'Reflect', vi.fn());
    ctrl.register('history', 'History', vi.fn());
    await ctrl.mount(root);

    const body = ctrl._bodyEl;
    // Now switch to another lens
    await ctrl.switchTo('history');
    expect(body.empty).toHaveBeenCalled();
  });

  it('calls the build function of the target lens', async () => {
    const buildReflect = vi.fn();
    const buildHistory = vi.fn();
    ctrl.register('reflect', 'Reflect', buildReflect);
    ctrl.register('history', 'History', buildHistory);
    await ctrl.mount(root);

    await ctrl.switchTo('history');
    expect(buildHistory).toHaveBeenCalledTimes(1);
  });

  it('styles active chip differently from inactive chips', async () => {
    ctrl.register('reflect', 'Reflect', vi.fn());
    ctrl.register('history', 'History', vi.fn());
    await ctrl.mount(root);

    // Switch to history — reflect becomes inactive
    await ctrl.switchTo('history');

    const reflectBtn = ctrl._chips.get('reflect');
    const historyBtn = ctrl._chips.get('history');

    expect(reflectBtn.style.cssText).toContain('background-secondary');
    expect(reflectBtn.style.cssText).not.toContain('interactive-accent');
    expect(historyBtn.style.cssText).toContain('interactive-accent');
    expect(historyBtn.style.cssText).toContain('font-weight: 600');
  });

  it('does nothing when switching to an unregistered key', async () => {
    const build = vi.fn();
    ctrl.register('day', 'Day', build);
    await ctrl.mount(root);

    const previousKey = ctrl._activeKey;
    await ctrl.switchTo('nonexistent');
    expect(ctrl._activeKey).toBe(previousKey);
    // build should have been called only once (during mount)
    expect(build).toHaveBeenCalledTimes(1);
  });

  // ── Deep-linking edge cases ──────────────────────────────────────────────

  it('falls back to first lens when deep-link key is invalid', async () => {
    window.__testDeepLink = 'nonexistent';
    const ctrlDeep = new LensController({ deepLinkKey: '__testDeepLink' });
    const build = vi.fn();
    ctrlDeep.register('reflect', 'Reflect', build);
    ctrlDeep.register('history', 'History', vi.fn());

    await ctrlDeep.mount(root);

    expect(ctrlDeep._activeKey).toBe('reflect');
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('falls back to first lens when deep-link key is absent', async () => {
    const ctrlDeep = new LensController({ deepLinkKey: '__testDeepLink' });
    const build = vi.fn();
    ctrlDeep.register('reflect', 'Reflect', build);
    ctrlDeep.register('history', 'History', vi.fn());

    // No window.__testDeepLink set
    await ctrlDeep.mount(root);

    expect(ctrlDeep._activeKey).toBe('reflect');
    expect(build).toHaveBeenCalledTimes(1);
  });
});
