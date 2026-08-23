// @ts-check
/**
 * EnergyStripWidget — 14-day energy dot strip with weekly trend suffix.
 *
 * Renders one emoji cell per history row using an injected (or default)
 * EnergyClassifier to band each day HIGH (🟢) / MEDIUM (🟡) / LOW (🔴).
 * Appends a trend suffix (↑ rising / → steady / ↓ falling) computed from the
 * last-7 vs previous-7 day HIGH counts.
 *
 * All user-facing strings flow through the injected LocalisationAdapter
 * (`widget.energyStrip.*` keys). Empty history renders a no-data notice.
 *
 * British English throughout.
 *
 * @module
 */

import { classify as defaultClassify } from '../atoms/EnergyClassifier.js';

/** Emoji lookup keyed by energy band. */
const BAND_EMOJI = {
  HIGH: '🟢',
  MEDIUM: '🟡',
  LOW: '🔴',
};

export class EnergyStripWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.i18n — LocalisationAdapter instance (required)
   * @throws {Error} when `i18n` is missing
   */
  constructor({ i18n } = {}) {
    if (!i18n) {
      throw new Error('EnergyStripWidget requires i18n (LocalisationAdapter)');
    }
    /** @private */ this._i18n = i18n;
  }

  /**
   * Render the energy strip into `container`.
   *
   * @param {HTMLElement} container
   * @param {Object} opts
   * @param {{ rows?: Array<Object> }} [opts.historyData] — rows from HistoryData.build()
   * @param {function(Object): 'HIGH'|'MEDIUM'|'LOW'} [opts.classifier] — injectable classifier
   * @returns {HTMLElement} the rendered DOM fragment
   */
  render(container, opts = {}) {
    const i18n = this._i18n;
    const classifyFn = typeof opts.classifier === 'function' ? opts.classifier : defaultClassify;
    const rows = opts.historyData && Array.isArray(opts.historyData.rows) ? opts.historyData.rows : [];

    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin: 8px 0;';

    const title = document.createElement('div');
    title.textContent = i18n.t('widget.energyStrip.title');
    title.style.cssText = 'font-weight: 600; margin-bottom: 6px;';
    wrap.appendChild(title);

    if (rows.length === 0) {
      const empty = document.createElement('div');
      empty.textContent = i18n.t('widget.energyStrip.no_data');
      empty.style.cssText = 'opacity: 0.7; font-style: italic;';
      wrap.appendChild(empty);
      container.appendChild(wrap);
      return wrap;
    }

    const strip = document.createElement('div');
    strip.style.cssText = 'display: flex; flex-wrap: wrap; gap: 2px; align-items: center;';

    const bands = rows.map((r) => classifyFn(r));
    for (const band of bands) {
      const cell = document.createElement('span');
      cell.setAttribute('data-energy-cell', band);
      cell.textContent = BAND_EMOJI[band] || '🔴';
      cell.style.cssText = 'font-size: 16px;';
      strip.appendChild(cell);
    }

    const suffix = this._trendSuffix(bands, rows.length);
    if (suffix) {
      const trend = document.createElement('span');
      trend.setAttribute('data-energy-trend', '');
      trend.textContent = suffix;
      trend.style.cssText = 'margin-left: 8px; font-size: 13px;';
      strip.appendChild(trend);
    }

    wrap.appendChild(strip);
    container.appendChild(wrap);
    return wrap;
  }

  /**
   * Compute the rising/steady/falling trend suffix from the last-7 vs
   * previous-7 HIGH counts.
   *
   * @private
   * @param {Array<'HIGH'|'MEDIUM'|'LOW'>} bands — one per row, oldest first
   * @param {number} total
   * @returns {string} i18n-rendered suffix (empty when fewer than 8 rows)
   */
  _trendSuffix(bands, total) {
    if (total < 8) return '';
    const last7 = bands.slice(-7);
    const prev7 = bands.slice(-14, -7);
    const countHigh = (arr) => arr.filter((b) => b === 'HIGH').length;
    const recent = countHigh(last7);
    const prior = countHigh(prev7);
    const i18n = this._i18n;

    if (recent > prior) {
      return i18n.t('widget.energyStrip.trend_up', { recent, prior });
    }
    if (recent < prior) {
      return i18n.t('widget.energyStrip.trend_down', { recent, prior });
    }
    return i18n.t('widget.energyStrip.trend_steady', { recent, prior });
  }
}
