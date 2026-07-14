// @ts-check
/**
 * MobileDetection — mobile runtime gate and scroll-lazy rendering.
 *
 * Extracted from `scripts/tracker-base/mobile-lazy.js` (171 lines).
 * Two concerns:
 *   1. Static `isMobile()` — detects mobile Obsidian runtime
 *   2. Instance `lazyOnScroll(dv, parentEl, sections)` — defers heavy panels
 *      until they scroll into view (IntersectionObserver + backstops)
 *
 * Constructor injection: `opts.platform` lets tests inject a mock Platform
 * object instead of requiring Obsidian.
 *
 * British English throughout.
 * @module
 */

/** @typedef {{ isMobile?: boolean }} PlatformLike */
/** @typedef {{ label: string, minHeight?: string, build(scopedDv: object, container: HTMLDivElement): void }} SectionDef */

import { TIMEOUTS } from '../constants/timeouts.js';

const FALLBACK_MIN_HEIGHT = '120px';
const IO_ROOT_MARGIN = '200px';

export class MobileDetection {
  /** @private @type {PlatformLike | null} */
  _platform;

  /**
   * @param {{ platform?: PlatformLike }} [opts]
   */
  constructor(opts = {}) {
    this._platform = opts.platform || null;
  }

  // ── Static detection ───────────────────────────────────────────────────

  /**
   * Detect mobile Obsidian runtime without an instance.
   *
   * @param {{ platform?: PlatformLike }} [opts]
   * @returns {boolean}
   */
  static isMobile(opts = {}) {
    if (opts.platform && typeof opts.platform.isMobile === 'boolean') {
      return opts.platform.isMobile;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { Platform } = require('obsidian');
      if (typeof Platform.isMobile === 'boolean') return Platform.isMobile;
    } catch { /* obsidian not available */ }
    if (typeof app !== 'undefined' && app && app.isMobile === true) return true;
    return false;
  }

  // ── Instance detection ─────────────────────────────────────────────────

  /**
   * Detect mobile Obsidian runtime using constructor-injected platform.
   *
   * @returns {boolean}
   */
  isMobile() {
    if (this._platform && typeof this._platform.isMobile === 'boolean') {
      return this._platform.isMobile;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { Platform } = require('obsidian');
      if (typeof Platform.isMobile === 'boolean') return Platform.isMobile;
    } catch { /* obsidian not available */ }
    if (typeof app !== 'undefined' && app && app.isMobile === true) return true;
    return false;
  }

  // ── Scoped Dataview proxy ──────────────────────────────────────────────

  /**
   * Create a scoped Dataview proxy with the container overridden.
   *
   * @param {object} dv — Dataview API
   * @param {HTMLElement} el — target container element
   * @returns {object} proxy inheriting from dv with container set to el
   */
  scopedDv(dv, el) {
    const proxy = Object.create(dv);
    proxy.container = el;
    return proxy;
  }

  // ── Scroll-lazy rendering ──────────────────────────────────────────────

  /**
   * Defer heavy panel rendering until each section scrolls into view.
   * Falls back to eager building when IntersectionObserver is unavailable.
   *
   * @param {object} dv — Dataview API
   * @param {HTMLElement} [parentEl] — parent container (defaults to dv.container)
   * @param {SectionDef[]} sections — panel definitions
   * @returns {void}
   */
  lazyOnScroll(dv, parentEl, sections) {
    const container = parentEl || dv.container;

    const built = sections.map((s) => {
      const el = container.createEl('div', { cls: 'mobile-lazy-section' });
      el.style.minHeight = s.minHeight || FALLBACK_MIN_HEIGHT;

      const hint = el.createEl('div', {
        text: `\u23F3 ${s.label} \u2014 scroll to load\u2026`,
      });
      hint.style.opacity = '0.5';
      hint.style.fontStyle = 'italic';

      return {
        el,
        hint,
        built: false,
        /** Build this section idempotently. */
        build() {
          if (this.built) return;
          this.built = true;
          this.hint.remove();
          const sdv = this._createScopedDv(dv, this.el);
          try {
            s.build(sdv, this.el);
          } catch (err) {
            console.error(`[MobileDetection] section "${s.label}" failed:`, err);
          }
        },
        /** @private */
        _createScopedDv(dvRef, el) {
          const proxy = Object.create(dvRef);
          proxy.container = el;
          return proxy;
        },
      };
    });

    if (typeof IntersectionObserver === 'undefined') {
      built.forEach((b) => b.build());
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const match = built.find((b) => b.el === entry.target);
            if (match) {
              match.build();
              io.unobserve(match.el);
            }
          }
        }
      },
      { rootMargin: IO_ROOT_MARGIN },
    );

    built.forEach((b) => io.observe(b.el));

    // Time backstop: force-build any unbuilt sections after delay
    setTimeout(() => {
      built.forEach((b) => {
        if (!b.built) {
          b.build();
          io.unobserve(b.el);
        }
      });
      io.disconnect();
    }, TIMEOUTS.BACKSTOP_DELAY_MS);

    // Scroll backstop: one-shot listener that force-builds everything
    const forceBuildAll = () => {
      built.forEach((b) => {
        if (!b.built) b.build();
      });
      io.disconnect();
      container.removeEventListener('scroll', forceBuildAll);
      container.removeEventListener('touchmove', forceBuildAll);
    };
    container.addEventListener('scroll', forceBuildAll, { once: true });
    container.addEventListener('touchmove', forceBuildAll, { once: true });
  }

  // ── Cleanup (API compatibility) ────────────────────────────────────────

  /**
   * No-op clear for API compatibility with other components.
   * @returns {void}
   */
  clear() { /* no-op */ }
}
