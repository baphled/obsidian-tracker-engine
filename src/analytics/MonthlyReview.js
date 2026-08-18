// @ts-nocheck
import { TIMEOUTS } from "../constants/timeouts.js";
import { TAGS } from "../constants/tags.js";
import { buildMonthlyCannabisReview, cannabisFlowerTotalInRange, cannabisFlowerTotalsByWindow } from "./CannabisReview.js";
/**
 * MonthlyReview — a pure DATA ENGINE for the dynamic Month lens.
 *
 * Mirrors WeeklyReview but operates over CALENDAR MONTHS (1st to last day)
 * instead of Mon-Sun weeks. Same dependency-injection model, same two-method
 * public surface:
 *
 *   monthsOverview(dv, n) — LIGHT summaries for the last `n` months (newest-
 *     first) for the browse table, so a month can be picked without running
 *     the full buildData. Each tag is scanned once and bucketed per month in
 *     a single pass.
 *
 *   buildData(dv, opts)   — the FULL per-month object: per-week breakdowns
 *     (Mon-Sun weeks whose Monday falls in the month), section aggregates
 *     (foundations, state sensors, cannabis, events, capacity, intake,
 *     AuDHD), multi-month TRENDS (key for burnout detection), prior-month
 *     comparison, and a one-line insight.
 *
 * Per-week model: a month is split into 4-5 Monday-start week windows. Each
 * week's data is CLAMPED to the month boundaries so days from adjacent months
 * never bleed in. The weekly aggregates reuse the EXISTING engines
 * (windowMeanFromMap, inferDailyState, projectMonthEnd) — no bespoke model.
 *
 * LOCAL date keys throughout (BST, UTC+1) — never toISOString() for any window
 * or key. Mobile-safe: dv-only queries routed through the TTL cache; no charts,
 * no IntersectionObserver needed.
 *
 * British English throughout.
 *
 * @module
 */

export class MonthlyReview {
  /**
   * @param {Object} opts
   * @param {Object} opts.queries — TrackerQueries instance
   * @param {Object} opts.dates — TrackerDates instance
   * @param {Object} opts.derive — TrackerDerive instance
   * @param {Object} opts.correlations — TrackerCorrelations instance (optional)
   * @param {number} opts.flowerCapG — TrackerWidgets.CANNABIS_MONTHLY_CAP_FLOWER_G
   * @param {Object} [opts.thresholdStore] — optional ThresholdStore instance
   * @param {Object} [opts.capacity] — TrackerCapacity instance (optional)
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object} */
    this._queries = opts.queries;
    /** @type {Object} */
    this._dates = opts.dates;
    /** @type {Object} */
    this._derive = opts.derive;
    /** @type {Object|null} */
    this._correlations = opts.correlations || null;
    /** @type {Object|null} */
    this._thresholdStore = opts.thresholdStore || null;
    const thresholdStore = opts.thresholdStore;
    /** @type {number} */
    this._flowerCapG = typeof opts.flowerCapG === "number" ? opts.flowerCapG : thresholdStore?.get("CANNABIS_FLOWER_CAP_G");
    /** @type {number} */
    this._allowanceCycleEndDay = typeof thresholdStore?.get === "function"
      ? (thresholdStore.get("CANNABIS_ALLOWANCE_CYCLE_END_DAY") ?? 23)
      : 23;
    /** @type {Object|null} */
    this._capacity = opts.capacity || null;

    // Thresholds — extracted to plugin settings in production; fall back to
    // hardcoded defaults here for backward compatibility and test convenience.
    /** @type {{ predWindowDays?: number, predMinN?: number, minEnergyDays?: number, minSleepNights?: number }} */
    const t = opts.thresholds || {};

    // Minimum readings before a TREND/average figure is reported (low-N gate).
    /** @type {number} */
    this.MIN_ENERGY_DAYS = typeof t.minEnergyDays === 'number' ? t.minEnergyDays : 1;
    /** @type {number} */
    this.MIN_SLEEP_NIGHTS = typeof t.minSleepNights === 'number' ? t.minSleepNights : 1;
    /** @type {number} */
    this.PRED_WINDOW_DAYS = typeof t.predWindowDays === 'number' ? t.predWindowDays : 7;
    /** @type {number} */
    this.PRED_MIN_N = typeof t.predMinN === 'number' ? t.predMinN : 2;
    // Fallback cap if the injected flower cap is somehow unavailable.
    /** @type {number} */
    this.FALLBACK_FLOWER_CAP_G = thresholdStore?.get("CANNABIS_FLOWER_CAP_G") ?? 60;
    /** @type {number} */
    this._monthlyReviewMaxLookbackDays = thresholdStore?.get("WEEKLY_REVIEW_MAX_LOOKBACK_DAYS");
    /** @type {number} */
    this._forecastHorizonDays = thresholdStore?.get("FORECAST_HORIZON_DAYS");
    /** @type {number} */
    this._monthlyReviewSliceLimit = thresholdStore?.get("WEEKLY_REVIEW_SLICE_LIMIT");

    // How many months back the multi-month trend panel reaches (KEY for
    // burnout detection — a 6-month window surfaces the slow drift a single
    // month cannot see).
    /** @type {number} */
    this.TREND_MONTHS = typeof t.trendMonths === 'number' ? t.trendMonths : 6;

    // -- Supporting trackers (same as WeeklyReview — REUSING the generic ----
    // TrackerDerive aggregators, no bespoke maths).
    /** @type {Array<Object>} */
    this.SUPPORTING_TRACKERS = [
      { key: "hydration", tag: "type/hydration-log", icon: "💧", label: "Hydration", mode: "count", unit: "drinks", dp: 0, showAvg: true },
      { key: "nicotine",  tag: "type/nicotine-log",  icon: "🚬", label: "Nicotine",  mode: "sum", field: "amount",        unit: "", dp: 0, showAvg: true },
      { key: "caffeine",  tag: "type/caffeine-log",  icon: "☕", label: "Caffeine",  mode: "sum", field: "mg_estimated",  unit: "mg", dp: 0, showAvg: true },
      { key: "alcohol",   tag: "type/alcohol-log",   icon: "🍷", label: "Alcohol",   mode: "sum", field: "units",         unit: "units", dp: 1, showAvg: false },
      { key: "exercise",  tag: "type/exercise-log",  icon: "💪", label: "Exercise",  mode: "sum", field: "calories_burned", unit: "kcal", dp: 0, showAvg: false },
      { key: "food",      tag: "type/food-log",      icon: "🍞", label: "Food",      mode: "sum", field: "calories_estimated", unit: "kcal", dp: 0, showAvg: true },
      { key: "supplement", tag: "type/supplement-log", icon: "💊", label: "Supplement", mode: "count", unit: "doses", dp: 0, showAvg: true },
    ];

