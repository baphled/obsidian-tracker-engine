// @ts-check
/**
 * DayOverviewWidget — single-day cross-tracker overview.
 *
 * Renders a header, cross-tracker timeline, and day summary (sleep, energy,
 * cannabis, calories) for a given ISO date. Constructor injection for all
 * dependencies — no cJS() calls.
 *
 * Migrated from `widgets/day-overview.js` (334 lines).
 *
 * British English throughout.
 * @module
 */

export class DayOverviewWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.queries   — TrackerQueries-like (safePagesByTag)
   * @param {Object} deps.dates     — TrackerDates-like (pageDateISO, timeToMinutes)
   * @param {Object} deps.modals    — TrackerModals-like (pickFrom)
   * @param {Object} deps.files     — TrackerFiles-like (createDatedEntry)
   * @param {Object} deps.derive    — TrackerDerive-like (ACTION_LOG_SPECS)
   * @param {{ notify: (msg: string) => void }} [deps.notify] — Notice-like
   */
  constructor(deps) {
    /** @private */ this._queries = deps.queries;
    /** @private */ this._dates = deps.dates;
    /** @private */ this._modals = deps.modals;
    /** @private */ this._files = deps.files;
    /** @private */ this._derive = deps.derive;
    /** @private */ this._notify = deps.notify || { notify: () => {} };
  }

  /**
   * Render the day-overview for a given ISO date.
   *
   * @param {Object} dv — Dataview API
   * @param {HTMLElement} container
   * @param {string} dateISO — YYYY-MM-DD
   */
  async render(dv, container, dateISO) {
    const tq = this._queries;
    const td = this._dates;
    const tm = this._modals;
    const tf = this._files;
    const notify = this._notify;

    const root = /** @type {HTMLDivElement} */ (document.createElement("div"));
    root.style.cssText = "margin: 8px 0;";

    const sectionFail = (name, err) => {
      console.error(`[day-overview:${name}]`, err);
      const div = document.createElement("div");
      div.textContent = `⚠ ${name} unavailable`;
      div.style.cssText = "margin: 6px 0; opacity: 0.6; font-size: 0.85em; font-style: italic;";
      root.appendChild(div);
    };

    /** @param {import('@dataview/types').PageItem} p */
    const resolveTime = (p, timeField) => {
      const c = p ? p[timeField] : null;
      if (c !== null && c !== undefined) {
        const s = String(c).trim();
        if (/^\d{1,2}:\d{2}/.test(s)) return s.slice(0, 5);
      }
      if (p && p.file && p.file.name) {
        const m = String(p.file.name).match(/(\d{4})\s*$/);
        if (m) return `${m[1].slice(0, 2)}:${m[1].slice(2, 4)}`;
      }
      return null;
    };

    const numOrNull = (v) =>
      (typeof v === "number" && Number.isFinite(v)) ? v : null;
    const cleanStr = (v) =>
      (v === null || v === undefined || String(v).trim() === "") ? null : String(v).trim();

    // ═══ 0. Add a log for this day ════════════════════════════════════════
    try {
      const LOGGABLE = [
        { label: "🌿 Cannabis", templatePath: "templates/🌿 Cannabis Dose Log.md" },
        { label: "🚬 Nicotine", templatePath: "templates/🚬 Nicotine Log.md" },
        { label: "☕ Caffeine", templatePath: "templates/☕ Caffeine Log.md" },
        { label: "🍷 Alcohol",  templatePath: "templates/🍷 Alcohol Log.md" },
        { label: "🍞 Food",     templatePath: "templates/🍞 Food Log.md" },
        { label: "💧 Hydration", templatePath: "templates/💧 Hydration Log.md" },
        { label: "💪 Exercise", templatePath: "templates/💪 Exercise Log.md" },
        { label: "📊 State Check", templatePath: "templates/📊 State Check.md" },
      ];
      const byLabel = new Map(LOGGABLE.map((t) => [t.label, t.templatePath]));

      const addBtn = document.createElement("button");
      addBtn.textContent = "➕ Add a log for this day";
      addBtn.style.cssText = `
        padding: 8px 16px;
        font-size: 0.95em;
        font-weight: 500;
        background: var(--interactive-accent);
        color: var(--text-on-accent);
        border: none;
        border-radius: 6px;
        cursor: pointer;
        margin: 0 0 10px 0;
      `;
      addBtn.addEventListener("click", async () => {
        try {
          const choice = await tm.pickFrom(
            LOGGABLE.map((t) => t.label),
            `Add a log for ${dateISO}`,
          );
          if (!choice) return;
          const templatePath = byLabel.get(choice);
          if (!templatePath) {
            notify.notify(`No template mapped for ${choice}`);
            return;
          }
          await tf.createDatedEntry(templatePath, dateISO);
        } catch (err) {
          notify.notify(`Add log failed: ${err && err.message ? err.message : err}`);
        }
      });
      root.appendChild(addBtn);
    } catch (err) {
      sectionFail("Add a log", err);
    }

    // ═══ 1. Header ════════════════════════════════════════════════════════
    try {
      let label = dateISO;
      if (typeof window !== "undefined" && window.moment) {
        const m = window.moment(dateISO, "YYYY-MM-DD");
        if (m && m.isValid()) label = m.format("dddd D MMMM YYYY");
      } else {
        const ms = Date.parse(dateISO + "T00:00:00");
        if (Number.isFinite(ms)) {
          label = new Date(ms).toLocaleDateString("en-GB", {
            weekday: "long", day: "numeric", month: "long", year: "numeric",
          });
        }
      }
      const h = document.createElement("h3");
      h.textContent = `📅 ${label}`;
      h.style.cssText = "margin: 0 0 8px 0;";
      root.appendChild(h);
    } catch (err) {
      sectionFail("Header", err);
    }

    // ═══ 2. Cross-tracker timeline ════════════════════════════════════════
    try {
      const specByType = new Map(
        (this._derive.ACTION_LOG_SPECS || []).map((s) => [s.type, s]),
      );
      const TIMELINE_ORDER = [
        "cannabis", "food", "hydration", "nicotine",
        "caffeine", "alcohol", "exercise", "state-check",
      ];
      const TRACKERS = TIMELINE_ORDER
        .map((type) => specByType.get(type))
        .filter(Boolean);

      const events = [];
      for (const t of TRACKERS) {
        const pages = tq.safePagesByTag(dv, `#${t.tag}`)
          .filter((p) => td.pageDateISO(p) === dateISO);
        for (const p of pages) {
          const time = resolveTime(p, t.timeField);
          events.push({
            time,
            sortKey: td.timeToMinutes(time),
            icon: t.icon,
            summary: t.summary(p),
            page: p,
          });
        }
      }
      events.sort((a, b) => a.sortKey - b.sortKey);

      const h = document.createElement("div");
      h.textContent = "🕐 Timeline";
      h.style.cssText = "font-weight: 600; margin: 8px 0 4px 0;";
      root.appendChild(h);

      if (!events.length) {
        const empty = document.createElement("div");
        empty.textContent = "No entries logged for this day.";
        empty.style.cssText = "opacity: 0.7; font-style: italic; margin: 4px 0;";
        root.appendChild(empty);
      } else {
        const list = document.createElement("div");
        for (const e of events) {
          const row = document.createElement("div");
          row.style.cssText = "display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; padding: 3px 0; border-bottom: 1px solid var(--background-modifier-border);";

          const time = document.createElement("span");
          time.textContent = e.time || "—";
          time.style.cssText = "font-family: var(--font-monospace, monospace); opacity: 0.8; min-width: 3.2em;";
          row.appendChild(time);

          const summary = document.createElement("span");
          summary.textContent = `${e.icon} ${e.summary}`;
          row.appendChild(summary);

          const path = (e.page.file && e.page.file.path) ? String(e.page.file.path) : null;
          if (path) {
            const link = document.createElement("a");
            link.textContent = "open";
            link.href = "#";
            link.title = "Open this entry";
            link.style.cssText = "text-decoration: underline; cursor: pointer; opacity: 0.7; font-size: 0.85em;";
            link.onclick = async (ev) => {
              ev.preventDefault();
              await app.workspace.openLinkText(path, "", false);
            };
            row.appendChild(link);
          }
          list.appendChild(row);
        }
        root.appendChild(list);
      }
    } catch (err) {
      sectionFail("Timeline", err);
    }

    // ═══ 3. Day summary ═══════════════════════════════════════════════════
    try {
      const lines = [];

      // Sleep
      try {
        const sleep = tq.safePagesByTag(dv, "#type/sleep")
          .filter((p) => td.pageDateISO(p) === dateISO);
        if (sleep.length) {
          const s = sleep[0];
          const hours = numOrNull(s.hours_slept);
          const quality = cleanStr(s.quality);
          const parts = [hours !== null ? `${hours}h` : null, quality].filter(Boolean);
          lines.push(`💤 Sleep: ${parts.length ? parts.join(" · ") : "logged (no detail)"}`);
        }
      } catch (err) { console.error("[day-overview:summary:sleep]", err); }

      // Energy
      try {
        const checks = tq.safePagesByTag(dv, "#type/state-check-log")
          .filter((p) => td.pageDateISO(p) === dateISO);
        const energies = checks
          .map((p) => numOrNull(p.energy))
          .filter((n) => n !== null);
        if (energies.length) {
          const mean = energies.reduce((a, b) => a + b, 0) / energies.length;
          const band = mean >= 7 ? "🟢 high" : mean >= 4 ? "🟡 steady" : "🔴 low";
          lines.push(`🔋 Energy: ${band} (${mean.toFixed(1)}/10)`);
        }
      } catch (err) { console.error("[day-overview:summary:energy]", err); }

      // Cannabis
      try {
        const cannabis = tq.safePagesByTag(dv, "#type/cannabis-dose-log")
          .filter((p) => td.pageDateISO(p) === dateISO);
        if (cannabis.length) {
          let flowerG = 0, oilMl = 0;
          for (const p of cannabis) {
            if (p.route === "flower" && numOrNull(p.amount_g) !== null) flowerG += p.amount_g;
            if (p.route === "oil" && numOrNull(p.amount_ml) !== null) oilMl += p.amount_ml;
          }
          const parts = [
            flowerG > 0 ? `${flowerG.toFixed(2)} g flower` : null,
            oilMl > 0 ? `${oilMl.toFixed(1)} ml oil` : null,
          ].filter(Boolean);
          lines.push(`🌿 Cannabis: ${cannabis.length} dose${cannabis.length === 1 ? "" : "s"}${parts.length ? ` · ${parts.join(" · ")}` : ""}`);
        }
      } catch (err) { console.error("[day-overview:summary:cannabis]", err); }

      // Calories
      try {
        let calIn = 0, hadCalIn = false;
        for (const tag of ["#type/food-log", "#type/hydration-log"]) {
          const pages = tq.safePagesByTag(dv, tag)
            .filter((p) => td.pageDateISO(p) === dateISO);
          for (const p of pages) {
            const c = numOrNull(p.calories_estimated);
            if (c !== null) { calIn += c; hadCalIn = true; }
          }
        }
        let calOut = 0, hadCalOut = false;
        for (const p of tq.safePagesByTag(dv, "#type/exercise-log")
          .filter((p) => td.pageDateISO(p) === dateISO)) {
          const c = numOrNull(p.calories_burned);
          if (c !== null) { calOut += c; hadCalOut = true; }
        }
        if (hadCalIn || hadCalOut) {
          const parts = [
            hadCalIn ? `in ~${calIn.toFixed(0)}` : null,
            hadCalOut ? `out ~${calOut.toFixed(0)}` : null,
          ].filter(Boolean);
          lines.push(`🔥 Calories: ${parts.join(" · ")}`);
        }
      } catch (err) { console.error("[day-overview:summary:calories]", err); }

      const h = document.createElement("div");
      h.textContent = "📋 Day summary";
      h.style.cssText = "font-weight: 600; margin: 12px 0 4px 0;";
      root.appendChild(h);

      if (!lines.length) {
        const empty = document.createElement("div");
        empty.textContent = "No sleep, energy, cannabis or calorie data for this day.";
        empty.style.cssText = "opacity: 0.7; font-style: italic; margin: 4px 0;";
        root.appendChild(empty);
      } else {
        for (const l of lines) {
          const div = document.createElement("div");
          div.textContent = l;
          div.style.cssText = "margin: 3px 0;";
          root.appendChild(div);
        }
      }
    } catch (err) {
      sectionFail("Day summary", err);
    }

    container.appendChild(root);
  }
}
