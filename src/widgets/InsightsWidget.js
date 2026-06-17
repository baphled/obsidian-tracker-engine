// @ts-check
/**
 * InsightsWidget — cross-tracker insight engine (5 observations).
 *
 * Extracted from TrackerWidgets.renderInsights(). Accepts adapters + atom
 * instances. Each insight is independently try/catch-guarded so one failure
 * never blanks the widget.
 *
 * Insignts:
 *   1. Sleep × cannabis correlation (paired-night stats)
 *   2. Cannabis vs monthly cap (projection)
 *   3. Regulation triggers (top trigger from quick-log)
 *   4. Stack co-occurrence (cannabis + nicotine within 2h)
 *   5. Routine adherence (morning + wind-down %)
 *
 * Usage:
 *   import { InsightsWidget } from '../widgets/InsightsWidget.js';
 *   const widget = new InsightsWidget({ dvAdapter, dates, derive, correlations });
 *   await widget.render(container);
 *
 * @module
 */

export class InsightsWidget {
  /**
   * @param {Object} opts
   * @param {Object} opts.dvAdapter — DataviewAdapter instance
   * @param {Object} opts.dates — TrackerDates instance
   * @param {Object} [opts.derive] — TrackerDerive instance
   * @param {Object} [opts.correlations] — TrackerCorrelations instance
   * @param {Object} [opts.settings] — optional SettingsStore (for cap overrides)
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object} */
    this._dv = opts.dvAdapter;
    /** @type {Object} */
    this._dates = opts.dates;
    /** @type {Object|null} */
    this._derive = opts.derive || null;
    /** @type {Object|null} */
    this._correlations = opts.correlations || null;
    /** @type {Object|null} */
    this._settings = opts.settings || null;