    // -- AuDHD trait moments (same config as WeeklyReview) --
    /** @type {string} */
    this.AUDHD_TAG = TAGS.AHDH;
    /** @type {Array<string>} */
    this.AUDHD_DOMAINS = ["executive", "sensory", "emotional", "hyperfocus", "social-masking"];
    /** @type {Object<string, string>} */
    this.AUDHD_DOMAIN_ICON = {
      executive: "🧠", sensory: "👂", emotional: "💗", hyperfocus: "🎯", "social-masking": "🎭",
    };

    // -- Capacity look-back (days from real today for the capacity engine) --
    /** @type {number} */
    this.CAPACITY_HISTORY_DAYS = 31;

    // Correlations panel — minimum paired samples.
    /** @type {number} */
    this.CORR_MIN_PAIRS = 3;
  }

  // ===== Months-overview (the dynamic browse table; single-pass, light) =====
  //
  // Mirrors WeeklyReview.weeksOverview but for calendar months. The last `n`
  // months (newest-first), each with a SHORT summary so a month can be picked
  // WITHOUT running the full per-month buildData. Each needed tag is scanned
  // ONCE (via the TTL-cached safePagesByTag) and bucketed per month in a
  // SINGLE pass.

  /**
   * Light summaries for the last `n` calendar months, newest-first.
   *
   * @param {Object} dv - Dataview API.
   * @param {number} [n=6] - how many months back to summarise.
   * @returns {Promise<Array<Object>>} one short-summary row per month, newest-first.
   */
  async monthsOverview(dv, n) {
    if (!dv) return [];
    const count = (typeof n === "number" && n > 0) ? Math.floor(n) : 6;

    const todayISO = this._dates.todayISO();
    const curMonthStart = todayISO.slice(0, 7) + "-01"; // current month's 1st

    // Build the n month windows (oldest->newest first so prev-month energy
    // compares cleanly; we reverse to newest-first at the end).
    const windows = [];
    for (let i = count - 1; i >= 0; i--) {
      const start = this._addMonthsISO(curMonthStart, -i);
      const end = this._monthEndISO(start);
      windows.push({ start, end });
    }
    const oldestStart = windows[0].start;
    const newestEnd = windows[windows.length - 1].end;

    // Map a local ISO date -> the index of its month window, or -1 if out of range.
    const monthIndex = (iso) => {
      if (!iso || iso < oldestStart || iso > newestEnd) return -1;
      for (let w = 0; w < windows.length; w++) {
        if (iso >= windows[w].start && iso <= windows[w].end) return w;
      }
      return -1;
    };

    // Per-window accumulators.
    const energySum = windows.map(() => 0);
    const energyCount = windows.map(() => 0);
    const energyDaySet = windows.map(() => new Set());
    const sleepSum = windows.map(() => 0);
    const sleepDaySet = windows.map(() => new Set());
    const sleepDayVal = windows.map(() => new Map());
    const flowerG = (() => {
      try {
        return cannabisFlowerTotalsByWindow({
          dosePages: this._queries.safePagesByTag(TAGS.CANNABIS),
          dates: this._dates,
          derive: this._derive,
          windows,
        });
      } catch (_) { return windows.map(() => 0); }
    })();
    const regEvents = windows.map(() => 0);
    const stateTally = windows.map(() => ({ calm: 0, edge: 0, hard: 0 }));

    const dateOf = (p) => this._dates.pageDateISO(p);
    const hasEtag = (p, tag) => {
      const etags = (p && p.file && (p.file.etags && p.file.etags.values ? p.file.etags.values : p.file.etags)) || [];
      try { return Array.from(etags).includes(tag); } catch (_) { return false; }
    };

    // -- ONE scan per tag (cached), single pass each ----------------------------
    try {
      for (const p of this._queries.safePagesByTag(TAGS.STATE_CHECK)) {
        const w = monthIndex(dateOf(p));
        if (w < 0) continue;
        const v = (typeof p.restedness === "number" && Number.isFinite(p.restedness)) ? p.restedness : (typeof p.energy === "number" && Number.isFinite(p.energy)) ? p.energy : null;
        if (v === null) continue;
        energySum[w] += v; energyCount[w] += 1; energyDaySet[w].add(dateOf(p));
      }
    } catch (_) { /* leave zeros */ }

    try {
      for (const p of this._queries.safePagesByTag(TAGS.SLEEP)) {
        if (hasEtag(p, "#type/night-routine")) continue;
        const d = dateOf(p);
        const w = monthIndex(d);
        if (w < 0) continue;
        const h = (typeof p.hours_slept === "number") ? p.hours_slept
          : (typeof p.hours_slept === "string" && p.hours_slept.trim() !== "" && Number.isFinite(parseFloat(p.hours_slept)))
            ? parseFloat(p.hours_slept) : null;
        if (h === null) continue;
        const cur = sleepDayVal[w].get(d);
        if (cur === undefined || h < cur) sleepDayVal[w].set(d, h);
      }
      for (let w = 0; w < windows.length; w++) {
        for (const [d, h] of sleepDayVal[w]) { sleepSum[w] += h; sleepDaySet[w].add(d); }
      }
    } catch (_) { /* leave zeros */ }

    try {
      for (const p of this._queries.safePagesByTag(TAGS.QUICK_LOG)) {
        const w = monthIndex(dateOf(p));
        if (w >= 0) regEvents[w] += 1;
      }
    } catch (_) { /* leave zeros */ }

    // Dominant inferred state per month.
    try {
      const allDays = [];
      for (const win of windows) {
        let d = win.start;
        while (d <= win.end && d <= todayISO) { allDays.push(d); d = this._addDaysISO(d, 1); }
      }
      const stateMap = this._derive.inferDailyState(dv, allDays);
      if (stateMap && stateMap.size) {
        for (const [d, v] of stateMap) {
          const w = monthIndex(d);
          if (w < 0 || !v || typeof v.score !== "number") continue;
          if (v.score <= 1) stateTally[w].calm++; else if (v.score <= 2) stateTally[w].edge++; else stateTally[w].hard++;
        }
      }
    } catch (_) { /* leave dominant null */ }

    // -- Assemble rows + derive the energy arrow from consecutive month means --
    const rows = windows.map((win, w) => {
      const energyAvg = energyCount[w] > 0 ? energySum[w] / energyCount[w] : null;
      const sleepAvg = sleepDaySet[w].size > 0 ? sleepSum[w] / sleepDaySet[w].size : null;
      const st = stateTally[w];
      let dominantState = null;
      const max = Math.max(st.calm, st.edge, st.hard);
      if (max > 0) dominantState = st.hard === max ? "hard" : st.edge === max ? "edged" : "calm";
      return {
        monthStartISO: win.start,
        monthEndISO: win.end,
        label: this._monthLabel(win.start),
        isCurrent: win.start === curMonthStart,
        energyAvg,
        energyArrow: null, // filled below
        sleepAvg,
        flowerG: flowerG[w],
        regEvents: regEvents[w],
        dominantState,
      };
    });
    // Energy arrow: this month's mean vs the PREVIOUS month's mean.
    for (let w = 0; w < rows.length; w++) {
      const cur = rows[w].energyAvg;
      const prev = w > 0 ? rows[w - 1].energyAvg : null;
      if (cur === null || prev === null) { rows[w].energyArrow = "→"; continue; }
      const delta = cur - prev;
      rows[w].energyArrow = delta >= 0.5 ? "↗" : delta <= -0.5 ? "↘" : "→";
    }

    return rows.reverse();
  }

  // ===== Phase 1: data (the only phase that queries) =====

  /**
   * Assemble the FULL calendar month into a plain object with per-week
   * breakdowns + multi-month trends.
   *
   * @param {Object} dv - Dataview API.
   * @param {Object} [opts] - { monthStartISO?: "YYYY-MM-DD" } — a date inside
   *   the month to render; defaults to the current month.
   * @returns {Promise<Object>} structured figures (see shape inline below).
   */
  async buildData(dv, opts) {
    const o = opts || {};

    // -- (1) Month SELECTOR — picks the calendar month to render. Any date
    //    inside the target month works; we derive the 1st from it.
    const anchorRaw = (typeof o.monthStartISO === "string" && /^\d{4}-\d{2}-\d{2}/.test(o.monthStartISO))
      ? o.monthStartISO
      : (typeof o.refISO === "string" && /^\d{4}-\d{2}-\d{2}/.test(o.refISO))
        ? o.refISO
        : null;
    const anchorISO = anchorRaw ? anchorRaw.slice(0, 10) : this._dates.todayISO();
    const monthStartISO = anchorISO.slice(0, 7) + "-01"; // 1st of the SELECTED month
    const monthEndISO = this._monthEndISO(monthStartISO);

    // -- (2) REAL current date — computed INDEPENDENTLY of the month selector.
    const realTodayISO = this._dates.todayISO();
    const isCurrentMonth = realTodayISO >= monthStartISO && realTodayISO <= monthEndISO;
    const isPastMonth = realTodayISO > monthEndISO;
    // The classification boundary for this month (real today CLAMPED into it).
    const refISO = realTodayISO > monthEndISO ? monthEndISO
      : realTodayISO < monthStartISO ? this._addDaysISO(monthStartISO, -1)
      : realTodayISO;

    // Days in the month (local-frame).
    const daysInMonth = this._daysInMonth(monthStartISO);

    // Split the month into Monday-start week windows (4-5 weeks). A week
    // belongs to the month if its Monday falls within [monthStart, monthEnd].
    const weeks = this._monthWeeks(monthStartISO, monthEndISO);

    const inMonth = (d) => d && d >= monthStartISO && d <= monthEndISO;
    const inMonthSoFar = (d) => d && d >= monthStartISO && d <= refISO;
    const dateOf = (p) => this._dates.pageDateISO(p);

    const data = {
      meta: {
        monthStartISO,
        monthEndISO,
        monthLabel: this._monthLabel(monthStartISO),
        daysInMonth,
        todayISO: refISO,
        realTodayISO,
        isCurrentMonth,
        isPastMonth,
        weeks,
      },
      foundations: null,
      state: null,
      cannabis: null,
      audhd: null,
      capacity: null,
      events: null,
      intake: null,
      trends: null,
      comparison: null,
      correlations: null,
      insight: null,
    };

    // -- Shared per-day source maps (each tag scanned ONCE via the engines) -----
    const energyMap = this._safe(() => this._derive.dateMapNumber(dv, "type/state-check-log", "energy", "mean")) || new Map();
    const sleepMap = this._safe(() => this._derive.dateMapNumber(dv, "type/sleep", "hours_slept", "min")) || new Map();

    // --- Foundations (sleep by week + monthly avg) ---
    try {
      const sleepPages = this._copy(this._queries.safePagesByTag(TAGS.SLEEP)).filter((p) => {
        const etags = p.file?.etags?.values ?? p.file?.etags ?? [];
        return !Array.from(etags).includes("#type/night-routine");
      });

      // Per-week sleep averages (clamped to month boundaries).
      const weeklyAvgs = weeks.map((wk) => {
        const w = this._derive.windowMeanFromMap(sleepMap, wk.start, wk.end);
        return { start: wk.start, end: wk.end, avg: w.avg, n: w.n };
      });
      const monthlyAvg = this._derive.windowMeanFromMap(sleepMap, monthStartISO, refISO);

      // Recent-average prediction baseline (reuse windowMeanFromMap — NOT a
      // bespoke model). Trailing PRED_WINDOW_DAYS up to the month's
      // classification boundary (`refISO`), inclusive — so a past month's
      // predictions (if any remain) draw from data current to that month, not
      // to the live today.
      const predWinStart = this._addDaysISO(refISO, -(this.PRED_WINDOW_DAYS - 1));
      const sleepRecent = this._derive.windowMeanFromMap(sleepMap, predWinStart, refISO);

      // Day classification helper (same semantics as WeeklyReview), keyed off
      // the clamped real-today boundary `refISO`:
      //   "actual"     — d <= ref AND the metric has a value for d.
      //   "incomplete" — d <= ref but the metric value is missing.
      //   "future"     — d > ref.
      const dayKind = (d, hasValue) => {
        if (d > refISO) return "future";
        return hasValue ? "actual" : "incomplete";
      };

      // Per-day sleep hours: actual when that night was logged; past gaps
      // (incomplete) predicted from the recent-average; future days stay null —
      // the month line ends at the last known day. Sleep logs cover the night
      // you wake on that date.
      const monthDays = this._allDaysInMonth(monthStartISO, monthEndISO);
      const sleepRow = monthDays.map((d) => {
        const has = sleepMap.has(d);
        const kind = dayKind(d, has);
        if (kind === "actual") {
          return { date: d, kind, value: sleepMap.get(d) };
        }
        if (kind === "incomplete" && sleepRecent.avg !== null && sleepRecent.n >= this.PRED_MIN_N) {
          return { date: d, kind, value: sleepRecent.avg, predicted: true };
        }
        return { date: d, kind, value: null }; // future or pending — never filled
      });

      // Per-day energy: same recent-average basis as sleep, but with WEEKLY
      // semantics — predictions extend into future days (the visible
      // "predictions" element on the monthly board). Null only when no value
      // AND the prediction basis does not qualify.
      const energyRecent = this._derive.windowMeanFromMap(energyMap, predWinStart, refISO);
      const energyPredOK = energyRecent.avg !== null && energyRecent.n >= this.PRED_MIN_N;
      const energyRow = monthDays.map((d) => {
        const has = energyMap.has(d);
        const kind = dayKind(d, has);
        if (kind === "actual") {
          return { date: d, kind, value: energyMap.get(d) };
        }
        if (energyPredOK) {
          return { date: d, kind, value: energyRecent.avg, predicted: true };
        }
        return { date: d, kind, value: null };
      });
      const energyMonthly = this._derive.windowMeanFromMap(energyMap, monthStartISO, refISO);

      // Completion strips (sleep logged days this month).
      const sleepDays = this._daySet(sleepPages, dateOf, inMonthSoFar);
      const completionStrip = monthDays.map((d) => {
        if (sleepDays.has(d)) return "●";
        if (d > refISO) return "·";
        return "○";
      }).join("");

      data.foundations = {
        sleep: {
          monthlyAvg: monthlyAvg.avg,
          monthlyN: monthlyAvg.n,
          weeklyAvgs,
          completionStrip,
          sleepDays: sleepDays.size,
          row: sleepRow,
          predBasis: (sleepRecent.avg !== null && sleepRecent.n >= this.PRED_MIN_N)
            ? { avg: sleepRecent.avg, n: sleepRecent.n }
            : null,
        },
        energy: {
          monthlyAvg: energyMonthly.avg,
          monthlyN: energyMonthly.n,
          row: energyRow,
          predBasis: energyPredOK ? { avg: energyRecent.avg, n: energyRecent.n } : null,
        },
      };
    } catch (_) { /* leave null */ }

    // --- State sensors (energy by week + self-care/burn rollups) ---
    try {
      const selfCarePages = this._copy(this._queries.safePagesByTag(TAGS.SELFCARE)).filter((p) => {
        const etags = p.file?.etags?.values ?? p.file?.etags ?? [];
        const list = Array.from(etags);
        return !list.includes(TAGS.MORNING_ROUTINE) && !list.includes("#type/night-routine");
      });
      const burnPages = this._copy(this._queries.safePagesByTag("#type/calorie-tracker"));

      // Per-week energy averages (clamped to month boundaries).
      const weeklyRow = weeks.map((wk) => {
        const w = this._derive.windowMeanFromMap(energyMap, wk.start, wk.end);
        return { start: wk.start, end: wk.end, avg: w.avg, n: w.n };
      });
      const monthlyEnergy = this._derive.windowMeanFromMap(energyMap, monthStartISO, refISO);

      // Monthly energy trend vs prior month.
      const priorMonthStart = this._addMonthsISO(monthStartISO, -1);
      const priorMonthEnd = this._monthEndISO(priorMonthStart);
      const priorEnergy = this._derive.windowMeanFromMap(energyMap, priorMonthStart, priorMonthEnd);
      let energyArrow = "→";
      let energyComparison = "no prior data";
      if (monthlyEnergy.avg !== null && priorEnergy.avg !== null) {
        const delta = monthlyEnergy.avg - priorEnergy.avg;
        energyArrow = delta >= 0.5 ? "↗" : delta <= -0.5 ? "↘" : "→";
        energyComparison = `vs ${priorEnergy.avg.toFixed(1)} last month`;
      }

      // Per-week inferred + logged state (the THREE-STATE model).
      const allMonthDays = this._allDaysInMonth(monthStartISO, refISO < monthEndISO ? refISO : monthEndISO);
      const stateMap = this._safe(() => this._derive.inferDailyState(dv, allMonthDays)) || new Map();

      // Weekly inferred state aggregations (mean score + dominant band per week).
      const inferredByWeek = weeks.map((wk) => {
        const scores = [];
        let d = wk.start;
        while (d <= wk.end && d <= refISO) {
          const v = stateMap.get(d);
          if (v && typeof v.score === "number") scores.push(v.score);
          d = this._addDaysISO(d, 1);
        }
        if (!scores.length) return { start: wk.start, end: wk.end, avgScore: null, dominant: null, n: 0 };
        const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
        const calm = scores.filter((s) => s <= 1).length;
        const edge = scores.filter((s) => s > 1 && s <= 2).length;
        const hard = scores.filter((s) => s > 2).length;
        const dominant = hard >= edge && hard >= calm ? "hard" : edge >= calm ? "edged" : "calm";
        return { start: wk.start, end: wk.end, avgScore: avg, dominant, n: scores.length, calm, edge, hard };
      });

      // Per-week LOGGED state (mean of the day's readings via parseLeadingNum).
      const loggedTally = this._safe(() => {
        const t = new Map();
        for (const p of this._copy(this._queries.safePagesByTag("#type/state-check-log"))) {
          const d = dateOf(p);
          if (!d || !inMonthSoFar(d)) continue;
          const n = this._dates.parseLeadingNum(p.state);
          if (n === null) continue;
          const cur = t.get(d) || { sum: 0, count: 0 };
          cur.sum += n; cur.count += 1;
          t.set(d, cur);
        }
        return t;
      }) || new Map();

      const loggedByWeek = weeks.map((wk) => {
        const scores = [];
        let d = wk.start;
        while (d <= wk.end && d <= refISO) {
          const rec = loggedTally.get(d);
          if (rec && rec.count > 0) scores.push(rec.sum / rec.count);
          d = this._addDaysISO(d, 1);
        }
        if (!scores.length) return { start: wk.start, end: wk.end, avgScore: null, n: 0 };
        const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
        return { start: wk.start, end: wk.end, avgScore: avg, n: scores.length };
      });

      const selfCareDays = this._daySet(selfCarePages, dateOf, inMonthSoFar);
      const burnDays = this._daySet(burnPages, dateOf, inMonthSoFar);

      data.state = {
        energy: {
          monthlyAvg: monthlyEnergy.avg,
          monthlyN: monthlyEnergy.n,
          weeklyRow,
          arrow: energyArrow,
          comparison: energyComparison,
        },
        selfCare: { daysSoFar: selfCareDays.size, daysElapsed: this._daySpan(monthStartISO, refISO) },
        burn: { daysSoFar: burnDays.size, daysElapsed: this._daySpan(monthStartISO, refISO) },
        inferred: inferredByWeek,
        logged: loggedByWeek,
      };
    } catch (_) { /* leave null */ }

    // --- Cannabis (allowance-period flower vs cap + pace + per-week) ---
    try {
      const dosePages = this._copy(this._queries.safePagesByTag(TAGS.CANNABIS));
      data.cannabis = buildMonthlyCannabisReview({
        dosePages,
        dates: this._dates,
        derive: this._derive,
        refISO,
        weeks,
        allowanceCycleEndDay: this._allowanceCycleEndDay,
        flowerCapG: this._flowerCapG,
      });
    } catch (_) { /* leave null */ }

    // --- AuDHD trait moments (domain x valence, intensity) — COLLECTED ---
    try {
      const audhdPages = this._copy(this._queries.safePagesByTag(TAGS.AHDH))
        .filter((p) => inMonthSoFar(dateOf(p)));
      const total = audhdPages.length;

      const byDomain = new Map();
      const dom = (d) => {
        if (!byDomain.has(d)) byDomain.set(d, { strength: 0, strain: 0, intensities: [] });
        return byDomain.get(d);
      };
      let strengthTotal = 0, strainTotal = 0;
      const allIntensities = [];
      for (const p of audhdPages) {
        const domain = (typeof p.domain === "string" && p.domain.trim()) ? p.domain.trim() : "other";
        const valence = (typeof p.valence === "string") ? p.valence.trim().toLowerCase() : "";
        const rec = dom(domain);
        if (valence === "strength") { rec.strength++; strengthTotal++; }
        else if (valence === "strain") { rec.strain++; strainTotal++; }
        const iv = (typeof p.intensity === "number" && Number.isFinite(p.intensity)) ? p.intensity
          : (typeof p.intensity === "string" && p.intensity.trim() !== "" && Number.isFinite(parseFloat(p.intensity)))
            ? parseFloat(p.intensity) : null;
        if (iv !== null) { rec.intensities.push(iv); allIntensities.push(iv); }
      }

      const orderedDomains = this.AUDHD_DOMAINS.slice();
      for (const d of byDomain.keys()) if (!orderedDomains.includes(d)) orderedDomains.push(d);
      const domains = [];
      for (const d of orderedDomains) {
        const rec = byDomain.get(d);
        if (!rec || (rec.strength === 0 && rec.strain === 0 && rec.intensities.length === 0)) continue;
        domains.push({
          domain: d,
          icon: this.AUDHD_DOMAIN_ICON[d] || "🧩",
          strength: rec.strength,
          strain: rec.strain,
          count: rec.strength + rec.strain,
          intensityMean: rec.intensities.length
            ? rec.intensities.reduce((a, b) => a + b, 0) / rec.intensities.length : null,
          intensityMedian: this._median(rec.intensities),
          intensityN: rec.intensities.length,
        });
      }

      if (total > 0) {
        data.audhd = {
          total,
          strengthTotal,
          strainTotal,
          domains,
          intensityMean: allIntensities.length
            ? allIntensities.reduce((a, b) => a + b, 0) / allIntensities.length : null,
          intensityN: allIntensities.length,
          maxDomainCount: domains.reduce((m, d) => Math.max(m, d.strength, d.strain), 0),
        };
      }
    } catch (_) { /* leave null */ }

    // --- Capacity early-warning (DERIVED -> monthly + weekly levels) ---
    try {
      if (this._capacity && typeof this._capacity.history === "function") {
        const lookback = Math.min(this._monthlyReviewMaxLookbackDays || 90, Math.max(this.CAPACITY_HISTORY_DAYS, daysInMonth));
        const hist = this._safe(() => this._capacity.history(dv, lookback)) || [];
        const byDate = new Map();
        for (const h of hist) { if (h && h.date && inMonth(h.date)) byDate.set(h.date, h); }

        // Monthly strain average.
        const strained = hist.filter((h) => inMonth(h.date) && typeof h.strain === "number");
        const monthlyAvgStrain = strained.length
          ? strained.reduce((a, x) => a + x.strain, 0) / strained.length : null;

        // Per-week capacity levels + strain.
        const weeklyLevels = weeks.map((wk) => {
          const inWeek = hist.filter((h) => h.date >= wk.start && h.date <= wk.end && h.date <= refISO);
          const levelCounts = { low: 0, moderate: 0, good: 0 };
          let weekStrain = 0, weekStrainN = 0;
          for (const h of inWeek) {
            if (h.level && levelCounts[h.level] !== undefined) levelCounts[h.level]++;
            if (typeof h.strain === "number") { weekStrain += h.strain; weekStrainN++; }
          }
          return {
            start: wk.start, end: wk.end,
            levelCounts,
            avgStrain: weekStrainN > 0 ? weekStrain / weekStrainN : null,
            readDays: inWeek.filter((h) => h.level && h.level !== "no-data").length,
          };
        });

        // Worst week (highest avg strain).
        let worstWeek = null;
        for (const wl of weeklyLevels) {
          if (wl.avgStrain === null) continue;
          if (!worstWeek || wl.avgStrain > worstWeek.avgStrain) worstWeek = wl;
        }

        // Monthly level counts.
        const levelCounts = { low: 0, moderate: 0, good: 0 };
        for (const h of hist) {
          if (!inMonth(h.date)) continue;
          if (h.level && levelCounts[h.level] !== undefined) levelCounts[h.level]++;
        }
        const readDays = hist.filter((h) => inMonth(h.date) && h.level && h.level !== "no-data").length;

        if (readDays > 0) {
          data.capacity = {
            monthlyAvgStrain,
            weeklyLevels,
            worstWeek,
            levelCounts,
            readDays,
          };
        }
      }
    } catch (_) { /* leave null */ }

    // --- Events (regulation + panic — per-week counts, NOT predicted) ---
    try {
      const reg = this._copy(this._queries.safePagesByTag(TAGS.QUICK_LOG));
      const panic = this._copy(this._queries.safePagesByTag("#self-care/panic"));
      const regWeeklyCounts = weeks.map(() => 0);
      const panicWeeklyCounts = weeks.map(() => 0);
      let regTotal = 0, panicTotal = 0;
      const bucket = (pages, arr) => {
        for (const p of pages) {
          const d = dateOf(p);
          if (!inMonthSoFar(d)) continue;
          for (let wi = 0; wi < weeks.length; wi++) {
            if (d >= weeks[wi].start && d <= weeks[wi].end) { arr[wi]++; break; }
          }
        }
      };
      bucket(reg, regWeeklyCounts);
      bucket(panic, panicWeeklyCounts);
      regTotal = regWeeklyCounts.reduce((a, b) => a + b, 0);
      panicTotal = panicWeeklyCounts.reduce((a, b) => a + b, 0);

      data.events = {
        regulation: { weeklyCounts: regWeeklyCounts, monthlyTotal: regTotal },
        panic: { weeklyCounts: panicWeeklyCounts, monthlyTotal: panicTotal },
        complete: refISO >= monthEndISO,
      };
    } catch (_) { /* leave null */ }

    // --- Supporting trackers (per-week totals + sparklines) ---
    try {
      const weeklyItems = [];
      for (let wi = 0; wi < weeks.length; wi++) {
        const wk = weeks[wi];
        const wkStart = wk.start;
        const wkEnd = wk.end < refISO ? wk.end : refISO;
        if (wkStart > refISO) { weeklyItems.push({ weekIdx: wi, items: [] }); continue; }

        const items = [];
        for (const cfg of this.SUPPORTING_TRACKERS) {
          const map = cfg.mode === "count"
            ? this._safe(() => this._derive.countByDate(dv, cfg.tag))
            : this._safe(() => this._derive.dateMapSum(dv, cfg.tag, cfg.field));
          if (!(map instanceof Map)) continue;

          let total = 0;
          let daysWithData = 0;
          let d = wkStart;
          while (d <= wkEnd) {
            const v = map.get(d);
            if (typeof v === "number" && Number.isFinite(v) && v > 0) {
              total += v;
              daysWithData++;
            }
            d = this._addDaysISO(d, 1);
          }
          if (daysWithData > 0 || total > 0) {
            items.push({
              key: cfg.key, icon: cfg.icon, label: cfg.label, unit: cfg.unit, dp: cfg.dp,
              mode: cfg.mode, total,
              avgPerActiveDay: cfg.showAvg && daysWithData > 0 ? total / daysWithData : null,
              daysWithData, hasData: true,
            });
          }
        }
        weeklyItems.push({ weekIdx: wi, weekStart: wkStart, weekEnd: wk.end, items });
      }
      if (weeklyItems.some((wi) => wi.items && wi.items.length > 0)) {
        data.intake = { weeklyItems };
      }
    } catch (_) { /* leave null */ }

    // --- Multi-month TRENDS (KEY for burnout detection) ---
    try {
      data.trends = this._computeTrends(dv, monthStartISO);
    } catch (_) { /* leave null */ }

    // --- Prior-month comparison ---
    try {
      const priorStart = this._addMonthsISO(monthStartISO, -1);
      const priorEnd = this._monthEndISO(priorStart);
      const priorEnergy = this._derive.windowMeanFromMap(energyMap, priorStart, priorEnd);
      const priorSleep = this._derive.windowMeanFromMap(sleepMap, priorStart, priorEnd);

      const priorFlowerG = cannabisFlowerTotalInRange({
        dosePages: this._queries.safePagesByTag(TAGS.CANNABIS),
        dates: this._dates,
        derive: this._derive,
        startISO: priorStart,
        endISO: priorEnd,
      });
      let priorReg = 0, priorPanic = 0;
      try {
        for (const p of this._queries.safePagesByTag(TAGS.QUICK_LOG)) {
          const d = dateOf(p);
          if (d >= priorStart && d <= priorEnd) priorReg++;
        }
        for (const p of this._queries.safePagesByTag("#self-care/panic")) {
          const d = dateOf(p);
          if (d >= priorStart && d <= priorEnd) priorPanic++;
        }
      } catch (_) { /* leave 0 */ }

      const thisEnergyAvg = (data.state && data.state.energy) ? data.state.energy.monthlyAvg : null;
      const thisSleepAvg = (data.foundations && data.foundations.sleep) ? data.foundations.sleep.monthlyAvg : null;
      const thisFlowerG = (data.cannabis && typeof data.cannabis.flowerMonthG === "number") ? data.cannabis.flowerMonthG : 0;
      const thisReg = (data.events && data.events.regulation) ? data.events.regulation.monthlyTotal : 0;
      const thisPanic = (data.events && data.events.panic) ? data.events.panic.monthlyTotal : 0;

      const delta = (cur, prev, upIsGood, eps) => {
        if (typeof cur !== "number" || typeof prev !== "number") return { comparable: false };
        const diff = cur - prev;
        const e = typeof eps === "number" ? eps : 0;
        const dir = diff > e ? "up" : diff < -e ? "down" : "flat";
        return { comparable: true, cur, prev, diff, dir, upIsGood: !!upIsGood };
      };

      data.comparison = {
        priorMonthStartISO: priorStart,
        priorMonthEndISO: priorEnd,
        priorMonthLabel: this._monthLabel(priorStart),
        deltas: {
          energy: delta(thisEnergyAvg, priorEnergy.avg, true, 0.2),
          sleep: delta(thisSleepAvg, priorSleep.avg, true, 0.2),
          flowerG: delta(thisFlowerG, priorFlowerG, false, 0.05),
          regulation: delta(thisReg, priorReg, false, 0),
          panic: delta(thisPanic, priorPanic, false, 0),
        },
        priorAgg: {
          energyAvg: priorEnergy.avg, energyN: priorEnergy.n,
          sleepAvg: priorSleep.avg, sleepN: priorSleep.n,
          flowerG: priorFlowerG, regulation: priorReg, panic: priorPanic,
        },
      };
    } catch (_) { /* leave null */ }

    data.insight = this._deriveInsight(data);
    return data;
  }

  // ===== Multi-month trends (KEY for burnout detection) =====

  /**
   * Compute multi-month trends for energy, sleep, capacity, AuDHD strain, and
   * regulation events. Returns monthly averages for the last TREND_MONTHS
   * months (oldest->newest) plus an arrow + slope descriptor. Each tag is
   * scanned ONCE and bucketed per month in a single pass.
   *
   * @param {Object} dv - Dataview API.
   * @param {string} monthStartISO - The 1st of the SELECTED month.
   * @returns {Object|null} trends block.
   */
  _computeTrends(dv, monthStartISO) {
    const n = this.TREND_MONTHS;
    const windows = [];
    for (let i = n - 1; i >= 0; i--) {
      const start = this._addMonthsISO(monthStartISO, -i);
      windows.push({ start, end: this._monthEndISO(start) });
    }

    const monthIndex = (iso) => {
      if (!iso) return -1;
      for (let w = 0; w < windows.length; w++) {
        if (iso >= windows[w].start && iso <= windows[w].end) return w;
      }
      return -1;
    };

    // Energy + sleep: per-month mean from the already-scanned date maps.
    const energyMap = this._safe(() => this._derive.dateMapNumber(dv, "type/state-check-log", "energy", "mean")) || new Map();
    const sleepMap = this._safe(() => this._derive.dateMapNumber(dv, "type/sleep", "hours_slept", "min")) || new Map();

    const monthlyEnergyAvgs = windows.map((wk) => this._derive.windowMeanFromMap(energyMap, wk.start, wk.end).avg);
    const monthlySleepAvgs = windows.map((wk) => this._derive.windowMeanFromMap(sleepMap, wk.start, wk.end).avg);

    const monthlyFlower = (() => {
      try {
        return cannabisFlowerTotalsByWindow({
          dosePages: this._queries.safePagesByTag(TAGS.CANNABIS),
          dates: this._dates,
          derive: this._derive,
          windows,
        });
      } catch (_) { return windows.map(() => 0); }
    })();

    // Regulation events: per-month count (single pass).
    const monthlyReg = windows.map(() => 0);
    try {
      for (const p of this._queries.safePagesByTag(TAGS.QUICK_LOG)) {
        const w = monthIndex(this._dates.pageDateISO(p));
        if (w >= 0) monthlyReg[w]++;
      }
    } catch (_) { /* leave zeros */ }

    // AuDHD strain: per-month count (single pass).
    const monthlyAudhdStrain = windows.map(() => 0);
    try {
      for (const p of this._queries.safePagesByTag(TAGS.AHDH)) {
        const w = monthIndex(this._dates.pageDateISO(p));
        if (w >= 0 && typeof p.valence === "string" && p.valence.trim().toLowerCase() === "strain") {
          monthlyAudhdStrain[w]++;
        }
      }
    } catch (_) { /* leave zeros */ }

    // Capacity: per-month mean strain.
    let monthlyCapacityAvgs = windows.map(() => null);
    try {
      if (this._capacity && typeof this._capacity.history === "function") {
        const hist = this._safe(() => this._capacity.history(dv, n * 31)) || [];
        for (let w = 0; w < windows.length; w++) {
          const inWin = hist.filter((h) => h.date >= windows[w].start && h.date <= windows[w].end && typeof h.strain === "number");
          monthlyCapacityAvgs[w] = inWin.length ? inWin.reduce((a, x) => a + x.strain, 0) / inWin.length : null;
        }
      }
    } catch (_) { /* leave nulls */ }

    const slope = (arr) => {
      const vals = arr.filter((v) => typeof v === "number");
      if (vals.length < 2) return "stable";
      const first = vals[0];
      const last = vals[vals.length - 1];
      const diff = last - first;
      if (diff > 0.3) return "rising";
      if (diff < -0.3) return "falling";
      return "stable";
    };
    const volatility = (arr) => {
      const vals = arr.filter((v) => typeof v === "number");
      if (vals.length < 2) return 0;
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const variance = vals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / vals.length;
      return Math.sqrt(variance);
    };
    const arrowOf = (arr) => {
      const vals = arr.filter((v) => typeof v === "number");
      if (vals.length < 2) return "→";
      const diff = vals[vals.length - 1] - vals[0];
      return diff >= 0.3 ? "↗" : diff <= -0.3 ? "↘" : "→";
    };

    return {
      energy:       { monthlyAvgs: monthlyEnergyAvgs, arrow: arrowOf(monthlyEnergyAvgs), slope: slope(monthlyEnergyAvgs), volatility: volatility(monthlyEnergyAvgs) },
      sleep:        { monthlyAvgs: monthlySleepAvgs, arrow: arrowOf(monthlySleepAvgs), slope: slope(monthlySleepAvgs) },
      capacity:     { monthlyAvgs: monthlyCapacityAvgs, slope: slope(monthlyCapacityAvgs) },
      cannabisFlower: { monthlyTotals: monthlyFlower, slope: slope(monthlyFlower) },
      audhdStrain:  { monthlyTotals: monthlyAudhdStrain, slope: slope(monthlyAudhdStrain) },
      regulation:   { monthlyTotals: monthlyReg, slope: slope(monthlyReg) },
      monthLabels: windows.map((w) => this._monthLabel(w.start)),
    };
  }

  // One cheap rule-based insight from figures already gathered (no extra query).
  _deriveInsight(data) {
    // Multi-month trend insight (KEY for burnout detection).
    if (data.trends) {
      const te = data.trends.energy;
      const tc = data.trends.capacity;
      if (te && te.slope === "falling" && tc && tc.slope === "rising") {
        return "Flag: energy trending DOWN and capacity strain trending UP over recent months — burnout risk, protect rest.";
      }
      if (te && te.slope === "falling" && te.volatility > 1.5) {
        return `Energy is trending down with high volatility (±${this._fmtNum(te.volatility, 1)}) — unstable baseline, worth watching.`;
      }
    }
    if (data.events && data.events.panic.monthlyTotal > 0) {
      const n = data.events.panic.monthlyTotal;
      return `Flag: ${n} panic episode${n === 1 ? "" : "s"} this month — worth a closer look at the triggers.`;
    }
    if (data.capacity && data.capacity.levelCounts && data.capacity.levelCounts.low >= 5) {
      const lo = data.capacity.levelCounts.low;
      return `Capacity read low on ${lo} day${lo === 1 ? "" : "s"} this month — sustained strain, protect rest and lower the bar.`;
    }
    if (data.cannabis && data.cannabis.pace === "over pace") {
      return `Cannabis is pacing over the ${data.cannabis.flowerCap} g cap — ease the daily burn to land under.`;
    }
    if (data.state && data.state.energy && data.state.energy.monthlyAvg !== null && data.state.energy.monthlyAvg <= 3) {
      return "Energy sat low this month — small wins and recovery over ambition.";
    }
    if (data.state && data.state.energy && data.state.energy.arrow === "↗") {
      return "Energy trended up vs last month — whatever changed, keep doing it.";
    }
    return null;
  }

  // ----- date / collection utilities (pure) -----

  _copy(arr) { return Array.isArray(arr) ? arr.slice() : Array.from(arr || []); }

  _safe(fn) { try { return fn(); } catch (_) { return null; } }

  _daySet(pages, dateOf, inWin) {
    const set = new Set();
    for (const p of pages) { const d = dateOf(p); if (d && inWin(d)) set.add(d); }
    return set;
  }

  // Add (or subtract) whole days to a local YYYY-MM-DD key, local-frame.
  _addDaysISO(iso, days) {
    const base = Date.parse(iso + "T00:00:00");
    if (!Number.isFinite(base)) return iso;
    const d = new Date(base + days * TIMEOUTS.ONE_DAY_MS);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  // Add (or subtract) whole months to a local YYYY-MM-01 key. Clamps to the
  // last day if the target month is shorter (e.g. Jan 31 + 1 month -> Feb 28/29).
  _addMonthsISO(iso, months) {
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return iso;
    const d = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    d.setMonth(d.getMonth() + months);
    const y = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${mo}-${day}`;
  }

  // Last day of the month containing `iso` (local-frame).
  _monthEndISO(iso) {
    const m = iso.match(/^(\d{4})-(\d{2})/);
    if (!m) return iso;
    const year = parseInt(m[1], 10);
    const month = parseInt(m[2], 10);
    const lastDay = new Date(year, month, 0).getDate(); // 0th of next month
    const mo = String(month).padStart(2, "0");
    const day = String(lastDay).padStart(2, "0");
    return `${year}-${mo}-${day}`;
  }

  // Days in the month containing `iso`.
  _daysInMonth(iso) {
    const m = iso.match(/^(\d{4})-(\d{2})/);
    if (!m) return 30;
    return new Date(parseInt(m[1], 10), parseInt(m[2], 10), 0).getDate();
  }

  // All YYYY-MM-DD day strings in [startISO, endISO] inclusive.
  _allDaysInMonth(startISO, endISO) {
    const out = [];
    let d = startISO;
    while (d <= endISO) { out.push(d); d = this._addDaysISO(d, 1); }
    return out;
  }

  // Split a month into Monday-start week windows (4-5 weeks). A week belongs
  // to the month if its Monday falls within [monthStart, monthEnd]. Each week
  // window is clamped to the month's end so no out-of-month days are included.
  _monthWeeks(monthStartISO, monthEndISO) {
    const weeks = [];
    // Find the Monday on or before the 1st.
    const firstMs = Date.parse(monthStartISO + "T00:00:00");
    const firstDow = new Date(firstMs).getDay(); // 0=Sun
    const mondayOffset = (firstDow + 6) % 7;
    let weekStart = this._addDaysISO(monthStartISO, -mondayOffset);
    // Iterate weeks until we pass the month end. A week belongs if its Monday
    // falls within the month (so the leading partial week from the prior month
    // is skipped).
    while (weekStart <= monthEndISO) {
      if (weekStart >= monthStartISO) {
        const weekEnd = this._addDaysISO(weekStart, 6);
        weeks.push({ start: weekStart, end: weekEnd > monthEndISO ? monthEndISO : weekEnd });
      }
      weekStart = this._addDaysISO(weekStart, 7);
    }
    return weeks;
  }

  // Inclusive day span between two local YYYY-MM-DD keys (>=1).
  _daySpan(startISO, endISO) {
    const a = Date.parse(startISO + "T00:00:00");
    const b = Date.parse(endISO + "T00:00:00");
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 1;
    return Math.max(1, Math.round((b - a) / TIMEOUTS.ONE_DAY_MS) + 1);
  }

  // Median of a numeric array (null when empty).
  _median(nums) {
    if (!Array.isArray(nums) || !nums.length) return null;
    const xs = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(xs.length / 2);
    return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
  }

  // Format a number for display (null -> em dash).
  _fmtNum(n, dp) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "—";
    const f = Math.pow(10, dp);
    return (Math.round(n * f) / f).toFixed(dp);
  }

  // Friendly "Jun 2026" label from a month's 1st-of-month ISO key.
  _monthLabel(iso) {
    const m = iso.match(/^(\d{4})-(\d{2})/);
    if (!m) return iso;
    const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                   "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mon = names[parseInt(m[2], 10) - 1] || m[2];
    return `${mon} ${m[1]}`;
  }
}
