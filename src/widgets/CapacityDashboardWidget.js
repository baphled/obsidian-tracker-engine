// @ts-check
/**
 * CapacityDashboardWidget — the full "🪫 Capacity" board. Surfaces the derived
 * capacity / early-warning read across FOUR sections so you can see the build-up
 * BEFORE you have to read it off yourself (the hard part of AuDHD):
 *   • Today           — the single read() header + guidance.
 *   • 📉 Last 4 weeks  — a weekly GRID of history(28), one coloured cell per day.
 *   • 🔮 Forecast      — the two conditional scenarios from forecast().
 *   • 🌅 Path to recovery — the grounded steps + ETA from recoveryPath().
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 * @module
 */

import { THRESHOLDS } from "../constants/thresholds.js";
import { TIMEOUTS } from "../constants/timeouts.js";

export class CapacityDashboardWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.capacity — TrackerCapacity-like (has read, history, forecast, recoveryPath)
   * @param {Object} deps.dates    — TrackerDates-like (has todayISO, weekStartISO, daysAgoISO)
   * @param {Object} [deps.i18n] — LocalisationAdapter instance
   */
  constructor(deps) {
    if (!deps || !deps.capacity || !deps.dates) {
      throw new Error("CapacityDashboardWidget requires { capacity, dates }");
    }

    /** @private */ this._capacity = deps.capacity;
    /** @private */ this._dates = deps.dates;
    /** @private */ this._i18n = deps.i18n || null;
  }

  async render(dv, container, opts = {}) {
    // Null-safe i18n: prefer opts-level, fall back to constructor-injected, then identity.
    const i18n = opts.i18n || this._i18n;
    const t = i18n && typeof i18n.t === 'function' ? i18n.t.bind(i18n) : (k) => k;
    const cap = this._capacity;
    const td = this._dates;
    const root = container || dv.container;

    // Shared palette — mirrors capacity-read.js so the board reads consistently.
    const palette = {
      low: { emoji: "🪫", cell: "#c2410c", bar: "#c2410c", bg: "rgba(194,65,12,0.10)", label: t('capacity_dashboard.palette_low') },
      moderate: { emoji: "🟡", cell: "#a16207", bar: "#a16207", bg: "rgba(161,98,7,0.10)", label: t('capacity_dashboard.palette_some') },
      good: { emoji: "🔋", cell: "#15803d", bar: "#15803d", bg: "rgba(21,128,61,0.08)", label: t('capacity_dashboard.palette_clear') },
      "no-data": { emoji: "·", cell: "transparent", bar: "var(--background-modifier-border)", bg: "transparent", label: t('capacity_dashboard.palette_no_data') },
    };
    const pal = (lvl) => palette[lvl] || palette.good;

    // Per-section failure note — one section failing never blanks the board.
    const sectionFail = (name, err) => {
      console.error("[capacity-dashboard:" + name + "]", err);
      const div = document.createElement("div");
      div.textContent = t('capacity_dashboard.section_unavailable_format', { name });
      div.style.cssText = "margin: 6px 0; font-size: 0.85em; opacity: 0.55; font-style: italic;";
      root.appendChild(div);
    };

    const sectionHead = (text) => {
      const h = document.createElement("div");
      h.textContent = text;
      h.style.cssText = "font-weight: 700; margin: 14px 0 6px; font-size: 0.95em;";
      return h;
    };

    // ═══ 1. Today ═════════════════════════════════════════════════════════════
    try {
      const read = cap.read(dv, opts.dateISO);
      if (read) {
        const c = pal(read.level);
        const card = document.createElement("div");
        card.style.cssText = "margin: 8px 0; padding: 10px 14px; border-radius: 6px; background: " + c.bg + "; border-left: 4px solid " + c.bar + ";";

        const head = document.createElement("div");
        head.style.cssText = "font-weight: 700; margin-bottom: 4px;";
        head.textContent = c.label;
        card.appendChild(head);

        const guidance = document.createElement("div");
        guidance.style.cssText = "margin-bottom: 4px;";
        guidance.textContent = read.guidance;
        card.appendChild(guidance);

        if (read.signals && read.signals.length) {
          const why = document.createElement("div");
          why.style.cssText = "font-size: 0.85em; color: var(--text-muted);";
          why.textContent = t('capacity_dashboard.why_prefix') + read.signals.join(" · ");
          card.appendChild(why);
        }
        root.appendChild(card);
      }
    } catch (err) {
      sectionFail("Today", err);
    }

    // ═══ 2. 📉 Last 4 weeks (weekly grid) ═════════════════════════════════════
    try {
      root.appendChild(sectionHead(t('capacity_dashboard.last_4_weeks')));

      const hist = cap.history(dv, THRESHOLDS.CAPACITY_HISTORY_DAYS) || [];
      const byDate = new Map();
      for (const h of hist) byDate.set(h.date, h);

      // Build Monday-start weeks covering the history span, newest week at top.
      // Anchor on the Monday of the week CONTAINING today; walk back 4 weeks.
      const DOW = [t('capacity_dashboard.day_mon'), t('capacity_dashboard.day_tue'), t('capacity_dashboard.day_wed'), t('capacity_dashboard.day_thu'), t('capacity_dashboard.day_fri'), t('capacity_dashboard.day_sat'), t('capacity_dashboard.day_sun')];
      const shift = (iso, n) => {
        const ms = Date.parse(iso + "T00:00:00") + n * TIMEOUTS.ONE_DAY_MS;
        const d = new Date(ms);
        const pad = (x) => String(x).padStart(2, "0");
        return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
      };
      const thisMonday = td.weekStartISO(td.todayISO());
      const WEEKS = 4;

      // Legend.
      const legend = document.createElement("div");
      legend.style.cssText = "display: flex; flex-wrap: wrap; gap: 10px; font-size: 0.78em; color: var(--text-muted); margin-bottom: 6px;";
      [["low", t('capacity_dashboard.legend_low')], ["moderate", t('capacity_dashboard.legend_mod')], ["good", t('capacity_dashboard.legend_good')], ["no-data", t('capacity_dashboard.legend_no_data')]].forEach(([lvl, lbl]) => {
        const item = document.createElement("span");
        item.style.cssText = "display: inline-flex; align-items: center; gap: 4px;";
        const sw = document.createElement("span");
        const p = pal(lvl);
        sw.style.cssText = "display: inline-block; width: 11px; height: 11px; border-radius: 2px; background: " + p.cell + "; border: 1px solid var(--background-modifier-border);";
        item.appendChild(sw);
        const t = document.createElement("span");
        t.textContent = lbl;
        item.appendChild(t);
        legend.appendChild(item);
      });
      root.appendChild(legend);

      // Header row (day-of-week labels).
      const grid = document.createElement("div");
      grid.style.cssText = "display: grid; grid-template-columns: auto repeat(7, 1fr) auto; gap: 3px; align-items: center; font-size: 0.72em;";
      const blank = document.createElement("div");
      grid.appendChild(blank);
      DOW.forEach((d) => {
        const c = document.createElement("div");
        c.textContent = d;
        c.style.cssText = "text-align: center; color: var(--text-muted);";
        grid.appendChild(c);
      });
      const sumHead = document.createElement("div");
      sumHead.textContent = "";
      grid.appendChild(sumHead);

      const driverTally = new Map();
      for (let w = 0; w < WEEKS; w++) {
        const weekMonday = shift(thisMonday, -7 * w); // newest (w=0) first
        // Week label cell (the Monday's date).
        const wkLabel = document.createElement("div");
        wkLabel.textContent = weekMonday.slice(5); // MM-DD
        wkLabel.style.cssText = "color: var(--text-muted); padding-right: 4px; white-space: nowrap;";
        grid.appendChild(wkLabel);

        const counts = { low: 0, moderate: 0, good: 0 };
        for (let dow = 0; dow < 7; dow++) {
          const dayISO = shift(weekMonday, dow);
          const rec = byDate.get(dayISO);
          const lvl = rec ? rec.level : "no-data";
          const p = pal(lvl);
          if (counts[lvl] !== undefined) counts[lvl]++;
          if (rec && rec.driver) driverTally.set(rec.driver, (driverTally.get(rec.driver) || 0) + 1);

          const cell = document.createElement("div");
          const future = dayISO > td.todayISO();
          const energy = rec && typeof rec.energy === "number" ? rec.energy : null;
          cell.style.cssText = "height: " + THRESHOLDS.CELL_HEIGHT_PX + "px; display: flex; align-items: center; justify-content: center; border-radius: 2px; background: " + (future ? "transparent" : p.cell) + "; border: 1px solid var(--background-modifier-border); " + (future ? "opacity: 0.25;" : "") + " font-size: 0.74em; font-weight: 600; color: #fff;";
          // Number = the day's mean State Check energy; blank cell = none logged
          // (so a coloured-but-blank cell shows where energy is missing).
          if (!future && energy !== null) cell.textContent = String(Math.round(energy));
          const drv = rec && rec.driver ? ", driver: " + rec.driver : "";
          const eStr = energy !== null ? ", energy " + Math.round(energy * 10) / 10 + "/10" : ", energy —";
          const sig = rec && rec.signals && rec.signals.length ? " — " + rec.signals.join("; ") : "";
          cell.title = future ? dayISO + " — upcoming" : dayISO + " — " + lvl + drv + eStr + sig;
          grid.appendChild(cell);
        }

        const wkSum = document.createElement("div");
        wkSum.textContent = counts.low + " low · " + counts.moderate + " mod · " + counts.good + " good";
        wkSum.style.cssText = "color: var(--text-muted); padding-left: 6px; white-space: nowrap;";
        grid.appendChild(wkSum);
      }
      root.appendChild(grid);

      const enote = document.createElement("div");
      enote.style.cssText = "font-size: 0.75em; color: var(--text-muted); margin-top: 4px;";
      enote.textContent = t('capacity_dashboard.cell_explanation');
      root.appendChild(enote);

      // Most common driver this month.
      let topDriver = null;
      let topN = 0;
      for (const [d, n] of driverTally.entries()) if (n > topN) { topN = n; topDriver = d; }
      const drvLine = document.createElement("div");
      drvLine.style.cssText = "font-size: 0.8em; color: var(--text-muted); margin-top: 6px;";
      drvLine.textContent = topDriver
        ? t('capacity_dashboard.common_driver', { driver: topDriver, count: topN })
        : t('capacity_dashboard.no_drivers');
      root.appendChild(drvLine);

      // Per-day "why" — the signals behind each strained day, so the grid
      // explains itself (mobile-visible, no hover needed). Strained = low/moderate.
      const strained = hist.filter((h) => h.level === "low" || h.level === "moderate").slice(0, THRESHOLDS.STRAINED_HISTORY_LIMIT);
      if (strained.length) {
        root.appendChild(sectionHead(t('capacity_dashboard.why_strained')));
        const ul = document.createElement("ul");
        ul.style.cssText = "margin: 2px 0; padding-left: 18px;";
        strained.forEach((h) => {
          const li = document.createElement("li");
          li.style.cssText = "font-size: 0.82em; margin-bottom: 3px;";
          const why = (h.signals && h.signals.length) ? h.signals.join(" · ") : t('capacity_dashboard.strained_no_detail');
          li.textContent = h.date.slice(5) + " " + pal(h.level).emoji + " — " + why;
          ul.appendChild(li);
        });
        root.appendChild(ul);
      }
    } catch (err) {
      sectionFail("Last 4 weeks", err);
    }

    // ═══ 3. 🔮 Forecast (next 3 days) ═════════════════════════════════════════
    try {
      root.appendChild(sectionHead(t('capacity_dashboard.forecast_heading')));
      const fc = cap.forecast(dv, 3);
      if (fc && fc.scenarios) {
        fc.scenarios.forEach((sc) => {
          const row = document.createElement("div");
          row.style.cssText = "display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 4px 0; font-size: 0.88em;";

          const label = document.createElement("span");
          label.textContent = sc.label;
          label.style.cssText = "min-width: 0;";
          row.appendChild(label);

          (sc.days || []).forEach((d) => {
            const p = pal(d.level);
            const chip = document.createElement("span");
            chip.textContent = d.date.slice(5) + ": " + d.level;
            chip.style.cssText = "display: inline-block; padding: 1px 6px; border-radius: 10px; font-size: 0.85em; background: " + p.bg + "; color: " + p.bar + "; border: 1px solid " + p.bar + ";";
            row.appendChild(chip);
          });
          root.appendChild(row);
        });

        if (fc.note) {
          const note = document.createElement("div");
          note.textContent = fc.note;
          note.style.cssText = "font-size: 0.8em; color: var(--text-muted); font-style: italic; margin-top: 4px;";
          root.appendChild(note);
        }
      }
    } catch (err) {
      sectionFail("Forecast", err);
    }

    // ═══ 4. 🌅 Path to recovery ═══════════════════════════════════════════════
    try {
      root.appendChild(sectionHead(t('capacity_dashboard.recovery_heading')));
      const rp = cap.recoveryPath(dv);
      if (rp) {
        if (rp.steps && rp.steps.length) {
          const ol = document.createElement("ol");
          ol.style.cssText = "margin: 4px 0; padding-left: 20px;";
          rp.steps.forEach((s) => {
            const li = document.createElement("li");
            li.style.cssText = "font-size: 0.9em; margin-bottom: 2px;";
            const action = document.createElement("span");
            action.textContent = s.action;
            li.appendChild(action);
            if (s.why) {
              const why = document.createElement("span");
              why.textContent = " — " + s.why;
              why.style.cssText = "color: var(--text-muted);";
              li.appendChild(why);
            }
            ol.appendChild(li);
          });
          root.appendChild(ol);
        }
        const eta = document.createElement("div");
        eta.style.cssText = "font-size: 0.85em; color: var(--text-muted); margin-top: 4px;";
        eta.textContent = rp.etaNote || "";
        root.appendChild(eta);
      }
    } catch (err) {
      sectionFail("Path to recovery", err);
    }
  }
}
