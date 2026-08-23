// @ts-check
/**
 * HistoryLensWidget — composes EnergyStrip, 7-day Table, and 14-day Chart
 * into a single lens body for the History tab.
 *
 * On `mount(body, { dv, onDateClick })` the lens builds its injected
 * `HistoryData` once (14-day window), then renders three sections through
 * `SafeSection` so a single failing sub-widget cannot blank the others:
 *   1. Energy strip — 14-day emoji dot strip
 *   2. History table — 7 most recent rows; date cells wired to `onDateClick`
 *      (the lens receives `jumpToDay` from the dashboard)
 *   3. History chart — 14-day bar chart with mobile fallback
 *
 * `unmount()` clears the body for GC (Pattern E). Constructor-injected
 * sub-widgets may be overridden (default instances built lazily); this keeps
 * the lens testable in isolation while remaining cohesive in production.
 *
 * All user-facing strings flow through the injected LocalisationAdapter
 * (`widget.historyLens.*` keys).
 *
 * British English throughout.
 *
 * @module
 */

import { SafeSection } from '../components/SafeSection.js';
import { EnergyStripWidget } from './EnergyStripWidget.js';
import { HistoryTableWidget } from './HistoryTableWidget.js';
import { HistoryChartWidget } from './HistoryChartWidget.js';

export class HistoryLensWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.i18n — LocalisationAdapter instance (required)
   * @param {Object} deps.historyData — HistoryData instance (required)
   * @param {{ isMobile: function(): boolean }} deps.mobileDetection — required
   * @param {Object} [deps.energyStrip] — override EnergyStripWidget-like
   * @param {Object} [deps.historyTable] — override HistoryTableWidget-like
   * @param {Object} [deps.historyChart] — override HistoryChartWidget-like
   * @throws {Error} when `i18n`, `historyData`, or `mobileDetection` is missing
   */
  constructor({ i18n, historyData, mobileDetection, energyStrip, historyTable, historyChart } = {}) {
    if (!i18n) {
      throw new Error('HistoryLensWidget requires i18n (LocalisationAdapter)');
    }
    if (!historyData) {
      throw new Error('HistoryLensWidget requires historyData (HistoryData)');
    }
    if (!mobileDetection) {
      throw new Error('HistoryLensWidget requires mobileDetection');
    }
    /** @private */ this._i18n = i18n;
    /** @private */ this._historyData = historyData;
    /** @private */ this._mobileDetection = mobileDetection;
    /** @private */ this._energyStrip = energyStrip || new EnergyStripWidget({ i18n });
    /** @private */ this._historyTable = historyTable || new HistoryTableWidget({ i18n });
    /** @private */ this._historyChart = historyChart || new HistoryChartWidget({ i18n, mobileDetection });
    /** @private @type {Object|null} */ this._body = null;
  }

  /**
   * Mount the lens into `body`. Builds HistoryData once, then renders three
   * isolated sections.
   *
   * @param {HTMLElement} body
   * @param {Object} ctx
   * @param {Object} ctx.dv — Dataview API forwarded to HistoryData.build()
   * @param {function(string): void} [ctx.onDateClick] — forwarded to table date cells
   * @returns {Promise<void>}
   */
  async mount(body, ctx) {
    this._body = body;
    const i18n = this._i18n;
    const dv = (ctx && ctx.dv) || {};
    const onDateClick = ctx && typeof ctx.onDateClick === 'function'
      ? ctx.onDateClick
      : null;

    const built = this._historyData.build(dv);
    const sevenDay = this._historyData.sliceSevenDay();
    const fullData = { rows: built.rows };
    const sevenDayData = { rows: sevenDay };

    const sectionDv = this._sectionDv(body);

    SafeSection.safeSection(sectionDv, i18n.t('widget.historyLens.section_energy_strip'), () => {
      this._energyStrip.render(body, { historyData: fullData });
    });

    SafeSection.safeSection(sectionDv, i18n.t('widget.historyLens.section_history_table'), () => {
      this._historyTable.render(body, { historyData: sevenDayData, onDateClick });
    });

    SafeSection.safeSection(sectionDv, i18n.t('widget.historyLens.section_history_chart'), () => {
      this._historyChart.render(body, { historyData: fullData });
    });
  }

  /**
   * Clear the body for GC (Pattern E).
   *
   * @returns {void}
   */
  unmount() {
    if (this._body && typeof this._body.replaceChildren === 'function') {
      this._body.replaceChildren();
    } else if (this._body) {
      this._body.innerHTML = '';
    }
  }

  /**
   * Build a minimal dv-like adapter exposing `paragraph()` for SafeSection's
   * fallback notice. Writes the message into the body.
   *
   * @private
   * @param {HTMLElement} body
   * @returns {{ paragraph: function(string): void }}
   */
  _sectionDv(body) {
    return {
      paragraph(text) {
        const div = document.createElement('div');
        div.textContent = text;
        div.style.cssText = 'opacity: 0.8; font-style: italic;';
        body.appendChild(div);
      },
    };
  }
}
