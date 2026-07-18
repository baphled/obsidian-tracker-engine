// @ts-check
/**
 * TrackerDashboardWidget — tracker selector plus per-tracker dashboard.
 *
 * Renders a dropdown of available tracker tags from ctx.configStore, then shows
 * a compact dashboard for the selected tracker with summary stats, required
 * fields, and recent entries. Uses plain DOM APIs so it stays testable in Node.
 *
 * British English throughout.
 *
 * @module
 */

import { TrackerDates } from '../atoms/TrackerDates.js';

/** @typedef {{ tag: string, label: string, icon: string, required: string[] }} TrackerConfig */

// ═══════════════════════════════════════════════════════════════
// Chart descriptors — per-tracker chart configuration.
//
// Descriptor shape:
//   title:      heading text above the chart
//   renderer:    'bars' | 'dual-bars' | 'heatmap'
//   days:       number of trailing days to show
//   series:     array of numeric fields to extract per day
//     field:      Dataview field name
//     color:      bar/square colour
//     aggregate:  'sum' | 'last'
//     format:     optional fn(value) → display string
//     label:      optional legend label for dual-bars
//   heatColors: optional gradient palette for heatmaps
//
// Extracted from vault FileClass definitions at:
//   ~/vaults/Personal/Class/*.md
//
// These will be moved into a pluggable chart-registry in a future
// milestone.
// ═══════════════════════════════════════════════════════════════
const CHART_DESCRIPTORS = {
  'type/cannabis-dose-log': {
    title: 'Flower per day',
    renderer: 'bars',
    days: 7,
    series: [
      { field: 'amount_g', color: '#6abf69', aggregate: 'sum', format: (v) => `${v.toFixed(1)}g` },
    ],
  },
  'type/nicotine-log': {
    title: 'Amount per day',
    renderer: 'bars',
    days: 7,
    series: [
      { field: 'amount', color: '#e8a87c', aggregate: 'sum', format: (v) => `${v}` },
    ],
  },
  'type/caffeine-log': {
    title: 'Caffeine per day',
    renderer: 'bars',
    days: 7,
    series: [
      { field: 'mg_estimated', color: '#8B4513', aggregate: 'sum', format: (v) => `${v}mg` },
    ],
  },
  'type/sleep': {
    title: 'Sleep & rest',
    renderer: 'dual-bars',
    days: 7,
    series: [
      { field: 'hours_slept', color: '#4a9eff', aggregate: 'last', format: (v) => `${v.toFixed(1)}h`, label: 'Hours' },
      { field: 'restedness', color: '#85c1e9', aggregate: 'last', format: (v) => `${v}/10`, label: 'Rested' },
    ],
  },
  'type/hydration-log': {
    title: 'Calories from drinks',
    renderer: 'bars',
    days: 7,
    series: [
      { field: 'calories_estimated', color: '#5dade2', aggregate: 'sum', format: (v) => `${v} kcal` },
    ],
  },
  'type/exercise-log': {
    title: 'Exercise',
    renderer: 'dual-bars',
    days: 7,
    series: [
      { field: 'duration_min', color: '#f5b041', aggregate: 'last', format: (v) => `${v} min`, label: 'Duration' },
      { field: 'calories_burned', color: '#e67e22', aggregate: 'last', format: (v) => `${v} kcal`, label: 'Burn' },
    ],
  },
  'type/alcohol-log': {
    title: 'Units per day',
    renderer: 'bars',
    days: 7,
    series: [
      { field: 'units', color: '#c0392b', aggregate: 'sum', format: (v) => `${v}u` },
    ],
  },
  'type/food-log': {
    title: 'Calories per day',
    renderer: 'bars',
    days: 7,
    series: [
      { field: 'calories_estimated', color: '#e74c3c', aggregate: 'sum', format: (v) => `${v} kcal` },
    ],
  },
  'type/state-check-log': {
    title: 'Energy',
    renderer: 'heatmap',
    days: 7,
    series: [
      { field: 'energy', color: '#af7ac5', aggregate: 'last' },
    ],
    // heatmap colours: low→high gradient
    heatColors: ['#f5e6f5', '#d7b3d7', '#af7ac5', '#8e44ad', '#6c3483'],
  },
  'type/audhd-log': {
    title: 'Intensity per day',
    renderer: 'bars',
    days: 7,
    series: [
      { field: 'intensity', color: '#f1948a', aggregate: 'last', format: (v) => `${v}` },
    ],
  },
  'type/calorie-tracker': {
    title: 'Weight',
    renderer: 'heatmap',
    days: 7,
    series: [
      { field: 'weight', color: '#85c1e9', aggregate: 'last' },
    ],
    heatColors: ['#d4efdf', '#a9dfbf', '#7dcea0', '#52be80', '#27ae60'],
  },
  'type/quick-log': {
    title: 'Intensity before → after',
    renderer: 'dual-bars',
    days: 7,
    series: [
      { field: 'intensity_before', color: '#f7dc6f', aggregate: 'last', format: (v) => `${v}`, label: 'Before' },
      { field: 'intensity_after', color: '#58d68d', aggregate: 'last', format: (v) => `${v}`, label: 'After' },
    ],
  },
};

