// @ts-check
/**
 * ExplorerLensAdapter — plugin-specific adapter around the existing LensController.
 *
 * Pre-configures the 4 dashboard lenses (Reflect, History, Day, Week) and
 * provides navigation helpers (jumpToDay, setExploreLens).
 *
 * Uses constructor injection for testability: the LensController class is
 * injectable via `opts.LensCtrl`. In production it defaults to the real
 * LensController; in tests a mock can be substituted.
 *
 * @module
 */

import { LensController } from '../../src/components/LensController.js';

/**
 * Default labels for the 4 dashboard lenses.
 * @type {Object<string, string>}
 */
const LENS_LABELS = Object.freeze({
  reflect: 'Reflect',
  history: 'History',
  day: 'Day',
  week: 'Week',
  month: 'Month',
  year: 'Year',
});

/**
 * Default lens keys in display order.
 * @type {readonly string[]}
 */
const LENS_KEYS = Object.freeze(['reflect', 'history', 'day', 'week', 'month', 'year']);

export class ExplorerLensAdapter {
  /**
   * @param {Object} [opts]
   * @param {HTMLElement} [opts.rootEl] — root element to attach the dashboard into
   * @param {Object<string, function(HTMLElement): Promise<void>>} [opts.lensBuilders] — async build functions per lens key
   * @param {Function} [opts.LensCtrl] — injectable LensController constructor
   */
  constructor(opts = {}) {
    const { rootEl, lensBuilders = {}, LensCtrl = LensController } = opts;

    /** @type {HTMLElement} */
    this.rootEl = rootEl || document.createElement('div');

    /** @private @type {import('../../src/components/LensController.js').LensController} */
    this._ctrl = new LensCtrl({ rootEl: this.rootEl });

    /** @private @type {Object<string, function(HTMLElement): Promise<void>>} */
    this._lensBuilders = lensBuilders;

    // Register 4 lenses
    for (const key of LENS_KEYS) {
      const label = LENS_LABELS[key];
      const buildFn = this._lensBuilders[key] || (async () => {});
      this._ctrl.register(key, label, buildFn);
    }
  }

  /**
   * Mount the chip bar and activate the initial lens.
   * @returns {Promise<void>}
   */
  async mount() {
    await this._ctrl.mount(this.rootEl);
  }

  /**
   * Switch to a specific lens by key.
   * @param {string} key
   * @returns {Promise<void>}
   */
  async switchTo(key) {
    await this._ctrl.switchTo(key);
  }

  /**
   * Deep-link to a specific day: sets a global variable and switches to the Day lens.
   * The Day lens build function reads `window.__powerExploreDay` to render that date.
   *
   * @param {string} iso — ISO date string (e.g. "2025-06-12")
   */
  jumpToDay(iso) {
    window.__powerExploreDay = iso;
    this._ctrl.switchTo('day');
  }

  /**
   * Set a deep-link variable for lens pre-selection.
   * LensController reads this on mount via the `__powerExploreLens` key.
   *
   * @param {string} key — lens key to pre-select
   */
  setExploreLens(key) {
    window.__powerExploreLens = key;
  }

  /**
   * Return the currently active lens key.
   * @returns {string|null}
   */
  getActiveLens() {
    return this._ctrl._activeKey;
  }

  /**
   * Unmount the dashboard by clearing the root element's content.
   */
  unmount() {
    this.rootEl.innerHTML = '';
  }
}
