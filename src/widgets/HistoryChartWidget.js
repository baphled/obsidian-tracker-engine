// @ts-check
/**
 * HistoryChartWidget — 14-day history bar chart with mobile fallback.
 *
 * Renders a Chart.js bar chart of calories-eaten vs exercise-burn from a
 * HistoryData build, delegating the actual render decision (chart vs table)
 * to `ChartHelper.renderBarChartOrTable`. The injected `mobileDetection`
 * drives the table fallback, and a plain-table builder callback is supplied
 * for the mobile / no-plugin branches.
 *
 * All user-facing strings flow through the injected LocalisationAdapter
 * (`widget.historyChart.*` keys). Empty history renders a no-data notice and
 * skips delegation.
 *
 * British English throughout.
 *
 * @module
 */

import { ChartHelper } from '../components/ChartHelper.js';

export class HistoryChartWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.i18n — LocalisationAdapter instance (required)
   * @param {{ isMobile: function(): boolean }} deps.mobileDetection — mobile gate (required)
   * @throws {Error} when `i18n` or `mobileDetection` is missing
   */
  constructor({ i18n, mobileDetection } = {}) {
    if (!i18n) {
      throw new Error('HistoryChartWidget requires i18n (LocalisationAdapter)');
    }
    if (!mobileDetection) {
      throw new Error('HistoryChartWidget requires mobileDetection');
    }
    /** @private */ this._i18n = i18n;
    /** @private */ this._mobileDetection = mobileDetection;
  }

  /**
   * Render the history chart (or table fallback) into `container`.
   *
   * @param {HTMLElement} container
   * @param {Object} opts
   * @param {{ rows?: Array<Object> }} [opts.historyData]
   * @returns {'table' | 'chart' | 'table-fallback' | undefined} branch result from
   *   `ChartHelper.renderBarChartOrTable`, or `undefined` on empty data
   */
  render(container, opts = {}) {
    const i18n = this._i18n;
    const rows = opts.historyData && Array.isArray(opts.historyData.rows) ? opts.historyData.rows : [];

    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin: 8px 0;';

    const title = document.createElement('div');
    title.textContent = i18n.t('widget.historyChart.title');
    title.style.cssText = 'font-weight: 600; margin-bottom: 6px;';
    wrap.appendChild(title);

    if (rows.length === 0) {
      const empty = document.createElement('div');
      empty.textContent = i18n.t('widget.historyChart.no_data');
      empty.style.cssText = 'opacity: 0.7; font-style: italic;';
      wrap.appendChild(empty);
      container.appendChild(wrap);
      return undefined;
    }

    const chartHost = wrap;

    const labels = rows.map((r) => String(r.date));
    const datasets = [
      {
        label: i18n.t('widget.historyChart.dataset_eaten'),
        data: rows.map((r) => r.caloriesEaten),
      },
      {
        label: i18n.t('widget.historyChart.dataset_burn'),
        data: rows.map((r) => r.exerciseBurn),
      },
    ];

    const tableBuilder = this._buildTableCallback();

    const result = ChartHelper.renderBarChartOrTable(chartHost, {
      labels,
      datasets,
      mobileDetection: this._mobileDetection,
      i18n,
      tableBuilder,
    });

    container.appendChild(wrap);
    return result;
  }

  /**
   * Build a plain-table rendering callback used by the mobile / no-plugin
   * fallback branches. Renders a small table of date + calorie/burn values.
   *
   * @private
   * @returns {function(HTMLElement, { labels: Array<string>, datasets: Array<Object> }): void}
   */
  _buildTableCallback() {
    const i18n = this._i18n;
    return (host, { labels, datasets }) => {
      const table = document.createElement('table');
      table.style.cssText = 'width: 100%; border-collapse: collapse;';

      const thead = document.createElement('thead');
      const headRow = document.createElement('tr');
      const dateTh = document.createElement('th');
      dateTh.textContent = i18n.t('widget.historyChart.table_date');
      headRow.appendChild(dateTh);
      for (const ds of datasets) {
        const th = document.createElement('th');
        th.textContent = ds.label;
        headRow.appendChild(th);
      }
      thead.appendChild(headRow);
      table.appendChild(thead);

      const tbody = document.createElement('tbody');
      labels.forEach((date, i) => {
        const tr = document.createElement('tr');
        const dateTd = document.createElement('td');
        dateTd.textContent = String(date);
        tr.appendChild(dateTd);
        for (const ds of datasets) {
          const td = document.createElement('td');
          td.textContent = String(ds.data[i]);
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      host.appendChild(table);
    };
  }
}
