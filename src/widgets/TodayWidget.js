// @ts-check
/**
 * TodayWidget — dashboard widget summarising today for one tracker.
 *
 * Ported from `_wip-manifest-trackers/widgets/today.js` in the vault.
 * Reads TrackerDates from `ctx.trackerDates` or falls back to a new instance.
 *
 * Renders: "Logged today ✓", streak count, 7-day strip, this-week/month counts.
 * Reads from shared `ctx` (no fresh vault scan).
 *
 * British English throughout.
 *
 * Usage:
 *   const widget = new TodayWidget();
 *   widget.render(container, { pages, todayISO, trackerDates, label: "Caffeine", icon: "☕" });
 *
 * @module
 */

import { TrackerDates } from '../atoms/TrackerDates.js';
import { TIMEOUTS } from "../constants/timeouts.js";

export class TodayWidget {
  /**
   * Render the today summary card into a container.
   *
   * @param {HTMLElement} container
   * @param {Object} ctx — shared context
   * @param {Array} [ctx.pages]
   * @param {string} [ctx.todayISO]
   * @param {string} [ctx.label]
   * @param {string} [ctx.icon]
   * @param {string} [ctx.tag]
   * @param {Object} [ctx.i18n]
   * @param {Object} [ctx.trackerDates] - TrackerDates instance
   */
  render(container, ctx) {
    ctx = ctx || {};
    const t = ctx.i18n.t.bind(ctx.i18n);
    const td = ctx.trackerDates || new TrackerDates();
    const pages = Array.isArray(ctx.pages) ? ctx.pages : [];
    const todayISO = ctx.todayISO || new Date().toISOString().slice(0, 10);

    const daysSet = this._dayISOSet(pages, td);
    const streak = this._streak(daysSet, todayISO);
    const strip = this._last7Strip(daysSet, todayISO);
    const thisWeek = this._countThisWeek(pages, todayISO, td);
    const thisMonth = this._countThisMonth(pages, todayISO, td);
    const loggedToday = daysSet.has(todayISO);

    const heading = (ctx.icon ? ctx.icon + " " : "") + (ctx.label || ctx.tag || "Today");

    const card = document.createElement("div");
    card.style.cssText = "margin: 8px 0; padding: 10px 12px; border: 1px solid var(--background-modifier-border); border-radius: 8px;";

    const title = document.createElement("div");
    title.textContent = heading;
    title.style.cssText = "font-weight: 600; margin-bottom: 6px;";
    card.appendChild(title);

    const line1 = document.createElement("div");
    line1.textContent = loggedToday ? t('widget.today.logged') : t('widget.today.not_logged');
    line1.style.cssText = "margin: 2px 0;";
    card.appendChild(line1);

    const line2 = document.createElement("div");
    line2.textContent = t('widget.today.streak', { streak, strip });
    line2.style.cssText = "margin: 2px 0; opacity: 0.85;";
    card.appendChild(line2);

    const line3 = document.createElement("div");
    line3.textContent = t('widget.today.this_week_month', { week: thisWeek, month: thisMonth });
    line3.style.cssText = "margin: 2px 0; opacity: 0.7; font-size: 0.9em;";
    card.appendChild(line3);

    container.appendChild(card);
  }

  // ─── Date helpers ──────────────────────────────────────────────────────

  /**
   * @param {Array} pages
   * @param {Object} td
   * @returns {Set<string>}
   */
  _dayISOSet(pages, td) {
    const s = new Set();
    for (const p of pages) {
      const iso = td && td.pageDateISO ? td.pageDateISO(p) : null;
      if (iso) s.add(iso);
    }
    return s;
  }

  /**
   * @param {number} ms
   * @returns {string}
   */
  _localISO(ms) {
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  /**
   * @param {Set<string>} daysSet
   * @param {string} todayISO
   * @returns {number}
   */
  _streak(daysSet, todayISO) {
    if (!daysSet.size) return 0;
    let count = 0;
    let cursorMs = Date.parse(todayISO + "T00:00:00");
    if (!daysSet.has(this._localISO(cursorMs))) cursorMs -= TIMEOUTS.ONE_DAY_MS;
    while (daysSet.has(this._localISO(cursorMs))) {
      count++;
      cursorMs -= TIMEOUTS.ONE_DAY_MS;
    }
    return count;
  }

  /**
   * @param {Set<string>} daysSet
   * @param {string} todayISO
   * @returns {string}
   */
  _last7Strip(daysSet, todayISO) {
    const out = [];
    const baseMs = Date.parse(todayISO + "T00:00:00");
    for (let i = 6; i >= 0; i--) {
      out.push(daysSet.has(this._localISO(baseMs - i * TIMEOUTS.ONE_DAY_MS)) ? "\u25CF" : "\u25CB");
    }
    return out.join("");
  }

  /**
   * @param {Array} pages
   * @param {string} todayISO
   * @param {Object} td
   * @returns {number}
   */
  _countThisWeek(pages, todayISO, td) {
    const weekStartISO = this._startOfWeekISO(todayISO);
    let n = 0;
    for (const p of pages) {
      const iso = td && td.pageDateISO ? td.pageDateISO(p) : null;
      if (iso && iso >= weekStartISO && iso <= todayISO) n++;
    }
    return n;
  }

  /**
   * @param {Array} pages
   * @param {string} todayISO
   * @param {Object} td
   * @returns {number}
   */
  _countThisMonth(pages, todayISO, td) {
    const monthPrefix = todayISO.slice(0, 7);
    let n = 0;
    for (const p of pages) {
      const iso = td && td.pageDateISO ? td.pageDateISO(p) : null;
      if (iso && iso.startsWith(monthPrefix)) n++;
    }
    return n;
  }

  /**
   * @param {string} todayISO
   * @returns {string}
   */
  _startOfWeekISO(todayISO) {
    const d = new Date(Date.parse(todayISO + "T00:00:00"));
    const jsDow = d.getDay();
    const mondayOffset = (jsDow + 6) % 7;
    d.setDate(d.getDate() - mondayOffset);
    return this._localISO(d.getTime());
  }
}
