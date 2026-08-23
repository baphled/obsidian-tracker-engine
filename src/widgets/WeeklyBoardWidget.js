// @ts-nocheck
/**
 * WeeklyBoardWidget — a fully DYNAMIC, rendered weekly review.
 *
 * Renders ONE week's review LIVE as styled DOM, visually mirroring the Today
 * board's section-card idiom. Constructor injection for all dependencies —
 * no cJS() calls.
 *
 * Migrated from `widgets/weekly-board.js` (1658 lines).
 *
 * British English throughout.
 * @module
 */

import { PARAMS } from "../constants/params.js";

export class WeeklyBoardWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.weeklyReview - WeeklyReview-like (static buildData)
   * @param {Object} deps.viz - TrackerViz-like (static methods)
   * @param {Object} [deps.i18n] - LocalisationAdapter instance
   */
  constructor(deps) {
    /** @private */ this._review = deps.weeklyReview;
    /** @private */ this._viz = deps.viz;
    /** @private */ this._i18n = deps.i18n || null;
  }

  // Make a DOM element a mobile-safe click-through to a given day's Day lens.
  _makeDayClickable(el, iso) {
    if (!this._onDayClick || !el || !iso) return;
    el.style.cursor = "pointer";
    if (!el.title) el.title = this._t('weekly_board.day_clickable');
    el.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      try { this._onDayClick(iso); } catch (err) { console.error("[weekly-board:onDayClick]", err); }
    });
  }

  async render(dv, container, opts) {
    opts = opts || {};
    // Null-safe i18n: prefer opts-level, fall back to constructor-injected, then identity.
    const i18n = opts.i18n || this._i18n;
    const t = i18n && typeof i18n.t === 'function' ? i18n.t.bind(i18n) : (k) => k;
    this._t = t;

    // ── Click-through callback.
    this._onDayClick = (typeof opts.onDayClick === "function") ? opts.onDayClick : null;

    // ── Resolve the target week.
    const weekStartISO = (typeof opts.weekStartISO === "string"
      && /^\d{4}-\d{2}-\d{2}$/.test(opts.weekStartISO))
      ? opts.weekStartISO
      : null;

    let data;
    try {
      data = await this._review.buildData(dv, weekStartISO ? { weekAnchorISO: weekStartISO } : {});
    } catch (err) {
      console.error("[weekly-board:buildData]", err);
      this._fail(container, "Weekly review data could not be built", err);
      return;
    }
    if (!data || !data.meta) {
      this._fail(container, "Weekly review returned no data", null);
      return;
    }

    const meta = data.meta;
    const chartsOK = (this._viz && typeof this._viz.hasCharts === "function")
      ? this._viz.hasCharts()
      : false;

    const todayIdx = (meta.isCurrentWeek && Array.isArray(meta.days))
      ? meta.days.indexOf(meta.realTodayISO)
      : -1;
    this._todayIdx = todayIdx;

    const TONES = {
      foundation: { accent: "var(--text-accent)", width: "4px", tint: "rgba(255, 200, 100, 0.04)" },
      state:      { accent: "var(--text-muted)", width: "3px", tint: "var(--background-secondary)" },
      clinical:   { accent: "var(--color-green, #4a8a3a)", width: "5px", tint: "rgba(74, 138, 58, 0.05)" },
      events:     { accent: "var(--color-orange, #c8763a)", width: "3px", tint: "transparent" },
    };
    const card = (titleText, subtitle, tone) => {
      const t = TONES[tone] || TONES.foundation;
      const w = document.createElement("div");
      w.style.cssText = `margin: 12px 0; padding: 12px 16px; border-radius: 8px; background: ${t.tint}; border-left: ${t.width} solid ${t.accent}; max-width: 100%;`;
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
    const isComplete = meta.todayISO >= meta.weekEndISO;

    // ═══ Header — week label + live/complete framing + one-line narrative ═══════
    try {
      const header = document.createElement("div");
      header.style.cssText = "padding: 10px 16px; margin: 4px 0 12px 0; background: var(--background-secondary); border-left: 3px solid var(--text-accent); border-radius: 6px;";
      const title = document.createElement("div");
      title.style.cssText = "font-weight: 700; font-size: 1.05em;";
      title.textContent = t('weekly_board.header_week', { label: meta.weekLabel });
      header.appendChild(title);

      const sub = document.createElement("div");
      sub.style.cssText = "color: var(--text-muted); font-size: 0.85em; margin-top: 2px;";
      if (isComplete) {
        sub.textContent = t('weekly_board.header_complete');
      } else {
        const cad = data.cadence;
        const left = cad ? `${cad.daysToClose} day${cad.daysToClose === 1 ? "" : "s"} to go (${cad.daysElapsed}/7 elapsed)` : "in progress";
        sub.textContent = t('weekly_board.header_live', { remaining: left });
      }
      header.appendChild(sub);

      const narr = document.createElement("div");
      narr.style.cssText = "margin-top: 6px; font-style: italic;";
      narr.textContent = this._narrative(data);
      header.appendChild(narr);

      if (!chartsOK) {
        const warn = document.createElement("div");
        warn.style.cssText = "margin-top: 6px; font-size: 0.78em; color: var(--text-muted);";
        warn.textContent = t('weekly_board.charts_unavailable');
        header.appendChild(warn);
      }
      root.appendChild(header);
    } catch (err) { this._sectionFail(root, "Header", err); }

    // ═══ 1. 🏛 Foundations — sleep BAR chart + energy LINE chart + trend delta ══
    try {
      const f = data.foundations;
      const s = data.state;
      const c = card(t('weekly_board.section_foundations'), t('weekly_board.section_foundations_sub'), "foundation");
      if (!f) {
        note(c, t('weekly_board.no_foundations'));
      } else {
        if (s && s.energy && s.energy.trend) {
          const t = s.energy.trend;
          const cap = document.createElement("div");
          const arrow = t.arrow || "→";
          const arrowColour = arrow === "↗" ? "var(--color-green, #4a8a3a)"
            : arrow === "↘" ? "var(--color-red, #c84a4a)" : "var(--text-muted)";
          cap.style.cssText = "margin: 0 0 8px 0; font-size: 0.92em;";
          cap.innerHTML = `<strong>🔋 Energy ${this._round(t.avg, 1)}/10</strong> `
            + `<span style="color:${arrowColour}; font-weight:600;">${arrow}</span>`
            + (t.comparison ? ` <span style="color:var(--text-muted);">${this._esc(t.comparison)} vs last week</span>` : "")
            + ` <span style="color:var(--text-muted); font-size:0.85em;">· ${t.days}/7 days logged</span>`;
          c.appendChild(cap);
        }

        if (data.comparison) {
          c.appendChild(this._deltaChips(data.comparison));
        }

        this._renderEnergyChart(c, meta, s, chartsOK, note, data.comparison);
        this._renderSleepChart(c, meta, f, chartsOK, note, data.comparison);
        this._sparkSummary(c, meta, data);

        const det = details("Show per-day table (sleep + completion strips)", !isComplete);
        const rows = [];
        rows.push(this._numRow("💤 Sleep h", f.sleep.row, 1));
        if (s && s.energy) rows.push(this._numRow("🔋 Energy", s.energy.row, 1));
        for (const comp of f.completion) {
          rows.push(this._stripRow(comp.shortLabel || comp.label, comp.strip));
        }
        det.appendChild(this._dayTable(meta, rows));
        if (f.sleep.predBasis) {
          note(det, t('weekly_board.table_sleep_note', { n: f.sleep.predBasis.n, avg: this._round(f.sleep.predBasis.avg, 1) }));
        }
        note(det, t('weekly_board.table_completion_legend'));
        const tally = f.completion.map((x) => `${x.label} ${x.days}/7`).join("   ·   ");
        note(det, tally);
        c.appendChild(det);
      }
      root.appendChild(c);
    } catch (err) { this._sectionFail(root, "Foundations", err); }

    // ═══ 2. 🎯 State sensors — LOGGED vs INFERRED state heatmaps + self-care/burn ═
    try {
      const s = data.state;
      const cap = data.capacity;
      const c = card(t('weekly_board.section_state'), t('weekly_board.section_state_sub'), "state");
      if (!s) {
        note(c, t('weekly_board.no_state'));
      } else {
        if (s.inferred || s.logged || cap) {
          c.appendChild(this._stateCapacityTable(meta, s, cap));
          note(c, t('weekly_board.state_legend'));
        } else {
          note(c, t('weekly_board.no_state_readings'));
        }

        const list = document.createElement("div");
        list.style.cssText = "margin-top: 10px; font-size: 0.9em; display: flex; flex-direction: column; gap: 3px;";
        const li = (txt) => { const d = document.createElement("div"); d.textContent = txt; list.appendChild(d); };
        const tally = (row) => {
          let calm = 0, edge = 0, hard = 0, worst = null, worstScore = -1;
          for (const r of (row || [])) {
            if (!r || r.kind !== "actual" || typeof r.score !== "number") continue;
            if (r.score <= 1) calm++; else if (r.score <= 2) edge++; else hard++;
            if (r.score > worstScore) { worstScore = r.score; worst = r.label; }
          }
          return { calm, edge, hard, worst, n: calm + edge + hard };
        };
        if (s.logged) {
          const t = tally(s.logged);
          if (t.n > 0) {
            li(this._t('weekly_board.logged_state', { calm: t.calm, edge: t.edge, hard: t.hard, worst: t.worst ? " · worst: " + t.worst : "" }) + ` (${t.n} day${t.n === 1 ? "" : "s"} logged)`);
          } else {
            li(this._t('weekly_board.no_logged_state'));
          }
        }
        if (s.inferred) {
          const t = tally(s.inferred);
          li(this._t('weekly_board.inferred_state', { calm: t.calm, edge: t.edge, hard: t.hard, worst: t.worst ? " · worst: " + t.worst : "" }));
        }
        c.appendChild(list);
      }
      root.appendChild(c);
    } catch (err) { this._sectionFail(root, "State sensors", err); }

    // ═══ 3. 🌿 Cannabis — cap GAUGE + projected marker + per-day mini-bars ══════
    try {
      const cn = data.cannabis;
      if (cn) {
        const cap = (typeof cn.flowerCap === "number" && cn.flowerCap > 0) ? cn.flowerCap : 60;
        const monthPct = (typeof cn.monthPct === "number" && Number.isFinite(cn.monthPct))
          ? cn.monthPct
          : (typeof cn.flowerMonthG === "number" && Number.isFinite(cn.flowerMonthG) ? (cn.flowerMonthG / cap) * 100 : null);
        const pace = (typeof cn.pace === "string" && cn.pace.trim()) ? cn.pace : "n/a";
        const c = card(t('weekly_board.section_cannabis'), t('weekly_board.section_cannabis_sub', { cap }), "clinical");
        c.appendChild(this._cannabisGauge(cn));
        c.appendChild(this._flowerBars(meta, cn));

        const list = document.createElement("div");
        list.style.cssText = "margin-top: 10px; font-size: 0.9em; display: flex; flex-direction: column; gap: 3px;";
        const li = (txt) => { const d = document.createElement("div"); d.textContent = txt; list.appendChild(d); };
        li(t('weekly_board.week_flower', { flower: this._round(cn.flowerWeekG, 2), sessions: cn.weekSessions }));
        li(t('weekly_board.month_to_date', { used: this._round(cn.flowerMonthG, 2), cap, pct: monthPct !== null ? this._round(monthPct, 0) : "" }));
        if (cn.projected !== null) {
          li(t('weekly_board.projected_end', { projected: this._round(cn.projected, 0), pace, cap }));
        }
        c.appendChild(list);
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Cannabis", err); }

    // ═══ 3b. 🧩 AuDHD — domain × valence (strength vs strain) + intensity ═══════
    try {
      if (data.audhd) {
        const c = card(t('weekly_board.section_audhd'), t('weekly_board.section_audhd_sub'), "state");
        c.appendChild(this._audhdPanel(data.audhd));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "AuDHD", err); }

    // ═══ 3c. 🪫 Capacity detail — the weekly summary + the hardest day ("why") ══
    try {
      if (data.capacity) {
        const c = card(t('weekly_board.section_capacity'), t('weekly_board.section_capacity_sub'), "state");
        c.appendChild(this._capacityDetail(meta, data.capacity));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Capacity", err); }

    // ═══ 4. ⚡ Events / progress — meters + mini-bar summary + badge chips ═══════
    try {
      const e = data.events;
      const s = data.state;
      const c = card(t('weekly_board.section_events'), t('weekly_board.section_events_sub'), "events");

      if (s) {
        const meters = document.createElement("div");
        meters.style.cssText = "display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px;";
        meters.appendChild(this._viz.meter(t('weekly_board.self_care_meter'), s.selfCare.daysSoFar, s.selfCare.target, { color: "var(--color-green, #4a8a3a)" }));
        meters.appendChild(this._viz.meter(t('weekly_board.burn_meter'), s.burn.daysSoFar, s.burn.target, { color: "var(--color-orange, #c8763a)" }));
        c.appendChild(meters);
      }

      if (e) {
        const chips = document.createElement("div");
        chips.style.cssText = "display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 6px;";
        const suffix = t(e.complete ? 'weekly_board.count_suffix_complete' : 'weekly_board.count_suffix_so_far');
        chips.appendChild(this._viz.badge(t('weekly_board.regulation_badge', { count: e.regulation.countSoFar, suffix }),
          e.regulation.countSoFar > 0 ? "amber" : "neutral"));
        chips.appendChild(this._viz.badge(t('weekly_board.panic_badge', { count: e.panic.countSoFar, suffix }),
          e.panic.countSoFar > 0 ? "red" : "green"));
        c.appendChild(chips);
        if (!e.complete) note(c, "Event counts are the count so far, not a week total — they are never predicted.");
      } else {
        note(c, t('weekly_board.no_events'));
      }
      root.appendChild(c);
    } catch (err) { this._sectionFail(root, "Events & progress", err); }

    // ═══ 5. 💧 Supporting trackers — compact weekly totals + sparklines ═════════
    try {
      if (data.intake && Array.isArray(data.intake.items) && data.intake.items.some((it) => it && it.hasData)) {
        const c = card(t('weekly_board.section_supporting'), t('weekly_board.section_supporting_sub'), "state");
        c.appendChild(this._intakeCard(data.intake));
        note(c, t('weekly_board.supporting_trackers_note'));
        if (data.observation) this._observationBlock(c, data.observation);
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Supporting trackers", err); }

    // ═══ 6. 🔗 What drove this week — correlations (surfaced, min-N gated) ═══════
    try {
      if (data.correlations) {
        const c = card(t('weekly_board.section_correlations'), t('weekly_board.section_correlations_sub'), "events");
        c.appendChild(this._correlationsPanel(data.correlations));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Correlations", err); }

    if (data.insight) {
      const tip = document.createElement("div");
      tip.style.cssText = "margin: 12px 0 4px 0; padding: 10px 14px; border-radius: 6px; background: rgba(74,138,58,0.06); border-left: 3px solid var(--color-green, #4a8a3a); font-size: 0.9em;";
      tip.textContent = "💡 " + data.insight;
      root.appendChild(tip);
    }

    container.appendChild(root);
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  GROUP 1 — charts (energy line + sleep bar)
  // ════════════════════════════════════════════════════════════════════════════

  _renderEnergyChart(parent, meta, state, chartsOK, note, comparison) {
    const row = state && state.energy && Array.isArray(state.energy.row) ? state.energy.row : null;
    if (!row || !row.length) { note(parent, "Energy: no per-day series this week."); return; }

    if (!chartsOK) { note(parent, "Energy chart unavailable (no Charts plugin) — see the mini-bar summary + table below."); return; }

    try {
      const labels = meta.dow.map((d, i) => `${d} ${meta.dom[i]}`);
      const actual = row.map((r) => (r && !r.predicted && typeof r.value === "number") ? r.value : null);
      const predicted = row.map((r) => (r && r.predicted && typeof r.value === "number") ? r.value : null);
      let lastActualIdx = -1;
      for (let i = 0; i < actual.length; i++) if (actual[i] !== null) lastActualIdx = i;
      if (lastActualIdx >= 0 && predicted[lastActualIdx] === null && actual[lastActualIdx] !== null) {
        predicted[lastActualIdx] = actual[lastActualIdx];
      }
      const flat = (y) => labels.map(() => y);
      const grid = "var(--background-modifier-border)";

      const lastWeek = (comparison && Array.isArray(comparison.energyRow)) ? comparison.energyRow : null;

      const datasets = [
        { label: this._t('weekly_board.chart_energy_actual'), data: actual, borderColor: "rgba(80,150,220,1)", backgroundColor: "rgba(80,150,220,0.15)", tension: 0.3, spanGaps: false, fill: false, pointRadius: 3 },
        { label: this._t('weekly_board.chart_energy_predicted'), data: predicted, borderColor: "rgba(80,150,220,0.75)", borderDash: [5, 5], tension: 0.3, spanGaps: true, fill: false, pointRadius: 2, pointStyle: "circle" },
      ];
      if (lastWeek && lastWeek.some((v) => typeof v === "number")) {
        datasets.push({ label: this._t('weekly_board.chart_energy_last_week'), data: lastWeek, borderColor: "rgba(80,150,220,0.28)", borderWidth: 1.5, borderDash: [2, 4], tension: 0.3, spanGaps: true, fill: false, pointRadius: 0 });
      }
      datasets.push(
        { label: this._t('weekly_board.chart_steady'), data: flat(5), borderColor: "rgba(120,180,120,0.4)", borderWidth: 1, pointRadius: 0, fill: false, borderDash: [2, 3] },
        { label: this._t('weekly_board.chart_low'), data: flat(3), borderColor: "rgba(210,150,90,0.4)", borderWidth: 1, pointRadius: 0, fill: false, borderDash: [2, 3] },
      );

      const cont = document.createElement("div");
      cont.style.cssText = "max-width: 100%; min-height: 200px; margin: 4px 0;";
      parent.appendChild(cont);

      this._viz.lineChart(cont, {
        type: "line",
        data: { labels, datasets },
        options: {
          responsive: true, maintainAspectRatio: true, aspectRatio: 2.4,
          scales: {
            y: { min: 0, max: 10, ticks: { stepSize: 2, color: "var(--text-muted)" }, grid: { color: grid }, title: { display: true, text: this._t('weekly_board.chart_energy_unit'), color: "var(--text-muted)" } },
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
      console.error("[weekly-board:energyChart]", err);
      note(parent, "Energy chart failed to render — see the table below.");
    }
  }

  _renderSleepChart(parent, meta, foundations, chartsOK, note, comparison) {
    const row = foundations && foundations.sleep && Array.isArray(foundations.sleep.row) ? foundations.sleep.row : null;
    if (!row || !row.length) { note(parent, "Sleep: no per-day series this week."); return; }
    if (!chartsOK) { note(parent, "Sleep chart unavailable (no Charts plugin) — see the table below."); return; }

    try {
      const labels = meta.dow.map((d, i) => `${d} ${meta.dom[i]}`);
      const values = row.map((r) => (r && typeof r.value === "number") ? r.value : null);
      const barColours = row.map((r) => (r && r.predicted)
        ? "rgba(140,120,200,0.35)"
        : "rgba(120,100,190,0.85)");
      const flat7 = labels.map(() => 7);
      const grid = "var(--background-modifier-border)";

      const lastWeek = (comparison && Array.isArray(comparison.sleepRow)) ? comparison.sleepRow : null;

      const datasets = [
        { type: "line", label: this._t('weekly_board.chart_7h_target'), data: flat7, borderColor: "rgba(90,180,110,0.7)", borderWidth: 1.5, borderDash: [4, 4], pointRadius: 0, fill: false },
      ];
      if (lastWeek && lastWeek.some((v) => typeof v === "number")) {
        datasets.push({ type: "line", label: this._t('weekly_board.chart_sleep_last_week'), data: lastWeek, borderColor: "rgba(140,120,200,0.30)", borderWidth: 1.5, borderDash: [2, 4], pointRadius: 0, spanGaps: true, fill: false });
      }
      datasets.push(
        { label: this._t('weekly_board.chart_sleep_h'), data: values, backgroundColor: barColours, borderColor: barColours, borderWidth: 1, borderRadius: 3 },
      );

      const cont = document.createElement("div");
      cont.style.cssText = "max-width: 100%; min-height: 190px; margin: 8px 0 2px 0;";
      parent.appendChild(cont);

      this._viz.barChart(cont, {
        type: "bar",
        data: { labels, datasets },
        options: {
          responsive: true, maintainAspectRatio: true, aspectRatio: 2.4,
          scales: {
            y: { beginAtZero: true, suggestedMax: 10, ticks: { stepSize: 2, color: "var(--text-muted)" }, grid: { color: grid }, title: { display: true, text: this._t('weekly_board.chart_sleep_unit'), color: "var(--text-muted)" } },
            x: { ticks: { color: "var(--text-muted)", maxRotation: 0 }, grid: { display: false } },
          },
          plugins: {
            legend: { position: "bottom", labels: { color: "var(--text-muted)", boxWidth: 12, font: { size: 10 } } },
          },
        },
      }, {
        tag: "sleepChart",
        fallback: () => note(parent, "Sleep chart failed to render — see the table below."),
      });
      note(parent, this._t('weekly_board.chart_sleep_note'));
    } catch (err) {
      console.error("[weekly-board:sleepChart]", err);
      note(parent, "Sleep chart failed to render — see the table below.");
    }
  }

  _sparkSummary(parent, meta, data) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "margin: 8px 0 2px 0; font-size: 0.9em; display: flex; flex-direction: column; gap: 4px;";
    const line = (label, vals, max, suffix, color, inferred) => {
      const d = document.createElement("div");
      d.style.cssText = "display: grid; grid-template-columns: 6.5em 1fr auto; column-gap: 12px;"
        + " align-items: center; min-height: 22px; white-space: nowrap;";

      const lbl = document.createElement("span");
      lbl.textContent = label;
      lbl.style.cssText = "color: var(--text-muted);";
      d.appendChild(lbl);

      const bars = this._viz.miniBars(vals, { color, max, inferred });
      const barWrap = document.createElement("div");
      barWrap.style.cssText = "display: flex; align-items: center; height: 100%; overflow: hidden;";
      barWrap.title = "Mon → Sun";
      barWrap.appendChild(bars);
      d.appendChild(barWrap);

      if (suffix) {
        const suf = document.createElement("span");
        suf.textContent = suffix;
        suf.style.cssText = "color: var(--text-muted); font-size: 0.85em; text-align: right;";
        d.appendChild(suf);
      } else {
        d.appendChild(document.createElement("span"));
      }
      wrap.appendChild(d);
    };
    const C = this._viz.summaryColour();
    const s = data.state, f = data.foundations, cn = data.cannabis;
    const infOf = (row) => row.map((r) => !!(r && r.predicted));
    let anyInferred = false;
    if (s && s.energy && s.energy.row) {
      const vals = s.energy.row.map((r) => (r && typeof r.value === "number") ? r.value : null);
      const inf = infOf(s.energy.row); anyInferred = anyInferred || inf.some(Boolean);
      line("🔋 Energy", vals, 10, "(0–10)", C.energy, inf);
    }
    if (f && f.sleep && f.sleep.row) {
      const vals = f.sleep.row.map((r) => (r && typeof r.value === "number") ? r.value : null);
      const inf = infOf(f.sleep.row); anyInferred = anyInferred || inf.some(Boolean);
      line("💤 Sleep", vals, 10, "h", C.sleep, inf);
    }
    if (cn && cn.row) {
      const vals = cn.row.map((r) => (r && typeof r.value === "number") ? r.value : null);
      const max = Math.max(0.5, ...vals.filter((v) => typeof v === "number"));
      const inf = infOf(cn.row); anyInferred = anyInferred || inf.some(Boolean);
      line("🌿 Flower", vals, max, "g/day", C.cannabis, inf);
    }
    if (anyInferred) wrap.appendChild(this._viz.legend());
    parent.appendChild(wrap);
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  WEEK-OVER-WEEK — Δ-vs-last-week chips (feature 2)
  // ════════════════════════════════════════════════════════════════════════════

  _deltaChips(comparison) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-wrap: wrap; gap: 6px; margin: 2px 0 10px 0; align-items: center;";

    const caption = document.createElement("span");
    caption.textContent = this._t('weekly_board.vs_last_week');
    caption.style.cssText = "font-size: 0.8em; color: var(--text-muted); margin-right: 2px;";
    wrap.appendChild(caption);

    const d = comparison && comparison.deltas ? comparison.deltas : {};
    const specs = [
      { key: "energy", icon: "🔋", label: "energy", dp: 1, suffix: "" },
      { key: "sleep", icon: "💤", label: "sleep", dp: 1, suffix: " h" },
      { key: "flowerG", icon: "🌿", label: "flower", dp: 1, suffix: " g" },
      { key: "regulation", icon: "🧠", label: "regulation", dp: 0, suffix: "" },
      { key: "panic", icon: "🚨", label: "panic", dp: 0, suffix: "" },
    ];

    let any = false;
    for (const spec of specs) {
      const dl = d[spec.key];
      if (!dl || !dl.comparable) continue;
      any = true;
      const arrow = dl.dir === "up" ? "↑" : dl.dir === "down" ? "↓" : "→";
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
      none.textContent = this._t('weekly_board.no_prior_week');
      none.style.cssText = "font-size: 0.8em; color: var(--text-faint); font-style: italic;";
      wrap.appendChild(none);
    } else if (comparison.priorWeekLabel) {
      const lbl = document.createElement("span");
      lbl.textContent = `(${comparison.priorWeekLabel})`;
      lbl.style.cssText = "font-size: 0.78em; color: var(--text-faint);";
      wrap.appendChild(lbl);
    }
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  SUPPORTING TRACKERS — compact weekly card (feature 3)
  // ════════════════════════════════════════════════════════════════════════════

  _intakeCard(intake) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-direction: column; gap: 8px; margin: 2px 0;";

    const items = (intake && Array.isArray(intake.items)) ? intake.items.filter((it) => it && it.hasData) : [];
    if (!items.length) {
      const none = document.createElement("div");
      none.textContent = this._t('weekly_board.no_supporting_entries');
      none.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
      wrap.appendChild(none);
      return wrap;
    }

    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const row = document.createElement("div");
      row.style.cssText = "display: grid; grid-template-columns: 9.5em 1fr auto; column-gap: 14px;"
        + " align-items: center; min-height: 30px; padding: 4px 0;"
        + (idx < items.length - 1 ? " border-bottom: 1px solid var(--background-modifier-border);" : "");

      const name = document.createElement("div");
      name.textContent = `${it.icon} ${it.label}`;
      name.style.cssText = "font-size: 0.9em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text-normal);";
      row.appendChild(name);

      const series = Array.isArray(it.series) ? it.series : [];
      const bars = this._viz.miniBars(series, { color: this._viz.intakeColour(it) });
      const barWrap = document.createElement("div");
      barWrap.style.cssText = "display: flex; align-items: center; height: 100%; overflow: hidden;";
      barWrap.title = "Mon → Sun";
      barWrap.appendChild(bars);
      row.appendChild(barWrap);

      const stat = document.createElement("div");
      stat.style.cssText = "text-align: right; white-space: nowrap; line-height: 1.15;";

      const primary = document.createElement("div");
      primary.style.cssText = "display: flex; align-items: baseline; justify-content: flex-end; gap: 4px;";
      const num = document.createElement("span");
      num.textContent = this._fmtStat(it.total, it.dp);
      num.style.cssText = "font-size: 1.05em; font-weight: 600; color: var(--text-normal);";
      primary.appendChild(num);
      if (it.unit) {
        const unit = document.createElement("span");
        unit.textContent = it.unit;
        unit.style.cssText = "font-size: 0.78em; color: var(--text-muted);";
        primary.appendChild(unit);
      }
      stat.appendChild(primary);

      if (typeof it.avgPerActiveDay === "number") {
        const sec = document.createElement("div");
        sec.textContent = `· ${this._fmtStat(it.avgPerActiveDay, it.dp)}/day`;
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
    if (s === "—") return s;
    return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  CORRELATIONS — "what drove this week" panel (feature 4)
  // ════════════════════════════════════════════════════════════════════════════

  _correlationsPanel(corr) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-direction: column; gap: 8px; margin: 2px 0;";

    const findings = (corr && Array.isArray(corr.findings)) ? corr.findings : [];
    if (!findings.length) {
      const none = document.createElement("div");
      none.style.cssText = "color: var(--text-muted); font-size: 0.85em; font-style: italic;";
      const need = corr && typeof corr.minPairs === "number" ? corr.minPairs : 3;
      const got = corr && typeof corr.cannabisDayCount === "number" ? corr.cannabisDayCount : 0;
      none.textContent = this._t('weekly_board.no_correlations', { min: need, got: got });
      wrap.appendChild(none);
      return wrap;
    }

    const dirColour = (f) => {
      if (f.direction === "more" || f.direction === "higher") return "var(--color-green, #4a8a3a)";
      if (f.direction === "less" || f.direction === "lower") return "var(--color-orange, #c8763a)";
      return "var(--text-muted)";
    };

    for (const f of findings) {
      const row = document.createElement("div");
      row.style.cssText = "font-size: 0.88em; line-height: 1.35;";
      const head = document.createElement("span");
      head.textContent = f.label + ": ";
      head.style.cssText = "font-weight: 600;";
      const body = document.createElement("span");
      body.textContent = f.detail;
      body.style.color = dirColour(f);
      const n = document.createElement("span");
      n.textContent = `  (n=${f.n})`;
      n.style.cssText = "color: var(--text-faint); font-size: 0.85em;";
      row.appendChild(head);
      row.appendChild(body);
      row.appendChild(n);
      wrap.appendChild(row);
    }

    const foot = document.createElement("div");
    foot.textContent = this._t('weekly_board.correlations_note');
    foot.style.cssText = "color: var(--text-faint); font-size: 0.78em; margin-top: 2px;";
    wrap.appendChild(foot);
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  AuDHD — domain × valence panel (COLLECTED → solid)
  // ════════════════════════════════════════════════════════════════════════════

  _audhdPanel(a) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-direction: column; gap: 8px; margin: 2px 0;";

    const chips = document.createElement("div");
    chips.style.cssText = "display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 2px;";
    chips.appendChild(this._viz.badge(this._t('weekly_board.audhd_captured', { total: a.total }), "neutral"));
    chips.appendChild(this._viz.badge(this._t('weekly_board.audhd_strength', { total: a.strengthTotal }), a.strengthTotal > 0 ? "green" : "neutral"));
    chips.appendChild(this._viz.badge(this._t('weekly_board.audhd_strain', { total: a.strainTotal }), a.strainTotal > 0 ? "amber" : "neutral"));
    if (typeof a.intensityMean === "number") {
      chips.appendChild(this._viz.badge(this._t('weekly_board.audhd_intensity', { intensity: this._round(a.intensityMean, 1), count: a.intensityN }), "neutral"));
    }
    wrap.appendChild(chips);

    const domains = Array.isArray(a.domains) ? a.domains : [];
    if (!domains.length) {
      const none = document.createElement("div");
      none.textContent = this._t('weekly_board.audhd_no_domains');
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
      counts.innerHTML = `<span style="color:${STRAIN};">${d.strain}🌀</span> · `
        + `<span style="color:${GREEN};">${d.strength}💪</span>`;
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
    foot.textContent = this._t('weekly_board.audhd_legend');
    foot.style.cssText = "color: var(--text-faint); font-size: 0.78em; margin-top: 2px;";
    wrap.appendChild(foot);
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  STATE — logged vs inferred (two aligned Mon→Sun rows)
  // ════════════════════════════════════════════════════════════════════════════

  _stateCapacityTable(meta, s, cap) {
    const block = document.createElement("div");
    block.style.cssText = "margin: 6px 0 2px 0; padding: 8px 10px; border-radius: 8px;"
      + " border-left: 3px solid var(--text-muted); background: var(--background-secondary);";

    const head = document.createElement("div");
    head.style.cssText = "display: flex; align-items: center; gap: 6px; font-size: 0.78em;"
      + " font-weight: 600; color: var(--text-muted); margin-bottom: 6px;";
    head.textContent = "State & capacity";
    const sub = document.createElement("span");
    sub.textContent = "— logged · inferred · forecast, aligned Mon→Sun";
    sub.style.cssText = "font-weight: 400; font-style: italic; opacity: 0.85;";
    head.appendChild(sub);
    block.appendChild(head);

    const LEVEL = {
      low:      { colour: "rgba(200,74,74,0.95)", label: "low" },
      moderate: { colour: "rgba(214,178,58,0.9)", label: "moderate" },
      good:     { colour: "rgba(74,138,58,0.85)", label: "good" },
    };
    const FUTURE_TINT = "background: var(--background-modifier-hover, rgba(0,0,0,0.03));";
    const TODAY_TINT = "background: rgba(80,150,220,0.10);";
    const todayIdx = (typeof this._todayIdx === "number") ? this._todayIdx : -1;
    const isFuture = (i) => meta.days[i] > meta.todayISO;
    const mark = { inferred: this._viz.INFERRED_MARK, forecast: this._viz.FORECAST_MARK };

    const table = document.createElement("table");
    table.style.cssText = "border-collapse: separate; border-spacing: 4px; width: 100%; table-layout: fixed; font-size: 0.78em;";

    const thead = document.createElement("thead");
    const htr = document.createElement("tr");
    const corner = document.createElement("th");
    corner.style.cssText = "text-align: left; padding: 2px 6px; font-weight: 600; width: 6.5em; color: var(--text-muted);";
    corner.textContent = "";
    htr.appendChild(corner);
    for (let i = 0; i < 7; i++) {
      const th = document.createElement("th");
      const tod = i === todayIdx;
      const fut = isFuture(i);
      th.style.cssText = "text-align: center; padding: 3px 2px; white-space: nowrap; font-weight: 600; border-radius: 5px;"
        + (tod ? " " + TODAY_TINT + " outline: 1px solid var(--text-accent);" : "")
        + (fut ? " opacity: 0.6; " + FUTURE_TINT : "");
      const dow = document.createElement("div");
      dow.textContent = (meta.dow[i] || "") + (tod ? " •" : "");
      dow.style.cssText = "font-size: 0.95em;" + (tod ? " color: var(--text-accent);" : "");
      const dom = document.createElement("div");
      dom.textContent = String(meta.dom[i] != null ? meta.dom[i] : "");
      dom.style.cssText = "font-size: 0.78em; opacity: 0.7;";
      th.appendChild(dow);
      th.appendChild(dom);
      if (!fut) this._makeDayClickable(th, meta.days[i]);
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");

    const dataCell = (i, spec) => {
      const td = document.createElement("td");
      const tod = i === todayIdx;
      const fut = isFuture(i);
      td.style.cssText = "text-align: center; padding: 5px 2px; border-radius: 5px;"
        + " min-height: 30px; line-height: 1.1; vertical-align: middle;"
        + (tod ? " outline: 1px solid var(--text-accent); outline-offset: -1px;" : "");
      td.textContent = spec.text != null ? spec.text : "";
      td.title = spec.title || "";

      if (spec.colour && spec.source) {
        if (spec.source === "inferred") {
          this._viz.applyInferred(td, spec.colour);
        } else if (spec.source === "forecast") {
          this._viz.applyForecast(td, spec.colour);
        } else {
          td.style.background = spec.colour;
          td.style.border = "1px solid var(--background-modifier-border)";
        }
        if (spec.source === "actual" && spec.dark) td.style.color = "#fff";
      } else {
        td.style.background = "var(--background-secondary)";
        td.style.border = "1px solid var(--background-modifier-border)";
        td.style.opacity = "0.55";
        if (fut) td.style.background = "var(--background-modifier-hover, rgba(0,0,0,0.03))";
      }
      if (spec.clickable && !fut) this._makeDayClickable(td, meta.days[i]);
      return td;
    };

    const buildRow = (label, cellFor) => {
      const tr = document.createElement("tr");
      const lbl = document.createElement("td");
      lbl.textContent = label;
      lbl.style.cssText = "padding: 2px 6px; white-space: nowrap; font-weight: 600; color: var(--text-muted);";
      tr.appendChild(lbl);
      for (let i = 0; i < 7; i++) tr.appendChild(dataCell(i, cellFor(i)));
      tbody.appendChild(tr);
    };

    if (s && s.logged) {
      buildRow("● Logged", (i) => {
        const r = s.logged[i] || {};
        const tod = i === todayIdx;
        const dayHead = `${meta.dow[i]} ${meta.dom[i]}${tod ? " (today)" : ""}`;
        if (r.source === "forecast" && typeof r.score === "number") {
          return {
            text: mark.forecast + r.score, colour: this._viz.scoreColour(r.score), source: "forecast",
            title: `${dayHead} — ${mark.forecast}forecast ${r.label || ""} (${r.score}/5, projected)`,
            clickable: false,
          };
        }
        if (r.kind === "actual" && typeof r.score === "number") {
          const mean = this._round(r.value, 1);
          const n = (typeof r.count === "number") ? r.count : 0;
          return {
            text: String(r.score), colour: this._viz.scoreColour(r.score), source: "actual", dark: r.score >= 3,
            title: `${dayHead} — logged ${r.label || ""} (${mean}/5${n ? `, ${n} reading${n === 1 ? "" : "s"}` : ""})`,
            clickable: true,
          };
        }
        return { text: r.kind === "future" ? mark.forecast : "○", title: `${dayHead} — ${r.kind === "future" ? "still ahead" : "not logged"}`, clickable: r.kind !== "future" };
      });
    }

    if (s && s.inferred) {
      buildRow(`${mark.inferred} Inferred`, (i) => {
        const r = s.inferred[i] || {};
        const tod = i === todayIdx;
        const dayHead = `${meta.dow[i]} ${meta.dom[i]}${tod ? " (today)" : ""}`;
        const why = (Array.isArray(r.signals) && r.signals.length) ? r.signals.join(" · ") : "";
        if (r.source === "forecast" && typeof r.score === "number") {
          return {
            text: mark.forecast + r.score, colour: this._viz.scoreColour(r.score), source: "forecast",
            title: `${dayHead} — ${mark.forecast}forecast ${r.label || ""} (${r.score}/5, projected)`,
            clickable: false,
          };
        }
        if (r.kind === "actual" && typeof r.score === "number") {
          return {
            text: String(r.score), colour: this._viz.scoreColour(r.score), source: "inferred",
            title: `${dayHead} — ${mark.inferred}${r.label || ""} (inferred ${r.score}/5)` + (why ? `\n${why}` : ""),
            clickable: true,
          };
        }
        return { text: r.kind === "future" ? mark.forecast : "○", title: `${dayHead} — ${r.kind === "future" ? "still ahead" : "unlogged"}`, clickable: r.kind !== "future" };
      });
    }

    if (cap && Array.isArray(cap.days)) {
      buildRow("🪫 Capacity", (i) => {
        const d = cap.days[i] || {};
        const tod = i === todayIdx;
        const dayHead = `${meta.dow[i]} ${meta.dom[i]}${tod ? " (today)" : ""}`;
        const lv = d.level ? LEVEL[d.level] : null;
        const why = (Array.isArray(d.signals) && d.signals.length) ? d.signals.join(" · ") : "";
        if (!lv) {
          const ahead = d.future === true;
          return { text: ahead ? mark.forecast : "○", title: `${dayHead} — ${ahead ? "still ahead" : "no read"}`, clickable: !ahead };
        }
        const src = d.source || (d.future ? "forecast" : "actual");
        const labelTxt = src === "forecast" ? mark.forecast + lv.label
          : src === "inferred" ? mark.inferred + lv.label : lv.label;
        const titlePrefix = src === "forecast" ? `${mark.forecast}forecast capacity`
          : src === "inferred" ? `${mark.inferred}inferred capacity` : "capacity";
        return {
          text: labelTxt, colour: lv.colour, source: src, dark: d.level === "low",
          title: `${dayHead} — ${titlePrefix} ${lv.label}` + (d.driver ? ` (${d.driver})` : "") + (why ? `\n${why}` : ""),
          clickable: src !== "forecast",
        };
      });
    }

    table.appendChild(tbody);

    const scroll = document.createElement("div");
    scroll.style.cssText = "overflow-x: auto; -webkit-overflow-scrolling: touch; max-width: 100%;";
    scroll.appendChild(table);
    block.appendChild(scroll);

    block.appendChild(this._viz.legend({ forecast: true }));
    return block;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  CAPACITY — derived early-warning panel (INFERRED styling)
  // ════════════════════════════════════════════════════════════════════════════

  _capacityDetail(meta, cap) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "margin: 4px 0 2px 0; padding: 8px 10px; border-radius: 8px;"
      + " border-left: 3px dashed var(--text-muted); background: var(--background-secondary);";

    const mark = this._viz.INFERRED_MARK;
    const head = document.createElement("div");
    head.style.cssText = "display: flex; align-items: center; gap: 6px; font-size: 0.78em;"
      + " font-weight: 600; color: var(--text-muted); margin-bottom: 6px;";
    head.textContent = `${mark} Capacity`;
    const sub = document.createElement("span");
    sub.textContent = "— derived from your logs, not measured";
    sub.style.cssText = "font-weight: 400; font-style: italic; opacity: 0.85;";
    head.appendChild(sub);
    wrap.appendChild(head);

    const LEVEL = {
      low:      { colour: "rgba(200,74,74,0.95)",  label: "low" },
      moderate: { colour: "rgba(214,178,58,0.9)",  label: "moderate" },
      good:     { colour: "rgba(74,138,58,0.85)",  label: "good" },
    };

    const strip = document.createElement("div");
    strip.style.cssText = "display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; margin-bottom: 8px;";
    const days = Array.isArray(cap.days) ? cap.days : [];
    const todayIdx = (typeof this._todayIdx === "number") ? this._todayIdx : -1;
    for (let i = 0; i < 7; i++) {
      const d = days[i] || {};
      const lv = d.level ? LEVEL[d.level] : null;
      const tod = i === todayIdx;
      const cell = document.createElement("div");
      cell.style.cssText = "border-radius: 6px; padding: 6px 4px; min-height: 48px;"
        + " display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;"
        + (tod ? " outline: 2px solid var(--text-accent); outline-offset: -1px;" : "")
        + (lv ? "" : " opacity: 0.55;");

      if (lv) {
        cell.style.color = d.level === "low" ? "#fff" : "var(--text-normal)";
        this._viz.applyInferred(cell, lv.colour);
      } else {
        cell.style.background = "var(--background-secondary)";
        cell.style.border = "1px solid var(--background-modifier-border)";
      }

      const why = (Array.isArray(d.signals) && d.signals.length) ? d.signals.join(" · ")
        : (d.future ? "still ahead" : (lv ? "no adverse signals" : "no read"));
      cell.title = `${meta.dow[i]} ${meta.dom[i]}${tod ? " (today)" : ""}`
        + (lv ? ` — ${mark}capacity ${lv.label}` + (d.driver ? ` (${d.driver})` : "") : "")
        + `\n${why}`;

      const dayLbl = document.createElement("div");
      dayLbl.textContent = `${meta.dow[i]} ${meta.dom[i]}` + (tod ? " •" : "");
      dayLbl.style.cssText = "font-size: 0.7em; font-weight: 600; opacity: 0.9;";
      cell.appendChild(dayLbl);

      const lvl = document.createElement("div");
      lvl.textContent = lv ? lv.label : (d.future ? "·" : "○");
      lvl.style.cssText = "font-size: 0.72em; font-weight: 700; margin-top: 3px; line-height: 1.1;";
      cell.appendChild(lvl);

      const iso = (meta.days && meta.days[i]) || d.date || null;
      if (!d.future && iso) this._makeDayClickable(cell, iso);

      strip.appendChild(cell);
    }
    wrap.appendChild(strip);

    const summary = document.createElement("div");
    summary.style.cssText = "font-size: 0.88em; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 6px;";
    if (typeof cap.avgStrain === "number") {
      summary.appendChild(this._viz.badge(`${mark} avg strain ${this._round(cap.avgStrain, 1)}`, cap.avgStrain >= 2.5 ? "red" : cap.avgStrain >= 1 ? "amber" : "green"));
    }
    const lc = cap.levelCounts || {};
    summary.appendChild(this._viz.badge(`🟥 low ${lc.low || 0} · 🟨 mod ${lc.moderate || 0} · 🟩 good ${lc.good || 0}`, "neutral"));
    wrap.appendChild(summary);

    if (cap.worst) {
      const w = cap.worst;
      const worstEl = document.createElement("div");
      worstEl.style.cssText = "font-size: 0.85em; line-height: 1.35; margin-bottom: 4px;";
      const lvLabel = (LEVEL[w.level] && LEVEL[w.level].label) || w.level || "—";
      const dow = (meta.days && Array.isArray(meta.days)) ? meta.days.indexOf(w.date) : -1;
      const dayName = dow >= 0 ? `${meta.dow[dow]} ${meta.dom[dow]}` : w.date;
      const head2 = document.createElement("span");
      head2.textContent = `Hardest day: ${dayName} (${lvLabel}, strain ${this._round(w.strain, 1)})`;
      head2.style.cssText = "font-weight: 600;";
      worstEl.appendChild(head2);
      if (Array.isArray(w.signals) && w.signals.length) {
        const why = document.createElement("div");
        why.textContent = w.signals.join(" · ");
        why.style.cssText = "color: var(--text-muted); margin-top: 2px;";
        worstEl.appendChild(why);
      }
      wrap.appendChild(worstEl);
    }

    wrap.appendChild(this._viz.legend({ inferredLabel: "inferred (derived)" }));

    const foot = document.createElement("div");
    foot.textContent = "Levels are inferred from sleep, morning state, prior-day load and self-care — go gentler on low days. Hover a cell for the signals.";
    foot.style.cssText = "color: var(--text-faint); font-size: 0.78em; margin-top: 2px;";
    wrap.appendChild(foot);
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  OBSERVATION — light weekly count + skim list
  // ════════════════════════════════════════════════════════════════════════════

  _observationBlock(parent, obs) {
    const block = document.createElement("div");
    block.style.cssText = "margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--background-modifier-border);";

    const headRow = document.createElement("div");
    headRow.style.cssText = "display: flex; align-items: center; gap: 8px; margin-bottom: 6px;";
    headRow.appendChild(this._viz.badge(`📓 ${obs.count} observation${obs.count === 1 ? "" : "s"}`, "neutral"));
    block.appendChild(headRow);

    const entries = Array.isArray(obs.entries) ? obs.entries : [];
    if (entries.length) {
      const list = document.createElement("div");
      list.style.cssText = "display: flex; flex-direction: column; gap: 4px; font-size: 0.85em;";
      for (const e of entries) {
        const li = document.createElement("div");
        li.style.cssText = "line-height: 1.3;";
        const when = document.createElement("span");
        when.textContent = (e.date || "") + (e.time ? ` ${e.time}` : "") + " — ";
        when.style.cssText = "color: var(--text-faint); font-size: 0.9em;";
        const txt = document.createElement("span");
        txt.textContent = e.text;
        txt.style.color = "var(--text-normal)";
        if (e.name) {
          li.style.cursor = "pointer";
          li.title = "Open this observation";
          li.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            try {
              if (typeof app !== "undefined" && app.workspace) app.workspace.openLinkText(e.name, "", false);
            } catch (err) { console.error("[weekly-board:observation-open]", err); }
          });
        }
        li.appendChild(when);
        li.appendChild(txt);
        list.appendChild(li);
      }
      block.appendChild(list);
      if (obs.more > 0) {
        const more = document.createElement("div");
        more.textContent = `…and ${obs.more} more this week.`;
        more.style.cssText = "color: var(--text-faint); font-size: 0.8em; margin-top: 4px;";
        block.appendChild(more);
      }
    }
    parent.appendChild(block);
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  GROUP 3 — cannabis cap gauge + per-day bars
  // ════════════════════════════════════════════════════════════════════════════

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
      marker.title = `Projected month-end ≈ ${this._round(cn.projected, 0)} g`;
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
      txt = `Projected month-end ≈ ${this._round(cn.projected, 0)} g — `;
    }
    cap2.innerHTML = `<span style="color:var(--text-muted);">${this._esc(txt)}</span>`
      + `<span style="color:${paceColour}; font-weight:600;">${this._esc(cn.pace || "n/a")}</span>`
      + ` <span style="color:var(--text-muted);">(dashed marker = projected position vs cap)</span>`;
    wrap.appendChild(cap2);
    return wrap;
  }

  _flowerBars(meta, cn) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; align-items: end; margin: 10px 0 2px 0; min-height: 60px;";
    const row = Array.isArray(cn.row) ? cn.row : [];
    const vals = row.map((r) => (r && typeof r.value === "number") ? r.value : null);
    const max = Math.max(0.001, ...vals.filter((v) => typeof v === "number"));

    for (let i = 0; i < 7; i++) {
      const r = row[i] || {};
      const v = (typeof r.value === "number") ? r.value : null;
      const col = document.createElement("div");
      col.style.cssText = "display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 2px;";

      const inferred = !!r.predicted;
      const bar = this._viz.miniBar(v, { color: "var(--color-green, #4a8a3a)", max, maxHeight: 42, width: "70%", inferred });
      bar.title = v !== null
        ? (inferred ? `~${this._round(v, 2)} g (inferred)` : `${this._round(v, 2)} g`)
        : (r.kind === "future" ? "pending (future)" : "0 g");
      col.appendChild(bar);

      const lbl = document.createElement("div");
      lbl.textContent = `${meta.dow[i]}`;
      lbl.style.cssText = "font-size: 0.66em; color: var(--text-muted);";
      col.appendChild(lbl);

      const num = document.createElement("div");
      num.textContent = v && v > 0 ? (inferred ? "~" + this._round(v, 1) : this._round(v, 1)) : (r.kind === "future" ? "·" : "0");
      num.style.cssText = "font-size: 0.66em; color: var(--text-muted);"
        + (inferred ? " font-style: italic;" : "");
      col.appendChild(num);

      const iso = (meta.days && meta.days[i]) || (r && r.date) || null;
      if (r.kind !== "future" && iso) this._makeDayClickable(col, iso);

      wrap.appendChild(col);
    }
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  SECONDARY — the supporting per-day HTML table
  // ════════════════════════════════════════════════════════════════════════════

  _dayTable(meta, rows) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "overflow-x: auto; max-width: 100%; margin: 4px 0 2px 0; -webkit-overflow-scrolling: touch;";

    const table = document.createElement("table");
    table.style.cssText = "border-collapse: collapse; font-size: 0.82em; min-width: max-content;";

    const FUTURE_TINT = "background: var(--background-modifier-hover, rgba(0,0,0,0.03));";
    const TODAY_TINT = "background: rgba(80,150,220,0.10);";
    const isFuture = (i) => meta.days[i] > meta.todayISO;
    const todayIdx = (typeof this._todayIdx === "number") ? this._todayIdx : -1;
    const isToday = (i) => i === todayIdx;
    const STICKY = "position: sticky; left: 0; z-index: 1; background: var(--background-primary);";

    const head = document.createElement("thead");
    const htr = document.createElement("tr");
    const corner = document.createElement("th");
    corner.style.cssText = `text-align: left; padding: 3px 8px; border-bottom: 2px solid var(--background-modifier-border); ${STICKY}`;
    corner.textContent = "";
    htr.appendChild(corner);
    for (let i = 0; i < meta.dow.length; i++) {
      const th = document.createElement("th");
      const fut = isFuture(i);
      const tod = isToday(i);
      th.style.cssText = "text-align: center; padding: 3px 7px; white-space: nowrap; font-weight: 600;"
        + (tod
            ? " border-bottom: 2px solid var(--text-accent); " + TODAY_TINT
            : " border-bottom: 2px solid var(--background-modifier-border);")
        + (fut ? " opacity: 0.55; " + FUTURE_TINT : "");
      const dow = document.createElement("div");
      dow.textContent = meta.dow[i] + (tod ? " •" : "");
      dow.style.cssText = "font-size: 0.95em;" + (tod ? " color: var(--text-accent);" : "");
      const dom = document.createElement("div");
      dom.textContent = String(meta.dom[i]);
      dom.style.cssText = "font-size: 0.8em; opacity: 0.7;";
      th.appendChild(dow);
      th.appendChild(dom);
      if (!fut) this._makeDayClickable(th, meta.days[i]);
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
        if (isFuture(i)) css += " " + FUTURE_TINT;
        else if (isToday(i)) css += " " + TODAY_TINT;
        td.style.cssText = css;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  _numRow(label, perDay, dp) {
    const cells = (perDay || []).map((r) => {
      if (!r || r.value === null || r.value === undefined) {
        return { text: "·", kind: "pending", title: "Pending — no value yet / still ahead" };
      }
      const v = this._round(r.value, dp);
      if (v === "—") return { text: "·", kind: "pending", title: "Pending" };
      if (r.predicted) return { text: "~" + v, kind: "predicted", title: "Predicted (recent-average projection)" };
      return { text: String(v), kind: "actual", title: "Actual (logged)" };
    });
    return { label, cells };
  }

  _stripRow(label, strip) {
    const chars = Array.from(String(strip || ""));
    const cells = [];
    for (let i = 0; i < 7; i++) {
      const ch = chars[i] || "·";
      const kind = ch === "●" ? "actual" : "pending";
      const title = ch === "●" ? "Logged" : ch === "○" ? "Missing (past)" : "Still ahead";
      cells.push({ text: ch, kind, title });
    }
    return { label, cells };
  }

  _narrative(data) {
    const parts = [];
    const s = data.state;
    if (s && s.energy && s.energy.trend) {
      const arrow = s.energy.trend.arrow && s.energy.trend.arrow !== "→" ? ` ${s.energy.trend.arrow}` : "";
      parts.push(`Energy ${this._round(s.energy.trend.avg, 1)}/10${arrow}`);
    }
    if (data.foundations && data.foundations.sleep) {
      const actuals = data.foundations.sleep.row.filter((r) => r.kind === "actual" && typeof r.value === "number");
      if (actuals.length) {
        const avg = actuals.reduce((a, r) => a + r.value, 0) / actuals.length;
        parts.push(`sleep ${this._round(avg, 1)} h/night`);
      }
    }
    if (data.cannabis) {
      const c = data.cannabis;
      const paceLabel = c.pace && c.pace !== "n/a" ? c.pace : this._round(c.flowerWeekG, 1) + " g";
      parts.push(`cannabis ${paceLabel}`);
    }
    if (data.events) {
      const bits = [];
      if (data.events.regulation.countSoFar) bits.push(`${data.events.regulation.countSoFar} regulation`);
      if (data.events.panic.countSoFar) bits.push(`${data.events.panic.countSoFar} panic`);
      if (bits.length) parts.push(bits.join(", "));
    }
    if (!parts.length) return "Not enough logged this week to summarise yet — predictions fill the gaps.";
    return parts.join("  ·  ") + ".";
  }

  _round(n, dp) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "—";
    const f = Math.pow(10, dp);
    return (Math.round(n * f) / f).toFixed(dp);
  }

  _esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  _sectionFail(root, name, err) {
    console.error(`[weekly-board:${name}]`, err);
    const div = document.createElement("div");
    div.textContent = `⚠ ${name} unavailable`;
    div.style.cssText = "margin: 6px 0; opacity: 0.6; font-size: 0.85em; font-style: italic;";
    root.appendChild(div);
  }

  _fail(container, msg, err) {
    const div = document.createElement("div");
    div.textContent = "⚠ " + msg + (err && err.message ? `: ${err.message}` : "");
    div.style.cssText = "color: var(--text-error); font-size: 0.9em; margin: 8px 0;";
    container.appendChild(div);
  }
}
