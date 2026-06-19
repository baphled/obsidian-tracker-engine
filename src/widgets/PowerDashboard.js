// @ts-check
/**
 * PowerDashboard — assembles four lenses (Reflect, History, Day, Week) into a
 * single chip-bar dashboard driven by a {@link LensController}.
 *
 * The dashboard constructs (or accepts an injected) LensController, registers
 * four lens factories, wires cross-lens `jumpToDay` (History date clicks → Day
 * lens), mounts the default (Reflect) lens, and degrades gracefully when a
 * lazy-loaded widget fails (showing an i18n error line instead of crashing).
 *
 * Lens composition:
 *   - **Reflect** — Insights + Forecast lazy-loaded via `widgetLoader.load()`,
 *     plus an optional StateComparisonWidget that degrades gracefully when
 *     unavailable or when its data is missing.
 *   - **History** — a single HistoryLensWidget (EnergyStrip + 7-day Table +
 *     14-day Chart) wired so date cells cross-navigate to the Day lens.
 *   - **Day** — a DayLensWidget with a delegated DayOverviewWidget body.
 *   - **Week** — a WeeklyOverviewTableWidget browse table plus an optional
 *     WeeklyBoardWidget (Pattern E), each isolated so one failing does not
 *     blank the other.
 *
 * Every user-facing string flows through the injected LocalisationAdapter
 * (`widget.powerDashboard.*` keys). Robustness is layered: the LensController
 * isolates per-lens failures, and each lens isolates per-sub-widget failures.
 *
 * British English throughout.
 *
 * @module
 */

import { LensController } from '../components/LensController.js';
import { DailySnapshot } from '../components/DailySnapshot.js';
import { HistoryData } from '../components/HistoryData.js';
import { HistoryLensWidget } from './HistoryLensWidget.js';
import { DayLensWidget } from './DayLensWidget.js';
import { DayOverviewWidget } from './DayOverviewWidget.js';
import { WeeklyOverviewTableWidget } from './WeeklyOverviewTableWidget.js';
import { WeeklyBoardWidget } from './WeeklyBoardWidget.js';
import { WeeklyReview } from '../analytics/WeeklyReview.js';
import { TrackerViz } from '../atoms/TrackerViz.js';
import { StateComparisonWidget } from './StateComparisonWidget.js';

export class PowerDashboard {
  /**
   * @param {Object} deps
   * @param {Object} deps.i18n — LocalisationAdapter instance (required)
   * @param {Object} [deps.lensController] — optional injected LensController
   * @param {Object} deps.widgetLoader — WidgetLoader-like (`load(name)`) (required)
   * @param {{ isMobile: function(): boolean }} deps.mobileDetection — required
   * @param {Object} deps.queries — TrackerQueries-like
   * @param {Object} deps.dates — TrackerDates-like
   * @param {Object} deps.derive — TrackerDerive-like
   * @param {Object} [deps.capacity] — optional TrackerCapacity-like
   * @throws {Error} when `i18n` or `widgetLoader` is missing
   */
  constructor(deps = {}) {
    if (!deps || !deps.i18n) {
      throw new Error('PowerDashboard requires i18n (LocalisationAdapter)');
    }
    if (!deps.widgetLoader) {
      throw new Error('PowerDashboard requires widgetLoader (WidgetLoader)');
    }
    /** @private */ this._i18n = deps.i18n;
    /** @private */ this._widgetLoader = deps.widgetLoader;
    /** @private */ this._mobileDetection = deps.mobileDetection || { isMobile: () => false };
    /** @private */ this._queries = deps.queries || null;
    /** @private */ this._dates = deps.dates || null;
    /** @private */ this._derive = deps.derive || null;
    /** @private */ this._capacity = deps.capacity || null;
    /** @private @type {Object|null} */ this._lensController = deps.lensController || null;
    /** @private @type {Object|null} */ this._dv = null;
    /** @private @type {Object|null} */ this._historyLens = null;
    /** @private @type {Object|null} */ this._dayLens = null;
  }

