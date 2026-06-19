// @ts-check
/**
 * DayLensWidget — a single-day lens with prev/next/today navigation that
 * DELEGATES the day body to an injected `dayWidget`.
 *
 * The lens owns only three responsibilities:
 *   1. Render prev / next / today buttons (labels via i18n).
 *   2. Track the LOCAL-frame current date (`_currentDate`) and shift it ±1 day
 *      or jump to today on button clicks, then re-render the body using
 *      Pattern E (`body.replaceChildren()` before re-render).
 *   3. Publish every date change through an injectable `setDayHook` (defaulting
 *      to writing `window.__powerSetDay`). This keeps the global side-effect
 *      encapsulated behind a testable injection point.
 *
 * All day-body rendering is delegated to `dayWidget.render(dv, body, dateISO)`.
 * It does NOT re-implement DayOverviewWidget. When no `dayWidget` is supplied
 * at render time, the lens falls back to an injected default (if provided at
 * construction) or an empty unavailable state.
 *
 * British English throughout.
 *
 * Usage:
 *   const lens = new DayLensWidget({ i18n, setDayHook });
 *   await lens.render(container, { dv, initialDate, dayWidget });
 *
 * @module
 */

import { TrackerDates } from '../atoms/TrackerDates.js';

/**
 * DayLensWidget renders day navigation + a delegated day-overview body.
 */