export class TrackerDashboardWidget {
  constructor() {
    /** @type {string|null} */
    this._selectedTag = null;
  }

  /**
   * Render the tracker dashboard widget into a container.
   *
   * @param {HTMLElement} container
   * @param {Object} [ctx]
   * @param {Object} [ctx.configStore]
   * @param {Object} [ctx.dvAdapter]
   * @param {Object} [ctx.trackerDates]
   * @param {Object} [ctx.i18n]
   * @param {string} [ctx.todayISO]
   */
  render(container, ctx) {
    ctx = ctx || {};
    const t = this._translator(ctx);
    const trackerDates = ctx.trackerDates || new TrackerDates();
    const todayISO = ctx.todayISO || trackerDates.todayISO();
    const trackers = this._availableTrackers(ctx);

    container.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin: 8px 0;';

    const label = document.createElement('div');
    label.textContent = t('widget.tracker_dashboard.select_tracker', 'Select a tracker');
    label.style.cssText = 'font-weight: 600; margin-bottom: 6px;';
    wrap.appendChild(label);

    if (!trackers.length) {
      const empty = document.createElement('div');
      empty.textContent = t('widget.tracker_dashboard.no_trackers', 'No trackers configured');
      empty.style.cssText = 'opacity: 0.75; font-style: italic;';
      wrap.appendChild(empty);
      container.appendChild(wrap);
      return;
    }

    if (!this._selectedTag || !trackers.some((tracker) => tracker.tag === this._selectedTag)) {
      this._selectedTag = trackers[0].tag;
    }

    const select = document.createElement('select');
    select.style.cssText = 'width: 100%; margin-bottom: 8px;';

    const prompt = document.createElement('option');
    prompt.value = '';
    prompt.textContent = t('widget.tracker_dashboard.select_prompt', 'Select a tracker…');
    select.appendChild(prompt);

    for (const tracker of trackers) {
      const option = document.createElement('option');
      option.value = tracker.tag;
      option.textContent = this._trackerOptionLabel(tracker);
      if (tracker.tag === this._selectedTag) option.selected = true;
      select.appendChild(option);
    }

    const results = document.createElement('div');

    select.addEventListener('change', () => {
      this._selectedTag = select.value || null;
      this._renderResults(results, ctx, todayISO);
    });

    wrap.appendChild(select);
    wrap.appendChild(results);
    container.appendChild(wrap);

    this._renderResults(results, ctx, todayISO);
  }

  /**
   * @param {Object} ctx
   * @returns {(key: string, fallback: string, params?: Object) => string}
   */
  _translator(ctx) {
    const fn = ctx && ctx.i18n && typeof ctx.i18n.t === 'function'
      ? ctx.i18n.t.bind(ctx.i18n)
      : null;
    return (key, fallback, params) => {
      if (!fn) return this._interpolate(fallback, params);
      try {
        return fn(key, params);
      } catch (_) {
        return this._interpolate(fallback, params);
      }
    };
  }