  /**
   * Render the dashboard: build (or reuse) the LensController, register the
   * four lenses, wire cross-lens navigation, and mount the default lens.
   *
   * @param {Object} dv — Dataview API
   * @param {HTMLElement|Object} container — root element (Obsidian-like createEl)
   * @returns {Promise<void>}
   */
  async render(dv, container) {
    this._dv = dv;
    const i18n = this._i18n;

    const ctrl = this._lensController || new LensController({ i18n, rootEl: container });
    this._lensController = ctrl;

    ctrl.registerLens('reflect', {
      mount: async (host) => { await this._mountReflect(host); },
      unmount: () => { /* stateless reflect body */ },
    });

    ctrl.registerLens('history', {
      mount: async (host) => { await this._mountHistory(host); },
      unmount: () => {
        if (this._historyLens && typeof this._historyLens.unmount === 'function') {
          try { this._historyLens.unmount(); } catch (_) { /* degrade */ }
        }
      },
    });

    ctrl.registerLens('day', {
      mount: async (host, opts) => { await this._mountDay(host, opts); },
      unmount: () => { /* DayLensWidget is stateless across mounts */ },
    });

    ctrl.registerLens('week', {
      mount: async (host) => { await this._mountWeek(host); },
      unmount: () => { /* WeeklyBoardWidget owns its own cleanup */ },
    });

    await ctrl.mount(container);
  }

  /**
   * Cross-lens navigation: switch to the Day lens with the given date.
   * Delegates to the LensController so the active chip + body update together.
   *
   * @param {string} dateISO — LOCAL-frame YYYY-MM-DD
   * @returns {Promise<void>}
   */
  jumpToDay(dateISO) {
    if (this._lensController && typeof this._lensController.jumpToDay === 'function') {
      return this._lensController.jumpToDay(dateISO);
    }
    if (this._lensController && typeof this._lensController.switchTo === 'function') {
      return this._lensController.switchTo('day', { dateISO });
    }
    return Promise.resolve();
  }

  /**
   * Mount the Reflect lens: lazy-load Insights + Forecast via the
   * WidgetLoader, then optionally render StateComparisonWidget. Each sub-widget
   * is isolated so a failure shows an i18n error line without crashing.
   *
   * @private
   * @param {HTMLElement|Object} host
   * @returns {Promise<void>}
   */
  async _mountReflect(host) {
    const i18n = this._i18n;

    let insights = null;
    let forecast = null;
    try {
      insights = await this._widgetLoader.load('insights');
    } catch (_) {
      insights = null;
    }
    try {
      forecast = await this._widgetLoader.load('forecast');
    } catch (_) {
      forecast = null;
    }

    if (insights && typeof insights.render === 'function') {
      try {
        const out = insights.render(host);
        if (out && typeof out.then === 'function') {
          await out;
        }
      } catch (_) {
        this._errorLine(host, i18n.t('widget.powerDashboard.reflect_insights_failed'));
      }
    } else {
      this._errorLine(host, i18n.t('widget.powerDashboard.reflect_insights_failed'));
    }

    if (forecast && typeof forecast.render === 'function') {
      try {
        const out = forecast.render(this._dv, host);
        if (out && typeof out.then === 'function') {
          await out;
        }
      } catch (_) {
        this._errorLine(host, i18n.t('widget.powerDashboard.reflect_forecast_failed'));
      }
    } else {
      this._errorLine(host, i18n.t('widget.powerDashboard.reflect_forecast_failed'));
    }

    this._maybeRenderStateComparison(host);
  }

  /**
   * Attempt to render StateComparisonWidget. Degrades gracefully (silently)
   * when the class is unavailable or its data is missing — Reflect still shows
   * Insights + Forecast.
   *
   * @private
   * @param {HTMLElement|Object} host
   * @returns {void}
   */
  _maybeRenderStateComparison(host) {
    const StateComparison = StateComparisonWidget;
    if (!StateComparison) {
      return;
    }
    if (!this._derive || !this._queries || !this._dates) {
      return;
    }
    try {
      const widget = new StateComparison({
        derive: this._derive,
        queries: this._queries,
        dates: this._dates,
      });
      const out = widget.render(this._dv, host);
      if (out && typeof out.then === 'function') {
        out.catch(() => { /* degrade silently */ });
      }
    } catch (_) {
      /* degrade silently — StateComparison is optional */
    }
  }

