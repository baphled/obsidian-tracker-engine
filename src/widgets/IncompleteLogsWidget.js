// @ts-check
/**
 * IncompleteLogsWidget — cross-tracker incomplete entries scanner.
 *
 * Scans every tracker in the schema config over the last N days, finds entries
 * missing required-for-complete fields, and surfaces them grouped by tracker.
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 * @module
 */

export class IncompleteLogsWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.schema — TrackerSchema-like (has config(), missingFor(tag, page))
   * @param {Object} deps.queries — TrackerQueries-like (has safePagesByFolder, safePagesByTag, pagesForLast)
   * @param {Object} deps.dates — TrackerDates-like (has pageDateISO(page))
   */
  constructor(deps) {
    /** @private */ this._schema = deps.schema;
    /** @private */ this._queries = deps.queries;
    /** @private */ this._dates = deps.dates;
  }

  /**
   * Render incomplete-logs summary into the container.
   *
   * @param {Object} dv — Dataview API (unused but kept for signature parity)
   * @param {HTMLElement} container
   * @param {Object} [opts]
   * @param {"compact"|"full"} [opts.mode] — "compact" (default) or "full"
   * @param {number} [opts.days] — lookback window (default: 14)
   */
  async render(dv, container, opts) {
    try {
      const schema = this._schema;
      const tq = this._queries;
      const td = this._dates;

      const mode = (opts && opts.mode) || "compact";
      const days = (opts && opts.days) || 14;
      const config = schema.config();

      const groups = [];
      let totalIncomplete = 0;

      for (const tag of Object.keys(config)) {
        const cfg = config[tag];
        if (!cfg.required || cfg.required.length === 0) continue;

        let pages = tq.safePagesByFolder(dv, `"${cfg.folder}"`);
        if (!pages.length) pages = tq.safePagesByTag(dv, `#${tag}`);

        const recent = tq.pagesForLast(pages, days, (p) => td.pageDateISO(p));

        const entries = [];
        for (const p of recent) {
          if (!p || !p.file || !p.file.size || p.created == null) continue;
          const missing = schema.missingFor(tag, p);
          if (!missing.length) continue;
          entries.push({
            file: p.file,
            path: p.file && p.file.path ? String(p.file.path) : null,
            missing,
          });
        }
        if (entries.length) {
          entries.sort((a, b) => (a.path < b.path ? 1 : a.path > b.path ? -1 : 0));
          groups.push({ tag, label: cfg.label, icon: cfg.icon, entries });
          totalIncomplete += entries.length;
        }
      }

      if (totalIncomplete === 0) {
        const ok = document.createElement("div");
        ok.textContent = "✅ No incomplete logs";
        ok.style.cssText = "margin: 6px 0; opacity: 0.8;";
        container.appendChild(ok);
        return;
      }

      if (mode === "compact") {
        const line = document.createElement("div");
        line.style.cssText = "margin: 8px 0; padding: 8px 12px; border-radius: 6px; background: var(--background-secondary); border-left: 3px solid var(--color-orange, #c8763a);";
        const label = document.createElement("span");
        label.textContent = `⚠️ ${totalIncomplete} log${totalIncomplete === 1 ? "" : "s"} need completing (last ${days}d) — `;
        line.appendChild(label);

        const link = document.createElement("a");
        link.textContent = "open Check-in";
        link.href = "#";
        link.title = "Open the Check-in Dashboard to complete them";
        link.style.cssText = "text-decoration: underline; cursor: pointer;";
        line.appendChild(link);
        container.appendChild(line);
        return;
      }

      const wrap = document.createElement("div");
      wrap.style.cssText = "margin: 8px 0;";

      const header = document.createElement("div");
      header.style.cssText = "font-weight: 600; margin-bottom: 6px;";
      header.textContent = `⚠️ Incomplete logs (${totalIncomplete}, last ${days}d)`;
      wrap.appendChild(header);

      const table = document.createElement("table");
      table.style.cssText = "width: 100%; border-collapse: collapse; font-size: 0.9em;";
      const thead = document.createElement("thead");
      const htr = document.createElement("tr");
      for (const h of ["Tracker", "Entry", "Missing fields"]) {
        const th = document.createElement("th");
        th.textContent = h;
        th.style.cssText = "text-align: left; padding: 4px 8px; border-bottom: 2px solid var(--background-modifier-border); opacity: 0.7; font-size: 0.85em; text-transform: uppercase; letter-spacing: 0.05em;";
        htr.appendChild(th);
      }
      thead.appendChild(htr);
      table.appendChild(thead);

      const tbody = document.createElement("tbody");
      for (const g of groups) {
        for (const e of g.entries) {
          const tr = document.createElement("tr");
          tr.style.cssText = "border-bottom: 1px solid var(--background-modifier-border);";

          const tdTracker = document.createElement("td");
          tdTracker.textContent = `${g.icon} ${g.label}`;
          tdTracker.style.cssText = "padding: 4px 8px; white-space: nowrap;";

          const tdEntry = document.createElement("td");
          tdEntry.style.cssText = "padding: 4px 8px;";
          const name = (e.file && e.file.name) ? String(e.file.name) : (e.path || "entry");
          const entryLink = document.createElement("a");
          entryLink.textContent = name;
          entryLink.href = "#";
          entryLink.title = "Click to open and complete this entry";
          entryLink.style.cssText = "text-decoration: underline; cursor: pointer;";
          tdEntry.appendChild(entryLink);

          const tdMiss = document.createElement("td");
          tdMiss.textContent = e.missing.join(", ");
          tdMiss.style.cssText = "padding: 4px 8px; opacity: 0.8;";

          tr.appendChild(tdTracker);
          tr.appendChild(tdEntry);
          tr.appendChild(tdMiss);
          tbody.appendChild(tr);
        }
      }
      table.appendChild(tbody);
      wrap.appendChild(table);
      container.appendChild(wrap);
    } catch (err) {
      console.error("[incomplete-logs] render failed:", err);
    }
  }
}
