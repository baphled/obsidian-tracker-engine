// @ts-nocheck
/**
 * MonthlyBoardWidget — a fully DYNAMIC, rendered monthly review.
 *
 * Renders ONE month's review LIVE as styled DOM, visually mirroring the Today
 * board's section-card idiom. Constructor injection for all dependencies —
 * no cJS() calls. Mirrors WeeklyBoardWidget but operates over calendar months
 * split into Monday-start weeks, and adds a multi-month TREND panel (key for
 * burnout detection).
 *
 * British English throughout.
 * @module
 */

import { PARAMS } from "../constants/params.js";

export class MonthlyBoardWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.monthlyReview - MonthlyReview-like (static buildData)
   * @param {Object} deps.viz - TrackerViz-like (static methods)
   * @param {Object} [deps.i18n] - LocalisationAdapter instance
   */
  constructor(deps) {
    /** @private */ this._review = deps.monthlyReview;
    /** @private */ this._viz = deps.viz;
    /** @private */ this._i18n = deps.i18n || null;
  }

  // Make a DOM element a mobile-safe click-through to a given day's Day lens.
  _makeDayClickable(el, iso) {
    if (!this._onDayClick || !el || !iso) return;
    el.style.cursor = "pointer";
    if (!el.title) el.title = "Click to open this day";
    el.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      try { this._onDayClick(iso); } catch (err) { console.error("[monthly-board:onDayClick]", err); }
    });
  }

  async render(dv, container, opts) {
    opts = opts || {};
    const i18n = opts.i18n || this._i18n;
    const t = i18n && typeof i18n.t === 'function' ? i18n.t.bind(i18n) : (k) => k;
    this._t = t;

    // ── Click-through callback.
    this._onDayClick = (typeof opts.onDayClick === "function") ? opts.onDayClick : null;

    // ── Resolve the target month.
    const monthStartISO = (typeof opts.monthStartISO === "string"
      && /^\d{4}-\d{2}-\d{2}$/.test(opts.monthStartISO))
      ? opts.monthStartISO
      : null;

    let data;
    try {
      data = await this._review.buildData(dv, monthStartISO ? { monthStartISO } : {});
    } catch (err) {
      console.error("[monthly-board:buildData]", err);
      this._fail(container, "Monthly review data could not be built", err);
      return;
    }
    if (!data || !data.meta) {
      this._fail(container, "Monthly review returned no data", null);
      return;
    }

    const meta = data.meta;
    const chartsOK = (this._viz && typeof this._viz.hasCharts === "function")
      ? this._viz.hasCharts()
      : false;

    // Index of the week containing real today (for highlight in tables).
    const realToday = meta.realTodayISO;
    this._todayWeekIdx = -1;
    if (meta.isCurrentMonth && Array.isArray(meta.weeks)) {
      for (let i = 0; i < meta.weeks.length; i++) {
        if (realToday >= meta.weeks[i].start && realToday <= meta.weeks[i].end) {
          this._todayWeekIdx = i;
          break;
        }
      }
    }

    const TONES = {
      foundation: { accent: "var(--text-accent)", width: "4px", tint: "rgba(255, 200, 100, 0.04)" },
      state:      { accent: "var(--text-muted)", width: "3px", tint: "var(--background-secondary)" },
      clinical:   { accent: "var(--color-green, #4a8a3a)", width: "5px", tint: "rgba(74, 138, 58, 0.05)" },
      events:     { accent: "var(--color-orange, #c8763a)", width: "3px", tint: "transparent" },
      trends:     { accent: "var(--color-purple, #8b5cf6)", width: "4px", tint: "rgba(139, 92, 246, 0.04)" },
    };
    const card = (titleText, subtitle, tone) => {
      const tt = TONES[tone] || TONES.foundation;
      const w = document.createElement("div");
      w.style.cssText = `margin: 12px 0; padding: 12px 16px; border-radius: 8px; background: ${tt.tint}; border-left: ${tt.width} solid ${tt.accent}; max-width: 100%;`;
      if (titleText) {
        const h = document.createElement("h4");
        h.style.cssText = "margin: 0 0 2px 0; font-weight: 600;";
        h.textContent = titleText;
        w.appendChild(h);
      }
      if (subtitle) {
        const s = document.createElement("div");
        s.textContent = subtitle;
        s.style.cssText = "margin: 0 0 10px 0; color: var(--text-muted); font-size: 0.85em; font-style: italic;";
        w.appendChild(s);
      }
      return w;
    };
    const note = (parent, text) => {
      const p = document.createElement("div");
      p.textContent = text;
      p.style.cssText = "margin: 6px 0 0 0; color: var(--text-muted); font-size: 0.8em;";
      parent.appendChild(p);
      return p;
    };
    const details = (summaryText, openByDefault) => {
      const d = document.createElement("details");
      if (openByDefault) d.open = true;
      d.style.cssText = "margin-top: 10px;";
      const sum = document.createElement("summary");
      sum.textContent = summaryText;
      sum.style.cssText = "cursor: pointer; color: var(--text-muted); font-size: 0.82em; user-select: none;";
      d.appendChild(sum);
      return d;
    };

    const root = document.createElement("div");
    root.style.cssText = "margin: 6px 0 4px 0;";
    const isComplete = meta.todayISO >= meta.monthEndISO;
    const weeks = Array.isArray(meta.weeks) ? meta.weeks : [];

    // Week labels for charts/tables (e.g. "3 Jun", "10 Jun").
    const weekLabels = weeks.map((wk) => this._weekLabel(wk.start));

    // ═══ Header — month label + live/complete framing + one-line narrative ═══
    try {
      const header = document.createElement("div");
      header.style.cssText = "padding: 10px 16px; margin: 4px 0 12px 0; background: var(--background-secondary); border-left: 3px solid var(--text-accent); border-radius: 6px;";
      const title = document.createElement("div");
      title.style.cssText = "font-weight: 700; font-size: 1.05em;";
      title.textContent = `📅 ${meta.monthLabel}`;
      header.appendChild(title);

      const sub = document.createElement("div");
      sub.style.cssText = "color: var(--text-muted); font-size: 0.85em; margin-top: 2px;";
      if (isComplete) {
        sub.textContent = "Month complete — full review";
      } else {
        const dayOfMonth = meta.todayISO.slice(8, 10);
        sub.textContent = `Live review — day ${parseInt(dayOfMonth, 10)} of ${meta.daysInMonth} (${weeks.length} weeks)`;
      }
      header.appendChild(sub);

      const narr = document.createElement("div");
      narr.style.cssText = "margin-top: 6px; font-style: italic;";
      narr.textContent = this._narrative(data);
      header.appendChild(narr);

      if (!chartsOK) {
        const warn = document.createElement("div");
        warn.style.cssText = "margin-top: 6px; font-size: 0.78em; color: var(--text-muted);";
        warn.textContent = "Charts unavailable (Obsidian Charts plugin not detected) — tables and mini-bars below.";
        header.appendChild(warn);
      }
      root.appendChild(header);
    } catch (err) { this._sectionFail(root, "Header", err); }

    // ═══ 1. Foundations — sleep monthly avg + per-week bar chart ══════════════
    try {
      const f = data.foundations;
      const c = card("🏛 Foundations", "Sleep is the bedrock — monthly average + per-week breakdown", "foundation");
      if (!f || !f.sleep) {
        note(c, "No sleep data logged this month yet.");
      } else {
        const cap = document.createElement("div");
        cap.style.cssText = "margin: 0 0 8px 0; font-size: 0.92em;";
        const sleepAvg = f.sleep.monthlyAvg;
        const sleepN = f.sleep.monthlyN;
        cap.innerHTML = `<strong>💤 Sleep ${this._round(sleepAvg, 1)} h/night</strong>`
          + ` <span style="color:var(--text-muted); font-size:0.85em;">· ${sleepN} night${sleepN === 1 ? "" : "s"} logged · ${f.sleep.sleepDays} day${f.sleep.sleepDays === 1 ? "" : "s"}</span>`;
        c.appendChild(cap);

        if (data.comparison) {
          c.appendChild(this._deltaChips(data.comparison));
        }

        if (f.energy) {
          const e = f.energy;
          const eCap = document.createElement("div");
          eCap.style.cssText = "margin: 0 0 8px 0; font-size: 0.92em;";
          const eAvg = e.monthlyAvg;
          const eN = e.monthlyN;
          const dl = data.comparison && data.comparison.deltas ? data.comparison.deltas.energy : null;
          let arrow = "→";
          let arrowColour = "var(--text-muted)";
          if (dl && dl.dir === "up") { arrow = "↗"; arrowColour = "var(--color-green, #4a8a3a)"; }
          else if (dl && dl.dir === "down") { arrow = "↘"; arrowColour = "var(--color-red, #c84a4a)"; }
          eCap.innerHTML = `<strong>🔋 Energy ${this._round(eAvg, 1)}/10</strong> `
            + `<span style="color:${arrowColour}; font-weight:600;">${arrow}</span>`
            + (data.comparison ? ` <span style="color:var(--text-muted);">vs last month</span>` : "")
            + ` <span style="color:var(--text-muted); font-size:0.85em;">· ${eN} day${eN === 1 ? "" : "s"} logged</span>`;
          c.appendChild(eCap);

          this._renderFoundationsEnergyChart(c, f, chartsOK, note);
        }

        this._renderSleepChart(c, meta, f, chartsOK, note, weekLabels);

        // Completion strip (days logged in the month).
        const stripWrap = document.createElement("div");
        stripWrap.style.cssText = "margin: 8px 0 2px 0; font-family: monospace; font-size: 0.8em; color: var(--text-muted); word-break: break-all; line-height: 1.6;";
        const stripLabel = document.createElement("span");
        stripLabel.textContent = "Days logged: ";
        stripLabel.style.color = "var(--text-normal)";
        stripWrap.appendChild(stripLabel);
        const strip = document.createElement("span");
        strip.textContent = f.sleep.completionStrip || "";
        strip.title = "● logged · ○ missing · · ahead";
        stripWrap.appendChild(strip);
        c.appendChild(stripWrap);

        // Per-week sleep table.
        const det = details("Show per-week sleep table", !isComplete);
        const rows = [];
        rows.push({
          label: "💤 Sleep h",
          cells: f.sleep.weeklyAvgs.map((wk) => {
            if (wk.avg === null) return { text: "·", kind: "pending", title: "No sleep logged this week" };
            return { text: this._round(wk.avg, 1), kind: "actual", title: `Wk ${this._weekLabel(wk.start)}: ${this._round(wk.avg, 1)} h avg (${wk.n} night${wk.n === 1 ? "" : "s"})` };
          }),
        });
        det.appendChild(this._weekTable(meta, rows, weekLabels));
        c.appendChild(det);
      }
      root.appendChild(c);
    } catch (err) { this._sectionFail(root, "Foundations", err); }

    // ═══ 2. State sensors — energy per-week + self-care/burn + state table ════
    try {
      const s = data.state;
      const cap = data.capacity;
      const c = card("🎯 State sensors", "Energy and regulation signals across the month's weeks", "state");
      if (!s) {
        note(c, "No state data logged this month yet.");
      } else {
        // Energy monthly summary line.
        if (s.energy && s.energy.monthlyAvg !== null) {
          const el = document.createElement("div");
          el.style.cssText = "margin: 0 0 8px 0; font-size: 0.92em;";
          const arrow = s.energy.arrow || "\u2192";
          const arrowColour = arrow === "\u2197" ? "var(--color-green, #4a8a3a)"
            : arrow === "\u2198" ? "var(--color-red, #c84a4a)" : "var(--text-muted)";
          el.innerHTML = `<strong>\uD83D\uDD0B Energy ${this._round(s.energy.monthlyAvg, 1)}/10</strong> `
            + `<span style="color:${arrowColour}; font-weight:600;">${arrow}</span>`
            + ` <span style="color:var(--text-muted);">${this._esc(s.energy.comparison || "")}</span>`
            + ` <span style="color:var(--text-muted); font-size:0.85em;">\u00B7 ${s.energy.monthlyN} reading${s.energy.monthlyN === 1 ? "" : "s"}</span>`;
          c.appendChild(el);
        }

        // Self-care and burn meters.
        if (s.selfCare || s.burn) {
          const meters = document.createElement("div");
          meters.style.cssText = "display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px;";
          if (s.selfCare) {
            meters.appendChild(this._viz.meter("Self-care days", s.selfCare.daysSoFar, s.selfCare.daysElapsed, { color: "var(--color-green, #4a8a3a)" }));
          }
          if (s.burn) {
            meters.appendChild(this._viz.meter("Burn days", s.burn.daysSoFar, s.burn.daysElapsed, { color: "var(--color-orange, #c8763a)" }));
          }
          c.appendChild(meters);
        }

        // State & capacity table (per-week).
        if (s.inferred || s.logged || cap) {
          c.appendChild(this._stateCapacityTable(meta, s, cap, weekLabels));
          note(c, "\u25CF logged \u00B7 \u2248 inferred \u00B7 arrows show trend vs prior month");
        } else {
          note(c, "No state readings this month.");
        }

        this._renderEnergyChart(c, meta, s, chartsOK, note, weekLabels);
      }
      root.appendChild(c);
    } catch (err) { this._sectionFail(root, "State sensors", err); }

    // ═══ 3. Cannabis — month cap gauge + per-week bars ════════════════════════
    try {
      const cn = data.cannabis;
      if (cn) {
        const capLabel = typeof cn.flowerCap === "number" && Number.isFinite(cn.flowerCap)
          ? `${cn.flowerCap} g cap`
          : "cap unavailable";
        const c = card("\uD83C\uDF3F Cannabis", `Allowance-period flower vs ${capLabel} \u00B7 per-week breakdown`, "clinical");
        c.appendChild(this._cannabisGauge(cn));
        c.appendChild(this._flowerBars(meta, cn, weekLabels));

        const list = document.createElement("div");
        list.style.cssText = "margin-top: 10px; font-size: 0.9em; display: flex; flex-direction: column; gap: 3px;";
        const li = (txt) => { const d = document.createElement("div"); d.textContent = txt; list.appendChild(d); };
        li(`Flower this allowance period: ${this._round(cn.flowerMonthG, 2)} g across ${cn.perWeek.reduce((a, w) => a + w.sessions, 0)} sessions`);
        if (cn.projected !== null) {
          li(`Projected allowance end \u2248 ${this._round(cn.projected, 0)} g \u2014 ${cn.pace || "n/a"}`);
        }
        // Per-week breakdown.
        for (const wk of cn.perWeek) {
          if (wk.flowerG > 0 || wk.sessions > 0) {
            li(`Wk ${this._weekLabel(wk.start)}: ${this._round(wk.flowerG, 1)} g \u00B7 ${wk.sessions} session${wk.sessions === 1 ? "" : "s"}`);
          }
        }
        c.appendChild(list);
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Cannabis", err); }

    // ═══ 3b. AuDHD — domain \u00d7 valence (strength vs strain) + intensity ══════
    try {
      if (data.audhd) {
        const c = card("\uD83E\uDDE9 AuDHD trait moments", "Domain \u00d7 valence across the month", "state");
        c.appendChild(this._audhdPanel(data.audhd));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "AuDHD", err); }

    // ═══ 3c. Capacity detail — monthly + weekly levels + worst week ═══════════
    try {
      if (data.capacity) {
        const c = card("\uD83E\uDEAB Capacity detail", "Derived early-warning \u2014 monthly strain + per-week levels", "state");
        c.appendChild(this._capacityDetail(meta, data.capacity, weekLabels));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Capacity", err); }

    // ═══ 4. Events / regulation — per-week counts + badge chips ═══════════════
    try {
      const e = data.events;
      const c = card("\u26A1 Events & regulation", "Regulation and panic events across the month's weeks", "events");

      if (e) {
        const chips = document.createElement("div");
        chips.style.cssText = "display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 6px;";
        const suffix = e.complete ? "this month" : "so far";
        chips.appendChild(this._viz.badge(`\uD83E\uDDE0 Regulation: ${e.regulation.monthlyTotal} ${suffix}`,
          e.regulation.monthlyTotal > 0 ? "amber" : "neutral"));
        chips.appendChild(this._viz.badge(`\uD83D\uDEA8 Panic: ${e.panic.monthlyTotal} ${suffix}`,
          e.panic.monthlyTotal > 0 ? "red" : "green"));
        c.appendChild(chips);

        // Per-week breakdown mini-bars.
        const wkBars = document.createElement("div");
        wkBars.style.cssText = "margin-top: 8px; display: flex; flex-direction: column; gap: 6px;";
        if (e.regulation.weeklyCounts.some((n) => n > 0)) {
          const row = document.createElement("div");
          row.style.cssText = "display: grid; grid-template-columns: 7em 1fr auto; column-gap: 12px; align-items: center;";
          const lbl = document.createElement("span");
          lbl.textContent = "\uD83E\uDDE0 Regulation";
          lbl.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
          row.appendChild(lbl);
          const max = Math.max(1, ...e.regulation.weeklyCounts);
          const bars = this._viz.miniBars(e.regulation.weeklyCounts.map((n) => n || 0), { color: "var(--color-orange, #c8763a)", max });
          const bw = document.createElement("div");
          bw.style.cssText = "display: flex; align-items: center; overflow: hidden;";
          bw.appendChild(bars);
          row.appendChild(bw);
          const tot = document.createElement("span");
          tot.textContent = String(e.regulation.monthlyTotal);
          tot.style.cssText = "color: var(--text-muted); font-size: 0.82em; text-align: right;";
          row.appendChild(tot);
          wkBars.appendChild(row);
        }
        if (e.panic.weeklyCounts.some((n) => n > 0)) {
          const row = document.createElement("div");
          row.style.cssText = "display: grid; grid-template-columns: 7em 1fr auto; column-gap: 12px; align-items: center;";
          const lbl = document.createElement("span");
          lbl.textContent = "\uD83D\uDEA8 Panic";
          lbl.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
          row.appendChild(lbl);
          const max = Math.max(1, ...e.panic.weeklyCounts);
          const bars = this._viz.miniBars(e.panic.weeklyCounts.map((n) => n || 0), { color: "var(--color-red, #c84a4a)", max });
          const bw = document.createElement("div");
          bw.style.cssText = "display: flex; align-items: center; overflow: hidden;";
          bw.appendChild(bars);
          row.appendChild(bw);
          const tot = document.createElement("span");
          tot.textContent = String(e.panic.monthlyTotal);
          tot.style.cssText = "color: var(--text-muted); font-size: 0.82em; text-align: right;";
          row.appendChild(tot);
          wkBars.appendChild(row);
        }
        c.appendChild(wkBars);
        if (!e.complete) note(c, "Event counts are the count so far, not a month total — they are never predicted.");
      } else {
        note(c, "No event data this month.");
      }
      root.appendChild(c);
    } catch (err) { this._sectionFail(root, "Events & regulation", err); }

    // ═══ 5. Supporting trackers — per-week totals + sparklines ════════════════
    try {
      if (data.intake && Array.isArray(data.intake.weeklyItems) && data.intake.weeklyItems.some((wi) => wi.items && wi.items.length > 0)) {
        const c = card("\uD83D\uDCA7 Supporting trackers", "Weekly totals across the month", "state");
        c.appendChild(this._intakeCard(data.intake, weekLabels));
        note(c, "Per-week totals; active days only. Hover for detail.");
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Supporting trackers", err); }

    // ═══ 6. Multi-month trends — KEY burnout detection panel ══════════════════
    try {
      if (data.trends) {
        const c = card("\uD83D\uDCC8 Multi-month trends", `${data.trends.monthLabels ? data.trends.monthLabels.length : 6}-month drift in key metrics — watch for burnout patterns`, "trends");
        c.appendChild(this._trendPanel(data.trends, chartsOK, note));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Trends", err); }

    // ═══ 7. Month-over-month comparison — delta chips ═════════════════════════
    try {
      if (data.comparison && data.comparison.deltas) {
        const c = card("\uD83D\uDD00 Month-over-month", `Compared to ${data.comparison.priorMonthLabel || "prior month"}`, "events");
        c.appendChild(this._deltaChips(data.comparison));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Comparison", err); }

    if (data.insight) {
      const tip = document.createElement("div");
      tip.style.cssText = "margin: 12px 0 4px 0; padding: 10px 14px; border-radius: 6px; background: rgba(74,138,58,0.06); border-left: 3px solid var(--color-green, #4a8a3a); font-size: 0.9em;";
      tip.textContent = "\uD83D\uDCA1 " + data.insight;
      root.appendChild(tip);
    }

    container.appendChild(root);
  }

  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550
  //  CHARTS — energy line + sleep bar (per-week)
  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550

  _renderEnergyChart(parent, meta, state, chartsOK, note, weekLabels) {
    const weeklyRow = state && state.energy && Array.isArray(state.energy.weeklyRow) ? state.energy.weeklyRow : null;
    if (!weeklyRow || !weeklyRow.length) { note(parent, "Energy: no per-week data this month."); return; }

    if (!chartsOK) { note(parent, "Energy chart unavailable (no Charts plugin) — see the table below."); return; }

    try {
      const labels = weekLabels.slice(0, weeklyRow.length);
      const values = weeklyRow.map((wk) => (wk && typeof wk.avg === "number") ? wk.avg : null);
      const flat5 = labels.map(() => 5);
      const flat3 = labels.map(() => 3);
      const grid = "var(--background-modifier-border)";

      const datasets = [
        { label: "Energy avg", data: values, borderColor: "rgba(80,150,220,1)", backgroundColor: "rgba(80,150,220,0.15)", tension: 0.3, spanGaps: true, fill: false, pointRadius: 4 },
        { label: "Steady (5)", data: flat5, borderColor: "rgba(120,180,120,0.4)", borderWidth: 1, pointRadius: 0, fill: false, borderDash: [2, 3] },
        { label: "Low (3)", data: flat3, borderColor: "rgba(210,150,90,0.4)", borderWidth: 1, pointRadius: 0, fill: false, borderDash: [2, 3] },
      ];

      const cont = document.createElement("div");
      cont.style.cssText = "max-width: 100%; min-height: 180px; margin: 4px 0;";
      parent.appendChild(cont);

      this._viz.lineChart(cont, {
        type: "line",
        data: { labels, datasets },
        options: {
          responsive: true, maintainAspectRatio: true, aspectRatio: 2.4,
          scales: {
            y: { min: 0, max: 10, ticks: { stepSize: 2, color: "var(--text-muted)" }, grid: { color: grid }, title: { display: true, text: "Energy (0\u201310)", color: "var(--text-muted)" } },
            x: { ticks: { color: "var(--text-muted)", maxRotation: 0 }, grid: { display: false } },
          },
          plugins: {
            legend: { position: "bottom", labels: { color: "var(--text-muted)", boxWidth: 12, font: { size: 10 }, filter: (item) => !/^(steady|low)/.test(item.text) } },
            tooltip: { callbacks: {} },
          },
        },
      }, {
        tag: "energyChart",
        fallback: () => note(parent, "Energy chart failed to render — see the table below."),
      });
    } catch (err) {
      console.error("[monthly-board:energyChart]", err);
      note(parent, "Energy chart failed to render — see the table below.");
    }
  }

  _renderFoundationsEnergyChart(parent, foundations, chartsOK, note) {
    const row = foundations && foundations.energy && Array.isArray(foundations.energy.row) ? foundations.energy.row : null;
    if (!row || !row.length) { note(parent, "Energy: no per-day series this month."); return; }
    if (!chartsOK) { note(parent, "Energy chart unavailable (no Charts plugin) — see the table below."); return; }

    try {
      const labels = row.map((r) => (r && r.date) ? r.date.slice(8, 10) : "");
      const actual = row.map((r) => (r && !r.predicted && typeof r.value === "number") ? r.value : null);
      const predicted = row.map((r) => (r && r.predicted && typeof r.value === "number") ? r.value : null);
      const grid = "var(--background-modifier-border)";

      const datasets = [
        { label: "Energy actual", data: actual, borderColor: "rgba(80,150,220,1)", backgroundColor: "rgba(80,150,220,0.15)", tension: 0.3, spanGaps: false, fill: false, pointRadius: 2 },
      ];
      if (predicted.some((v) => v !== null)) {
        datasets.push({ label: "Energy predicted", data: predicted, borderColor: "rgba(80,150,220,0.75)", borderDash: [5, 5], tension: 0.3, spanGaps: true, fill: false, pointRadius: 1, pointStyle: "circle" });
      }

      const cont = document.createElement("div");
      cont.style.cssText = "max-width: 100%; min-height: 170px; margin: 4px 0;";
      parent.appendChild(cont);

      this._viz.lineChart(cont, {
        type: "line",
        data: { labels, datasets },
        options: {
          responsive: true, maintainAspectRatio: true, aspectRatio: 2.4,
          scales: {
            y: { min: 0, max: 10, ticks: { stepSize: 2, color: "var(--text-muted)" }, grid: { color: grid }, title: { display: true, text: "Energy (0\u201310)", color: "var(--text-muted)" } },
            x: { ticks: { color: "var(--text-muted)", maxRotation: 0, autoSkip: true, maxTicksLimit: 12 }, grid: { display: false } },
          },
          plugins: {
            legend: { position: "bottom", labels: { color: "var(--text-muted)", boxWidth: 12, font: { size: 10 } } },
            tooltip: { callbacks: {} },
          },
        },
      }, {
        tag: "foundationsEnergyChart",
        fallback: () => note(parent, "Energy chart failed to render — see the table below."),
      });
      note(parent, "Dashed = predicted days (recent-average projection).");
    } catch (err) {
      console.error("[monthly-board:foundationsEnergyChart]", err);
      note(parent, "Energy chart failed to render — see the table below.");
    }
  }

  _renderSleepChart(parent, meta, foundations, chartsOK, note, weekLabels) {
    const row = foundations && foundations.sleep && Array.isArray(foundations.sleep.row) ? foundations.sleep.row : null;
    if (!row || !row.length) { note(parent, "Sleep: no per-day series this month."); return; }
    if (!chartsOK) { note(parent, "Sleep chart unavailable (no Charts plugin) — see the table below."); return; }

    try {
      const labels = row.map((r) => (r && r.date) ? r.date.slice(8, 10) : "");
      const values = row.map((r) => (r && typeof r.value === "number") ? r.value : null);
      const predictedFlags = row.map((r) => !!(r && r.predicted));
      const flat7 = labels.map(() => 7);
      const grid = "var(--background-modifier-border)";

      const datasets = [
        { type: "line", label: "7 h target", data: flat7, borderColor: "rgba(90,180,110,0.7)", borderWidth: 1.5, borderDash: [4, 4], pointRadius: 0, fill: false },
        { label: "Sleep h", data: values, borderColor: "rgba(120,100,190,0.85)", tension: 0.3, spanGaps: true, fill: false, pointRadius: 0, segment: { borderDash: (ctx) => (predictedFlags[ctx.p1.index] || predictedFlags[ctx.p0.index]) ? [5, 5] : undefined } },
      ];

      const cont = document.createElement("div");
      cont.style.cssText = "max-width: 100%; min-height: 170px; margin: 8px 0 2px 0;";
      parent.appendChild(cont);

      this._viz.lineChart(cont, {
        type: "line",
        data: { labels, datasets },
        options: {
          responsive: true, maintainAspectRatio: true, aspectRatio: 2.4,
          scales: {
            y: { beginAtZero: true, suggestedMax: 10, ticks: { stepSize: 2, color: "var(--text-muted)" }, grid: { color: grid }, title: { display: true, text: "Hours slept", color: "var(--text-muted)" } },
            x: { ticks: { color: "var(--text-muted)", maxRotation: 0, autoSkip: true, maxTicksLimit: 12 }, grid: { display: false } },
          },
          plugins: {
            legend: { position: "bottom", labels: { color: "var(--text-muted)", boxWidth: 12, font: { size: 10 } } },
          },
        },
      }, {
        tag: "sleepChart",
        fallback: () => note(parent, "Sleep chart failed to render — see the table below."),
      });
      note(parent, "Dashed = predicted nights (recent-average projection).");
    } catch (err) {
      console.error("[monthly-board:sleepChart]", err);
      note(parent, "Sleep chart failed to render — see the table below.");
    }
  }

  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550
  //  MONTH-OVER-MONTH — \u0394-vs-prior-month chips
  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550

  _deltaChips(comparison) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-wrap: wrap; gap: 6px; margin: 2px 0 10px 0; align-items: center;";

    const caption = document.createElement("span");
    caption.textContent = "vs last month";
    caption.style.cssText = "font-size: 0.8em; color: var(--text-muted); margin-right: 2px;";
    wrap.appendChild(caption);

    const d = comparison && comparison.deltas ? comparison.deltas : {};
    const specs = [
      { key: "energy", icon: "\uD83D\uDD0B", label: "energy", dp: 1, suffix: "" },
      { key: "sleep", icon: "\uD83D\uDCA4", label: "sleep", dp: 1, suffix: " h" },
      { key: "flowerG", icon: "\uD83C\uDF3F", label: "flower", dp: 1, suffix: " g" },
      { key: "regulation", icon: "\uD83E\uDDE0", label: "regulation", dp: 0, suffix: "" },
      { key: "panic", icon: "\uD83D\uDEA8", label: "panic", dp: 0, suffix: "" },
    ];

    let any = false;
    for (const spec of specs) {
      const dl = d[spec.key];
      if (!dl || !dl.comparable) continue;
      any = true;
      const arrow = dl.dir === "up" ? "\u2191" : dl.dir === "down" ? "\u2193" : "\u2192";
      let variant = "neutral";
      if (dl.dir !== "flat") {
        const isGoodMove = (dl.dir === "up") === !!dl.upIsGood;
        variant = isGoodMove ? "green" : "red";
      }
      const mag = Math.abs(dl.diff);
      const valTxt = (spec.dp === 0 ? Math.round(mag) : mag.toFixed(spec.dp)) + spec.suffix;
      wrap.appendChild(this._viz.badge(`${spec.icon} ${arrow} ${valTxt}`, variant));
    }
    if (!any) {
      const none = document.createElement("span");
      none.textContent = "no prior month data";
      none.style.cssText = "font-size: 0.8em; color: var(--text-faint); font-style: italic;";
      wrap.appendChild(none);
    } else if (comparison.priorMonthLabel) {
      const lbl = document.createElement("span");
      lbl.textContent = `(${comparison.priorMonthLabel})`;
      lbl.style.cssText = "font-size: 0.78em; color: var(--text-faint);";
      wrap.appendChild(lbl);
    }
    return wrap;
  }

  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550
  //  SUPPORTING TRACKERS — per-week card
  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550

  _intakeCard(intake, weekLabels) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-direction: column; gap: 10px; margin: 2px 0;";

    const weeklyItems = (intake && Array.isArray(intake.weeklyItems)) ? intake.weeklyItems : [];
    const hasAny = weeklyItems.some((wi) => wi.items && wi.items.length > 0);
    if (!hasAny) {
      const none = document.createElement("div");
      none.textContent = "No supporting tracker entries logged this month.";
      none.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
      wrap.appendChild(none);
      return wrap;
    }

    // Aggregate per-tracker totals across all weeks for the monthly summary.
    const agg = new Map();
    for (const wi of weeklyItems) {
      for (const it of (wi.items || [])) {
        if (!it || !it.hasData) continue;
        const cur = agg.get(it.key) || { icon: it.icon, label: it.label, unit: it.unit, dp: it.dp, total: 0, daysWithData: 0 };
        cur.total += it.total || 0;
        cur.daysWithData += it.daysWithData || 0;
        agg.set(it.key, cur);
      }
    }

    // Render per-tracker rows with per-week mini-bars.
    const trackers = Array.from(agg.values());
    for (let idx = 0; idx < trackers.length; idx++) {
      const tr = trackers[idx];
      const row = document.createElement("div");
      row.style.cssText = "display: grid; grid-template-columns: 9.5em 1fr auto; column-gap: 14px;"
        + " align-items: center; min-height: 30px; padding: 4px 0;"
        + (idx < trackers.length - 1 ? " border-bottom: 1px solid var(--background-modifier-border);" : "");

      const name = document.createElement("div");
      name.textContent = `${tr.icon} ${tr.label}`;
      name.style.cssText = "font-size: 0.9em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text-normal);";
      row.appendChild(name);

      // Per-week mini-bars for this tracker.
      const series = weeklyItems.map((wi) => {
        const it = (wi.items || []).find((x) => x && x.key === tr.key);
        return it ? it.total : 0;
      });
      const bars = this._viz.miniBars(series, { color: this._viz.intakeColour({ key: tr.key }) });
      const barWrap = document.createElement("div");
      barWrap.style.cssText = "display: flex; align-items: center; height: 100%; overflow: hidden;";
      barWrap.title = weekLabels.join(" \u2192 ");
      barWrap.appendChild(bars);
      row.appendChild(barWrap);

      const stat = document.createElement("div");
      stat.style.cssText = "text-align: right; white-space: nowrap; line-height: 1.15;";
      const primary = document.createElement("div");
      primary.style.cssText = "display: flex; align-items: baseline; justify-content: flex-end; gap: 4px;";
      const num = document.createElement("span");
      num.textContent = this._fmtStat(tr.total, tr.dp);
      num.style.cssText = "font-size: 1.05em; font-weight: 600; color: var(--text-normal);";
      primary.appendChild(num);
      if (tr.unit) {
        const unit = document.createElement("span");
        unit.textContent = tr.unit;
        unit.style.cssText = "font-size: 0.78em; color: var(--text-muted);";
        primary.appendChild(unit);
      }
      stat.appendChild(primary);

      if (tr.daysWithData > 0) {
        const sec = document.createElement("div");
        sec.textContent = `\u00B7 ${this._fmtStat(tr.total / tr.daysWithData, tr.dp)}/day`;
        sec.style.cssText = "font-size: 0.72em; color: var(--text-muted);";
        stat.appendChild(sec);
      }
      row.appendChild(stat);
      wrap.appendChild(row);
    }
    return wrap;
  }

  _fmtStat(n, dp) {
    const s = this._round(n, typeof dp === "number" ? dp : 1);
    if (s === "\u2014") return s;
    return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
  }

  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550
  //  MULTI-MONTH TRENDS — the KEY burnout detection panel
  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550

  _trendPanel(trends, chartsOK, note) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-direction: column; gap: 12px; margin: 2px 0;";

    const labels = Array.isArray(trends.monthLabels) ? trends.monthLabels : [];
    const slopeColour = (s) => s === "rising" ? "var(--color-red, #c84a4a)"
      : s === "falling" ? "var(--color-green, #4a8a3a)" : "var(--text-muted)";
    const arrowOf = (a) => a === "\u2197" ? "\u2197" : a === "\u2198" ? "\u2198" : "\u2192";

    // -- Energy trend (line chart if charts available, else mini-bars) --
    if (trends.energy) {
      const te = trends.energy;
      const row = document.createElement("div");
      row.style.cssText = "display: grid; grid-template-columns: 7em 1fr auto; column-gap: 12px; align-items: center; min-height: 28px;";
      const lbl = document.createElement("span");
      lbl.textContent = "\uD83D\uDD0B Energy";
      lbl.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
      row.appendChild(lbl);

      if (chartsOK) {
        const cont = document.createElement("div");
        cont.style.cssText = "min-height: 60px;";
        try {
          this._viz.lineChart(cont, {
            type: "line",
            data: { labels, datasets: [{ label: "Energy", data: te.monthlyAvgs, borderColor: "rgba(80,150,220,0.8)", backgroundColor: "rgba(80,150,220,0.1)", tension: 0.3, spanGaps: true, fill: true, pointRadius: 3 }] },
            options: {
              responsive: true, maintainAspectRatio: true, aspectRatio: 4,
              scales: { y: { min: 0, max: 10, ticks: { stepSize: 2, color: "var(--text-muted)" }, grid: { color: "var(--background-modifier-border)" } }, x: { ticks: { color: "var(--text-muted)", maxRotation: 0, font: { size: 9 } }, grid: { display: false } } },
              plugins: { legend: { display: false }, tooltip: {} },
            },
          }, { tag: "trendEnergy", fallback: () => {
            cont.textContent = "Chart unavailable";
            cont.style.cssText = "color: var(--text-muted); font-size: 0.8em;";
          } });
        } catch (_) { cont.textContent = "Chart unavailable"; }
        row.appendChild(cont);
      } else {
        const bars = this._viz.miniBars(te.monthlyAvgs, { color: "rgba(80,150,220,0.8)", max: 10 });
        const bw = document.createElement("div");
        bw.style.cssText = "display: flex; align-items: center; overflow: hidden;";
        bw.appendChild(bars);
        row.appendChild(bw);
      }

      const stat = document.createElement("span");
      const arrow = arrowOf(te.arrow);
      stat.innerHTML = `<span style="color:${slopeColour(te.slope === "falling" ? "rising" : te.slope === "rising" ? "falling" : "stable")}; font-weight:600;">${arrow}</span>`
        + (typeof te.volatility === "number" ? ` <span style="color:var(--text-muted); font-size:0.82em;">\u00B1${this._round(te.volatility, 1)}</span>` : "");
      stat.style.cssText = "text-align: right; white-space: nowrap; font-size: 0.82em;";
      row.appendChild(stat);
      wrap.appendChild(row);
    }

    // -- Sleep trend --
    if (trends.sleep) {
      const ts = trends.sleep;
      const row = document.createElement("div");
      row.style.cssText = "display: grid; grid-template-columns: 7em 1fr auto; column-gap: 12px; align-items: center; min-height: 28px;";
      const lbl = document.createElement("span");
      lbl.textContent = "\uD83D\uDCA4 Sleep";
      lbl.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
      row.appendChild(lbl);

      const bars = this._viz.miniBars(ts.monthlyAvgs, { color: "rgba(120,100,190,0.8)", max: 10 });
      const bw = document.createElement("div");
      bw.style.cssText = "display: flex; align-items: center; overflow: hidden;";
      bw.appendChild(bars);
      row.appendChild(bw);

      const stat = document.createElement("span");
      const arrow = arrowOf(ts.arrow);
      stat.innerHTML = `<span style="color:${slopeColour(ts.slope === "falling" ? "rising" : ts.slope === "rising" ? "falling" : "stable")}; font-weight:600;">${arrow}</span>`;
      stat.style.cssText = "text-align: right; white-space: nowrap; font-size: 0.82em;";
      row.appendChild(stat);
      wrap.appendChild(row);
    }

    // -- Capacity strain trend (higher = worse) --
    if (trends.capacity) {
      const tc = trends.capacity;
      const row = document.createElement("div");
      row.style.cssText = "display: grid; grid-template-columns: 7em 1fr auto; column-gap: 12px; align-items: center; min-height: 28px;";
      const lbl = document.createElement("span");
      lbl.textContent = "\uD83E\uDEAB Strain";
      lbl.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
      row.appendChild(lbl);

      const vals = tc.monthlyAvgs || [];
      const max = Math.max(0.1, ...vals.filter((v) => typeof v === "number"));
      const bars = this._viz.miniBars(vals, { color: "var(--color-orange, #c8763a)", max });
      const bw = document.createElement("div");
      bw.style.cssText = "display: flex; align-items: center; overflow: hidden;";
      bw.appendChild(bars);
      row.appendChild(bw);

      const stat = document.createElement("span");
      stat.innerHTML = `<span style="color:${slopeColour(tc.slope)}; font-weight:600;">${tc.slope}</span>`;
      stat.style.cssText = "text-align: right; white-space: nowrap; font-size: 0.82em;";
      row.appendChild(stat);
      wrap.appendChild(row);
    }

    // -- Cannabis flower trend --
    if (trends.cannabisFlower) {
      const tc = trends.cannabisFlower;
      const row = document.createElement("div");
      row.style.cssText = "display: grid; grid-template-columns: 7em 1fr auto; column-gap: 12px; align-items: center; min-height: 28px;";
      const lbl = document.createElement("span");
      lbl.textContent = "\uD83C\uDF3F Flower";
      lbl.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
      row.appendChild(lbl);

      const bars = this._viz.miniBars(tc.monthlyTotals, { color: "var(--color-green, #4a8a3a)" });
      const bw = document.createElement("div");
      bw.style.cssText = "display: flex; align-items: center; overflow: hidden;";
      bw.appendChild(bars);
      row.appendChild(bw);

      const stat = document.createElement("span");
      stat.innerHTML = `<span style="color:${slopeColour(tc.slope)}; font-weight:600;">${tc.slope}</span>`;
      stat.style.cssText = "text-align: right; white-space: nowrap; font-size: 0.82em;";
      row.appendChild(stat);
      wrap.appendChild(row);
    }

    // -- AuDHD strain trend --
    if (trends.audhdStrain) {
      const ta = trends.audhdStrain;
      const row = document.createElement("div");
      row.style.cssText = "display: grid; grid-template-columns: 7em 1fr auto; column-gap: 12px; align-items: center; min-height: 28px;";
      const lbl = document.createElement("span");
      lbl.textContent = "\uD83E\uDDE9 Strain";
      lbl.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
      row.appendChild(lbl);

      const bars = this._viz.miniBars(ta.monthlyTotals, { color: "var(--color-purple, #8b5cf6)" });
      const bw = document.createElement("div");
      bw.style.cssText = "display: flex; align-items: center; overflow: hidden;";
      bw.appendChild(bars);
      row.appendChild(bw);

      const stat = document.createElement("span");
      stat.innerHTML = `<span style="color:${slopeColour(ta.slope)}; font-weight:600;">${ta.slope}</span>`;
      stat.style.cssText = "text-align: right; white-space: nowrap; font-size: 0.82em;";
      row.appendChild(stat);
      wrap.appendChild(row);
    }

    // -- Regulation trend --
    if (trends.regulation) {
      const tr = trends.regulation;
      const row = document.createElement("div");
      row.style.cssText = "display: grid; grid-template-columns: 7em 1fr auto; column-gap: 12px; align-items: center; min-height: 28px;";
      const lbl = document.createElement("span");
      lbl.textContent = "\uD83E\uDDE0 Reg.";
      lbl.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
      row.appendChild(lbl);

      const bars = this._viz.miniBars(tr.monthlyTotals, { color: "var(--color-orange, #c8763a)" });
      const bw = document.createElement("div");
      bw.style.cssText = "display: flex; align-items: center; overflow: hidden;";
      bw.appendChild(bars);
      row.appendChild(bw);

      const stat = document.createElement("span");
      stat.innerHTML = `<span style="color:${slopeColour(tr.slope)}; font-weight:600;">${tr.slope}</span>`;
      stat.style.cssText = "text-align: right; white-space: nowrap; font-size: 0.82em;";
      row.appendChild(stat);
      wrap.appendChild(row);
    }

    const foot = document.createElement("div");
    foot.textContent = "Slope compares first and last month. Energy/sleep falling + strain rising = burnout risk.";
    foot.style.cssText = "color: var(--text-faint); font-size: 0.78em; margin-top: 2px;";
    wrap.appendChild(foot);
    return wrap;
  }

  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550
  //  AuDHD — domain \u00d7 valence panel
  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550

  _audhdPanel(a) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-direction: column; gap: 8px; margin: 2px 0;";

    const chips = document.createElement("div");
    chips.style.cssText = "display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 2px;";
    chips.appendChild(this._viz.badge(`Captured: ${a.total}`, "neutral"));
    chips.appendChild(this._viz.badge(`\uD83D\uDCAA Strength: ${a.strengthTotal}`, a.strengthTotal > 0 ? "green" : "neutral"));
    chips.appendChild(this._viz.badge(`\uD83C\uDF00 Strain: ${a.strainTotal}`, a.strainTotal > 0 ? "amber" : "neutral"));
    if (typeof a.intensityMean === "number") {
      chips.appendChild(this._viz.badge(`Intensity: ~${this._round(a.intensityMean, 1)}/5 (${a.intensityN})`, "neutral"));
    }
    wrap.appendChild(chips);

    const domains = Array.isArray(a.domains) ? a.domains : [];
    if (!domains.length) {
      const none = document.createElement("div");
      none.textContent = "No domain data captured.";
      none.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
      wrap.appendChild(none);
      return wrap;
    }

    const max = Math.max(1, Number(a.maxDomainCount) || 1);
    const GREEN = "var(--color-green, #4a8a3a)";
    const STRAIN = "var(--color-orange, #c8763a)";

    for (let i = 0; i < domains.length; i++) {
      const d = domains[i];
      const row = document.createElement("div");
      row.style.cssText = "display: grid; grid-template-columns: 9.5em 1fr auto; column-gap: 14px;"
        + " align-items: center; min-height: 30px; padding: 4px 0;"
        + (i < domains.length - 1 ? " border-bottom: 1px solid var(--background-modifier-border);" : "");

      const name = document.createElement("div");
      name.textContent = `${d.icon} ${d.domain}`;
      name.style.cssText = "font-size: 0.9em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text-normal);";
      row.appendChild(name);

      // Diverging bar: strain left, strength right.
      const diverge = document.createElement("div");
      diverge.style.cssText = "display: grid; grid-template-columns: 1fr 2px 1fr; align-items: center; height: 16px;";
      const leftCell = document.createElement("div");
      leftCell.style.cssText = "display: flex; justify-content: flex-end; height: 100%;";
      const strainBar = document.createElement("div");
      const strainPct = Math.round((d.strain / max) * 100);
      strainBar.style.cssText = `height: 100%; width: ${strainPct}%; background: ${STRAIN}; border-radius: 3px 0 0 3px;`;
      strainBar.title = `${d.strain} strain`;
      leftCell.appendChild(strainBar);
      const mid = document.createElement("div");
      mid.style.cssText = "height: 100%; background: var(--background-modifier-border);";
      const rightCell = document.createElement("div");
      rightCell.style.cssText = "display: flex; justify-content: flex-start; height: 100%;";
      const strengthBar = document.createElement("div");
      const strengthPct = Math.round((d.strength / max) * 100);
      strengthBar.style.cssText = `height: 100%; width: ${strengthPct}%; background: ${GREEN}; border-radius: 0 3px 3px 0;`;
      strengthBar.title = `${d.strength} strength`;
      rightCell.appendChild(strengthBar);
      diverge.appendChild(leftCell);
      diverge.appendChild(mid);
      diverge.appendChild(rightCell);
      row.appendChild(diverge);

      const stat = document.createElement("div");
      stat.style.cssText = "text-align: right; white-space: nowrap; line-height: 1.15; font-size: 0.82em;";
      const counts = document.createElement("div");
      counts.innerHTML = `<span style="color:${STRAIN};">${d.strain}\uD83C\uDF00</span> \u00B7 `
        + `<span style="color:${GREEN};">${d.strength}\uD83D\uDCAA</span>`;
      stat.appendChild(counts);
      if (typeof d.intensityMean === "number") {
        const inten = document.createElement("div");
        inten.textContent = `~${this._round(d.intensityMean, 1)}/5 (n=${d.intensityN})`;
        inten.style.cssText = "font-size: 0.85em; color: var(--text-muted);";
        stat.appendChild(inten);
      }
      row.appendChild(stat);

      wrap.appendChild(row);
    }

    const foot = document.createElement("div");
    foot.textContent = "\uD83C\uDF00 strain (left) vs \uD83D\uDCAA strength (right) \u2014 bars sized to the month's peak.";
    foot.style.cssText = "color: var(--text-faint); font-size: 0.78em; margin-top: 2px;";
    wrap.appendChild(foot);
    return wrap;
  }

  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550
  //  STATE & CAPACITY — per-week table
  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550

  _stateCapacityTable(meta, s, cap, weekLabels) {
    const block = document.createElement("div");
    block.style.cssText = "margin: 6px 0 2px 0; padding: 8px 10px; border-radius: 8px;"
      + " border-left: 3px solid var(--text-muted); background: var(--background-secondary);";

    const head = document.createElement("div");
    head.style.cssText = "display: flex; align-items: center; gap: 6px; font-size: 0.78em;"
      + " font-weight: 600; color: var(--text-muted); margin-bottom: 6px;";
    head.textContent = "State & capacity";
    const sub = document.createElement("span");
    sub.textContent = "\u2014 per-week averages and dominant bands";
    sub.style.cssText = "font-weight: 400; font-style: italic; opacity: 0.85;";
    head.appendChild(sub);
    block.appendChild(head);

    const weeks = Array.isArray(meta.weeks) ? meta.weeks : [];
    const nWeeks = weeks.length;
    const todayWeekIdx = (typeof this._todayWeekIdx === "number") ? this._todayWeekIdx : -1;

    const table = document.createElement("table");
    table.style.cssText = "border-collapse: separate; border-spacing: 4px; width: 100%; table-layout: fixed; font-size: 0.78em;";

    // Header row.
    const thead = document.createElement("thead");
    const htr = document.createElement("tr");
    const corner = document.createElement("th");
    corner.style.cssText = "text-align: left; padding: 2px 6px; font-weight: 600; width: 7em; color: var(--text-muted);";
    corner.textContent = "";
    htr.appendChild(corner);
    for (let i = 0; i < nWeeks; i++) {
      const th = document.createElement("th");
      const isToday = i === todayWeekIdx;
      th.style.cssText = "text-align: center; padding: 3px 2px; white-space: nowrap; font-weight: 600; border-radius: 5px;"
        + (isToday ? " background: rgba(80,150,220,0.10); outline: 1px solid var(--text-accent);" : "");
      th.textContent = weekLabels[i] || `Wk ${i + 1}`;
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");

    const buildRow = (label, cellFor) => {
      const tr = document.createElement("tr");
      const lbl = document.createElement("td");
      lbl.textContent = label;
      lbl.style.cssText = "padding: 2px 6px; white-space: nowrap; font-weight: 600; color: var(--text-muted);";
      tr.appendChild(lbl);
      for (let i = 0; i < nWeeks; i++) tr.appendChild(cellFor(i));
      tbody.appendChild(tr);
    };

    // Energy per-week row.
    if (s && s.energy && Array.isArray(s.energy.weeklyRow)) {
      buildRow("\uD83D\uDD0B Energy", (i) => {
        const wk = s.energy.weeklyRow[i] || {};
        const td = document.createElement("td");
        td.style.cssText = "text-align: center; padding: 5px 2px; border-radius: 5px;";
        if (wk.avg !== null && typeof wk.avg === "number") {
          td.textContent = this._round(wk.avg, 1);
          td.style.background = this._viz.scoreColour(wk.avg / 2);
          if (wk.avg / 2 >= 3) td.style.color = "#fff";
          td.title = `Wk ${weekLabels[i]}: ${this._round(wk.avg, 1)}/10 avg (${wk.n} reading${wk.n === 1 ? "" : "s"})`;
        } else {
          td.textContent = "\u00B7";
          td.style.color = "var(--text-faint)";
          td.title = "No energy data this week";
        }
        return td;
      });
    }

    // Inferred state dominant per-week.
    if (s && Array.isArray(s.inferred)) {
      buildRow("\u2248 Inferred", (i) => {
        const wk = s.inferred[i] || {};
        const td = document.createElement("td");
        td.style.cssText = "text-align: center; padding: 5px 2px; border-radius: 5px;";
        if (wk.avgScore !== null && typeof wk.avgScore === "number") {
          td.textContent = this._round(wk.avgScore, 1);
          td.style.background = this._viz.scoreColour(wk.avgScore);
          if (wk.avgScore >= 3) td.style.color = "#fff";
          const band = wk.dominant || "\u2014";
          td.title = `Wk ${weekLabels[i]}: ${band} band, avg ${this._round(wk.avgScore, 1)}/5 (${wk.n} day${wk.n === 1 ? "" : "s"})`;
        } else {
          td.textContent = "\u00B7";
          td.style.color = "var(--text-faint)";
          td.title = "No inferred state this week";
        }
        return td;
      });
    }

    // Logged state per-week.
    if (s && Array.isArray(s.logged)) {
      buildRow("\u25CF Logged", (i) => {
        const wk = s.logged[i] || {};
        const td = document.createElement("td");
        td.style.cssText = "text-align: center; padding: 5px 2px; border-radius: 5px;";
        if (wk.avgScore !== null && typeof wk.avgScore === "number") {
          td.textContent = this._round(wk.avgScore, 1);
          td.style.background = this._viz.scoreColour(wk.avgScore);
          if (wk.avgScore >= 3) td.style.color = "#fff";
          td.title = `Wk ${weekLabels[i]}: ${this._round(wk.avgScore, 1)}/5 logged (${wk.n} reading${wk.n === 1 ? "" : "s"})`;
        } else {
          td.textContent = "\u00B7";
          td.style.color = "var(--text-faint)";
          td.title = "No logged state this week";
        }
        return td;
      });
    }

    // Capacity per-week levels.
    if (cap && Array.isArray(cap.weeklyLevels)) {
      buildRow("\uD83E\uDEAB Capacity", (i) => {
        const wl = cap.weeklyLevels[i] || {};
        const td = document.createElement("td");
        td.style.cssText = "text-align: center; padding: 5px 2px; border-radius: 5px; font-size: 0.9em;";
        const lc = wl.levelCounts || {};
        const total = (lc.low || 0) + (lc.moderate || 0) + (lc.good || 0);
        if (total > 0) {
          // Pick the dominant level.
          const dom = lc.good >= lc.moderate && lc.good >= lc.low ? "good"
            : lc.moderate >= lc.low ? "moderate" : "low";
          const colours = {
            low: "rgba(200,74,74,0.9)",
            moderate: "rgba(214,178,58,0.85)",
            good: "rgba(74,138,58,0.8)",
          };
          td.textContent = dom;
          td.style.background = colours[dom] || "var(--background-secondary)";
          if (dom === "low") td.style.color = "#fff";
          td.title = `Wk ${weekLabels[i]}: ${lc.low || 0} low \u00B7 ${lc.moderate || 0} mod \u00B7 ${lc.good || 0} good`
            + (wl.avgStrain !== null ? ` (strain ${this._round(wl.avgStrain, 1)})` : "");
        } else {
          td.textContent = "\u00B7";
          td.style.color = "var(--text-faint)";
          td.title = "No capacity reads this week";
        }
        return td;
      });
    }

    table.appendChild(tbody);

    const scroll = document.createElement("div");
    scroll.style.cssText = "overflow-x: auto; -webkit-overflow-scrolling: touch; max-width: 100%;";
    scroll.appendChild(table);
    block.appendChild(scroll);
    return block;
  }

  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550
  //  CAPACITY — monthly summary + weekly strip + worst week
  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550

  _capacityDetail(meta, cap, weekLabels) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "margin: 4px 0 2px 0; padding: 8px 10px; border-radius: 8px;"
      + " border-left: 3px dashed var(--text-muted); background: var(--background-secondary);";

    const mark = this._viz.INFERRED_MARK;
    const head = document.createElement("div");
    head.style.cssText = "display: flex; align-items: center; gap: 6px; font-size: 0.78em;"
      + " font-weight: 600; color: var(--text-muted); margin-bottom: 6px;";
    head.textContent = `${mark} Capacity`;
    const sub = document.createElement("span");
    sub.textContent = "\u2014 derived from your logs, not measured";
    sub.style.cssText = "font-weight: 400; font-style: italic; opacity: 0.85;";
    head.appendChild(sub);
    wrap.appendChild(head);

    const LEVEL = {
      low:      { colour: "rgba(200,74,74,0.95)",  label: "low" },
      moderate: { colour: "rgba(214,178,58,0.9)",  label: "moderate" },
      good:     { colour: "rgba(74,138,58,0.85)",  label: "good" },
    };

    // Weekly capacity strip.
    const strip = document.createElement("div");
    strip.style.cssText = "display: flex; gap: 6px; margin-bottom: 8px; overflow-x: auto;";
    const weeklyLevels = Array.isArray(cap.weeklyLevels) ? cap.weeklyLevels : [];
    const todayWeekIdx = (typeof this._todayWeekIdx === "number") ? this._todayWeekIdx : -1;
    for (let i = 0; i < weeklyLevels.length; i++) {
      const wl = weeklyLevels[i];
      const lc = wl.levelCounts || {};
      const total = (lc.low || 0) + (lc.moderate || 0) + (lc.good || 0);
      const isToday = i === todayWeekIdx;
      const cell = document.createElement("div");
      cell.style.cssText = "border-radius: 6px; padding: 6px 8px; min-height: 56px; flex: 1; min-width: 60px;"
        + " display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;"
        + (isToday ? " outline: 2px solid var(--text-accent); outline-offset: -1px;" : "")
        + (total > 0 ? "" : " opacity: 0.55;");

      if (total > 0) {
        const dom = lc.good >= lc.moderate && lc.good >= lc.low ? "good"
          : lc.moderate >= lc.low ? "moderate" : "low";
        cell.style.color = dom === "low" ? "#fff" : "var(--text-normal)";
        cell.style.background = (LEVEL[dom] && LEVEL[dom].colour) || "var(--background-secondary)";
      } else {
        cell.style.background = "var(--background-secondary)";
        cell.style.border = "1px solid var(--background-modifier-border)";
      }

      const dayLbl = document.createElement("div");
      dayLbl.textContent = weekLabels[i] || `Wk ${i + 1}`;
      dayLbl.style.cssText = "font-size: 0.7em; font-weight: 600; opacity: 0.9;";
      cell.appendChild(dayLbl);

      const lvl = document.createElement("div");
      lvl.textContent = total > 0
        ? `${lc.low || 0}L \u00B7 ${lc.moderate || 0}M \u00B7 ${lc.good || 0}G`
        : "\u00B7";
      lvl.style.cssText = "font-size: 0.68em; font-weight: 700; margin-top: 3px; line-height: 1.1;";
      cell.appendChild(lvl);

      cell.title = `Wk ${weekLabels[i] || i + 1}: ${(lc.low || 0)} low \u00B7 ${(lc.moderate || 0)} moderate \u00B7 ${(lc.good || 0)} good`
        + (wl.avgStrain !== null ? ` (strain ${this._round(wl.avgStrain, 1)})` : "");

      strip.appendChild(cell);
    }
    wrap.appendChild(strip);

    // Monthly summary badges.
    const summary = document.createElement("div");
    summary.style.cssText = "font-size: 0.88em; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 6px;";
    if (typeof cap.monthlyAvgStrain === "number") {
      summary.appendChild(this._viz.badge(`${mark} avg strain ${this._round(cap.monthlyAvgStrain, 1)}`, cap.monthlyAvgStrain >= 2.5 ? "red" : cap.monthlyAvgStrain >= 1 ? "amber" : "green"));
    }
    const lc = cap.levelCounts || {};
    summary.appendChild(this._viz.badge(`\uD83D\uDDA5 low ${lc.low || 0} \u00B7 \uD83D\uDFE8 mod ${lc.moderate || 0} \u00B7 \uD83D\uDFE9 good ${lc.good || 0}`, "neutral"));
    wrap.appendChild(summary);

    // Worst week.
    if (cap.worstWeek) {
      const w = cap.worstWeek;
      const worstEl = document.createElement("div");
      worstEl.style.cssText = "font-size: 0.85em; line-height: 1.35; margin-bottom: 4px;";
      const wkLabel = this._weekLabel(w.start);
      const head2 = document.createElement("span");
      head2.textContent = `Hardest week: ${wkLabel} (strain ${this._round(w.avgStrain, 1)})`;
      head2.style.cssText = "font-weight: 600;";
      worstEl.appendChild(head2);
      const detail = document.createElement("div");
      const detailLc = w.levelCounts || {};
      detail.textContent = `${detailLc.low || 0} low \u00B7 ${detailLc.moderate || 0} moderate \u00B7 ${detailLc.good || 0} good`;
      detail.style.cssText = "color: var(--text-muted); margin-top: 2px;";
      worstEl.appendChild(detail);
      wrap.appendChild(worstEl);
    }

    wrap.appendChild(this._viz.legend({ inferredLabel: "inferred (derived)" }));

    const foot = document.createElement("div");
    foot.textContent = "Levels are inferred from sleep, morning state, prior-day load and self-care \u2014 go gentler on low weeks.";
    foot.style.cssText = "color: var(--text-faint); font-size: 0.78em; margin-top: 2px;";
    wrap.appendChild(foot);
    return wrap;
  }

  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550
  //  CANNABIS — month gauge + per-week bars
  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550

  _cannabisGauge(cn) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "margin: 4px 0 6px 0;";

    const cap = (typeof cn.flowerCap === "number" && cn.flowerCap > 0) ? cn.flowerCap : 60;
    const pct = (typeof cn.monthPct === "number") ? Math.max(0, Math.min(100, cn.monthPct))
      : Math.max(0, Math.min(100, (cn.flowerMonthG / cap) * 100));
    const fillColour = pct >= PARAMS.CANNABIS_CAP_HIGH_PCT ? "var(--color-red, #c84a4a)"
      : pct >= PARAMS.CANNABIS_CAP_LOW_PCT ? "var(--color-orange, #c8763a)"
      : "var(--color-green, #4a8a3a)";

    const top = document.createElement("div");
    top.style.cssText = "display: flex; justify-content: space-between; font-size: 0.85em; margin-bottom: 4px;";
    const left = document.createElement("span");
    left.innerHTML = `<strong>${this._esc(this._round(cn.flowerMonthG, 1))} g</strong> <span style="color:var(--text-muted);">of ${this._esc(String(cap))} g cap</span>`;
    const right = document.createElement("span");
    right.style.color = "var(--text-muted)";
    right.textContent = `${this._round(pct, 0)}%`;
    top.appendChild(left); top.appendChild(right);
    wrap.appendChild(top);

    const track = document.createElement("div");
    track.style.cssText = "position: relative; height: 22px; border-radius: 11px; background: var(--background-modifier-border); overflow: hidden;";
    const fill = document.createElement("div");
    fill.style.cssText = `height: 100%; width: ${pct}%; background: ${fillColour}; border-radius: 11px 0 0 11px; transition: width .3s;`;
    track.appendChild(fill);

    if (typeof cn.projected === "number" && cn.projected !== null) {
      const projPct = Math.max(0, Math.min(100, (cn.projected / cap) * 100));
      const marker = document.createElement("div");
      const overCap = cn.projected > cap;
      marker.title = `Projected month-end \u2248 ${this._round(cn.projected, 0)} g`;
      marker.style.cssText = `position: absolute; top: -2px; bottom: -2px; left: ${projPct}%; width: 0; `
        + `border-left: 2px dashed ${overCap ? "var(--color-red, #c84a4a)" : "var(--text-normal)"};`;
      track.appendChild(marker);
    }
    wrap.appendChild(track);

    const cap2 = document.createElement("div");
    cap2.style.cssText = "margin-top: 5px; font-size: 0.85em;";
    const paceColour = cn.pace === "over pace" ? "var(--color-red, #c84a4a)"
      : cn.pace === "on track" ? "var(--color-green, #4a8a3a)" : "var(--text-muted)";
    let txt = "";
    if (typeof cn.projected === "number" && cn.projected !== null) {
      txt = `Projected month-end \u2248 ${this._round(cn.projected, 0)} g \u2014 `;
    }
    cap2.innerHTML = `<span style="color:var(--text-muted);">${this._esc(txt)}</span>`
      + `<span style="color:${paceColour}; font-weight:600;">${this._esc(cn.pace || "n/a")}</span>`
      + ` <span style="color:var(--text-muted);">(dashed marker = projected position vs cap)</span>`;
    wrap.appendChild(cap2);
    return wrap;
  }

  _flowerBars(meta, cn, weekLabels) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; gap: 5px; align-items: end; margin: 10px 0 2px 0; min-height: 60px; overflow-x: auto;";
    const perWeek = Array.isArray(cn.perWeek) ? cn.perWeek : [];
    const vals = perWeek.map((wk) => (wk && typeof wk.flowerG === "number") ? wk.flowerG : 0);
    const max = Math.max(0.001, ...vals);

    for (let i = 0; i < perWeek.length; i++) {
      const wk = perWeek[i] || {};
      const v = (typeof wk.flowerG === "number") ? wk.flowerG : 0;
      const col = document.createElement("div");
      col.style.cssText = "display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 2px; min-width: 50px; flex: 1;";

      const bar = this._viz.miniBar(v || null, { color: "var(--color-green, #4a8a3a)", max, maxHeight: 42, width: "70%" });
      bar.title = v > 0 ? `${this._round(v, 2)} g (${wk.sessions} session${wk.sessions === 1 ? "" : "s"})` : "0 g";
      col.appendChild(bar);

      const lbl = document.createElement("div");
      lbl.textContent = weekLabels[i] || `Wk ${i + 1}`;
      lbl.style.cssText = "font-size: 0.66em; color: var(--text-muted);";
      col.appendChild(lbl);

      const num = document.createElement("div");
      num.textContent = v > 0 ? this._round(v, 1) : "0";
      num.style.cssText = "font-size: 0.66em; color: var(--text-muted);";
      col.appendChild(num);

      wrap.appendChild(col);
    }
    return wrap;
  }

  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550
  //  PER-WEEK TABLE
  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550

  _weekTable(meta, rows, weekLabels) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "overflow-x: auto; max-width: 100%; margin: 4px 0 2px 0; -webkit-overflow-scrolling: touch;";

    const table = document.createElement("table");
    table.style.cssText = "border-collapse: collapse; font-size: 0.82em; min-width: max-content;";

    const weeks = Array.isArray(meta.weeks) ? meta.weeks : [];
    const nWeeks = weeks.length;
    const todayWeekIdx = (typeof this._todayWeekIdx === "number") ? this._todayWeekIdx : -1;
    const STICKY = "position: sticky; left: 0; z-index: 1; background: var(--background-primary);";
    const TODAY_TINT = "background: rgba(80,150,220,0.10);";

    const head = document.createElement("thead");
    const htr = document.createElement("tr");
    const corner = document.createElement("th");
    corner.style.cssText = `text-align: left; padding: 3px 8px; border-bottom: 2px solid var(--background-modifier-border); ${STICKY}`;
    corner.textContent = "";
    htr.appendChild(corner);
    for (let i = 0; i < nWeeks; i++) {
      const th = document.createElement("th");
      const isToday = i === todayWeekIdx;
      th.style.cssText = "text-align: center; padding: 3px 7px; white-space: nowrap; font-weight: 600;"
        + (isToday
            ? " border-bottom: 2px solid var(--text-accent); " + TODAY_TINT
            : " border-bottom: 2px solid var(--background-modifier-border);");
      th.textContent = weekLabels[i] || `Wk ${i + 1}`;
      htr.appendChild(th);
    }
    head.appendChild(htr);
    table.appendChild(head);

    const tbody = document.createElement("tbody");
    for (const row of rows) {
      const tr = document.createElement("tr");
      tr.style.cssText = "border-bottom: 1px solid var(--background-modifier-border);";

      const lbl = document.createElement("td");
      lbl.textContent = row.label;
      lbl.style.cssText = `padding: 4px 8px; white-space: nowrap; font-weight: 500; ${STICKY}`;
      tr.appendChild(lbl);

      for (let i = 0; i < row.cells.length; i++) {
        const cell = row.cells[i];
        const td = document.createElement("td");
        td.textContent = cell.text;
        td.title = cell.title || "";
        let css = "padding: 4px 7px; text-align: center; white-space: nowrap;";
        if (cell.kind === "predicted") css += " font-style: italic; color: var(--text-muted);";
        else if (cell.kind === "pending") css += " color: var(--text-faint); opacity: 0.6;";
        if (i === todayWeekIdx) css += " " + TODAY_TINT;
        td.style.cssText = css;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550
  //  NARRATIVE + UTILITIES
  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550

  _narrative(data) {
    const parts = [];
    const s = data.state;
    if (s && s.energy && s.energy.monthlyAvg !== null) {
      const arrow = s.energy.arrow && s.energy.arrow !== "\u2192" ? ` ${s.energy.arrow}` : "";
      parts.push(`Energy ${this._round(s.energy.monthlyAvg, 1)}/10${arrow}`);
    }
    if (data.foundations && data.foundations.sleep && data.foundations.sleep.monthlyAvg !== null) {
      parts.push(`sleep ${this._round(data.foundations.sleep.monthlyAvg, 1)} h/night`);
    }
    if (data.cannabis) {
      const c = data.cannabis;
      const paceLabel = c.pace && c.pace !== "n/a" ? c.pace : this._round(c.flowerMonthG, 1) + " g";
      parts.push(`cannabis ${paceLabel}`);
    }
    if (data.events) {
      const bits = [];
      if (data.events.regulation.monthlyTotal) bits.push(`${data.events.regulation.monthlyTotal} regulation`);
      if (data.events.panic.monthlyTotal) bits.push(`${data.events.panic.monthlyTotal} panic`);
      if (bits.length) parts.push(bits.join(", "));
    }
    if (data.trends && data.trends.energy && data.trends.energy.slope === "falling") {
      parts.push("energy trending down");
    }
    if (!parts.length) return "Not enough logged this month to summarise yet.";
    return parts.join("  \u00B7  ") + ".";
  }

  // Friendly "3 Jun" label from a YYYY-MM-DD key.
  _weekLabel(iso) {
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return iso;
    const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                   "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const day = parseInt(m[3], 10);
    const mon = names[parseInt(m[2], 10) - 1] || m[2];
    return `${day} ${mon}`;
  }

  _round(n, dp) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "\u2014";
    const f = Math.pow(10, dp);
    return (Math.round(n * f) / f).toFixed(dp);
  }

  _esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  _sectionFail(root, name, err) {
    console.error(`[monthly-board:${name}]`, err);
    const div = document.createElement("div");
    div.textContent = `\u26A0 ${name} unavailable`;
    div.style.cssText = "margin: 6px 0; opacity: 0.6; font-size: 0.85em; font-style: italic;";
    root.appendChild(div);
  }

  _fail(container, msg, err) {
    const div = document.createElement("div");
    div.textContent = "\u26A0 " + msg + (err && err.message ? `: ${err.message}` : "");
    div.style.cssText = "color: var(--text-error); font-size: 0.9em; margin: 8px 0;";
    container.appendChild(div);
  }
}
