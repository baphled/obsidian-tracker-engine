// @ts-check
/**
 * HistoryTableWidget — 7-day history table with clickable dates.
 *
 * Renders the 7 most recent rows from a HistoryData build as a table.
 * Each date cell is clickable via an optional `onDateClick(dateISO)` callback.
 * Numeric cells are formatted via `TrackerStats.fmtNum()`; missing values
 * render an em dash.
 *
 * All user-facing strings flow through the injected LocalisationAdapter
 * (`widget.historyTable.*` keys). Empty history renders a no-data notice.
 *
 * British English throughout.
 *
 * @module
 */

import { TrackerStats } from '../atoms/TrackerStats.js';

/**
 * @typedef {Object} HistoryRow
 * @property {string} date — ISO date
 * @property {number | null | undefined} [caloriesEaten]
 * @property {number | null | undefined} [exerciseBurn]
 * @property {number | null | undefined} [deficit]
 * @property {boolean | null | undefined} [slept7h]
 * @property {boolean | null | undefined} [daylightOutside]
 * @property {boolean | null | undefined} [restorativeMovement]
 * @property {number | null | undefined} [hydration]
 * @property {number | null | undefined} [mealCount]
 */

/** Column definitions: i18n key + row field extractor. */
const COLUMNS = [
  { key: 'widget.historyTable.col_date', field: 'date', numeric: false },
  { key: 'widget.historyTable.col_eaten', field: 'caloriesEaten', numeric: true },
  { key: 'widget.historyTable.col_burn', field: 'exerciseBurn', numeric: true },
  { key: 'widget.historyTable.col_deficit', field: 'deficit', numeric: true },
  { key: 'widget.historyTable.col_sleep', field: 'slept7h', numeric: false },
  { key: 'widget.historyTable.col_daylight', field: 'daylightOutside', numeric: false },
  { key: 'widget.historyTable.col_movement', field: 'restorativeMovement', numeric: false },
  { key: 'widget.historyTable.col_hydration', field: 'hydration', numeric: true },
  { key: 'widget.historyTable.col_meals', field: 'mealCount', numeric: true },
];

/** Render a boolean cell as ✓ / ·. */
function fmtBool(v) {
  return v === true ? '✓' : '·';
}

export class HistoryTableWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.i18n — LocalisationAdapter instance (required)
   * @throws {Error} when `i18n` is missing
   */
  constructor({ i18n } = {}) {
    if (!i18n) {
      throw new Error('HistoryTableWidget requires i18n (LocalisationAdapter)');
    }
    /** @private */ this._i18n = i18n;
  }

  /**
   * Render the history table into `container`.
   *
   * @param {HTMLElement} container
   * @param {Object} opts
   * @param {{ rows?: Array<HistoryRow> }} [opts.historyData]
   * @param {function(string): void} [opts.onDateClick] — called with ISO date on date-cell click
   * @returns {HTMLElement} the rendered DOM fragment
   */
  render(container, opts = {}) {
    const i18n = this._i18n;
    const rows = opts.historyData && Array.isArray(opts.historyData.rows) ? opts.historyData.rows : [];
    const onDateClick = typeof opts.onDateClick === 'function' ? opts.onDateClick : null;

    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin: 8px 0;';

    const title = document.createElement('div');
    title.textContent = i18n.t('widget.historyTable.title');
    title.style.cssText = 'font-weight: 600; margin-bottom: 6px;';
    wrap.appendChild(title);

    if (rows.length === 0) {
      const empty = document.createElement('div');
      empty.textContent = i18n.t('widget.historyTable.no_data');
      empty.style.cssText = 'opacity: 0.7; font-style: italic;';
      wrap.appendChild(empty);
      container.appendChild(wrap);
      return wrap;
    }

    const recent = rows.slice(-7);

    const table = document.createElement('table');
    table.style.cssText = 'width: 100%; border-collapse: collapse;';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    for (const col of COLUMNS) {
      const th = document.createElement('th');
      th.textContent = i18n.t(col.key);
      th.style.cssText = 'text-align: left; padding: 4px 6px; border-bottom: 1px solid var(--background-modifier-border);';
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const r of recent) {
      const tr = document.createElement('tr');
      COLUMNS.forEach((col, idx) => {
        const td = document.createElement('td');
        td.style.cssText = 'padding: 4px 6px; border-bottom: 1px solid var(--background-modifier-border);';
        const raw = r ? r[col.field] : undefined;
        if (idx === 0) {
          td.setAttribute('data-date', String(raw));
          td.textContent = String(raw);
          if (onDateClick) {
            td.style.cursor = 'pointer';
            td.addEventListener('click', () => onDateClick(String(raw)));
          }
        } else if (col.numeric) {
          td.textContent = TrackerStats.fmtNum(raw);
        } else {
          td.textContent = fmtBool(raw);
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);

    wrap.appendChild(table);
    container.appendChild(wrap);
    return wrap;
  }
}
