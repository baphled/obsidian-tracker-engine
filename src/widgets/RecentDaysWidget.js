// @ts-check
/**
 * RecentDaysWidget — dashboard widget listing recent tracker entries, newest first.
 *
 * Ported from `_wip-manifest-trackers/widgets/recent-days.js` in the vault.
 * Reads TrackerDates from `ctx.trackerDates` or falls back to a new instance.
 *
 * Renders a list of recent entries with click-to-open and "Nd ago" labels.
 * Reads from shared `ctx` (no fresh vault scan).
 *
 * British English throughout.
 *
 * Usage:
 *   const widget = new RecentDaysWidget();
 *   widget.render(container, { pages, todayISO, days: 7, limit: 10,
 *     trackerDates, openEntry: (path) => {} });
 *
 * @module
 */

import { TrackerDates } from '../atoms/TrackerDates.js';
import { TIMEOUTS } from "../constants/timeouts.js";

export class RecentDaysWidget {
  /**
   * Render recent entries list into a container.
   *
   * @param {HTMLElement} container
   * @param {Object} ctx — shared context
   * @param {Array} [ctx.pages]
   * @param {string} [ctx.todayISO]
   * @param {number} [ctx.days]
   * @param {number} [ctx.limit]
   * @param {string} [ctx.label]
   * @param {string} [ctx.icon]
   * @param {Object} [ctx.i18n]
   * @param {Object} [ctx.trackerDates] - TrackerDates instance
   * @param {Function} [ctx.openEntry] - async (path) => void for opening notes
   */
  render(container, ctx) {
    ctx = ctx || {};
    const t = ctx.i18n.t.bind(ctx.i18n);
    const td = ctx.trackerDates || new TrackerDates();
    const pages = Array.isArray(ctx.pages) ? ctx.pages : [];
    const todayISO = ctx.todayISO || new Date().toISOString().slice(0, 10);
    const days = Number(ctx.days ?? 7);
    const limit = Number(ctx.limit ?? 10);

    const recent = this._recentEntries(pages, todayISO, days, limit, td, t);

    const wrap = document.createElement("div");
    wrap.style.cssText = "margin: 8px 0;";

    const title = document.createElement("div");
    title.textContent = (ctx.icon ? ctx.icon + " " : "") + t('widget.recent_days.title', { days });
    title.style.cssText = "font-weight: 600; margin-bottom: 6px;";
    wrap.appendChild(title);

    if (!recent.length) {
      const empty = document.createElement("div");
      empty.textContent = t('widget.recent_days.empty');
      empty.style.cssText = "opacity: 0.7; font-style: italic;";
      wrap.appendChild(empty);
      container.appendChild(wrap);
      return;
    }

    const list = document.createElement("div");
    list.style.cssText = "display: flex; flex-direction: column; gap: 2px;";
    for (const e of recent) {
      const row = document.createElement("div");
      row.style.cssText = "display: flex; justify-content: space-between; gap: 12px; padding: 2px 0; border-bottom: 1px solid var(--background-modifier-border);";

      const name = document.createElement("span");
      name.textContent = e.title;
      name.style.cssText = "cursor: pointer; text-decoration: underline;";
      name.title = t('widget.recent_days.open_entry');
      name.addEventListener("click", async (ev) => {
        ev.preventDefault();
        if (typeof ctx.openEntry === "function") {
          try { await ctx.openEntry(e.path); }
          catch (err) { console.error("[RecentDaysWidget] open failed", e.path, err); }
        }
      });

      const when = document.createElement("span");
      when.textContent = e.ago;
      when.style.cssText = "opacity: 0.7; white-space: nowrap;";

      row.appendChild(name);
      row.appendChild(when);
      list.appendChild(row);
    }
    wrap.appendChild(list);
    container.appendChild(wrap);
  }

  /**
   * Pages within the trailing `days` window, newest first, capped to `limit`.
   * @param {Array} pages
   * @param {string} todayISO
   * @param {number} days
   * @param {number} limit
   * @param {Object} td
   * @param {Function} t
   * @returns {Array<{path: string, title: string, iso: string, ago: string}>}
   */
  _recentEntries(pages, todayISO, days, limit, td, t) {
    const startMs = Date.parse(todayISO + "T00:00:00") - (days - 1) * TIMEOUTS.ONE_DAY_MS;
    const startISO = new Date(startMs).toISOString().slice(0, 10);

    const scored = [];
    for (const p of pages) {
      const iso = td && td.pageDateISO ? td.pageDateISO(p) : null;
      if (!iso || iso < startISO || iso > todayISO) continue;
      scored.push({
        path: String(p.file && p.file.path),
        title: this._entryTitle(p),
        iso,
        ago: this._agoLabel(iso, todayISO, t),
      });
    }
    scored.sort((a, b) => (a.iso < b.iso ? 1 : a.iso > b.iso ? -1 : 0));
    return scored.slice(0, limit);
  }

  /**
   * @param {Object} p
   * @returns {string}
   */
  _entryTitle(p) {
    return (p.file && p.file.name) ? String(p.file.name) : "(untitled)";
  }

  /**
   * @param {string} iso
   * @param {string} todayISO
   * @param {Function} t
   * @returns {string}
   */
  _agoLabel(iso, todayISO, t) {
    const ms = Date.parse(iso + "T00:00:00");
    const todayMs = Date.parse(todayISO + "T00:00:00");
    const diff = Math.round((todayMs - ms) / TIMEOUTS.ONE_DAY_MS);
     if (diff <= 0) return t('widget.recent_days.today');
     if (diff === 1) return t('widget.recent_days.yesterday');
     return t('widget.recent_days.days_ago', { n: diff });
  }
}
