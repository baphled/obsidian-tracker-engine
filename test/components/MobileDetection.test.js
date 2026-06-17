// @ts-check
/**
 * MobileDetection tests — mobile runtime gate and scroll-lazy rendering.
 *
 * Verifies static/instance isMobile detection, scopedDv proxy creation,
 * eager and lazy section building via IntersectionObserver, and error isolation.
 *
 * British English throughout.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MobileDetection } from '../../src/components/MobileDetection.js';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Polyfills the Obsidian `createEl` method on a standard HTMLElement.
 * Mirrors `el.createEl(tag, opts)` which creates a child, applies cls/text,
 * appends it, and returns it.
 *
 * @param {HTMLElement} el
 */
function polyfillCreateEl(el) {
  el.createEl = (tag, opts = {}) => {
    const child = document.createElement(tag);
    if (opts.cls) child.className = opts.cls;
    if (opts.text != null) child.textContent = opts.text;
    polyfillCreateEl(child);
    el.appendChild(child);
    return child;
  };
}

/**
 * Creates a mock Dataview-like object with a container element.
 * @returns {{ container: HTMLDivElement, paragraph: ReturnType<typeof vi.fn> }}
 */
function createMockDv() {
  const container = document.createElement('div');
  polyfillCreateEl(container);
  return {
    container,
    paragraph: vi.fn(),
  };
}

/**
 * Creates a container element with the Obsidian createEl polyfill.
 * @param {string} [tag]
 * @returns {HTMLElement & { createEl(tag: string, opts?: object): HTMLElement }}
 */
function createContainer(tag = 'div') {
  const el = document.createElement(tag);
  polyfillCreateEl(el);
  return el;
}

/**
 * Creates a mock IntersectionObserver for testing lazy loading.
 * @returns {{ observer: IntersectionObserver, triggerEntry: (target: Element, isIntersecting: boolean) => void, disconnect: ReturnType<typeof vi.fn> }}
 */
