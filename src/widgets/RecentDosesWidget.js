// @ts-check
/**
 * RecentDosesWidget — 7-day cannabis dose mini-table.
 *
 * Renders a DOM table showing the last N days of cannabis dose logs:
 * Date | Product | Dose | Device. Extracted from the Check-in Dashboard
 * inline DataviewJS block. Supports table and compact display modes.
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 * @module
 */

import { TAGS } from "../constants/tags.js";
import { THRESHOLDS } from "../constants/thresholds.js";

/** @type {string} */
const CARD_SHELL =
  "margin: 8px 0; padding: 12px 16px; border-radius: 8px;" +
  " background: var(--background-secondary);" +
  " border-left: 5px solid var(--color-green, #4a8a3a);";

/** @type {string} */
const TABLE_STYLE =
  "width: 100%; border-collapse: collapse; font-size: 0.9em;";

/** @type {string} */
const TH_STYLE =
  "text-align: left; padding: 4px 8px;" +
  " border-bottom: 2px solid var(--background-modifier-border);" +
  " opacity: 0.7; font-size: 0.85em;" +
  " text-transform: uppercase; letter-spacing: 0.05em;";

/** @type {string} */
const TD_STYLE = "padding: 4px 8px;";

/** @type {string} */
const ROW_STYLE = "border-bottom: 1px solid var(--background-modifier-border);";

export class RecentDosesWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.queries — TrackerQueries-like (has safePagesByTag).
   * @param {Object} deps.dates — TrackerDates-like (has pageDateISO, todayISO,
   *   daysAgoISO, lastDayInfo, lastLabel).
   */
  constructor(deps) {
    if (!deps || !deps.queries || !deps.dates) {
      throw new Error("RecentDosesWidget requires { queries, dates }");
    }
    /** @private */ this._queries = deps.queries;
    /** @private */ this._dates = deps.dates;
  }

  /**
   * Render the recent doses widget into the container.
   *
   * @param {Object} dv — Dataview API (may provide dv.container as fallback).
   * @param {HTMLElement|null} container
   * @param {Object} [opts]
   * @param {number} [opts.days] — lookback window (default THRESHOLDS.RECENT_DOSES_DAYS).
   * @param {"table"|"compact"} [opts.mode] — display mode (default "table").
   */
  async render(dv, container, opts) {
    try {
      const td = this._dates;
      const days = (opts && opts.days) || THRESHOLDS.RECENT_DOSES_DAYS;
      const mode = (opts && opts.mode) || "table";

      const pages = this._queries.safePagesByTag(dv, TAGS.CANNABIS) || [];
      const cutoffISO = td.daysAgoISO(days - 1);

      const recent = pages.filter((p) => {
        const iso = td.pageDateISO(p);
        return iso && iso >= cutoffISO;
      });

      recent.sort((a, b) => {
        const da = td.pageDateISO(a) || "";
        const db = td.pageDateISO(b) || "";
        return db > da ? 1 : db < da ? -1 : 0;
      });

      const target = container || (dv && dv.container);
      if (!target) return;

      if (mode === "compact") {
        this._renderCompact(target, recent, days, td);
        return;
      }

      this._renderTable(target, recent, days);
    } catch (err) {
      console.error("[recent-doses] render failed:", err);
    }
  }

  /**
   * Format a dose amount string from page fields.
   * Prefers grams over millilitres when both present.
   *
   * @param {Object} p — page object.
   * @returns {string}
   * @private
   */
  _formatDose(p) {
    if (typeof p.amount_g === "number" && Number.isFinite(p.amount_g)) {
      return p.amount_g.toFixed(1) + "g";
    }
    if (typeof p.amount_ml === "number" && Number.isFinite(p.amount_ml)) {
      return p.amount_ml.toFixed(1) + "ml";
    }
    return "—";
  }

  /**
   * Build a human-readable "last dose" label for compact mode.
   *
   * @param {Array<Object>} pages — sorted recent pages (newest first).
   * @param {Object} td — TrackerDates instance.
   * @returns {string}
   * @private
   */
  _lastLabel(pages, td) {
    if (!pages || pages.length === 0) return "never";
    if (td.lastDayInfo && td.lastLabel) {
      return td.lastLabel(td.lastDayInfo(pages));
    }
    const iso = td.pageDateISO(pages[0]);
    if (!iso) return "never";
    const todayMs = Date.parse(td.todayISO() + "T00:00:00");
    const pageMs = Date.parse(iso + "T00:00:00");
    const days = Math.round((todayMs - pageMs) / 86400000);
    if (days <= 0) return "today";
    if (days === 1) return "yesterday";
    return days + "d ago";
  }

  /**
   * Render table mode.
   *
   * @param {HTMLElement} target
   * @param {Array<Object>} recent
   * @param {number} days
   * @private
   */
  _renderTable(target, recent, days) {
    const card = document.createElement("div");
    card.style.cssText = CARD_SHELL;

    const header = document.createElement("h4");
    header.textContent = `🌿 Recent doses (${recent.length} in last ${days} days)`;
    card.appendChild(header);

    if (recent.length === 0) {
      const empty = document.createElement("p");
      empty.style.cssText = "opacity: 0.6; margin: 4px 0;";
      empty.textContent = "No dose logs in the last 7 days.";
      card.appendChild(empty);
      target.appendChild(card);
      return;
    }

    const table = document.createElement("table");
    table.style.cssText = TABLE_STYLE;

    const thead = document.createElement("thead");
    const htr = document.createElement("tr");
    for (const col of ["Date", "Product", "Dose", "Device"]) {
      const th = document.createElement("th");
      th.textContent = col;
      th.style.cssText = TH_STYLE;
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (const p of recent) {
      const tr = document.createElement("tr");
      tr.style.cssText = ROW_STYLE;

      const tdDate = document.createElement("td");
      tdDate.style.cssText = TD_STYLE;
      tdDate.textContent = this._dates.pageDateISO(p) || "—";
      const filePath = p.file && p.file.path ? String(p.file.path) : null;
      if (filePath) tdDate.title = filePath;

      const tdProduct = document.createElement("td");
      tdProduct.style.cssText = TD_STYLE;
      tdProduct.textContent = p.product || "—";

      const tdDose = document.createElement("td");
      tdDose.style.cssText = TD_STYLE;
      tdDose.textContent = this._formatDose(p);

      const tdDevice = document.createElement("td");
      tdDevice.style.cssText = TD_STYLE;
      tdDevice.textContent = p.device || "—";

      tr.appendChild(tdDate);
      tr.appendChild(tdProduct);
      tr.appendChild(tdDose);
      tr.appendChild(tdDevice);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    card.appendChild(table);
    target.appendChild(card);
  }

  /**
   * Render compact mode — single summary line.
   *
   * @param {HTMLElement} target
   * @param {Array<Object>} recent
   * @param {number} days
   * @param {Object} td — TrackerDates instance.
   * @private
   */
  _renderCompact(target, recent, days, td) {
    const line = document.createElement("div");
    line.style.cssText = CARD_SHELL;

    const lbl = this._lastLabel(recent, td);
    line.textContent = `🌿 ${recent.length} doses in last ${days} days (last: ${lbl})`;
    target.appendChild(line);
  }
}
