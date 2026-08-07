// @ts-check
import { PARAMS } from "../constants/params.js";
import { ThresholdStore } from "../components/ThresholdStore.js";
/**
 * InsightsWidget — cross-tracker insight engine (10 observations).
 *
 * Extracted from TrackerWidgets.renderInsights(). Accepts adapters + atom
 * instances. Each insight is independently try/catch-guarded so one failure
 * never blanks the widget.
 *
 * Insights:
 *   1. Sleep × cannabis correlation (paired-night stats)
 *   2. Cannabis vs monthly cap (projection)
 *   3. Regulation triggers (top trigger from quick-log)
 *   4. Stack co-occurrence (cannabis + nicotine within 2h)
 *   5. Routine adherence (morning + wind-down %)
 *   6. Wind-Down × Sleep quality (restful share comparison)
 *   7. Energy × Sleep hours (long vs short night energy)
 *   8. Day-of-week cannabis clustering (28d dose distribution)
 *   9. Product effectiveness (avg state shift per product)
 *  10. Cannabis use trend (weekly count vs 4wk average)
 *
 * Usage:
 *   import { InsightsWidget } from '../widgets/InsightsWidget.js';
 *   const widget = new InsightsWidget({ dvAdapter, dates, derive, correlations, fileClassReader });
 *   await widget.render(container);
 *
 * @module
 */

import { TAGS } from "../constants/tags.js";