  /**
   * Mount the History lens: build a HistoryData view + HistoryLensWidget and
   * wire date-cell clicks to `jumpToDay`.
   *
   * @private
   * @param {HTMLElement|Object} host
   * @returns {Promise<void>}
   */
  async _mountHistory(host) {
    const i18n = this._i18n;
    try {
      if (!this._derive || !this._dates) {
        this._errorLine(host, i18n.t('widget.lensController.error_message', { name: 'history' }));
        return;
      }
      const snapshot = new DailySnapshot({ derive: this._derive, dates: this._dates });
      const historyData = new HistoryData({ snapshot, dates: this._dates, i18n });
      const lens = new HistoryLensWidget({
        i18n,
        historyData,
        mobileDetection: this._mobileDetection,
      });
      this._historyLens = lens;
      await lens.mount(host, {
        dv: this._dv,
        onDateClick: (iso) => { void this.jumpToDay(iso); },
      });
    } catch (_) {
      this._errorLine(host, i18n.t('widget.lensController.error_message', { name: 'history' }));
    }
  }

  /**
   * Mount the Day lens: a DayLensWidget with a delegated DayOverviewWidget body.
   * The date forwarded by `jumpToDay` becomes the initial date.
   *
   * @private
   * @param {HTMLElement|Object} host
   * @param {Object} [opts]
   * @param {string} [opts.dateISO] — forwarded by jumpToDay
   * @returns {Promise<void>}
   */
  async _mountDay(host, opts) {
    const i18n = this._i18n;
    try {
      const lens = new DayLensWidget({ i18n });
      this._dayLens = lens;
      let dayWidget = null;
      if (this._queries && this._dates && this._derive) {
        try {
          dayWidget = new DayOverviewWidget({
            queries: this._queries,
            dates: this._dates,
            derive: this._derive,
          });
        } catch (_) {
          dayWidget = null;
        }
      }
      const initialDate = opts && typeof opts.dateISO === 'string' ? opts.dateISO : undefined;
      await lens.render(host, { dv: this._dv, initialDate, dayWidget });
    } catch (_) {
      this._errorLine(host, i18n.t('widget.lensController.error_message', { name: 'day' }));
    }
  }

  /**
   * Mount the Week lens: a WeeklyOverviewTableWidget browse table plus an
   * optional WeeklyBoardWidget (Pattern E). Each is isolated.
   *
   * @private
   * @param {HTMLElement|Object} host
   * @returns {Promise<void>}
   */
  async _mountWeek(host) {
    const i18n = this._i18n;
    let weeklyReview = null;
    try {
      if (this._queries && this._dates && this._derive) {
        weeklyReview = new WeeklyReview({
          queries: this._queries,
          dates: this._dates,
          derive: this._derive,
          capacity: this._capacity || undefined,
        });
      }
    } catch (_) {
      weeklyReview = null;
    }

    try {
      const table = new WeeklyOverviewTableWidget({ i18n });
      const out = table.render(host, { weeklyReview, dv: this._dv });
      if (out && typeof out.then === 'function') {
        await out;
      }
    } catch (_) {
      this._errorLine(host, i18n.t('widget.lensController.error_message', { name: 'week' }));
    }

    if (weeklyReview) {
      try {
        const viz = new TrackerViz();
        const board = new WeeklyBoardWidget({ weeklyReview, viz });
        const out = board.render(this._dv, host, {});
        if (out && typeof out.then === 'function') {
          await out;
        }
      } catch (_) {
        /* WeeklyBoardWidget is optional — table already rendered */
      }
    }
  }

  /**
   * Append a one-line i18n error message into `host`. Feature-detects
   * `createEl` (Obsidian/test environments) and falls back to DOM appendChild.
   *
   * @private
   * @param {HTMLElement|Object} host
   * @param {string} message
   * @returns {void}
   */
  _errorLine(host, message) {
    try {
      if (host && typeof host.createEl === 'function') {
        const el = host.createEl('div');
        el.textContent = message;
        el.style.cssText = 'opacity: 0.8; font-style: italic; color: var(--text-error);';
        return;
      }
    } catch (_) {
      /* fall through to DOM path */
    }
    try {
      const div = document.createElement('div');
      div.textContent = message;
      div.style.cssText = 'opacity: 0.8; font-style: italic; color: var(--text-error);';
      host.appendChild(div);
    } catch (_) {
      /* last resort — cannot render */
    }
  }
}
