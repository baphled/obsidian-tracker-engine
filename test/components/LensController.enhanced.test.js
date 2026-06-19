// @ts-check
/**
 * LensController enhanced tests — registry/switchTo/try-catch/jumpToDay/deep-link.
 *
 * Covers the Phase C (M6.5 Wave 3) enhancements layered on top of the
 * existing tab-bar controller without breaking the legacy
 * `register(key,label,buildFn)` API. Includes:
 *   - `registerLens(name, { mount, unmount })` factory registration
 *   - `switchTo(name, { dateISO? })` with unmount→clear→mount isolation
 *   - Per-lens try/catch that renders an i18n error without crashing
 *   - `jumpToDay(dateISO)` cross-lens navigation
 *   - Deep-link hook publishing the controller for external `switchTo`
 *   - Chip-bar one chip per registered lens, exactly one active
 *
 * British English throughout.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LensController } from '../../src/components/LensController.js';
import { createTestI18n } from '../helpers/i18n.js';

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

describe('LensController enhancements', () => {
  /** @type {ReturnType<typeof mockRoot>} */
  let root;
  /** @type {Object} */
  let i18n;

  beforeEach(() => {
    root = mockRoot();
    i18n = createTestI18n();
    delete window.__powerExploreLens;
    delete window.__testDeepLink;
  });

  afterEach(() => {
    delete window.__powerExploreLens;
    delete window.__testDeepLink;
  });

  // ── registerLens (factory) ──────────────────────────────────────────────

  it('registerLens stores mount/unmount under the given name', () => {
    const ctrl = new LensController({ i18n });
    const mount = vi.fn();
    const unmount = vi.fn();
    ctrl.registerLens('history', { mount, unmount });
    expect(ctrl._lenses.has('history')).toBe(true);
    const entry = ctrl._lenses.get('history');
    expect(entry.mount).toBe(mount);
    expect(entry.unmount).toBe(unmount);
  });

  it('registerLens throws when mount is not a function', () => {
    const ctrl = new LensController();
    expect(() => ctrl.registerLens('day', { unmount: vi.fn() })).toThrow(
      /mount/i
    );
  });

  it('registerLens resolves chip label via i18n', () => {
    const ctrl = new LensController({ i18n });
    ctrl.registerLens('day', { mount: vi.fn() });
    const entry = ctrl._lenses.get('day');
    expect(entry.label).toBe('Day');
  });

  it('registerLens falls back to capitalised name when i18n is absent', () => {
    const ctrl = new LensController();
    ctrl.registerLens('history', { mount: vi.fn() });
    const entry = ctrl._lenses.get('history');
    expect(entry.label).toBe('History');
  });

  it('registerLens preserves insertion order', () => {
    const ctrl = new LensController();
    ctrl.registerLens('reflect', { mount: vi.fn() });
    ctrl.registerLens('history', { mount: vi.fn() });
    ctrl.registerLens('day', { mount: vi.fn() });
    expect(ctrl._order).toEqual(['reflect', 'history', 'day']);
  });

  // ── switchTo with unmount ───────────────────────────────────────────────

  it('switchTo calls unmount of the previous lens before clearing', async () => {
    const ctrl = new LensController();
    const unmountReflect = vi.fn();
    ctrl.registerLens('reflect', { mount: vi.fn(), unmount: unmountReflect });
    ctrl.registerLens('history', { mount: vi.fn() });
    await ctrl.mount(root);
    await ctrl.switchTo('history');
    expect(unmountReflect).toHaveBeenCalledTimes(1);
  });

  it('switchTo calls body.empty() after unmount, before mount', async () => {
    const calls = [];
    const ctrl = new LensController();
    const unmountFn = vi.fn(() => calls.push('unmount'));
    ctrl.registerLens('reflect', { mount: vi.fn(), unmount: unmountFn });
    ctrl.registerLens('history', {
      mount: vi.fn(() => calls.push('mount')),
    });
    await ctrl.mount(root);
    calls.length = 0;
    await ctrl.switchTo('history');
    expect(calls).toEqual(['unmount', 'mount']);
    expect(ctrl._bodyEl.empty).toHaveBeenCalled();
  });

  it('switchTo forwards dateISO to the lens mount context', async () => {
    const ctrl = new LensController();
    const historyMount = vi.fn();
    ctrl.registerLens('reflect', { mount: vi.fn() });
    ctrl.registerLens('history', { mount: historyMount });
    await ctrl.mount(root);
    await ctrl.switchTo('history', { dateISO: '2026-06-19' });
    const ctx = historyMount.mock.calls[0][1];
    expect(ctx).toEqual({ dateISO: '2026-06-19' });
  });

  it('switchTo keeps exactly one lens active after switching', async () => {
    const ctrl = new LensController();
    ctrl.registerLens('reflect', { mount: vi.fn() });
    ctrl.registerLens('history', { mount: vi.fn() });
    ctrl.registerLens('day', { mount: vi.fn() });
    await ctrl.mount(root);
    await ctrl.switchTo('history');
    const active = ctrl._order.filter((k) =>
      ctrl._chips.get(k).style.cssText.includes('interactive-accent')
    );
    expect(active).toEqual(['history']);
  });

  it('switchTo does not unmount when target is unregistered', async () => {
    const ctrl = new LensController();
    const unmount = vi.fn();
    ctrl.registerLens('reflect', { mount: vi.fn(), unmount });
    await ctrl.mount(root);
    await ctrl.switchTo('nonexistent');
    expect(unmount).not.toHaveBeenCalled();
  });

  // ── Per-lens try/catch ──────────────────────────────────────────────────

  it('a throwing lens renders an i18n error message, not a crash', async () => {
    const ctrl = new LensController({ i18n });
    ctrl.registerLens('boom', {
      mount: vi.fn(() => { throw new Error('explode'); }),
    });
    let threw = false;
    try {
      await ctrl.mount(root);
    } catch (_) {
      threw = true;
    }
    expect(threw).toBe(false);
    const body = ctrl._bodyEl;
    const errorText = body.children
      .flatMap((c) => (c.children && c.children.length ? c.children : [c]))
      .map((c) => c.textContent)
      .join(' ');
    expect(errorText).toMatch(/boom unavailable/i);
  });

  it('a throwing lens does not prevent switching to another lens', async () => {
    const ctrl = new LensController({ i18n });
    ctrl.registerLens('boom', {
      mount: vi.fn(() => { throw new Error('explode'); }),
    });
    ctrl.registerLens('ok', { mount: vi.fn() });
    await ctrl.mount(root);
    let threw = false;
    try {
      await ctrl.switchTo('ok');
    } catch (_) {
      threw = true;
    }
    expect(threw).toBe(false);
    expect(ctrl._activeKey).toBe('ok');
  });

  // ── jumpToDay ───────────────────────────────────────────────────────────

  it('jumpToDay switches to the day lens with the given date', async () => {
    const ctrl = new LensController();
    const dayMount = vi.fn();
    ctrl.registerLens('reflect', { mount: vi.fn() });
    ctrl.registerLens('day', { mount: dayMount });
    await ctrl.mount(root);
    await ctrl.jumpToDay('2026-06-19');
    expect(ctrl._activeKey).toBe('day');
    const ctx = dayMount.mock.calls[0][1];
    expect(ctx).toEqual({ dateISO: '2026-06-19' });
  });

  it('jumpToDay honours a custom dayLensName', async () => {
    const ctrl = new LensController({ dayLensName: 'diary' });
    const diaryMount = vi.fn();
    ctrl.registerLens('reflect', { mount: vi.fn() });
    ctrl.registerLens('diary', { mount: diaryMount });
    await ctrl.mount(root);
    await ctrl.jumpToDay('2026-06-19');
    expect(ctrl._activeKey).toBe('diary');
  });

  // ── Deep-link hook ──────────────────────────────────────────────────────

  it('deep-link hook publishes the controller for external switchTo', async () => {
    const ref = {};
    const hook = vi.fn((c) => { Object.assign(ref, { controller: c }); });
    const ctrl = new LensController({ deepLinkHook: hook });
    ctrl.registerLens('reflect', { mount: vi.fn() });
    await ctrl.mount(root);
    expect(hook).toHaveBeenCalledTimes(1);
    expect(hook.mock.calls[0][0]).toBe(ctrl);
    expect(ref.controller).toBe(ctrl);
  });

  it('default deep-link hook writes the controller to window.__powerExploreLens', async () => {
    const ctrl = new LensController();
    ctrl.registerLens('reflect', { mount: vi.fn() });
    await ctrl.mount(root);
    expect(window.__powerExploreLens).toBe(ctrl);
  });

  it('published controller can drive external switchTo after mount', async () => {
    const ctrl = new LensController();
    const historyMount = vi.fn();
    ctrl.registerLens('reflect', { mount: vi.fn() });
    ctrl.registerLens('history', { mount: historyMount });
    await ctrl.mount(root);
    const published = /** @type {any} */ (window.__powerExploreLens);
    expect(published).toBe(ctrl);
    await published.switchTo('history');
    expect(ctrl._activeKey).toBe('history');
  });

  it('a string deep-link request at construction switches to it immediately', async () => {
    window.__testDeepLink = 'history';
    const ctrl = new LensController({ deepLinkKey: '__testDeepLink' });
    const historyMount = vi.fn();
    ctrl.registerLens('reflect', { mount: vi.fn() });
    ctrl.registerLens('history', { mount: historyMount });
    await ctrl.mount(root);
    expect(ctrl._activeKey).toBe('history');
    expect(historyMount).toHaveBeenCalledTimes(1);
  });

  // ── Chip bar ────────────────────────────────────────────────────────────

  it('chip bar renders one chip per registered lens with distinct active styling', async () => {
    const ctrl = new LensController({ i18n });
    ctrl.registerLens('reflect', { mount: vi.fn() });
    ctrl.registerLens('history', { mount: vi.fn() });
    ctrl.registerLens('day', { mount: vi.fn() });
    await ctrl.mount(root);
    const chipBar = root.children[0];
    const buttons = chipBar.children.filter((c) => c.tagName === 'BUTTON');
    expect(buttons).toHaveLength(3);
    await ctrl.switchTo('history');
    const active = buttons.filter((b) =>
      b.style.cssText.includes('interactive-accent')
    );
    expect(active).toHaveLength(1);
    expect(active[0].textContent).toBe('History');
  });
});
