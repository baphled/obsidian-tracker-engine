// @ts-check
/**
 * CannabisDoseLogReader — pure Cannabis dose-log data seam.
 *
 * Owns the dose-log page source, recent-window filtering, allowance-period
 * filtering, total calculations, dose formatting, and last-dose labelling for
 * the home/current-dose widget cluster.
 *
 * No DOM, no Obsidian imports.
 *
 * @module
 */

export class CannabisDoseLogReader {
  /**
   * @param {Object} deps
   * @param {Object} deps.dates - TrackerDates-like dependency.
   * @param {Function} [deps.queryPages] - consumer-provided query function.
   */
  constructor(deps) {
    deps = deps || {};
    this._dates = deps.dates;
    this._queryPages = typeof deps.queryPages === 'function' ? deps.queryPages : null;
  }

  /**
   * Resolve the page source. Accepts either a preloaded array or a query fn.
   * @param {*} pagesOrDv
   * @returns {Array<Object>}
   */
  pages(pagesOrDv) {
    if (arguments.length === 0) {
      if (!this._queryPages) return [];
      const pages = this._queryPages();
      return Array.isArray(pages) ? pages : Array.from(pages || []);
    }
    if (pagesOrDv === null || pagesOrDv === undefined) return [];
    if (Array.isArray(pagesOrDv)) return pagesOrDv;
    if (pagesOrDv && typeof pagesOrDv[Symbol.iterator] === 'function' && typeof pagesOrDv !== 'string') {
      return Array.from(pagesOrDv);
    }
    if (!this._queryPages) return [];
    const pages = this._queryPages(pagesOrDv);
    return Array.isArray(pages) ? pages : Array.from(pages || []);
  }

  /**
   * Extract a page ISO date via the shared date atom.
   * @param {Object} page
   * @returns {string|null}
   */
  pageDateISO(page) {
    return this._dates.pageDateISO(page);
  }

  /**
   * Return pages matching a specific ISO date.
   * @param {*} pagesOrDv
   * @param {string} dateISO
   * @returns {Array<Object>}
   */
  pagesForDate(pagesOrDv, dateISO) {
    return this.pages(pagesOrDv).filter((page) => this._dates.pageDateISO(page) === dateISO);
  }

  /**
   * Format a page for day-overview timeline and summary text.
   * @param {Object} page
   * @returns {string}
   */
  describeDose(page) {
    const product = this._clean(page && page.product) || '?';
    const dose = this.formatDose(page);
    return [product, dose === '—' ? null : dose].filter(Boolean).join(' · ');
  }

  /**
   * Build timeline events for a single day.
   * @param {*} pagesOrDv
   * @param {string} dateISO
   * @returns {Array<Object>}
   */
  dayTimelineEvents(pagesOrDv, dateISO) {
    return this.pagesForDate(pagesOrDv, dateISO)
      .map((page) => {
        const time = this._resolveTime(page, 'dose_time');
        return {
          time,
          sortKey: this._dates.timeToMinutes(time),
          kind: 'cannabis',
          label: 'Cannabis',
          icon: '🌿',
          summary: this.describeDose(page),
          page,
        };
      })
      .sort((a, b) => a.sortKey - b.sortKey);
  }

  /**
   * Build the compact detail string for the day summary.
   * @param {Array<Object>} pages
   * @param {Object} [derive]
   * @returns {string}
   */
  daySummaryDetail(pages, derive) {
    const totals = this.totals(pages, derive);
    const parts = [
      totals.flowerG > 0 ? `${totals.flowerG.toFixed(2)} g flower` : null,
      totals.oilMl > 0 ? `${totals.oilMl.toFixed(1)} ml oil` : null,
    ].filter(Boolean);
    return parts.join(' · ');
  }

  /**
   * Return recent pages newest-first.
   * @param {*} pagesOrDv
   * @param {number} days
   * @returns {Array<Object>}
   */
  recentPages(pagesOrDv, days) {
    const pages = this.pages(pagesOrDv);
    const cutoffISO = this._dates.daysAgoISO(days - 1);
    return pages
      .filter((page) => {
        const iso = this._dates.pageDateISO(page);
        return Boolean(iso && iso >= cutoffISO);
      })
      .sort((a, b) => {
        const da = this._dates.pageDateISO(a) || '';
        const db = this._dates.pageDateISO(b) || '';
        return db > da ? 1 : db < da ? -1 : 0;
      });
  }

  /**
   * Return pages in the current allowance period.
   * @param {*} pagesOrDv
   * @param {string} todayISO
   * @param {number} cycleEndDay
   * @returns {Array<Object>}
   */
  allowancePages(pagesOrDv, todayISO, cycleEndDay) {
    const pages = this.pages(pagesOrDv);
    const period = this._dates.allowancePeriod(todayISO, cycleEndDay);
    return pages.filter((page) => {
      const iso = this._dates.pageDateISO(page);
      return Boolean(iso && iso >= period.start && iso <= period.end);
    });
  }

  /**
   * Sum oil and flower usage from dose pages.
   * @param {Array<Object>} pages
   * @param {Object} [derive]
   * @returns {{ oilMl: number, flowerG: number }}
   */
  totals(pages, derive) {
    let oilMl = 0;
    let flowerG = 0;
    for (const page of pages || []) {
      if (page && page.route === 'oil' && typeof page.amount_ml === 'number') {
        oilMl += page.amount_ml;
      }
      if (derive && typeof derive.cannabisCapContribution === 'function') {
        flowerG += derive.cannabisCapContribution(page);
      } else if (page && page.route !== 'oil' && typeof page.amount_g === 'number') {
        flowerG += page.amount_g;
      }
    }
    return { oilMl, flowerG };
  }

  /**
   * Format a dose amount.
   * @param {Object} page
   * @returns {string}
   */
  formatDose(page) {
    if (typeof page.amount_g === 'number' && Number.isFinite(page.amount_g)) {
      return page.amount_g.toFixed(1) + 'g';
    }
    if (typeof page.amount_ml === 'number' && Number.isFinite(page.amount_ml)) {
      return page.amount_ml.toFixed(1) + 'ml';
    }
    return '—';
  }

  /**
   * Human-readable last-dose label.
   * @param {Array<Object>} pages
   * @returns {string}
   */
  lastDoseLabel(pages) {
    const info = this._dates.lastDayInfo(pages);
    return this._dates.lastLabel(info) || 'never';
  }

  /**
   * Resolve a dose time using the same rules as the shared timeline component.
   * @param {Object} page
   * @param {string} timeField
   * @returns {string|null}
   * @private
   */
  _resolveTime(page, timeField) {
    const value = page ? page[timeField] : null;
    if (value !== null && value !== undefined) {
      const s = String(value).trim();
      if (/^\d{1,2}:\d{2}/.test(s)) return s.slice(0, 5);
    }

    if (page && page.file && page.file.name) {
      const match = String(page.file.name).match(/(\d{4})\s*$/);
      if (match) return `${match[1].slice(0, 2)}:${match[1].slice(2, 4)}`;
    }

    return null;
  }

  /**
   * @param {*} value
   * @returns {string|null}
   * @private
   */
  _clean(value) {
    return (value === null || value === undefined || String(value).trim() === '') ? null : String(value).trim();
  }
}
