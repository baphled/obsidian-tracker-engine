// @ts-nocheck
/**
 * YearlyBoardWidget — a fully DYNAMIC, rendered yearly review.
 *
 * Renders ONE year's review LIVE as styled DOM, visually mirroring the
 * WeeklyBoardWidget's section-card idiom. Constructor injection for all
 * dependencies — no cJS() calls.
 *
 * Mirrors `widgets/WeeklyBoardWidget.js` at the YEARLY aggregation level.
 *
 * British English throughout.
 * @module
 */

import { boardCard, boardNote, boardDetails, BOARD_TONES } from "../atoms/BoardCards.js";

export class YearlyBoardWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.yearlyReview - YearlyReview-like (buildData)
   * @param {Object} deps.viz - TrackerViz-like (static methods)
   * @param {Object} [deps.i18n] - LocalisationAdapter instance
   */
  constructor(deps) {
    /** @private */ this._review = deps.yearlyReview;
    /** @private */ this._viz = deps.viz;
    /** @private */ this._i18n = deps.i18n || null;
    /** @private DOM cache keyed by yearStartISO → { root, hash, data } */
    this._domCache = new Map();
    /** @private latest cache entry per year (for changedSectionsSince) */
    this._cacheMeta = new Map();
  }

  async render(dv, container, opts) {
    opts = opts || {};
    // Null-safe i18n: prefer opts-level, fall back to constructor-injected, then identity.
    const i18n = opts.i18n || this._i18n;
    const t = i18n && typeof i18n.t === 'function' ? i18n.t.bind(i18n) : (k) => k;
    this._t = t;

    // Resolve the target year.
    const yearStartISO = (typeof opts.yearStartISO === "string"
      && /^\d{4}-\d{2}-\d{2}$/.test(opts.yearStartISO))
      ? opts.yearStartISO
      : null;

    let data;
    try {
      data = await this._review.buildData(dv, yearStartISO ? { yearStartISO } : {});
    } catch (err) {
      console.error("[yearly-board:buildData]", err);
      this._fail(container, "Yearly review data could not be built", err);
      return;
    }
    if (!data || !data.meta) {
      this._fail(container, "Yearly review returned no data", null);
      return;
    }

    // DOM cache hit — if the same year has already been rendered and its content
    // hash is unchanged, reuse the cached node instead of rebuilding every section.
    const cacheInfo = (data._cacheInfo && typeof data._cacheInfo.hash === "string")
      ? data._cacheInfo : null;
    const cached = yearStartISO ? this._domCache.get(yearStartISO) : undefined;
    if (cached && cacheInfo && cached.hash === cacheInfo.hash) {
      container.appendChild(cached.root);
      return;
    }

    const meta = data.meta;
    const chartsOK = (this._viz && typeof this._viz.hasCharts === "function")
      ? this._viz.hasCharts()
      : false;

    const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    // Shared board primitives: card / note / details (see atoms/BoardCards.js).
    const card = boardCard;
    const note = boardNote;
    const details = boardDetails;
    const TONES = BOARD_TONES;

    const root = document.createElement("div");
    root.style.cssText = "margin: 6px 0 4px 0;";

    // ═══ Header — year label + framing + one-line narrative ═══════════════════
    try {
      const header = document.createElement("div");
      header.style.cssText = "padding: 10px 16px; margin: 4px 0 12px 0; background: var(--background-secondary); border-left: 3px solid var(--text-accent); border-radius: 6px;";
      const title = document.createElement("div");
      title.style.cssText = "font-weight: 700; font-size: 1.05em;";
      title.textContent = `${meta.yearLabel}: Yearly Review`;
      header.appendChild(title);

      const sub = document.createElement("div");
      sub.style.cssText = "color: var(--text-muted); font-size: 0.85em; margin-top: 2px;";
      if (meta.isCurrentYear) {
        sub.textContent = `${meta.daysInYear} days elapsed · in progress`;
      } else if (meta.isPastYear) {
        sub.textContent = `Complete year · ${meta.isLeapYear ? 366 : 365} days`;
      } else {
        sub.textContent = "Upcoming year";
      }
      header.appendChild(sub);

      const narr = document.createElement("div");
      narr.style.cssText = "margin-top: 6px; font-style: italic;";
      narr.textContent = this._narrative(data);
      header.appendChild(narr);

      if (!chartsOK) {
        const warn = document.createElement("div");
        warn.style.cssText = "margin-top: 6px; font-size: 0.78em; color: var(--text-muted);";
        warn.textContent = "Charts plugin unavailable — using mini-bar summaries.";
        header.appendChild(warn);
      }
      root.appendChild(header);
    } catch (err) { this._sectionFail(root, "Header", err); }

    // ═══ 1. 🌡️ Annual overview — big-number stats ═════════════════════════════
    try {
      const s = data.state;
      const f = data.foundations;
      const e = data.events;
      const c = card("🌡️ Annual overview", meta.isCurrentYear ? "Year so far" : "Full year", "state");

      const stats = document.createElement("div");
      stats.style.cssText = "display: flex; flex-wrap: wrap; gap: 16px; margin: 4px 0 8px 0;";

      const bigStat = (icon, label, value, suffix, colour) => {
        const wrap = document.createElement("div");
        wrap.style.cssText = "display: flex; flex-direction: column; align-items: center; min-width: 90px;";
        const v = document.createElement("div");
        v.style.cssText = `font-size: 1.6em; font-weight: 700; color: ${colour || "var(--text-normal)"};`;
        v.textContent = value;
        const l = document.createElement("div");
        l.style.cssText = "font-size: 0.78em; color: var(--text-muted); text-align: center;";
        l.textContent = `${icon} ${label}`;
        wrap.appendChild(v);
        if (suffix) {
          const sx = document.createElement("div");
          sx.style.cssText = "font-size: 0.68em; color: var(--text-faint);";
          sx.textContent = suffix;
          wrap.appendChild(sx);
        }
        wrap.appendChild(l);
        return wrap;
      };

      if (s && s.energy && s.energy.yearlyAvg !== null) {
        stats.appendChild(bigStat("🔋", "avg energy", this._round(s.energy.yearlyAvg, 1), "/10"));
      }
      if (f && f.sleep && f.sleep.yearlyAvg !== null) {
        stats.appendChild(bigStat("💤", "avg sleep", this._round(f.sleep.yearlyAvg, 1), "h/night"));
      }
      if (e && e.regulation) {
        stats.appendChild(bigStat("🧠", "regulation", String(e.regulation.yearlyTotal), "events"));
      }
      if (e && e.panic && e.panic.yearlyTotal > 0) {
        stats.appendChild(bigStat("🚨", "panic", String(e.panic.yearlyTotal), "episodes", "var(--color-red, #c84a4a)"));
      }
      if (data.cannabis) {
        stats.appendChild(bigStat("🌿", "flower", this._round(data.cannabis.flowerYearG, 0), "g/yr"));
      }
      if (s && s.stateDistribution && s.stateDistribution.total > 0) {
        const sd = s.stateDistribution;
        const calmPct = Math.round((sd.calm / sd.total) * 100);
        stats.appendChild(bigStat("🌿", "calm days", String(calmPct), "%"));
      }
      c.appendChild(stats);
      root.appendChild(c);
    } catch (err) { this._sectionFail(root, "Annual overview", err); }

    // ═══ 2. 🏛️ Foundations — whole-year sleep + energy ════════════
    // Mirrors the WeeklyBoardWidget Foundations idiom at the YEARLY scale: the
    // whole year's sleep + energy rather than the last 7 days.
    try {
      const f = data.foundations;
      const s = data.state;
      if (f || s) {
        const c = card("🏛️ Foundations", "Whole-year sleep + energy", "foundation");
        c.appendChild(this._foundationsPanel(data, MONTH_SHORT, chartsOK, note));
        const det = details("Show month-by-month table", false);
        det.appendChild(this._monthlyTable(data, MONTH_SHORT));
        c.appendChild(det);
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Foundations", err); }

    // ═══ 3. 🍃 Seasons — Q1-Q4 quarterly comparison ═══════════════════════════
    try {
      if (data.seasons) {
        const c = card("🍃 Seasons", "Quarterly comparison for seasonal pattern detection", "seasons");
        c.appendChild(this._seasonsPanel(data.seasons));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Seasons", err); }

    // ═══ 4. 🔄 Trends — 12-month spark lines (THE key burnout view) ════════════
    try {
      if (data.trends) {
        const c = card("🔄 Trends", "12-month macro trends — burnout detection", "trends");
        c.appendChild(this._trendsPanel(data.trends, MONTH_SHORT));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Trends", err); }

    // ═══ 5. 🌿 Cannabis — annual total + monthly breakdown ═════════════════════
    try {
      if (data.cannabis) {
        const cn = data.cannabis;
        const c = card("🌿 Cannabis", `Annual flower total (${cn.flowerCap} g/month cap)`, "clinical");

        const gauge = document.createElement("div");
        gauge.style.cssText = "margin: 4px 0 8px 0; font-size: 0.95em;";
        gauge.innerHTML = `<strong>${this._round(cn.flowerYearG, 1)} g</strong> over the year`
          + ` <span style="color:var(--text-muted);">· ${cn.sessions} sessions</span>`
          + ` <span style="color:var(--text-muted);">· avg ${this._round(cn.avgMonthlyG, 1)} g/month</span>`;
        if (cn.capMonths > 0) {
          const capWarn = document.createElement("span");
          capWarn.style.cssText = "color: var(--color-orange, #c8763a); font-weight: 600; margin-left: 8px;";
          capWarn.textContent = `${cn.capMonths} month${cn.capMonths === 1 ? "" : "s"} over cap`;
          gauge.appendChild(capWarn);
        }
        if (cn.peakMonth) {
          const peak = document.createElement("div");
          peak.style.cssText = "margin-top: 4px; color: var(--text-muted); font-size: 0.88em;";
          peak.textContent = `Peak month: ${cn.peakMonth.label} (${this._round(cn.peakMonth.grams, 1)} g)`;
          gauge.appendChild(peak);
        }
        c.appendChild(gauge);

        // Monthly mini-bars.
        c.appendChild(this._monthlyBars(cn.monthlyFlower, MONTH_SHORT, "g", "var(--color-green, #4a8a3a)"));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Cannabis", err); }

    // ═══ 6. 🧩 AuDHD — yearly domain totals, strain vs strength ════════════════
    try {
      if (data.audhd) {
        const c = card("🧩 AuDHD", "Yearly trait moments — domain totals", "state");
        c.appendChild(this._audhdPanel(data.audhd));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "AuDHD", err); }

    // ═══ 7. ⚡ Events — yearly regulation/panic totals with monthly bar chart ═
    try {
      const e = data.events;
      if (e) {
        const c = card("⚡ Events", "Regulation + panic yearly totals", "events");

        const chips = document.createElement("div");
        chips.style.cssText = "display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;";
        chips.appendChild(this._viz.badge(`🧠 ${e.regulation.yearlyTotal} regulation events`,
          e.regulation.yearlyTotal > 0 ? "amber" : "neutral"));
        chips.appendChild(this._viz.badge(`🚨 ${e.panic.yearlyTotal} panic episodes`,
          e.panic.yearlyTotal > 0 ? "red" : "green"));
        if (e.regulation.trendDir && e.regulation.trendDir !== "steady") {
          const dirIcon = e.regulation.trendDir === "rising" ? "↗" : "↘";
          const dirColour = e.regulation.trendDir === "rising" ? "var(--color-orange, #c8763a)" : "var(--color-green, #4a8a3a)";
          chips.appendChild(this._viz.badge(`${dirIcon} ${e.regulation.trendDir}`,
            e.regulation.trendDir === "rising" ? "amber" : "green"));
        }
        c.appendChild(chips);

        // Monthly regulation mini-bars.
        if (e.regulation.monthlyTotals.some((v) => v > 0)) {
          note(c, "Regulation events per month:");
          c.appendChild(this._monthlyBars(e.regulation.monthlyTotals, MONTH_SHORT, "", "var(--color-orange, #c8763a)"));
        }
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Events", err); }

    // ═══ 8. 💧 Intake — annualized supporting tracker averages ═════════════════
    try {
      if (data.intake && data.intake.monthlyAvgs && Object.keys(data.intake.monthlyAvgs).length > 0) {
        const c = card("💧 Supporting trackers", "Annualised monthly averages", "state");
        c.appendChild(this._intakePanel(data.intake.monthlyAvgs, MONTH_SHORT));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Supporting trackers", err); }

    // ═══ 9. 🏆 Best/Worst months — highlights ═════════════════════════════════
    try {
      if (data.bestMonths && data.bestMonths.length > 0) {
        const c = card("🏆 Best / worst months", "Highlights by energy", "foundation");
        const wrap = document.createElement("div");
        wrap.style.cssText = "display: flex; flex-wrap: wrap; gap: 16px; margin: 4px 0;";

        const col = (title, months, colour) => {
          const d = document.createElement("div");
          d.style.cssText = "min-width: 140px;";
          const h = document.createElement("div");
          h.style.cssText = `font-weight: 600; color: ${colour}; font-size: 0.88em; margin-bottom: 4px;`;
          h.textContent = title;
          d.appendChild(h);
          for (const m of months) {
            const r = document.createElement("div");
            r.style.cssText = "font-size: 0.85em; line-height: 1.4;";
            r.textContent = `${m.month}: ${this._round(m.value, 1)}/10`;
            d.appendChild(r);
          }
          return d;
        };
        wrap.appendChild(col("🟢 Best months", data.bestMonths, "var(--color-green, #4a8a3a)"));
        if (data.worstMonths && data.worstMonths.length > 0) {
          wrap.appendChild(col("🔴 Worst months", data.worstMonths, "var(--color-red, #c84a4a)"));
        }
        c.appendChild(wrap);
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Best/Worst months", err); }

    // ═══ Year-over-year comparison ═════════════════════════════════════════════
    try {
      if (data.comparison && data.comparison.deltas) {
        const cmp = data.comparison;
        const c = card(`📈 vs ${cmp.priorYearLabel}`, "Year-over-year comparison", "trends");
        c.appendChild(this._deltaChips(cmp));
        root.appendChild(c);
      }
    } catch (err) { this._sectionFail(root, "Comparison", err); }

    // ═══ Insight ══════════════════════════════════════════════════════════════
    if (data.insight) {
      const tip = document.createElement("div");
      tip.style.cssText = "margin: 12px 0 4px 0; padding: 10px 14px; border-radius: 6px; background: rgba(74,138,58,0.06); border-left: 3px solid var(--color-green, #4a8a3a); font-size: 0.9em;";
      tip.textContent = "💡 " + data.insight;
      root.appendChild(tip);
    }

    if (yearStartISO) {
      if (cacheInfo) {
        this._domCache.set(yearStartISO, { root, hash: cacheInfo.hash, updatedAt: cacheInfo.updatedAt || null });
        this._cacheMeta.set(yearStartISO, {
          hash: cacheInfo.hash,
          sectionHashes: cacheInfo.sectionHashes || null,
          updatedAt: cacheInfo.updatedAt || null,
        });
      } else {
        // No buildData hash available — keep a node anyway so a later identical year
        // render can still skip work if a hash appears, but don’t claim freshness.
        this._domCache.set(yearStartISO, { root, hash: null, updatedAt: null });
      }
    }
    container.appendChild(root);
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  Monthly breakdown table
  // ════════════════════════════════════════════════════════════════════════════

  // ═════════════════════════════════════════════════════════════════
  //  Foundations — whole-year sleep + energy panel
  //  Mirrors the WeeklyBoardWidget Foundations idiom at the YEARLY scale: an
  //  energy caption (avg + trend arrow) followed by per-day CHARTS — energy as
  //  a LINE chart, sleep as a BAR chart (consistent with weekly/monthly). When
  //  the Charts plugin is unavailable, falls back to the 12-month mini-bar
  //  rows (the “spark summary” equivalent).
  // ═════════════════════════════════════════════════════════════════

  _foundationsPanel(data, MONTH_SHORT, chartsOK, note) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-direction: column; gap: 8px; margin: 2px 0;";

    const C = this._viz.summaryColour();
    const s = data.state;
    const f = data.foundations;
    const energy = s && s.energy;
    const sleep = f && f.sleep;

    const monthsLogged = (arr) => Array.isArray(arr)
      ? arr.filter((v) => typeof v === "number").length
      : 0;
    const hasDaily = (row) => Array.isArray(row) && row.some((v) => typeof v === "number");

    let any = false;

    // Energy caption — yearly avg + trend arrow + months logged (weekly “cap” idiom).
    if (energy && energy.yearlyAvg !== null) {
      const arrow = (energy.trend && energy.trend.arrow) || "→";
      const arrowColour = arrow === "↗" ? "var(--color-green, #4a8a3a)"
        : arrow === "↘" ? "var(--color-red, #c84a4a)" : "var(--text-muted)";
      const cap = document.createElement("div");
      cap.style.cssText = "font-size: 0.92em;";
      cap.innerHTML = `<strong>🔋 Energy ${this._round(energy.yearlyAvg, 1)}/10</strong> `
        + `<span style="color:${arrowColour}; font-weight:600;">${arrow}</span>`
        + (energy.trend && energy.trend.comparison
          ? ` <span style="color:var(--text-muted);">${this._esc(energy.trend.comparison)} vs prior year</span>` : "")
        + ` <span style="color:var(--text-muted); font-size:0.85em;">· ${this._esc(String(monthsLogged(energy.monthlyAvgs)))}/12 months</span>`;
      wrap.appendChild(cap);
      any = true;
    }

    // Per-day CHARTS (energy line + sleep bar) when the Charts plugin is
    // available — mirrors the weekly/monthly idiom at the YEARLY scale.
    if (chartsOK && (hasDaily(energy && energy.row) || hasDaily(sleep && sleep.row))) {
      const dailyOverlay = (data.intake && data.intake.daily) || null;
      this._renderYearEnergyChart(wrap, data.meta, s, dailyOverlay, chartsOK, note);
      this._renderYearSleepChart(wrap, data.meta, f, dailyOverlay, chartsOK, note);
      any = true;
    } else {
      // Fallback: 12-month mini-bar rows for energy + sleep (spark summary).
      if (Array.isArray(energy && energy.monthlyAvgs)) {
        wrap.appendChild(this._monthlyBars(energy.monthlyAvgs, MONTH_SHORT, "", C.energy));
        any = true;
      }
      if (Array.isArray(sleep && sleep.monthlyAvgs)) {
        wrap.appendChild(this._monthlyBars(sleep.monthlyAvgs, MONTH_SHORT, "h", C.sleep));
        any = true;
      }
    }

    if (!any) {
      const none = document.createElement("div");
      none.textContent = "No foundations data recorded this year yet.";
      none.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
      wrap.appendChild(none);
    }
    return wrap;
  }

  // Whole-year per-day energy chart (LINE) — recent-average FORECAST panel.
  // Actual readings as a solid line; upcoming days carry a dashed PREDICTED
  // trend (recent-average baseline, min-N gated) inside a shaded +/-1σ RANGE
  // band, so the eye can see both where the year has been and where it is
  // heading. Mirrors the WeeklyReview prediction idiom at the year scale.
  // Convert the analytics "daily" overlay series into normalized, toggleable
  // line datasets. Each tracker is scaled by its own observed max onto the
  // chart's 0..10 axis (so caffeine mg, alcohol units, cannabis sessions etc.
  // share a common scale WITHOUT mixing units), carries a distinct colour, and
  // stays legend-toggleable. The tooltip restores the real unit via `_raw`.
  _pushOverlayDatasets(datasets, daily) {
    const axisMax = 10;
    const palette = [
      "rgba(200,140,60,0.85)",   // caffeine
      "rgba(230,110,110,0.85)",  // alcohol
      "rgba(140,190,90,0.85)",   // cannabis
      "rgba(120,170,220,0.85)",  // nicotine
      "rgba(190,130,190,0.85)",  // exercise
    ];
    let i = 0;
    for (const k of Object.keys(daily)) {
      const o = daily[k];
      if (!o || !Array.isArray(o.row)) continue;
      if (!o.row.some((v) => typeof v === "number")) continue;
      const max = o.max && o.max > 0 ? o.max : 1;
      const norm = o.row.map((v) => (typeof v === "number" ? (v / max) * axisMax : null));
      datasets.push({
        label: o.label,
        data: norm,
        borderColor: palette[i % palette.length],
        borderWidth: 1.5,
        borderDash: [3, 3],
        pointRadius: 0,
        fill: false,
        tension: 0.3,
        spanGaps: true,
        _raw: o.row,
        _unit: o.unit || "",
        _overlay: true,
      });
      i++;
    }
  }

  // Tooltip label for a chart item: overlays show the REAL value (e.g. "Caffeine:
  // 214mg"), everything else shows the chart-axis value.
  _overlayTooltip(c) {
    const ds = c.dataset;
    if (!ds || ds._overlay !== true) {
      return c.formattedValue;
    }
    const raw = (ds._raw && ds._raw[c.dataIndex]);
    if (typeof raw !== "number" || !Number.isFinite(raw)) return "";
    const rounded = raw % 1 === 0 ? String(raw) : raw.toFixed(1);
    const unit = ds._unit ? ` ${ds._unit}` : "";
    return `${ds.label}: ${rounded}${unit}`;
  }

  _renderYearEnergyChart(parent, meta, state, dailyOverlay, chartsOK, note) {
    const row = state && state.energy && Array.isArray(state.energy.row) ? state.energy.row : null;
    if (!row || !row.some((v) => typeof v === "number")) { note(parent, "Energy: no per-day data this year."); return; }
    if (!chartsOK) { note(parent, "Energy chart unavailable (no Charts plugin) — see the monthly table below."); return; }

    try {
      const labels = (meta && Array.isArray(meta.dayLabels))
        ? meta.dayLabels.slice(0, row.length)
        : row.map((_, i) => String(i + 1));
      const values = row.map((v) => (typeof v === "number") ? v : null);
      const fc = state.energy.forecast || null;
      const predicted = (fc && Array.isArray(fc.predicted)) ? fc.predicted.slice(0, row.length) : null;
      const bandLo = (fc && Array.isArray(fc.bandLo)) ? fc.bandLo.slice(0, row.length) : null;
      const bandHi = (fc && Array.isArray(fc.bandHi)) ? fc.bandHi.slice(0, row.length) : null;
      const flat5 = labels.map(() => 5);
      const flat3 = labels.map(() => 3);
      const grid = "var(--background-modifier-border)";
      const C = "rgba(80,150,220,1)";

      const datasets = [];
      // Range band first so the fill sits behind the lines.
      if (bandLo && bandHi && bandLo.some((v) => typeof v === "number")) {
        datasets.push(
          { label: "Range", data: bandLo, borderColor: "rgba(80,150,220,0.18)", backgroundColor: "rgba(80,150,220,0.10)", borderWidth: 0, pointRadius: 0, fill: false, spanGaps: true },
          { label: "Range", data: bandHi, borderColor: "rgba(80,150,220,0.18)", backgroundColor: "rgba(80,150,220,0.10)", borderWidth: 0, pointRadius: 0, fill: "-1", spanGaps: true },
        );
      }
      datasets.push(
        { label: "Energy actual", data: values, borderColor: C, backgroundColor: "rgba(80,150,220,0.15)", tension: 0.3, spanGaps: false, fill: false, pointRadius: 0 },
      );
      if (predicted && predicted.some((v) => typeof v === "number")) {
        datasets.push({ label: "Energy predicted", data: predicted, borderColor: "rgba(80,150,220,0.85)", borderDash: [5, 5], tension: 0.3, spanGaps: true, fill: false, pointRadius: 0 });
      }
      if (dailyOverlay) this._pushOverlayDatasets(datasets, dailyOverlay);
      datasets.push(
        { label: "Steady (5)", data: flat5, borderColor: "rgba(120,180,120,0.4)", borderWidth: 1, pointRadius: 0, fill: false, borderDash: [2, 3] },
        { label: "Low (3)", data: flat3, borderColor: "rgba(210,150,90,0.4)", borderWidth: 1, pointRadius: 0, fill: false, borderDash: [2, 3] },
      );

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
            x: { ticks: { color: "var(--text-muted)", maxRotation: 0, autoSkip: true, maxTicksLimit: 12 }, grid: { display: false } },
          },
          plugins: {
            legend: { position: "bottom", labels: { color: "var(--text-muted)", boxWidth: 12, font: { size: 10 }, filter: (item) => !/^(steady|low|range)/i.test(item.text) } },
            tooltip: { callbacks: { label: (c) => this._overlayTooltip(c) } },
          },
        },
      }, {
        tag: "energyChart",
        fallback: () => note(parent, "Energy chart failed to render — see the monthly table below."),
      });
      if (fc && fc.basis) {
        note(parent, `Forecast basis: ${this._round(fc.basis.avg, 1)} ± ${this._round(fc.basis.stdDev, 1)} over last ${fc.basis.n} readings (dashed = predicted, shaded = ±1σ range).`);
      }
    } catch (err) {
      console.error("[yearly-board:energyChart]", err);
      note(parent, "Energy chart failed to render — see the monthly table below.");
    }
  }

  // Whole-year per-day sleep chart (LINE, not bar) — same forecast treatment as
  // energy: actual nights solid, predicted trend dashed inside a ±1σ range band,
  // with a 7 h target reference line.
  _renderYearSleepChart(parent, meta, foundations, dailyOverlay, chartsOK, note) {
    const row = foundations && foundations.sleep && Array.isArray(foundations.sleep.row) ? foundations.sleep.row : null;
    if (!row || !row.some((v) => typeof v === "number")) { note(parent, "Sleep: no per-day data this year."); return; }
    if (!chartsOK) { note(parent, "Sleep chart unavailable (no Charts plugin) — see the monthly table below."); return; }

    try {
      const labels = (meta && Array.isArray(meta.dayLabels))
        ? meta.dayLabels.slice(0, row.length)
        : row.map((_, i) => String(i + 1));
      const values = row.map((v) => (typeof v === "number") ? v : null);
      const fc = foundations.sleep.forecast || null;
      const predicted = (fc && Array.isArray(fc.predicted)) ? fc.predicted.slice(0, row.length) : null;
      const bandLo = (fc && Array.isArray(fc.bandLo)) ? fc.bandLo.slice(0, row.length) : null;
      const bandHi = (fc && Array.isArray(fc.bandHi)) ? fc.bandHi.slice(0, row.length) : null;
      const flat7 = labels.map(() => 7);
      const grid = "var(--background-modifier-border)";
      const C = "rgba(120,100,190,0.85)";

      const datasets = [];
      if (bandLo && bandHi && bandLo.some((v) => typeof v === "number")) {
        datasets.push(
          { label: "Range", data: bandLo, borderColor: "rgba(120,100,190,0.20)", backgroundColor: "rgba(120,100,190,0.12)", borderWidth: 0, pointRadius: 0, fill: false, spanGaps: true },
          { label: "Range", data: bandHi, borderColor: "rgba(120,100,190,0.20)", backgroundColor: "rgba(120,100,190,0.12)", borderWidth: 0, pointRadius: 0, fill: "-1", spanGaps: true },
        );
      }
      datasets.push(
        { type: "line", label: "7 h target", data: flat7, borderColor: "rgba(90,180,110,0.7)", borderWidth: 1.5, borderDash: [4, 4], pointRadius: 0, fill: false },
      );
      datasets.push(
        { label: "Sleep actual", data: values, borderColor: C, backgroundColor: "rgba(120,100,190,0.12)", tension: 0.3, spanGaps: false, fill: false, pointRadius: 0 },
      );
      if (predicted && predicted.some((v) => typeof v === "number")) {
        datasets.push({ label: "Sleep predicted", data: predicted, borderColor: "rgba(120,100,190,0.9)", borderDash: [5, 5], tension: 0.3, spanGaps: true, fill: false, pointRadius: 0 });
      }
      if (dailyOverlay) this._pushOverlayDatasets(datasets, dailyOverlay);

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
            legend: { position: "bottom", labels: { color: "var(--text-muted)", boxWidth: 12, font: { size: 10 }, filter: (item) => !/^(range)/i.test(item.text) } },
            tooltip: { callbacks: { label: (c) => this._overlayTooltip(c) } },
          },
        },
      }, {
        tag: "sleepChart",
        fallback: () => note(parent, "Sleep chart failed to render — see the monthly table below."),
      });
      if (fc && fc.basis) {
        note(parent, `Forecast basis: ${this._round(fc.basis.avg, 1)}h ± ${this._round(fc.basis.stdDev, 1)} over last ${fc.basis.n} nights (dashed = predicted, shaded = ±1σ range).`);
      }
    } catch (err) {
      console.error("[yearly-board:sleepChart]", err);
      note(parent, "Sleep chart failed to render — see the monthly table below.");
    }
  }

  _monthlyTable(data, MONTH_SHORT) {
    console.log("DATA", data);
    const wrap = document.createElement("div");
    wrap.style.cssText = "overflow-x: auto; max-width: 100%; margin: 4px 0 2px 0; -webkit-overflow-scrolling: touch;";

    const table = document.createElement("table");
    table.style.cssText = "border-collapse: collapse; font-size: 0.82em; min-width: max-content;";

    const energyMA = data.state?.energy?.monthlyAvgs || [];
    const sleepMA = data.foundations?.sleep?.monthlyAvgs || [];
    const cnMonthly = data.cannabis?.monthlyFlower || [];
    const regMT = data.events?.regulation?.monthlyTotals || [];
    const audhdMT = data.audhd?.monthlyTotals || [];

    // Header.
    const thead = document.createElement("thead");
    const htr = document.createElement("tr");
    const corner = document.createElement("th");
    corner.style.cssText = "text-align: left; padding: 3px 8px; border-bottom: 2px solid var(--background-modifier-border); position: sticky; left: 0; background: var(--background-primary); z-index: 1;";
    corner.textContent = "Month";
    htr.appendChild(corner);
    for (let m = 0; m < 12; m++) {
      const th = document.createElement("th");
      th.style.cssText = "text-align: center; padding: 3px 7px; white-space: nowrap; font-weight: 600; border-bottom: 2px solid var(--background-modifier-border);";
      th.textContent = MONTH_SHORT[m];
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    const buildRow = (label, values, dp, suffix) => {
      const tr = document.createElement("tr");
      tr.style.cssText = "border-bottom: 1px solid var(--background-modifier-border);";
      const lbl = document.createElement("td");
      lbl.textContent = label;
      lbl.style.cssText = "padding: 4px 8px; white-space: nowrap; font-weight: 500; position: sticky; left: 0; background: var(--background-primary);";
      tr.appendChild(lbl);
      for (let m = 0; m < 12; m++) {
        const v = values[m];
        const td = document.createElement("td");
        td.style.cssText = "padding: 4px 7px; text-align: center; white-space: nowrap;";
        if (typeof v === "number") {
          td.textContent = this._round(v, dp || 1) + (suffix || "");
        } else {
          td.textContent = "·";
          td.style.color = "var(--text-faint)";
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    };

    if (energyMA.length) buildRow("🔋 Energy", energyMA, 1, "");
    if (sleepMA.length) buildRow("💤 Sleep (h)", sleepMA, 1, "");
    if (cnMonthly.length) buildRow("🌿 Flower (g)", cnMonthly, 1, "");
    if (regMT.length) buildRow("🧠 Regulation", regMT, 0, "");
    if (audhdMT.length) buildRow("🧩 AuDHD", audhdMT, 0, "");

    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  Seasons — Q1-Q4 quarterly comparison panel
  // ════════════════════════════════════════════════════════════════════════════

  _seasonsPanel(seasons) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 4px 0;";

    const qNames = { Q1: "Winter (Q1)", Q2: "Spring (Q2)", Q3: "Summer (Q3)", Q4: "Autumn (Q4)" };
    for (const q of ["Q1", "Q2", "Q3", "Q4"]) {
      const s = seasons[q];
      const cell = document.createElement("div");
      cell.style.cssText = "padding: 8px 10px; border-radius: 6px; background: var(--background-secondary); text-align: center;";

      const label = document.createElement("div");
      label.style.cssText = "font-weight: 600; font-size: 0.85em; margin-bottom: 4px;";
      label.textContent = qNames[q];
      cell.appendChild(label);

      if (s) {
        if (s.energyAvg !== null) {
          const e = document.createElement("div");
          e.style.cssText = "font-size: 1.1em; font-weight: 700;";
          e.textContent = `${this._round(s.energyAvg, 1)}`;
          cell.appendChild(e);
        }
        if (s.sleepAvg !== null) {
          const sl = document.createElement("div");
          sl.style.cssText = "font-size: 0.78em; color: var(--text-muted);";
          sl.textContent = `${this._round(s.sleepAvg, 1)}h sleep`;
          cell.appendChild(sl);
        }
        const details = document.createElement("div");
        details.style.cssText = "font-size: 0.72em; color: var(--text-faint); margin-top: 3px;";
        details.textContent = `${s.strainTotal} strain · ${s.regEvents} reg`;
        cell.appendChild(details);
      }
      wrap.appendChild(cell);
    }
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  Trends — 12-month spark lines for energy, sleep, capacity, strain
  // ════════════════════════════════════════════════════════════════════════════

  _trendsPanel(trends, MONTH_SHORT) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-direction: column; gap: 10px; margin: 4px 0;";

    const C = this._viz.summaryColour();

    const line = (label, vals, max, suffix, colour, direction) => {
      const row = document.createElement("div");
      row.style.cssText = "display: grid; grid-template-columns: 8em 1fr auto; column-gap: 12px; align-items: center; min-height: 26px;";

      const lbl = document.createElement("span");
      lbl.textContent = label;
      lbl.style.cssText = "color: var(--text-muted); font-size: 0.88em;";
      row.appendChild(lbl);

      const bars = this._viz.miniBars(vals, { color: colour, max });
      const barWrap = document.createElement("div");
      barWrap.style.cssText = "display: flex; align-items: center; height: 100%; overflow: hidden;";
      barWrap.title = "Jan → Dec";
      barWrap.appendChild(bars);
      row.appendChild(barWrap);

      const dir = document.createElement("span");
      let dirColour = "var(--text-muted)";
      let dirTxt = direction || "stable";
      if (direction === "improving" || direction === "rising") dirColour = "var(--color-green, #4a8a3a)";
      else if (direction === "declining" || direction === "falling") dirColour = "var(--color-red, #c84a4a)";
      dir.textContent = dirTxt;
      dir.style.cssText = `font-size: 0.78em; color: ${dirColour}; text-transform: capitalize;`;
      row.appendChild(dir);

      wrap.appendChild(row);
    };

    if (trends.energy) {
      line("🔋 Energy", trends.energy.monthlyAvgs, 10, "(0-10)", C.energy, trends.energy.direction);
    }
    if (trends.sleep) {
      line("💤 Sleep", trends.sleep.monthlyAvgs, 10, "h", C.sleep, trends.sleep.direction);
    }
    if (trends.capacity) {
      line("🪫 Capacity", trends.capacity.monthlyAvgs, 5, "", "rgba(200,74,74,0.85)", trends.capacity.direction);
    }
    if (trends.audhdStrain) {
      // For strain, invert direction display: "up" is "declining".
      const strainDir = trends.audhdStrain.direction === "improving" ? "declining"
        : trends.audhdStrain.direction === "declining" ? "improving" : "stable";
      line("🧩 AuDHD strain", trends.audhdStrain.monthlyTotals, null, "", "rgba(138,106,196,0.85)", strainDir);
    }

    // H1 vs H2 summary for energy.
    if (trends.energy && trends.energy.h1vsh2) {
      const e = trends.energy;
      const summary = document.createElement("div");
      summary.style.cssText = "font-size: 0.82em; color: var(--text-muted); margin-top: 4px; padding: 6px 8px; border-radius: 4px; background: var(--background-secondary);";
      const arrow = e.h1vsh2 === "up" ? "↗" : e.h1vsh2 === "down" ? "↘" : "→";
      summary.textContent = `H1 ${this._round(e.h1Avg, 1)} → H2 ${this._round(e.h2Avg, 1)} ${arrow} (volatility: ${this._round(e.volatility, 2)})`;
      wrap.appendChild(summary);
    }

    wrap.appendChild(this._viz.legend());
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  AuDHD — domain x valence panel
  // ════════════════════════════════════════════════════════════════════════════

  _audhdPanel(a) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-direction: column; gap: 8px; margin: 2px 0;";

    const chips = document.createElement("div");
    chips.style.cssText = "display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 2px;";
    chips.appendChild(this._viz.badge(`🧩 ${a.yearlyTotal} moments`, "neutral"));
    chips.appendChild(this._viz.badge(`💪 ${a.strengthTotal} strength`, a.strengthTotal > 0 ? "green" : "neutral"));
    chips.appendChild(this._viz.badge(`🌀 ${a.strainTotal} strain`, a.strainTotal > 0 ? "amber" : "neutral"));
    if (typeof a.intensityMean === "number") {
      chips.appendChild(this._viz.badge(`⚡ ${this._round(a.intensityMean, 1)}/5 avg`, "neutral"));
    }
    wrap.appendChild(chips);

    const domains = Array.isArray(a.allDomains) ? a.allDomains : [];
    if (!domains.length) {
      const none = document.createElement("div");
      none.textContent = "No AuDHD trait moments recorded this year.";
      none.style.cssText = "color: var(--text-muted); font-size: 0.85em;";
      wrap.appendChild(none);
      return wrap;
    }

    const max = Math.max(1, ...domains.map((d) => Math.max(d.strength, d.strain)));
    const GREEN = "var(--color-green, #4a8a3a)";
    const STRAIN = "var(--color-orange, #c8763a)";

    for (let i = 0; i < domains.length; i++) {
      const d = domains[i];
      const row = document.createElement("div");
      row.style.cssText = "display: grid; grid-template-columns: 9.5em 1fr auto; column-gap: 14px;"
        + " align-items: center; min-height: 28px; padding: 3px 0;"
        + (i < domains.length - 1 ? " border-bottom: 1px solid var(--background-modifier-border);" : "");

      const name = document.createElement("div");
      name.textContent = `${d.icon} ${d.domain}`;
      name.style.cssText = "font-size: 0.88em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text-normal);";
      row.appendChild(name);

      const diverge = document.createElement("div");
      diverge.style.cssText = "display: grid; grid-template-columns: 1fr 2px 1fr; align-items: center; height: 14px;";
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
      stat.style.cssText = "text-align: right; white-space: nowrap; font-size: 0.8em;";
      stat.innerHTML = `<span style="color:${STRAIN};">${d.strain}🌀</span> · <span style="color:${GREEN};">${d.strength}💪</span>`;
      row.appendChild(stat);

      wrap.appendChild(row);
    }

    const foot = document.createElement("div");
    foot.textContent = "Left = strain · right = strength. Collected moments only.";
    foot.style.cssText = "color: var(--text-faint); font-size: 0.78em; margin-top: 2px;";
    wrap.appendChild(foot);
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  Supporting trackers — compact intake panel
  // ════════════════════════════════════════════════════════════════════════════

  _intakePanel(intake, MONTH_SHORT) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-direction: column; gap: 6px; margin: 2px 0;";

    const keys = Object.keys(intake);
    for (const key of keys) {
      const it = intake[key];
      const row = document.createElement("div");
      row.style.cssText = "display: grid; grid-template-columns: 10em 1fr auto; column-gap: 12px; align-items: center; min-height: 24px;";

      const lbl = document.createElement("span");
      lbl.textContent = `${it.icon} ${it.label}`;
      lbl.style.cssText = "font-size: 0.88em; color: var(--text-muted);";
      row.appendChild(lbl);

      const bars = this._viz.miniBars(it.monthlyAvgs, { color: this._viz.intakeColour({ key: key, label: it.label }) });
      const barWrap = document.createElement("div");
      barWrap.style.cssText = "display: flex; align-items: center; height: 100%; overflow: hidden;";
      barWrap.title = "Jan → Dec";
      barWrap.appendChild(bars);
      row.appendChild(barWrap);

      const stat = document.createElement("span");
      stat.style.cssText = "font-size: 0.82em; text-align: right; white-space: nowrap;";
      stat.textContent = `${this._fmtStat(it.yearlyTotal, it.dp)}${it.unit ? " " + it.unit : ""}`;
      row.appendChild(stat);

      wrap.appendChild(row);
    }
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  Year-over-year — delta chips
  // ════════════════════════════════════════════════════════════════════════════

  _deltaChips(comparison) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; flex-wrap: wrap; gap: 6px; margin: 2px 0; align-items: center;";

    const caption = document.createElement("span");
    caption.textContent = `vs ${comparison.priorYearLabel}:`;
    caption.style.cssText = "font-size: 0.8em; color: var(--text-muted); margin-right: 2px;";
    wrap.appendChild(caption);

    const d = comparison.deltas || {};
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
      none.textContent = "no prior year data";
      none.style.cssText = "font-size: 0.8em; color: var(--text-faint); font-style: italic;";
      wrap.appendChild(none);
    }
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  Monthly mini-bars — a 12-month bar row for any metric
  // ════════════════════════════════════════════════════════════════════════════

  _monthlyBars(values, MONTH_SHORT, suffix, colour) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: grid; grid-template-columns: repeat(12, 1fr); gap: 4px; align-items: end; margin: 8px 0 4px 0; min-height: 50px;";
    const vals = Array.isArray(values) ? values : [];
    const max = Math.max(0.001, ...vals.filter((v) => typeof v === "number" && v > 0));

    for (let m = 0; m < 12; m++) {
      const v = vals[m];
      const col = document.createElement("div");
      col.style.cssText = "display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 2px;";

      const bar = this._viz.miniBar(v, { color: colour, max, maxHeight: 36, width: "80%" });
      bar.title = v != null && typeof v === "number"
        ? `${MONTH_SHORT[m]}: ${this._round(v, 1)}${suffix}`
        : `${MONTH_SHORT[m]}: no data`;
      col.appendChild(bar);

      const lbl = document.createElement("div");
      lbl.textContent = MONTH_SHORT[m].slice(0, 1);
      lbl.style.cssText = "font-size: 0.62em; color: var(--text-muted);";
      col.appendChild(lbl);

      wrap.appendChild(col);
    }
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  Narrative + utility helpers
  // ════════════════════════════════════════════════════════════════════════════

  _narrative(data) {
    const parts = [];
    const s = data.state;
    const f = data.foundations;
    if (s && s.energy && s.energy.yearlyAvg !== null) {
      const arrow = s.energy.trend && s.energy.trend.arrow ? ` ${s.energy.trend.arrow}` : "";
      parts.push(`Energy averaged ${this._round(s.energy.yearlyAvg, 1)}/10${arrow}`);
    }
    if (f && f.sleep && f.sleep.yearlyAvg !== null) {
      parts.push(`sleep ${this._round(f.sleep.yearlyAvg, 1)} h/night`);
    }
    if (data.cannabis) {
      parts.push(`cannabis ${this._round(data.cannabis.flowerYearG, 0)} g`);
    }
    if (data.events) {
      const bits = [];
      if (data.events.regulation.yearlyTotal) bits.push(`${data.events.regulation.yearlyTotal} regulation`);
      if (data.events.panic.yearlyTotal) bits.push(`${data.events.panic.yearlyTotal} panic`);
      if (bits.length) parts.push(bits.join(", "));
    }
    if (!parts.length) return "Not enough logged this year to summarise yet.";
    return parts.join("  ·  ") + ".";
  }

  _round(n, dp) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "—";
    const f = Math.pow(10, dp);
    return (Math.round(n * f) / f).toFixed(dp);
  }

  _fmtStat(n, dp) {
    const s = this._round(n, typeof dp === "number" ? dp : 1);
    if (s === "—") return s;
    return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
  }

  _esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * Drop the per-year DOM cache (e.g. when the underlying vault data changes).
   */
  clearCache() {
    this._domCache.clear();
    this._cacheMeta.clear();
  }

  /**
   * Return the cached metadata (hash / sectionHashes / updatedAt) for a year, or null.
   * @param {string} yearStartISO
   */
  getCacheInfo(yearStartISO) {
    if (this._cacheMeta.has(yearStartISO)) {
      const m = this._cacheMeta.get(yearStartISO);
      return { hash: m.hash || null, sectionHashes: m.sectionHashes || null, updatedAt: m.updatedAt || null };
    }
    return null;
  }

  /**
   * Compare a fresh section-hash map against the last rendered year and return the
   * set of section keys that changed (added/removed/different hash).
   * @param {string} yearStartISO
   * @param {Object<string,string>} currentSectionHashes
   */
  changedSectionsSince(yearStartISO, currentSectionHashes) {
    const cur = currentSectionHashes || {};
    const prev = this.getCacheInfo(yearStartISO);
    const prevSections = (prev && prev.sectionHashes) || {};
    const changed = new Set();
    for (const k of new Set([...Object.keys(cur), ...Object.keys(prevSections)])) {
      if (prevSections[k] !== cur[k]) changed.add(k);
    }
    return changed;
  }

  _sectionFail(root, name, err) {
    console.error(`[yearly-board:${name}]`, err);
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
