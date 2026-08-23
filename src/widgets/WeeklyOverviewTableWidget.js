// @ts-check
/**
 * WeeklyOverviewTableWidget — light browse table of the last N Mon-Sun weeks.
 *
 * DELEGATES all computation to {@link WeeklyReview.weeksOverview}; this widget
 * only renders. It does NOT re-query the vault. Rows are newest-first and the
 * current week (per the LOCAL-frame `isCurrent` flag on each row) is
 * highlighted with a `is-current` class on the `<tr>`.
 *
 * All column headers and the empty-state message come from the injected i18n
 * adapter under `widget.weeklyOverview.*` keys. Defensive against malformed
 * week data and missing/null metrics: a null metric renders an em-dash
 * placeholder rather than crashing.
 *
 * British English throughout.
 *
 * Usage:
 *   const widget = new WeeklyOverviewTableWidget({ i18n });
 *   await widget.render(container, { weeklyReview, dv, weekCount: 8 });
 *
 * @module
 */

/**
 * Placeholder string shown for a null/absent metric cell.
 * @type {string}
 */
const NULL_METRIC = '—';

/**
 * WeeklyOverviewTableWidget renders a browse table of the last N Mon-Sun weeks.
 */
export class WeeklyOverviewTableWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.i18n — LocalisationAdapter-like (required). Throws if missing.
   */
  constructor(deps) {
    if (!deps || !deps.i18n) {
      throw new Error('WeeklyOverviewTableWidget requires { i18n }');
    }
    /** @private @type {Object} */
    this._i18n = deps.i18n;
  }

  /**
   * Render the browse table into a container.
   *
   * @param {HTMLElement} container
   * @param {Object} ctx
   * @param {Object} ctx.weeklyReview — WeeklyReview-like (weeksOverview).
   * @param {Object} ctx.dv — Dataview API forwarded to weeksOverview.
   * @param {number} [ctx.weekCount] — how many weeks back to summarise.
   * @returns {Promise<void>}
   */
  async render(container, ctx) {
    const i18n = this._i18n;
    try {
      container.replaceChildren();
      const root = document.createElement('div');
      root.style.cssText = 'margin: 8px 0;';

      if (!ctx || !ctx.weeklyReview || typeof ctx.weeklyReview.weeksOverview !== 'function') {
        root.appendChild(this._emptyState(root));
        container.appendChild(root);
        return;
      }

      let rows;
      try {
        const hasCount = ctx && typeof ctx.weekCount === 'number';
        rows = hasCount
          ? await ctx.weeklyReview.weeksOverview(ctx.dv, ctx.weekCount)
          : await ctx.weeklyReview.weeksOverview(ctx.dv);
      } catch (_) {
        root.appendChild(this._emptyState(root));
        container.appendChild(root);
        return;
      }

      if (!Array.isArray(rows) || rows.length === 0) {
        root.appendChild(this._emptyState(root));
        container.appendChild(root);
        return;
      }

      root.appendChild(this._table(rows));
      container.appendChild(root);
    } catch (err) {
      console.error('[WeeklyOverviewTableWidget] render failed', err);
    }
  }

  /**
   * Build the table element (thead + tbody) for the given rows.
   *
   * @param {Array<Object>} rows
   * @returns {HTMLTableElement}
   * @private
   */
  _table(rows) {
    const i18n = this._i18n;
    const table = document.createElement('table');
    table.style.cssText = 'width: 100%; border-collapse: collapse; font-size: 0.9em;';

    table.appendChild(this._header());
    const tbody = document.createElement('tbody');
    for (const r of rows) {
      tbody.appendChild(this._row(r));
    }
    table.appendChild(tbody);
    return table;
  }

  /**
   * Build the `<thead>` with i18n-driven column headers.
   *
   * @returns {HTMLTableSectionElement}
   * @private
   */
  _header() {
    const i18n = this._i18n;
    const thead = document.createElement('thead');
    const tr = document.createElement('tr');
    const cols = [
      this._tSafe('widget.weeklyOverview.col_week', 'Week'),
      this._tSafe('widget.weeklyOverview.col_energy', 'Energy'),
      this._tSafe('widget.weeklyOverview.col_sleep', 'Sleep'),
      this._tSafe('widget.weeklyOverview.col_flower', 'Flower'),
      this._tSafe('widget.weeklyOverview.col_events', 'Events'),
      this._tSafe('widget.weeklyOverview.col_state', 'State'),
    ];
    for (const label of cols) {
      const th = document.createElement('th');
      th.textContent = label;
      th.style.cssText = 'text-align: left; padding: 4px 8px; border-bottom: 1px solid var(--background-modifier-border);';
      tr.appendChild(th);
    }
    thead.appendChild(tr);
    return thead;
  }

  /**
   * Build a `<tr>` for a single week row. Defensive against missing fields.
   *
   * @param {Object} r
   * @returns {HTMLTableRowElement}
   * @private
   */
  _row(r) {
    const tr = document.createElement('tr');
    if (r && r.isCurrent === true) {
      tr.classList.add('is-current');
      tr.style.cssText = 'font-weight: 600; background: var(--background-modifier-hover);';
    } else {
      tr.style.cssText = 'border-bottom: 1px solid var(--background-modifier-border);';
    }

    const labelCell = document.createElement('td');
    labelCell.className = 'week-label';
    labelCell.textContent = String(r && r.label != null ? r.label : NULL_METRIC);
    labelCell.style.cssText = 'padding: 4px 8px;';
    tr.appendChild(labelCell);

    const energyText = this._formatMetric(r && r.energyAvg, r && r.energyArrow, 1);
    const energyCell = document.createElement('td');
    energyCell.textContent = energyText;
    energyCell.style.cssText = 'padding: 4px 8px;';
    tr.appendChild(energyCell);

    const sleepCell = document.createElement('td');
    sleepCell.textContent = this._formatMetric(r && r.sleepAvg, null, 1);
    sleepCell.style.cssText = 'padding: 4px 8px;';
    tr.appendChild(sleepCell);

    const flowerCell = document.createElement('td');
    flowerCell.textContent = this._formatMetric(r && r.flowerG, null, 1);
    flowerCell.style.cssText = 'padding: 4px 8px;';
    tr.appendChild(flowerCell);

    const eventsCell = document.createElement('td');
    eventsCell.textContent = this._formatMetric(r && r.regEvents, null);
    eventsCell.style.cssText = 'padding: 4px 8px;';
    tr.appendChild(eventsCell);

    const stateCell = document.createElement('td');
    stateCell.textContent = this._formatMetric(r && r.dominantState, null);
    stateCell.style.cssText = 'padding: 4px 8px;';
    tr.appendChild(stateCell);

    return tr;
  }

  /**
   * Format a metric value with an optional arrow. Null/absent -> placeholder.
   *
   * @param {*} value
   * @param {string|null} [arrow]
   * @param {number|null} [fixedDecimals] — when set (e.g. 1), always render
   *   with exactly that many decimals (preserves `7.0`). When null, integers
   *   render without decimals and other numbers use their natural form.
   * @returns {string}
   * @private
   */
  _formatMetric(value, arrow, fixedDecimals) {
    if (value === null || value === undefined) {
      return NULL_METRIC;
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        return NULL_METRIC;
      }
      const base = fixedDecimals != null ? value.toFixed(fixedDecimals) : String(value);
      return arrow ? `${base} ${arrow}` : base;
    }
    return arrow ? `${String(value)} ${arrow}` : String(value);
  }

  /**
   * Build an empty-state element with an i18n message.
   *
   * @param {HTMLElement} _parent
   * @returns {HTMLDivElement}
   * @private
   */
  _emptyState(_parent) {
    const div = document.createElement('div');
    div.textContent = this._tSafe('widget.weeklyOverview.empty', 'No weeks to show yet.');
    div.style.cssText = 'opacity: 0.7; font-style: italic; padding: 8px 0;';
    return div;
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