export class DayLensWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.i18n — LocalisationAdapter-like (required). Throws if missing.
   * @param {Function} [deps.setDayHook] — `(dateISO: string) => void`, called on
   *   every change. Defaults to writing `window.__powerSetDay`.
   * @param {Object} [deps.dayWidget] — default DayOverviewWidget-like used when
   *   none is supplied at render time.
   */
  constructor(deps) {
    if (!deps || !deps.i18n) {
      throw new Error('DayLensWidget requires { i18n }');
    }
    /** @private @type {Object} */
    this._i18n = deps.i18n;
    /** @private @type {Function} */
    this._setDayHookFn = typeof deps.setDayHook === 'function'
      ? deps.setDayHook
      : (dateISO) => {
        if (typeof window !== 'undefined') {
          window.__powerSetDay = dateISO;
        }
      };
    /** @private @type {Object|null} */
    this._defaultDayWidget = deps.dayWidget || null;
    /** @private @type {Object|null} */
    this._dates = new TrackerDates();
    /** @private @type {string|null} */
    this._currentDate = null;
    /** @private @type {Object|null} */
    this._lastCtx = null;
    /** @private @type {HTMLDivElement|null} */
    this._body = null;
  }

  /**
   * Publish a date change via the hook. Test seam.
   *
   * @param {string} dateISO
   */
  _setDayHook(dateISO) {
    this._setDayHookFn(dateISO);
  }

  /**
   * Render the lens: navigation bar + delegated day body.
   *
   * @param {HTMLElement} container
   * @param {Object} ctx
   * @param {Object} ctx.dv — Dataview API forwarded to the day widget.
   * @param {string} [ctx.initialDate] — starting LOCAL-frame ISO; defaults to today.
   * @param {Object} [ctx.dayWidget] — override day widget for this render.
   * @returns {Promise<void>}
   */
  async render(container, ctx) {
    const i18n = this._i18n;
    try {
      container.replaceChildren();
      const root = document.createElement('div');
      root.className = 'day-lens';
      root.style.cssText = 'margin: 8px 0;';

      this._lastCtx = ctx || {};
      this._currentDate = (ctx && typeof ctx.initialDate === 'string')
        ? ctx.initialDate
        : this._dates.todayISO();

      root.appendChild(this._nav());
      const body = document.createElement('div');
      body.className = 'day-lens-body';
      root.appendChild(body);
      this._body = body;
      container.appendChild(root);

      await this._renderBody();
    } catch (err) {
      console.error('[DayLensWidget] render failed', err);
    }
  }

  /**
   * Build the prev/next/today navigation bar.
   *
   * @returns {HTMLDivElement}
   * @private
   */
  _nav() {
    const nav = document.createElement('div');
    nav.className = 'day-lens-nav';
    nav.style.cssText = 'display: flex; gap: 8px; margin-bottom: 8px; align-items: center;';

    const makeBtn = (action, labelKey, fallback) => {
      const btn = document.createElement('button');
      btn.dataset.action = action;
      btn.textContent = this._tSafe(labelKey, fallback);
      btn.style.cssText = 'padding: 4px 12px; font-size: 0.9em; border-radius: 4px; cursor: pointer; background: var(--interactive-accent); color: var(--text-on-accent); border: none;';
      btn.addEventListener('click', () => { this._onNav(action); });
      return btn;
    };

    nav.appendChild(makeBtn('prev', 'widget.dayLens.prev', '‹ Prev'));
    nav.appendChild(makeBtn('today', 'widget.dayLens.today', 'Today'));
    nav.appendChild(makeBtn('next', 'widget.dayLens.next', 'Next ›'));
    return nav;
  }

  /**
   * Handle a navigation button click: shift the date, publish via hook,
   * and re-render the body (Pattern E).
   *
   * @param {string} action — 'prev' | 'next' | 'today'
   * @private
   */
  _onNav(action) {
    if (!this._currentDate) return;
    let next = this._currentDate;
    if (action === 'prev') {
      next = this._shiftISO(this._currentDate, -1);
    } else if (action === 'next') {
      next = this._shiftISO(this._currentDate, 1);
    } else if (action === 'today') {
      next = this._dates.todayISO();
    }
    const changed = next !== this._currentDate;
    this._currentDate = next;
    this._setDayHook(next);
    if (changed) {
      void this._renderBody();
    }
  }

  /**
   * Render (or re-render) the day body into `this._body`, delegating to the
   * injected (or default) day widget. Pattern E: clears the body first.
   *
   * @returns {Promise<void>}
   * @private
   */
  async _renderBody() {
    const body = this._body;
    if (!body) return;
    body.replaceChildren();
    const dayWidget = (this._lastCtx && this._lastCtx.dayWidget)
      ? this._lastCtx.dayWidget
      : this._defaultDayWidget;
    if (!dayWidget || typeof dayWidget.render !== 'function') {
      const div = document.createElement('div');
      div.textContent = this._tSafe('widget.dayLens.body_unavailable', 'Day overview unavailable.');
      div.style.cssText = 'opacity: 0.7; font-style: italic;';
      body.appendChild(div);
      return;
    }
    try {
      await dayWidget.render(this._lastCtx.dv, body, this._currentDate);
    } catch (err) {
      console.error('[DayLensWidget] dayWidget.render failed', err);
      const div = document.createElement('div');
      div.textContent = this._tSafe('widget.dayLens.body_unavailable', 'Day overview unavailable.');
      div.style.cssText = 'opacity: 0.7; font-style: italic;';
      body.appendChild(div);
    }
  }

  /**
   * Shift a LOCAL-frame ISO date string by `deltaDays` (positive or negative).
   * Uses local calendar maths, matching TrackerDates' local-frame convention.
   *
   * @param {string} iso — YYYY-MM-DD
   * @param {number} deltaDays
   * @returns {string}
   * @private
   */
  _shiftISO(iso, deltaDays) {
    const parts = String(iso).split('-').map((s) => parseInt(s, 10));
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
      return iso;
    }
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    d.setDate(d.getDate() + deltaDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  /**
   * Resolve an i18n key, falling back to a default string if the key is absent.
   *
   * @param {string} key
   * @param {string} fallback
   * @returns {string}
   * @private
   */
  _tSafe(key, fallback) {
    try {
      return this._i18n.t(key);
    } catch (_) {
      return fallback;
    }
  }
}