function createMockObserver() {
  /** @type {((entries: IntersectionObserverEntry[]) => void) | null} */
  let callback = null;
  const disconnect = vi.fn();
  const observe = vi.fn();
  const unobserve = vi.fn();

  class MockIO {
    /** @param {(entries: IntersectionObserverEntry[]) => void} cb */
    constructor(cb) {
      callback = cb;
    }
    disconnect() { disconnect(); }
    observe() { observe(); }
    unobserve() { unobserve(); }
  }

  /**
   * Triggers an intersection entry for a target element.
   * @param {Element} target
   * @param {boolean} isIntersecting
   */
  function triggerEntry(target, isIntersecting) {
    if (!callback) throw new Error('No observer callback registered');
    callback([
      { target, isIntersecting, intersectionRatio: isIntersecting ? 1 : 0 },
    ]);
  }

  return {
    Observer: MockIO,
    triggerEntry,
    disconnect,
    observe,
    unobserve,
  };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('MobileDetection', () => {

  // ── Static isMobile ────────────────────────────────────────────────────

  describe('static isMobile', () => {

    it('returns false by default when no Obsidian runtime is present', () => {
      expect(MobileDetection.isMobile()).toBe(false);
    });

    it('returns true when opts.platform.isMobile is true', () => {
      expect(MobileDetection.isMobile({ platform: { isMobile: true } })).toBe(true);
    });

    it('returns false when opts.platform.isMobile is false', () => {
      expect(MobileDetection.isMobile({ platform: { isMobile: false } })).toBe(false);
    });
  });

  // ── Instance isMobile ──────────────────────────────────────────────────

  describe('instance isMobile', () => {

    it('returns false by default with no injected platform', () => {
      const md = new MobileDetection();
      expect(md.isMobile()).toBe(false);
    });

    it('returns true when injected platform has isMobile true', () => {
      const md = new MobileDetection({ platform: { isMobile: true } });
      expect(md.isMobile()).toBe(true);
    });

    it('returns false when injected platform has isMobile false', () => {
      const md = new MobileDetection({ platform: { isMobile: false } });
      expect(md.isMobile()).toBe(false);
    });
  });

  // ── scopedDv ───────────────────────────────────────────────────────────

  describe('scopedDv', () => {

    it('creates a proxy with container set to the provided element', () => {
      const md = new MobileDetection();
      const dv = createMockDv();
      const el = document.createElement('section');
      const proxy = md.scopedDv(dv, el);
      expect(proxy.container).toBe(el);
    });

    it('inherits all properties from the original dv', () => {
      const md = new MobileDetection();
      const dv = createMockDv();
      const el = document.createElement('section');
      const proxy = md.scopedDv(dv, el);
      expect(proxy.paragraph).toBe(dv.paragraph);
    });
  });

  // ── lazyOnScroll — no IntersectionObserver ─────────────────────────────

  describe('lazyOnScroll without IntersectionObserver', () => {

    /** @type {MobileDetection} */
    let md;
    let originalIO;

    beforeEach(() => {
      originalIO = globalThis.IntersectionObserver;
      // @ts-expect-error — deliberately removing IO for this test group
      globalThis.IntersectionObserver = undefined;
      md = new MobileDetection();
    });

    afterEach(() => {
      globalThis.IntersectionObserver = originalIO;
    });

    it('builds all sections eagerly when IO is unavailable', () => {
      const dv = createMockDv();
      const parent = createContainer();
      const buildA = vi.fn();
      const buildB = vi.fn();

      md.lazyOnScroll(dv, parent, [
        { label: 'Section A', build: buildA },
        { label: 'Section B', build: buildB },
      ]);

      expect(buildA).toHaveBeenCalledTimes(1);
      expect(buildB).toHaveBeenCalledTimes(1);
    });

    it('calls build with a scoped dv proxy for each section', () => {
      const dv = createMockDv();
      const parent = createContainer();
      /** @type {{ dv: object, container: Element } | null} */
      let captured = null;

      md.lazyOnScroll(dv, parent, [
        {
          label: 'Test',
          build(sdv, container) {
            captured = { dv: sdv, container };
          },
        },
      ]);

      expect(captured).not.toBeNull();
      expect(captured?.container).toBeInstanceOf(HTMLElement);
      expect(captured?.dv.container).toBe(captured?.container);
    });
  });

  // ── lazyOnScroll — with IntersectionObserver ───────────────────────────

  describe('lazyOnScroll with IntersectionObserver', () => {
    /** @type {ReturnType<typeof createMockObserver>} */
    let mock;
    let originalIO;
    /** @type {ReturnType<typeof vi.fn> } */
    let consoleErrorSpy;

    beforeEach(() => {
      mock = createMockObserver();
      originalIO = globalThis.IntersectionObserver;
      // @ts-expect-error — replacing with mock for testing
      globalThis.IntersectionObserver = mock.Observer;
      consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
      globalThis.IntersectionObserver = originalIO;
      consoleErrorSpy.mockRestore();
    });

    it('creates placeholder elements with loading hints', () => {
      const md = new MobileDetection();
      const dv = createMockDv();
      const parent = createContainer();

      md.lazyOnScroll(dv, parent, [
        { label: 'Panel One', build: vi.fn() },
      ]);

      const placeholder = parent.querySelector('.mobile-lazy-section');
      expect(placeholder).not.toBeNull();

      const hint = placeholder?.querySelector('div');
      expect(hint?.textContent).toContain('Panel One');
      expect(hint?.textContent).toContain('scroll to load');
    });

    it('sets minHeight on placeholders', () => {
      const md = new MobileDetection();
      const dv = createMockDv();
      const parent = createContainer();

      md.lazyOnScroll(dv, parent, [
        { label: 'Sized', minHeight: '200px', build: vi.fn() },
      ]);

      const placeholder = parent.querySelector('.mobile-lazy-section');
      expect(placeholder?.style.minHeight).toBe('200px');
    });

    it('does NOT build sections immediately (only on intersection)', () => {
      const md = new MobileDetection();
      const dv = createMockDv();
      const parent = createContainer();
      const build = vi.fn();

      md.lazyOnScroll(dv, parent, [
        { label: 'Deferred', build },
      ]);

      // Build should NOT have been called yet
      expect(build).not.toHaveBeenCalled();

      // Now trigger intersection on the placeholder
      const placeholder = parent.querySelector('.mobile-lazy-section');
      mock.triggerEntry(placeholder, true);

      expect(build).toHaveBeenCalledTimes(1);
    });
  });

  // ── lazyOnScroll — error isolation ─────────────────────────────────────

  describe('lazyOnScroll error isolation', () => {
    let originalIO;
    /** @type {ReturnType<typeof vi.fn>} */
    let consoleErrorSpy;

    beforeEach(() => {
      originalIO = globalThis.IntersectionObserver;
      // @ts-expect-error — removing IO to force eager build
      globalThis.IntersectionObserver = undefined;
      consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
      globalThis.IntersectionObserver = originalIO;
      consoleErrorSpy.mockRestore();
    });

    it('one section failure does not prevent other sections from building', () => {
      const md = new MobileDetection();
      const dv = createMockDv();
      const parent = createContainer();
      const buildOk = vi.fn();

      md.lazyOnScroll(dv, parent, [
        {
          label: 'Bad',
          build() { throw new Error('exploded'); },
        },
        {
          label: 'Good',
          build: buildOk,
        },
      ]);

      // The good section should still have been built
      expect(buildOk).toHaveBeenCalledTimes(1);
      // Error should be logged, not thrown
      expect(consoleErrorSpy).toHaveBeenCalled();
    });
  });
});