  /**
   * @param {string} template
   * @param {Object} [params]
   * @returns {string}
   */
  _interpolate(template, params) {
    if (!params) return template;
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match;
    });
  }

  /**
   * @param {Object} ctx
   * @returns {TrackerConfig[]}
   */
  _availableTrackers(ctx) {
    const store = ctx && ctx.configStore;
    if (!store) return [];

    const tags = typeof store.tags === 'function' ? store.tags() : [];
    const list = [];

    for (const tag of Array.isArray(tags) ? tags : []) {
      const cfg = typeof store.config === 'function' ? store.config(tag) : null;
      if (!cfg) continue;
      list.push({
        tag: String(cfg.tag || tag),
        label: String(cfg.label || tag),
        icon: String(cfg.icon || ''),
        required: Array.isArray(cfg.required) ? cfg.required : [],
      });
    }

    return list;
  }

  /**
   * @param {TrackerConfig} tracker
   * @returns {string}
   */
  _trackerOptionLabel(tracker) {
    return `${tracker.icon ? tracker.icon + ' ' : ''}${tracker.label}`.trim();
  }

  /**
   * @param {HTMLElement} results
   * @param {Object} ctx
   * @param {string} todayISO
   */
  _renderResults(results, ctx, todayISO) {
    const t = this._translator(ctx);
    const trackerDates = ctx.trackerDates || new TrackerDates();
    const tracker = this._selectedTracker(ctx);

    results.innerHTML = '';

    if (!tracker) {
      const empty = document.createElement('div');
      empty.textContent = t('widget.tracker_dashboard.no_trackers', 'No trackers configured');
      empty.style.cssText = 'opacity: 0.75; font-style: italic;';
      results.appendChild(empty);
      return;
    }

    const pages = this._trackerPages(ctx, tracker.tag);
    const recent = this._recentEntries(pages, trackerDates, todayISO, 5);
    const weekStartISO = trackerDates.weekStartISO(todayISO);
    const monthStartISO = `${todayISO.slice(0, 7)}-01`;
    const lastLabel = recent.length
      ? trackerDates.lastLabel({ days: this._daysBetween(todayISO, recent[0].iso) })
      : trackerDates.lastLabel({ days: null });

    const card = document.createElement('div');
    card.style.cssText = 'margin-top: 4px; padding-top: 6px; border-top: 1px solid var(--background-modifier-border);';

    const heading = document.createElement('div');
    heading.style.cssText = 'font-weight: 600; margin-bottom: 6px;';
    heading.textContent = this._trackerHeading(tracker);
    card.appendChild(heading);

    const meta = document.createElement('div');
    meta.style.cssText = 'opacity: 0.85; margin-bottom: 4px;';
    meta.textContent = tracker.tag;
    card.appendChild(meta);

    const stats = document.createElement('div');
    stats.style.cssText = 'display: flex; flex-direction: column; gap: 2px; margin-bottom: 8px;';
    stats.appendChild(this._line(t('widget.tracker_dashboard.total_entries', '{{count}} entries', { count: pages.length })));
    stats.appendChild(this._line(t('widget.tracker_dashboard.entries_this_week', '{{count}} this week', { count: this._countInRange(pages, trackerDates, weekStartISO) })));
    stats.appendChild(this._line(t('widget.tracker_dashboard.entries_this_month', '{{count}} this month', { count: this._countInRange(pages, trackerDates, monthStartISO) })));
    stats.appendChild(this._line(t('widget.tracker_dashboard.last_entry', 'Last: {{label}}', { label: lastLabel })));
    card.appendChild(stats);

    if (tracker.required.length) {
      const required = document.createElement('div');
      required.style.cssText = 'margin-bottom: 8px;';
      required.textContent = t('widget.tracker_dashboard.required_fields', 'Required: {{fields}}', { fields: tracker.required.join(', ') });
      card.appendChild(required);
    }

    const recentTitle = document.createElement('div');
    recentTitle.textContent = t('widget.tracker_dashboard.recent_entries', 'Recent entries');
    recentTitle.style.cssText = 'font-weight: 600; margin-bottom: 4px;';
    card.appendChild(recentTitle);

    if (!recent.length) {
      const empty = document.createElement('div');
      empty.textContent = t('widget.tracker_dashboard.no_entries', 'No entries');
      empty.style.cssText = 'opacity: 0.7; font-style: italic;';
      card.appendChild(empty);
      results.appendChild(card);
      return;
    }

    const list = document.createElement('div');
    list.style.cssText = 'display: flex; flex-direction: column; gap: 2px;';
    for (const entry of recent) {
      const row = document.createElement('div');
      row.style.cssText = 'display: flex; justify-content: space-between; gap: 12px; padding: 2px 0; border-bottom: 1px solid var(--background-modifier-border);';

      const link = document.createElement('a');
      link.textContent = entry.title;
      link.className = 'internal-link';
      link.dataset.href = entry.path;
      link.href = entry.path;
      link.style.cssText = 'cursor: pointer; text-decoration: underline;';
      if (typeof ctx.openEntry === 'function') {
        link.addEventListener('click', async (event) => {
          event.preventDefault();
          await ctx.openEntry(entry.path);
        });
      }

      const when = document.createElement('span');
      when.textContent = entry.ago;
      when.style.cssText = 'opacity: 0.7; white-space: nowrap;';

      row.appendChild(link);
      row.appendChild(when);
      list.appendChild(row);
    }

    card.appendChild(list);
    results.appendChild(card);

    // Chart section
    this._renderChart(results, ctx, tracker, pages, todayISO);
  }

  /**
   * Look up chart descriptor for a tracker tag.
   * Exact match only (prefix matching will be added in the abstraction layer).
   * @param {string} tag
   * @returns {Object|null}
   */
  _chartConfig(tag) {
    if (!tag) return null;
    return CHART_DESCRIPTORS[tag] || null;
  }

  /**
   * Build per-day values for each series in the chart config.
   * @param {Array<Object>} pages
   * @param {Object} config
   * @param {Object} trackerDates
   * @param {string[]} days
   * @returns {Map<string, number[]>}
   */
  _buildDaySeries(pages, config, trackerDates, days) {
    const daySet = new Set(days);
    const result = new Map();
    for (const day of days) result.set(day, config.series.map(() => 0));

    for (const page of Array.isArray(pages) ? pages : []) {
      const iso = trackerDates.pageDateISO(page);
      if (!iso || !daySet.has(iso)) continue;
      const values = result.get(iso);
      for (let i = 0; i < config.series.length; i++) {
        const s = config.series[i];
        const raw = Number(page && page[s.field]);
        if (!Number.isFinite(raw) || raw <= 0) continue;
        values[i] = s.aggregate === 'sum' ? (values[i] || 0) + raw : raw;
      }
    }

    return result;
  }

  /**
   * Render a chart for the tracker.
   * @param {HTMLElement} container
   * @param {Object} ctx
   * @param {TrackerConfig} tracker
   * @param {Array<Object>} pages
   * @param {string} todayISO
   */
  _renderChart(container, ctx, tracker, pages, todayISO) {
    const config = this._chartConfig(tracker && tracker.tag);
    if (!config) return;

    const trackerDates = ctx && ctx.trackerDates || new TrackerDates();
    const days = trackerDates.lastNDays(config.days, todayISO);
    const daySeries = this._buildDaySeries(pages, config, trackerDates, days);

    const renderer = config.renderer || 'bars';
    if (renderer === 'dual-bars') {
      this._renderDualBars(container, config, days, daySeries);
    } else if (renderer === 'heatmap') {
      this._renderHeatmap(container, config, days, daySeries);
    } else {
      this._renderBars(container, config, days, daySeries);
    }
  }

  /**
   * Render a single-series bar chart.
   * @param {HTMLElement} container
   * @param {Object} config
   * @param {string[]} days
   * @param {Map<string, number[]>} daySeries
   */
  _renderBars(container, config, days, daySeries) {
    const chart = document.createElement('div');
    chart.style.cssText = 'margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--background-modifier-border);';

    const title = document.createElement('div');
    title.textContent = config.title;
    title.style.cssText = 'font-weight: 600; margin-bottom: 6px;';
    chart.appendChild(title);

    let maxVal = 0;
    for (const day of days) {
      const value = (daySeries.get(day) || [0])[0] || 0;
      if (value > maxVal) maxVal = value;
    }

    for (const day of days) {
      const value = (daySeries.get(day) || [0])[0] || 0;
      const row = document.createElement('div');
      row.style.cssText = 'display: flex; align-items: center; gap: 8px; margin-bottom: 4px;';

      const dayLabel = document.createElement('div');
      dayLabel.textContent = day.slice(5);
      dayLabel.style.cssText = 'width: 40px; text-align: right; opacity: 0.7; white-space: nowrap;';

      const barWrap = document.createElement('div');
      barWrap.style.cssText = 'flex: 1; height: 14px; background: var(--background-secondary); border-radius: 999px; overflow: hidden;';

      const bar = document.createElement('div');
      const width = maxVal > 0 && value > 0 ? Math.max(2, (value / maxVal) * 100) : 0;
      bar.style.cssText = `height: 100%; width: ${width}%; background: ${config.series[0].color}; border-radius: 999px;`;
      barWrap.appendChild(bar);

      const valueLabel = document.createElement('div');
      valueLabel.style.cssText = 'width: 55px; text-align: right; white-space: nowrap;';
      valueLabel.textContent = value > 0 ? this._formatSeriesValue(config.series[0], value) : '—';

      row.appendChild(dayLabel);
      row.appendChild(barWrap);
      row.appendChild(valueLabel);
      chart.appendChild(row);
    }

    container.appendChild(chart);
  }

  /**
   * Render a two-series bar chart.
   * @param {HTMLElement} container
   * @param {Object} config
   * @param {string[]} days
   * @param {Map<string, number[]>} daySeries
   */
  _renderDualBars(container, config, days, daySeries) {
    const chart = document.createElement('div');
    chart.style.cssText = 'margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--background-modifier-border);';

    const title = document.createElement('div');
    title.textContent = config.title;
    title.style.cssText = 'font-weight: 600; margin-bottom: 6px;';
    chart.appendChild(title);

    const seriesA = config.series[0];
    const seriesB = config.series[1];
    const maxA = this._seriesMax(daySeries, days, 0);
    const maxB = this._seriesMax(daySeries, days, 1);

    for (const day of days) {
      const values = daySeries.get(day) || [0, 0];
      const valueA = values[0] || 0;
      const valueB = values[1] || 0;
      const row = document.createElement('div');
      row.style.cssText = 'display: flex; align-items: flex-start; gap: 8px; margin-bottom: 8px;';

      const dayLabel = document.createElement('div');
      dayLabel.textContent = day.slice(5);
      dayLabel.style.cssText = 'width: 40px; text-align: right; opacity: 0.7; white-space: nowrap; padding-top: 18px;';

      const body = document.createElement('div');
      body.style.cssText = 'flex: 1; display: flex; flex-direction: column; gap: 3px;';

      const legend = document.createElement('div');
      legend.style.cssText = 'font-size: 11px; opacity: 0.75; line-height: 1.2;';
      legend.textContent = `■ ${seriesA.label || 'Series 1'}  ■ ${seriesB.label || 'Series 2'}`;

      const barAWrap = document.createElement('div');
      barAWrap.style.cssText = 'height: 14px; background: var(--background-secondary); border-radius: 999px; overflow: hidden;';
      const barA = document.createElement('div');
      const widthA = maxA > 0 && valueA > 0 ? Math.max(2, (valueA / maxA) * 100) : 0;
      barA.style.cssText = `height: 100%; width: ${widthA}%; background: ${seriesA.color}; border-radius: 999px;`;
      barAWrap.appendChild(barA);

      const barBWrap = document.createElement('div');
      barBWrap.style.cssText = 'height: 10px; background: var(--background-secondary); border-radius: 999px; overflow: hidden;';
      const barB = document.createElement('div');
      const widthB = maxB > 0 && valueB > 0 ? Math.max(2, (valueB / maxB) * 100) : 0;
      barB.style.cssText = `height: 100%; width: ${widthB}%; background: ${seriesB.color}; border-radius: 999px;`;
      barBWrap.appendChild(barB);

      const valueLabel = document.createElement('div');
      valueLabel.style.cssText = 'font-size: 11px; opacity: 0.8; white-space: nowrap;';
      valueLabel.textContent = `${valueA > 0 ? this._formatSeriesValue(seriesA, valueA) : '—'} | ${valueB > 0 ? this._formatSeriesValue(seriesB, valueB) : '—'}`;

      body.appendChild(legend);
      body.appendChild(barAWrap);
      body.appendChild(barBWrap);
      body.appendChild(valueLabel);

      row.appendChild(dayLabel);
      row.appendChild(body);
      chart.appendChild(row);
    }

    container.appendChild(chart);
  }

  /**
   * Render a heatmap chart.
   * @param {HTMLElement} container
   * @param {Object} config
   * @param {string[]} days
   * @param {Map<string, number[]>} daySeries
   */
  _renderHeatmap(container, config, days, daySeries) {
    const chart = document.createElement('div');
    chart.style.cssText = 'margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--background-modifier-border);';

    const title = document.createElement('div');
    title.textContent = config.title;
    title.style.cssText = 'font-weight: 600; margin-bottom: 6px;';
    chart.appendChild(title);

    const values = days.map((day) => (daySeries.get(day) || [0])[0] || 0);
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (const value of values) {
      if (value <= 0) continue;
      if (value < minVal) minVal = value;
      if (value > maxVal) maxVal = value;
    }
    if (!Number.isFinite(minVal)) minVal = 0;
    if (!Number.isFinite(maxVal)) maxVal = 0;

    const row = document.createElement('div');
    row.style.cssText = 'display: flex; gap: 10px; align-items: flex-start; flex-wrap: wrap;';

    for (let index = 0; index < days.length; index++) {
      const day = days[index];
      const value = values[index] || 0;
      const cell = document.createElement('div');
      cell.style.cssText = 'display: flex; flex-direction: column; align-items: center; gap: 4px;';

      const square = document.createElement('div');
      square.style.cssText = 'width: 28px; height: 28px; border-radius: 6px; border: 1px solid var(--background-modifier-border);';
      square.style.background = this._heatColour(config.heatColors, value, minVal, maxVal);

      const label = document.createElement('div');
      label.textContent = this._dayOfWeekLabel(day);
      label.style.cssText = 'font-size: 11px; opacity: 0.75; white-space: nowrap;';

      cell.appendChild(square);
      cell.appendChild(label);
      row.appendChild(cell);
    }

    chart.appendChild(row);
    container.appendChild(chart);
  }

  /**
   * @param {Object} series
   * @param {number} value
   * @returns {string}
   */
  _formatSeriesValue(series, value) {
    if (series && typeof series.format === 'function') return series.format(value);
    return String(value);
  }

  /**
   * @param {Map<string, number[]>} daySeries
   * @param {string[]} days
   * @param {number} index
   * @returns {number}
   */
  _seriesMax(daySeries, days, index) {
    let maxVal = 0;
    for (const day of days) {
      const values = daySeries.get(day) || [];
      const value = values[index] || 0;
      if (value > maxVal) maxVal = value;
    }
    return maxVal;
  }

  /**
   * @param {Array<string>|undefined} heatColors
   * @param {number} value
   * @param {number} minVal
   * @param {number} maxVal
   * @returns {string}
   */
  _heatColour(heatColors, value, minVal, maxVal) {
    const muted = 'var(--background-secondary)';
    const palette = Array.isArray(heatColors) && heatColors.length ? heatColors : ['#e5e7eb'];
    if (!value || value <= 0) return muted;
    if (maxVal <= minVal) return palette[palette.length - 1];
    const ratio = Math.min(1, Math.max(0, (value - minVal) / (maxVal - minVal)));
    const index = Math.min(palette.length - 1, Math.max(0, Math.round(ratio * (palette.length - 1))));
    return palette[index];
  }

  /**
   * @param {string} day
   * @returns {string}
   */
  _dayOfWeekLabel(day) {
    const date = new Date(Date.parse(`${day}T00:00:00`));
    if (Number.isNaN(date.getTime())) return day.slice(5);
    return date.toLocaleDateString('en-GB', { weekday: 'short' });
  }

  /**
   * @param {Object} ctx
   * @param {string} tag
   * @returns {Array<Object>}
   */
  _trackerPages(ctx, tag) {
    const dv = ctx && ctx.dvAdapter;
    if (!dv || typeof dv.pages !== 'function' || !tag) return [];
    try {
      return Array.from(dv.pages(`#${tag}`) || []);
    } catch (_) {
      return [];
    }
  }

  /**
   * @param {Array<Object>} pages
   * @param {TrackerDates} trackerDates
   * @param {string} todayISO
   * @returns {Array<{ path: string, title: string, iso: string, ago: string }>}
   */
  _recentEntries(pages, trackerDates, todayISO, limit) {
    const scored = [];
    for (const page of Array.isArray(pages) ? pages : []) {
      const iso = trackerDates.pageDateISO(page);
      if (!iso || iso > todayISO) continue;
      scored.push({
        path: String(page && page.file && page.file.path ? page.file.path : ''),
        title: String(page && page.file && page.file.name ? page.file.name : '(untitled)'),
        iso,
        ago: trackerDates.lastLabel({ days: this._daysBetween(todayISO, iso) }),
      });
    }

    scored.sort((a, b) => (a.iso < b.iso ? 1 : a.iso > b.iso ? -1 : 0));
    return scored.slice(0, limit);
  }

  /**
   * @param {string} todayISO
   * @param {string} iso
   * @returns {number}
   */
  _daysBetween(todayISO, iso) {
    const todayMs = Date.parse(`${todayISO}T00:00:00`);
    const otherMs = Date.parse(`${iso}T00:00:00`);
    if (!Number.isFinite(todayMs) || !Number.isFinite(otherMs)) return 0;
    return Math.round((todayMs - otherMs) / 86400000);
  }

  /**
   * @param {Array<Object>} pages
   * @param {TrackerDates} trackerDates
   * @param {string} startISO
   * @returns {number}
   */
  _countInRange(pages, trackerDates, startISO) {
    if (typeof trackerDates.countInRange === 'function') {
      return trackerDates.countInRange(pages, startISO);
    }
    let count = 0;
    for (const page of Array.isArray(pages) ? pages : []) {
      const iso = trackerDates.pageDateISO(page);
      if (iso && iso >= startISO) count++;
    }
    return count;
  }

  /**
   * @param {Object} ctx
   * @returns {TrackerConfig|null}
   */
  _selectedTracker(ctx) {
    const trackers = this._availableTrackers(ctx);
    return trackers.find((tracker) => tracker.tag === this._selectedTag) || trackers[0] || null;
  }

  /**
   * @param {TrackerConfig} tracker
   * @returns {string}
   */
  _trackerHeading(tracker) {
    return `${tracker.icon ? tracker.icon + ' ' : ''}${tracker.label}`.trim();
  }

  /**
   * @param {string} text
   * @returns {HTMLDivElement}
   */
  _line(text) {
    const line = document.createElement('div');
    line.textContent = text;
    return line;
  }
}