export class InsightsWidget {
  /**
   * @param {object} opts
   * @param {Object} opts.dvAdapter - DataviewAdapter instance
   * @param {Object} opts.dates - TrackerDates instance
   * @param {Object} opts.derive - TrackerDerive instance
   * @param {Object} opts.correlations - TrackerCorrelations instance
   * @param {Object} opts.settings - optional SettingsStore (for cap overrides)
   * @param {Object} [opts.fileClassReader] - optional FileClassReader for metadata-backed cannabis option lists
   * @param {string[]} [opts.cannabisProducts] - optional explicit product list override for tests
   * @param {ThresholdStore} [opts.thresholdStore] - optional ThresholdStore for threshold resolution
   */
  constructor(opts) {
    opts = /** @type {any} */ (opts || {});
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
    /** @type {ThresholdStore|null} */
    this._thresholdStore = opts.thresholdStore || null;
    /** @type {ReadonlyArray<string>} */
    this._cannabisProducts = [];
    try {
      this._cannabisProducts = (opts.fileClassReader && typeof opts.fileClassReader.options === 'function')
        ? opts.fileClassReader.options('Cannabis Dose Log', 'product')
        : (Array.isArray(opts.cannabisProducts) ? opts.cannabisProducts : []);
    } catch {
      this._cannabisProducts = Array.isArray(opts.cannabisProducts) ? opts.cannabisProducts : [];
    }
    /** @type {Record<string, any>} */
    this._thresholds = { ...PARAMS, ...(this._thresholdStore ? this._thresholdStore.all() : {}) };

    const ts = this._thresholdStore;
    const resolveNumberThreshold = (key, fallback) => {
      const value = /** @type {any} */ (ts ? ts.get(key) : undefined);
      return typeof value === "number" && Number.isFinite(value) ? value : fallback;
    };
    this.CANNABIS_MONTHLY_CAP_FLOWER_G = resolveNumberThreshold('CANNABIS_FLOWER_CAP_G', 60);
    this.CANNABIS_MONTHLY_CAP_OIL_ML = resolveNumberThreshold('CANNABIS_OIL_CAP_ML', 30);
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
   * Hydrate settings from dashboard render context.
   * @param {Object} opts
   */
  _hydrateFromRenderContext(opts) {
    if (!opts || typeof opts !== 'object') return;
    if (!this._settings && opts.settingsStore) this._settings = opts.settingsStore;
  }

  /**
   * Resolve the allowance-cycle end day from settings.
   * @returns {number}
   */
  _resolveAllowanceCycleEndDay() {
    if (!this._settings || this._settings.initialized !== true || typeof this._settings.get !== 'function') {
      return 23;
    }

    const value = this._settings.get('cannabis_allowance_cycle_end_day');
    return typeof value === 'number' && Number.isFinite(value) ? value : 23;
  }

  /**
   * Render insights into a DOM container.
   * @param {HTMLElement} container — DOM element
   */
  async render(container, opts = {}) {
    this._hydrateFromRenderContext(opts);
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
      if (tc && typeof tc.correlate === "function") {
        const { stats } = tc.correlate(dv, td.lastNDays(this._thresholds.INSIGHTS_LOOKBACK_DAYS, td.todayISO()));
        const paired = stats.pairedCannabisWithSleep;
        const onH = stats.avgSleepAfterCannabis;
        const offH = stats.avgSleepAfterNoCannabis;
        if (paired >= this._thresholds.INSIGHTS_MIN_PAIRED_NIGHTS && onH !== null && offH !== null) {
          const delta = onH - offH;
          line(`💤 × 🌿: sleep on cannabis nights ${fmt(onH, 1)}h vs ${fmt(offH, 1)}h other nights (${signed(delta, 1)}h, n=${paired}).`, true);
        } else if (paired < this._thresholds.INSIGHTS_MIN_PAIRED_NIGHTS) {
          const need = this._thresholds.INSIGHTS_MIN_PAIRED_NIGHTS - paired;
          line(`💤 × 🌿: need ${need} more paired cannabis+sleep night${need === 1 ? "" : "s"} (have ${paired}/${this._thresholds.INSIGHTS_MIN_PAIRED_NIGHTS}).`, false);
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
      const todayISO = td.todayISO();
      const cycleEndDay = this._resolveAllowanceCycleEndDay();
      const period = td.allowancePeriod(todayISO, cycleEndDay);
      const periodStartMs = Date.parse(`${period.start}T00:00:00`);
      const periodEndMs = Date.parse(`${period.end}T00:00:00`);
      const periodDays = Math.max(1, Math.floor((periodEndMs - periodStartMs) / 86400000) + 1);
      const daysElapsed = Math.max(1, Math.floor((Date.parse(`${todayISO}T00:00:00`) - periodStartMs) / 86400000) + 1);

      const monthDoses = dv.pages(TAGS.CANNABIS)
        .filter((p) => { const d = td.pageDateISO(p); return d && d >= period.start && d <= period.end; });

        if (monthDoses.length >= this._thresholds.INSIGHTS_MIN_DOSES) {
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
        const projected = daysElapsed > 0 ? (used / daysElapsed) * periodDays : used;
        const flag = projected > cap ? "🔴 " : "";
        line(`🌿 At this pace ~${fmt(projected, 1)} ${unit} by allowance end (${fmt(used, 1)} so far, cap ${cap}). ${flag}`.trim(), true);
      } else {
        const need = Math.max(0, this._thresholds.INSIGHTS_MIN_DOSES - monthDoses.length);
        line(`🌿 Cap projection: need ${need} more dose${need === 1 ? "" : "s"} in this allowance period (have ${monthDoses.length}/${this._thresholds.INSIGHTS_MIN_DOSES}).`, false);
      }
    } catch (err) {
      insightFail("Cannabis vs cap", err);
    }

    // ═══ 3. Regulation triggers (28d) ═════════════════════════════════════════
    try {
      const cutoffISO = td.daysAgoISO(28);
      const counts = new Map();
      let triggered = 0;
      for (const p of dv.pages(TAGS.QUICK_LOG)) {
        const d = td.pageDateISO(p);
        if (!d || d < cutoffISO) continue;
        const t = (typeof p.trigger === "string") ? p.trigger.trim() : "";
        if (!t) continue;
        triggered++;
        counts.set(t, (counts.get(t) || 0) + 1);
      }
      if (triggered >= this._thresholds.INSIGHTS_MIN_TRIGGERED && counts.size > 0) {
        const [topTrigger, topN] = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0];
        line(`🧠 Most common regulation trigger (28d): "${topTrigger}" ×${topN} of ${triggered} logged.`, true);
      } else {
        const need = Math.max(0, this._thresholds.INSIGHTS_MIN_TRIGGERED - triggered);
        line(`🧠 Triggers: need ${need} more regulation log${need === 1 ? "" : "s"} with a trigger (have ${triggered}/${this._thresholds.INSIGHTS_MIN_TRIGGERED}).`, false);
      }
    } catch (err) {
      insightFail("Regulation triggers", err);
    }

    // ═══ 4. Stack co-occurrence (14d) ═════════════════════════════════════════
    try {
      const cutoffISO = td.daysAgoISO(14);
      const recentDoses = dv.pages(TAGS.CANNABIS)
        .filter((p) => { const d = td.pageDateISO(p); return d && d >= cutoffISO; });

      if (recentDoses.length >= this._thresholds.INSIGHTS_MIN_DOSES && tderive && typeof tderive.presentWithinHours === "function") {
        let withNicotine = 0;
        for (const p of recentDoses) {
          const d = td.pageDateISO(p);
          const time = (typeof p.dose_time === "string" || typeof p.dose_time === "number")
            ? String(p.dose_time).trim()
            : "";
          const refISO = (d && /^\d{1,2}:\d{2}/.test(time)) ? `${d}T${time.slice(0, 5)}` : d;
          if (refISO && tderive.presentWithinHours(dv, "type/nicotine-log", refISO, this._thresholds.CANNABIS_NICOTINE_STACK_HOURS, "consumed_time")) {
            withNicotine++;
          }
        }
        const pct = Math.round((withNicotine / recentDoses.length) * 100);
        line(`🚬 Nicotine present within ${this._thresholds.CANNABIS_NICOTINE_STACK_HOURS}h of ${pct}% of recent doses (${withNicotine}/${recentDoses.length}, 14d).`, true);
      } else {
        const need = Math.max(0, this._thresholds.INSIGHTS_MIN_DOSES - recentDoses.length);
        line(`🚬 Stack overlap: need ${need} more dose${need === 1 ? "" : "s"} in the last 14d (have ${recentDoses.length}/${this._thresholds.INSIGHTS_MIN_DOSES}).`, tderive && typeof tderive.presentWithinHours === "function");
      }
    } catch (err) {
      insightFail("Stack co-occurrence", err);
    }

    // ═══ 5. Routine adherence (14d) ═══════════════════════════════════════════
    try {
      const WINDOW = this._thresholds.CAPACITY_HISTORY_DAYS / 2;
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

    // ═══ 6. Wind-Down × Sleep quality ════════════════════════════════════════════
    try {
      const sleepPages = dv.pages(TAGS.SLEEP);
      const windDownPages = dv.pages(TAGS.NIGHT_ROUTINE);

      const windDownISOs = new Set(
        windDownPages.map((p) => td.pageDateISO(p)).filter(Boolean)
      );

      const restfulRe = new RegExp(this._thresholds.WIND_DOWN_RESTFUL_PATTERN, "i");

      let withWD = 0, withWDRestful = 0;
      let woWD = 0, woWDRestful = 0;

      for (const p of sleepPages) {
        const iso = td.pageDateISO(p);
        const q = typeof p.quality === "string" ? p.quality.trim() : null;
        if (!iso || !q) continue;
        const restful = restfulRe.test(q);
        // Prior day in local frame — subtract one calendar day
        const priorDate = new Date(iso + "T00:00:00");
        priorDate.setDate(priorDate.getDate() - 1);
        const priorISO = td._localISO(priorDate);
        if (windDownISOs.has(priorISO)) {
          withWD++;
          if (restful) withWDRestful++;
        } else {
          woWD++;
          if (restful) woWDRestful++;
        }
      }

      const MIN = this._thresholds.INSIGHTS_MIN_WIND_DOWN_NIGHTS;
      if (withWD >= MIN && woWD >= MIN) {
        const pctWith = Math.round((withWDRestful / withWD) * 100);
        const pctWithout = Math.round((woWDRestful / woWD) * 100);
        line(`🌙 × 💤: with wind-down, **${pctWith}%** restful nights (n=${withWD}); without, **${pctWithout}%** restful (n=${woWD})`, true);
      } else {
        line(`_🌙 × 💤: need ≥${MIN} nights each (wind-down done / missed) to compare. Currently: ${withWD} done, ${woWD} missed._`, false);
      }
    } catch (err) {
      insightFail("Wind-Down × Sleep", err);
    }

    // ═══ 7. Energy × Sleep hours ══════════════════════════════════════════════════
    try {
      const energyPages = dv.pages(TAGS.STATE_CHECK);
      const sleepPages = dv.pages(TAGS.SLEEP);

      const toNum = (v) => {
        if (typeof v === "number" && !Number.isNaN(v)) return v;
        if (typeof v === "string") {
          const n = parseInt(v, 10);
          return Number.isNaN(n) ? null : n;
        }
        return null;
      };

      // Average all energy readings per day (a day may have several checks)
      const energyAcc = new Map();
      for (const p of energyPages) {
        const iso = td.pageDateISO(p);
        const e = toNum(p.energy);
        if (iso && e !== null) {
          const acc = energyAcc.get(iso) || { sum: 0, n: 0 };
          acc.sum += e;
          acc.n += 1;
          energyAcc.set(iso, acc);
        }
      }

      // Pair each sleep entry's hours with same-day energy
      const pairs = [];
      for (const p of sleepPages) {
        const iso = td.pageDateISO(p);
        const hours = toNum(p.hours_slept);
        if (!iso || hours === null) continue;
        const dayEntry = energyAcc.get(iso);
        const energy = dayEntry ? dayEntry.sum / dayEntry.n : toNum(p.energy);
        if (energy === null) continue;
        pairs.push({ hours, energy });
      }

      const MIN_PAIRS = this._thresholds.INSIGHTS_MIN_ENERGY_SLEEP_PAIRS;
      const SPLIT = this._thresholds.INSIGHTS_SLEEP_SPLIT_H;

      if (pairs.length >= MIN_PAIRS) {
        const long = pairs.filter((x) => x.hours >= SPLIT);
        const short = pairs.filter((x) => x.hours < SPLIT);
        if (long.length && short.length) {
          const avgLong = long.reduce((s, x) => s + x.energy, 0) / long.length;
          const avgShort = short.reduce((s, x) => s + x.energy, 0) / short.length;
          line(`🔋 × 💤: avg energy on ≥${SPLIT}h nights **${fmt(avgLong, 1)}** vs <${SPLIT}h nights **${fmt(avgShort, 1)}** (n=${pairs.length} pairs)`, true);
        } else {
          const which = long.length ? `≥${SPLIT}h` : `<${SPLIT}h`;
          line(`_🔋 × 💤: ${pairs.length} pairs but all ${which} — need variation across the ${SPLIT}h boundary to compare._`, false);
        }
      } else {
        line(`_🔋 × 💤: need ≥${MIN_PAIRS} paired sleep+energy observations. Currently: ${pairs.length} pairs._`, false);
      }
    } catch (err) {
      insightFail("Energy × Sleep", err);
    }

    // ═══ 8. Day-of-week cannabis clustering (28d) ════════════════════════════════
    // Weekday derived from ISO date via local-frame Date (not Luxon).
    // getDay() returns 0=Sun…6=Sat; shift to Mon=0: (jsDay + 6) % 7.
    try {
      const cutoffISO = td.daysAgoISO(28);
      const recentDoses = dv.pages(TAGS.CANNABIS)
        .filter((p) => { const d = td.pageDateISO(p); return d && d >= cutoffISO; });

      const MIN_DOSES = this._thresholds.INSIGHTS_MIN_DOW_DOSES;

      if (recentDoses.length >= MIN_DOSES) {
        const counts = [0, 0, 0, 0, 0, 0, 0];
        for (const p of recentDoses) {
          const iso = td.pageDateISO(p);
          if (!iso) continue;
          const jsDay = new Date(iso + "T00:00:00").getDay();
          const monIdx = (jsDay + 6) % 7;
          counts[monIdx]++;
        }
        const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
        let maxIdx = 0;
        for (let i = 1; i < 7; i++) {
          if (counts[i] > counts[maxIdx]) maxIdx = i;
        }
        const parts = names.map((n, i) => `${n} ${counts[i]}`).join(" · ");
        line(`🌿 weekday cluster (28d): ${parts} ← heaviest: **${names[maxIdx]}**`, true);
      } else {
        line(`_🌿 weekday cluster: need ≥${MIN_DOSES} dose entries in last 28 days. Currently: ${recentDoses.length}._`, false);
      }
    } catch (err) {
      insightFail("DoW cannabis cluster", err);
    }

    // ═══ 9. Product effectiveness ════════════════════════════════════════════════
    try {
      const dosePages = dv.pages(TAGS.CANNABIS);
      const PRODUCTS = this._cannabisProducts;

      const toNum = (v) => {
        if (typeof v === "number" && !Number.isNaN(v)) return v;
        if (typeof v === "string") {
          const n = parseInt(v, 10);
          return Number.isNaN(n) ? null : n;
        }
        return null;
      };

      const groups = new Map();
      for (const name of PRODUCTS) groups.set(name, []);

      for (const p of dosePages) {
        const prod = typeof p.product === "string" ? p.product.trim() : null;
        if (!prod) continue;
        // Exact match first, then substring fallback for partials
        let matched = PRODUCTS.find((name) => name === prod);
        if (!matched) matched = PRODUCTS.find((name) => prod.includes(name) || name.includes(prod));
        if (!matched) continue;
        const before = toNum(p.state_before);
        const after = toNum(p.state_after);
        if (before === null || after === null) continue;
        /** @type {number[]} */ (groups.get(matched)).push(after - before);
      }

      const results = [];
      let bestName = null, bestCount = 0;
      for (const name of PRODUCTS) {
        /** @type {number[]} */ const arr = groups.get(name) || [];
        if (arr.length >= this._thresholds.INSIGHTS_MIN_DOSES) {
          const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
          results.push({ name, avg, n: arr.length, ok: true });
        } else {
          results.push({ name, avg: null, n: arr.length, ok: false });
        }
        if (arr.length > bestCount) {
          bestCount = arr.length;
          bestName = name;
        }
      }

      const anyReady = results.some((r) => r.ok);
      if (anyReady) {
        line(`🎯 Product effectiveness (avg shift, n=sessions):`, true);
        for (const r of results) {
          const bullet = document.createElement("div");
          if (r.ok) {
            bullet.textContent = `- ${r.name}: ${signed(r.avg, 1)} (n=${r.n})`;
            bullet.style.cssText = "margin: 2px 0 2px 16px; font-size: 0.9em;";
          } else {
            bullet.textContent = `- ${r.name}: insufficient n (n=${r.n})`;
            bullet.style.cssText = "margin: 2px 0 2px 16px; font-size: 0.85em; opacity: 0.6; font-style: italic;";
          }
          root.appendChild(bullet);
        }
      } else {
        const best = bestName ? `${bestName} (n=${bestCount})` : "none yet";
        line(`_🎯 Product effectiveness: need ≥${this._thresholds.INSIGHTS_MIN_DOSES} sessions per product. Best so far: ${best}._`, false);
      }
    } catch (err) {
      insightFail("Product effectiveness", err);
    }

    // ═══ 10. Cannabis use trend ════════════════════════════════════════════════════
    try {
      const dosePages = dv.pages(TAGS.CANNABIS);
      const MIN_WEEKS = this._thresholds.INSIGHTS_MIN_TREND_WEEKS;
      const DELTA = this._thresholds.INSIGHTS_CANNABIS_TREND_DELTA;

      const weekCounts = new Map();
      for (const p of dosePages) {
        const iso = td.pageDateISO(p);
        if (!iso) continue;
        const k = this._isoWeekKey(iso);
        weekCounts.set(k, (weekCounts.get(k) || 0) + 1);
      }

      if (weekCounts.size >= MIN_WEEKS) {
        const todayKey = this._isoWeekKey(td.todayISO());
        const yesterday = new Date(Date.now() - 86400000);
        const yesterdayISO = td._localISO(yesterday);
        const lastWeekKey = this._isoWeekKey(yesterdayISO);

        const thisN = weekCounts.get(todayKey) || 0;
        const lastN = weekCounts.get(lastWeekKey) || 0;

        // 4-week rolling average: average count over the last 4 calendar weeks
        const todayDate = new Date(td.todayISO() + "T00:00:00");
        const last4Keys = [];
        for (let i = 0; i < 4; i++) {
          const d = new Date(todayDate.getTime() - i * 7 * 86400000);
          last4Keys.push(this._isoWeekKey(td._localISO(d)));
        }
        const last4Total = last4Keys.reduce((s, k) => s + (weekCounts.get(k) || 0), 0);
        const avg4 = last4Total / 4;

        let dir = "→";
        if (thisN > avg4 + DELTA) dir = "↗";
        else if (thisN < avg4 - DELTA) dir = "↘";

        line(`📈 Cannabis trend: this week **${thisN}** sessions, last week ${lastN}, 4-wk avg ${fmt(avg4, 1)} (direction: ${dir})`, true);
      } else {
        line(`_📈 Cannabis trend: need ≥${MIN_WEEKS} weeks of dose data. Currently: ${weekCounts.size} week${weekCounts.size === 1 ? "" : "s"}._`, false);
      }
    } catch (err) {
      insightFail("Cannabis trend", err);
    }

    // ═══ All-gated nudge ════════════════════════════════════════════════════════
    if (realInsights === 0) {
      const nudge = document.createElement("div");
      nudge.textContent = "Keep logging — insights unlock as data builds.";
      nudge.style.cssText = "margin: 4px 0; font-size: 0.85em; opacity: 0.7; font-style: italic;";
      root.appendChild(nudge);
    }

    container.appendChild(root);
  }

  /**
   * Compute ISO week key from a YYYY-MM-DD string (local frame).
   * ISO week 1 is the week containing the year's first Thursday.
   * Returns format "YYYY-WNN" with zero-padded week number.
   * Pure JS — no Luxon dependency.
   *
   * @param {string} isoDate - YYYY-MM-DD
   * @returns {string} - "YYYY-WNN"
   */
  _isoWeekKey(isoDate) {
    const d = new Date(isoDate + "T00:00:00");
    // Copy to avoid mutating caller's date
    const thurs = new Date(d);
    // Shift to nearest Thursday: JS getDay() 0=Sun…6=Sat, ISO Mon=1
    const jsDay = d.getDay();
    const isoDay = jsDay === 0 ? 7 : jsDay; // Sun=7
    thurs.setDate(d.getDate() + 4 - isoDay);
    const year = thurs.getFullYear();
    const jan1 = new Date(year, 0, 1);
    const diffMs = Number(thurs) - Number(jan1);
    const weekNum = Math.ceil((diffMs / 86400000 + jan1.getDay() + 1) / 7);
    return `${year}-W${String(weekNum).padStart(2, "0")}`;
  }
}