    this.CANNABIS_MONTHLY_CAP_FLOWER_G = 60;
    this.CANNABIS_MONTHLY_CAP_OIL_ML = 30;
  }

  /** Apply settings overrides if available. */
  _applySettings() {
    if (this._settings && this._settings.initialized) {
      const fCap = this._settings.get("cannabis_flower_cap_g");
      if (fCap !== null) this.CANNABIS_MONTHLY_CAP_FLOWER_G = fCap;
      const oCap = this._settings.get("cannabis_oil_cap_ml");
      if (oCap !== null) this.CANNABIS_MONTHLY_CAP_OIL_ML = oCap;
    }
  }

  /**
   * Render insights into a DOM container.
   * @param {HTMLElement} container — DOM element
   */
  async render(container) {
    this._applySettings();
    const td = this._dates;
    const dv = this._dv;
    const tderive = this._derive;
    const tc = this._correlations;

    const fmt = (n, digits) =>
      (n === null || n === undefined || Number.isNaN(n) || !Number.isFinite(n))
        ? "—"
        : n.toFixed(digits);
    const signed = (n, digits) => (n >= 0 ? `+${fmt(n, digits)}` : fmt(n, digits));

    // Outer card
    const root = document.createElement("div");
    root.style.cssText = "margin: 8px 0; padding: 8px 12px; border-radius: 6px; background: var(--background-secondary); border-left: 3px solid var(--text-accent);";

    const head = document.createElement("div");
    head.style.cssText = "font-weight: 600; margin-bottom: 6px; font-size: 0.9em;";
    head.textContent = "💡 Insights";
    root.appendChild(head);

    let realInsights = 0;

    const line = (text, ready) => {
      const div = document.createElement("div");
      div.textContent = text;
      div.style.cssText = ready
        ? "margin: 4px 0; font-size: 0.9em;"
        : "margin: 4px 0; font-size: 0.85em; opacity: 0.6; font-style: italic;";
      root.appendChild(div);
      if (ready) realInsights++;
    };

    const insightFail = (name, err) => {
      console.error(`[insights:${name}]`, err);
      const div = document.createElement("div");
      div.textContent = `⚠ ${name} unavailable`;
      div.style.cssText = "margin: 4px 0; font-size: 0.85em; opacity: 0.55; font-style: italic;";
      root.appendChild(div);
    };

    // ═══ 1. Sleep × cannabis (30d) ════════════════════════════════════════════
    try {
      const MIN_PAIRED = 3;
      if (tc && typeof tc.correlate === "function") {
        const { stats } = tc.correlate(dv, td.lastNDays(30, td.todayISO()));
        const paired = stats.pairedCannabisWithSleep;
        const onH = stats.avgSleepAfterCannabis;
        const offH = stats.avgSleepAfterNoCannabis;
        if (paired >= MIN_PAIRED && onH !== null && offH !== null) {
          const delta = onH - offH;
          line(`💤 × 🌿: sleep on cannabis nights ${fmt(onH, 1)}h vs ${fmt(offH, 1)}h other nights (${signed(delta, 1)}h, n=${paired}).`, true);
        } else if (paired < MIN_PAIRED) {
          const need = MIN_PAIRED - paired;
          line(`💤 × 🌿: need ${need} more paired cannabis+sleep night${need === 1 ? "" : "s"} (have ${paired}/${MIN_PAIRED}).`, false);
        } else if (offH === null && onH !== null) {
          line(`💤 × 🌿: ${paired} paired nights but no cannabis-free sleep data in this window to compare against.`, false);
        } else if (onH === null && offH !== null) {
          line(`💤 × 🌿: ${paired} paired nights but cannabis sleep average unavailable.`, false);
        } else {
          line(`💤 × 🌿: ${paired} paired nights, insufficient data for comparison.`, false);
        }
      } else {
        line(`💤 × 🌿: correlation engine unavailable.`, false);
      }
    } catch (err) {
      insightFail("Sleep × cannabis", err);
    }

    // ═══ 2. Cannabis vs monthly cap ═══════════════════════════════════════════
    try {
      const MIN_DOSES = 3;
      const todayISO = td.todayISO();
      const monthPrefix = todayISO.slice(0, 7);
      const dayOfMonth = parseInt(todayISO.slice(8, 10), 10);

      const monthDoses = dv.pages("#type/cannabis-dose-log")
        .filter((p) => { const d = td.pageDateISO(p); return d && d.startsWith(monthPrefix); });

      if (monthDoses.length >= MIN_DOSES) {
        let flowerG = 0;
        let oilMl = 0;
        for (const p of monthDoses) {
          flowerG += tderive && typeof tderive.cannabisCapContribution === "function"
            ? tderive.cannabisCapContribution(p)
            : (p.route !== "oil" && typeof p.amount_g === "number" ? p.amount_g : 0);
          if (p.route === "oil" && typeof p.amount_ml === "number") oilMl += p.amount_ml;
        }
        const flowerCap = this.CANNABIS_MONTHLY_CAP_FLOWER_G;
        const oilCap = this.CANNABIS_MONTHLY_CAP_OIL_ML;
        const flowerPct = flowerCap > 0 ? flowerG / flowerCap : 0;
        const oilPct = oilCap > 0 ? oilMl / oilCap : 0;
        const useFlower = flowerPct >= oilPct;
        const used = useFlower ? flowerG : oilMl;
        const cap = useFlower ? flowerCap : oilCap;
        const unit = useFlower ? "g flower" : "ml oil";
        const projected = dayOfMonth > 0 ? (used / dayOfMonth) * new Date(parseInt(todayISO.slice(0, 4)), parseInt(todayISO.slice(5, 7)), 0).getDate() : used;
        const flag = projected > cap ? "🔴 " : "";
        line(`🌿 At this pace ~${fmt(projected, 1)} ${unit} by month-end (${fmt(used, 1)} so far, cap ${cap}). ${flag}`.trim(), true);
      } else {
        const need = Math.max(0, MIN_DOSES - monthDoses.length);
        line(`🌿 Cap projection: need ${need} more dose${need === 1 ? "" : "s"} this month (have ${monthDoses.length}/${MIN_DOSES}).`, false);
      }
    } catch (err) {
      insightFail("Cannabis vs cap", err);
    }

    // ═══ 3. Regulation triggers (28d) ═════════════════════════════════════════
    try {
      const MIN_TRIGGERED = 3;
      const cutoffISO = td.daysAgoISO(28);
      const counts = new Map();
      let triggered = 0;
      for (const p of dv.pages("#type/quick-log")) {
        const d = td.pageDateISO(p);
        if (!d || d < cutoffISO) continue;
        const t = (typeof p.trigger === "string") ? p.trigger.trim() : "";
        if (!t) continue;
        triggered++;
        counts.set(t, (counts.get(t) || 0) + 1);
      }
      if (triggered >= MIN_TRIGGERED && counts.size > 0) {
        const [topTrigger, topN] = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0];
        line(`🧠 Most common regulation trigger (28d): "${topTrigger}" ×${topN} of ${triggered} logged.`, true);
      } else {
        const need = Math.max(0, MIN_TRIGGERED - triggered);
        line(`🧠 Triggers: need ${need} more regulation log${need === 1 ? "" : "s"} with a trigger (have ${triggered}/${MIN_TRIGGERED}).`, false);
      }
    } catch (err) {
      insightFail("Regulation triggers", err);
    }

    // ═══ 4. Stack co-occurrence (14d) ═════════════════════════════════════════
    try {
      const MIN_DOSES = 3;
      const cutoffISO = td.daysAgoISO(14);
      const recentDoses = dv.pages("#type/cannabis-dose-log")
        .filter((p) => { const d = td.pageDateISO(p); return d && d >= cutoffISO; });

      if (recentDoses.length >= MIN_DOSES && tderive && typeof tderive.presentWithinHours === "function") {
        let withNicotine = 0;
        for (const p of recentDoses) {
          const d = td.pageDateISO(p);
          const time = (typeof p.dose_time === "string" || typeof p.dose_time === "number")
            ? String(p.dose_time).trim()
            : "";
          const refISO = (d && /^\d{1,2}:\d{2}/.test(time)) ? `${d}T${time.slice(0, 5)}` : d;
          if (refISO && tderive.presentWithinHours(dv, "type/nicotine-log", refISO, 2, "consumed_time")) {
            withNicotine++;
          }
        }
        const pct = Math.round((withNicotine / recentDoses.length) * 100);
        line(`🚬 Nicotine present within 2h of ${pct}% of recent doses (${withNicotine}/${recentDoses.length}, 14d).`, true);
      } else {
        const need = Math.max(0, MIN_DOSES - recentDoses.length);
        line(`🚬 Stack overlap: need ${need} more dose${need === 1 ? "" : "s"} in the last 14d (have ${recentDoses.length}/${MIN_DOSES}).`, tderive && typeof tderive.presentWithinHours === "function");
      }
    } catch (err) {
      insightFail("Stack co-occurrence", err);
    }

    // ═══ 5. Routine adherence (14d) ═══════════════════════════════════════════
    try {
      const WINDOW = 14;
      const cutoffISO = td.daysAgoISO(WINDOW - 1);
      const daysWith = (map) => {
        let n = 0;
        for (const d of map.keys()) if (d >= cutoffISO) n++;
        return n;
      };

      if (tderive && typeof tderive.countByDate === "function") {
        const morningDays = daysWith(tderive.countByDate(dv, "type/morning-routine"));
        const windDownDays = daysWith(tderive.countByDate(dv, "type/night-routine"));

        if (morningDays > 0 || windDownDays > 0) {
          const mPct = Math.round((morningDays / WINDOW) * 100);
          const wPct = Math.round((windDownDays / WINDOW) * 100);
          line(`🏛 Routines (14d): 🌞 Morning ${mPct}% · 🌙 Wind-Down ${wPct}% of days logged.`, true);
        } else {
          line(`🏛 Routines: no Morning or Wind-Down logs in the last ${WINDOW} days yet.`, false);
        }
      } else {
        line(`🏛 Routines: routine engine unavailable.`, false);
      }
    } catch (err) {
      insightFail("Routine adherence", err);
    }

    // ═══ All-gated nudge ══════════════════════════════════════════════════════
    if (realInsights === 0) {
      const nudge = document.createElement("div");
      nudge.textContent = "Keep logging — insights unlock as data builds.";
      nudge.style.cssText = "margin: 4px 0; font-size: 0.85em; opacity: 0.7; font-style: italic;";
      root.appendChild(nudge);
    }

    container.appendChild(root);
  }
}
