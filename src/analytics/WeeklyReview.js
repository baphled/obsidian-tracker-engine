// @ts-nocheck
import { THRESHOLDS } from "../constants/thresholds.js";
import { TIMEOUTS } from "../constants/timeouts.js";
import { TAGS } from "../constants/tags.js";
/**
 * WeeklyReview — a pure DATA ENGINE for the dynamic Week lens.
 *
 * Ported from `scripts/tracker-base/weekly-review.js` in the vault.
 * Accepts all dependencies via constructor injection instead of customJS globals.
 *
 * It queries the vault (via the shared tracker engines) and returns structured
 * objects; it does NOT render and it does NOT generate notes. All rendering is
 * done downstream in the DOM by `widgets/weekly-board.js`; the Power Dashboard
 * Explore spoke's Week lens drives that board from this data.
 *
 * Two public methods:
 *   buildData(dv, opts)   — the FULL per-week object for one Mon-Sun week:
 *                           a per-day array (each day actual / predicted / future)
 *                           plus the section aggregates (foundations, state
 *                           sensors, cannabis, events, cadence) and a one-line
 *                           insight. Heavy — multiple tag scans + the
 *                           trend/projection engines — so it runs only when a
 *                           single week is opened.
 *   weeksOverview(dv, n)  — LIGHT summaries for the last `n` Mon-Sun weeks
 *                           (newest-first) for the browse table, so a week can be
 *                           picked without running the full buildData. Each tag is
 *                           scanned once and bucketed per week in a single pass.
 *
 * Per-day model: every day Mon-Sun is a dimension. A day <= today that is logged ->
 * ACTUAL value; a day <= today with no log, OR a FUTURE day -> PREDICTED (marked,
 * e.g. `~6.1`) where an honest forecast exists, otherwise "pending". Predictions
 * reuse the EXISTING engines (weeklyEnergyTrend, windowMeanFromMap, projectMonthEnd)
 * — no bespoke model. Metrics that cannot be meaningfully predicted (event COUNTS,
 * future doses) are shown "so far" / "pending", never fabricated.
 *
 * LOCAL date keys throughout (BST, UTC+1) — never toISOString() for any window
 * or key. Mobile-safe: dv-only queries routed through the TTL cache; no charts,
 * no IntersectionObserver needed.
 *
 * British English throughout.
 *
 * @module
 */

export class WeeklyReview {
  /**
   * @param {Object} opts
   * @param {Object} opts.queries — TrackerQueries instance
   * @param {Object} opts.dates — TrackerDates instance
   * @param {Object} opts.derive — TrackerDerive instance
   * @param {Object} opts.correlations — TrackerCorrelations instance (optional)
   * @param {number} opts.flowerCapG — TrackerWidgets.CANNABIS_MONTHLY_CAP_FLOWER_G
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
    /** @type {number} */
    this._flowerCapG = typeof opts.flowerCapG === "number" ? opts.flowerCapG : THRESHOLDS.CANNABIS_FLOWER_CAP_G;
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
    // Recent-average prediction windows (trailing days back from today, inclusive
    // of today). Used to project energy/sleep for incomplete + future days when a
    // dedicated week-trend baseline isn't applicable per-day.
    /** @type {number} */
    this.PRED_WINDOW_DAYS = typeof t.predWindowDays === 'number' ? t.predWindowDays : 7;
    /** @type {number} */
    this.PRED_MIN_N = typeof t.predMinN === 'number' ? t.predMinN : 2;
    // Fallback cap if the injected flower cap is somehow unavailable.
    /** @type {number} */
    this.FALLBACK_FLOWER_CAP_G = THRESHOLDS.CANNABIS_FLOWER_CAP_G;

    // -- Supporting trackers (the dimensions the core weekly view ignores) -----
    // Each: how to weekly-aggregate one tracker the same way the dashboards do —
    // REUSING the generic TrackerDerive aggregators (dateMapSum / countByDate), no
    // bespoke per-tracker maths. `mode` picks the aggregator:
    //   "sum"   — TrackerDerive.dateMapSum(tag, field) per day, then summed/week.
    //   "count" — TrackerDerive.countByDate(tag) per day (the metric is "entries"),
    //             used where the field is categorical/non-numeric (hydration volume).
    // A tracker with zero in-week data is gracefully omitted by the widget.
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

    // -- AuDHD trait moments --
    // #type/audhd-log is a DISCRETE one-tap moment stream (sparse by design — the
    // absence of a moment on a day is NOT an incomplete day). Aggregated by
    // DOMAIN x VALENCE (strength vs strain) with intensity surfaced. These are
    // COLLECTED data -> rendered SOLID (never inferred styling).
    /** @type {string} */
    this.AUDHD_TAG = TAGS.AHDH;
    /** @type {Array<string>} */
    this.AUDHD_DOMAINS = ["executive", "sensory", "emotional", "hyperfocus", "social-masking"];
    /** @type {Object<string, string>} */
    this.AUDHD_DOMAIN_ICON = {
      executive: "🧠", sensory: "👂", emotional: "💗", hyperfocus: "🎯", "social-masking": "🎭",
    };

    // -- Capacity early-warning --
    // TrackerCapacity is a DERIVED monitor (it reads existing logs and infers a
    // capacity level the user can't reliably self-read). Because it is DERIVED,
    // the widget renders it with the shared INFERRED visual language. We surface a
    // 7-day window clamped to the selected Mon-Sun week.
    /** @type {number} */
    this.CAPACITY_HISTORY_DAYS = 7;

    // Correlations panel — minimum paired samples before a comparison is reported
    // (the low-N gate; sparse weeks show "not enough data" rather than noise).
    /** @type {number} */
    this.CORR_MIN_PAIRS = 3;
  }

  // ===== Weeks-overview (the dynamic browse table; single-pass, light) =====
  //
  // weeksOverview powers the Power Dashboard Explore "Week" lens browse
  // table: the last `n` ISO weeks (Mon-Sun, newest first), each with a SHORT
  // summary so a week can be picked WITHOUT running the full per-week buildData.
  //
  // EFFICIENCY (the whole point): the full buildData is HEAVY (multiple tag scans
  // + the trend/projection engines) and runs ONLY when a single week is clicked.
  // weeksOverview instead queries each needed tag ONCE (via the TTL-cached
  // safePagesByTag) and buckets every entry into its week window in a SINGLE pass
  // over each page list — O(weeks x tags) scans total, NOT O(n) buildData calls.
  // Three tags scanned (state-check, sleep, cannabis-dose) + quick-log for the
  // event count = 4 cached scans regardless of n.

  /**
   * Light summaries for the last `n` Mon-Sun weeks, newest-first.
   *
   * @param {Object} dv - Dataview API.
   * @param {number} [n=8] - how many weeks back to summarise.
   * @returns {Promise<Array<Object>>} one short-summary row per week, newest-first.
   */
  async weeksOverview(dv, n) {
    if (!dv) return [];
    const count = (typeof n === "number" && n > 0) ? Math.floor(n) : 8;

    const todayISO = this._dates.todayISO();
    const curWeekStart = this._dates.weekStartISO(todayISO); // current Monday

    // Build the n week windows (oldest->newest first so prev-week energy compares
    // cleanly; we reverse to newest-first at the end). Each: {start,end}.
    const windows = [];
    for (let i = count - 1; i >= 0; i--) {
      const start = this._addDaysISO(curWeekStart, -7 * i);
      windows.push({ start, end: this._addDaysISO(start, 6) });
    }
    const oldestStart = windows[0].start;
    const newestEnd = windows[windows.length - 1].end; // current week's Sunday

    // Map a local ISO date -> the index of its window, or -1 if out of range.
    // Pure integer week-offset from the oldest Monday (local-frame day maths).
    const oldestMs = Date.parse(oldestStart + "T00:00:00");
    const winIndex = (iso) => {
      if (!iso || iso < oldestStart || iso > newestEnd) return -1;
      const ms = Date.parse(iso + "T00:00:00");
      if (!Number.isFinite(ms)) return -1;
      const wk = Math.floor((ms - oldestMs) / TIMEOUTS.ONE_WEEK_MS);
      return (wk >= 0 && wk < windows.length) ? wk : -1;
    };

    // Per-window accumulators.
    const energySum = windows.map(() => 0);
    const energyCount = windows.map(() => 0);     // distinct readings (for the mean)
    const energyDaySet = windows.map(() => new Set());
    const sleepSum = windows.map(() => 0);
    const sleepDaySet = windows.map(() => new Set()); // one night per day (min)
    const sleepDayVal = windows.map(() => new Map()); // dayISO -> min hours that day
    const flowerG = windows.map(() => 0);
    const regEvents = windows.map(() => 0);
    const stateTally = windows.map(() => ({ calm: 0, edge: 0, hard: 0 }));

    const dateOf = (p) => this._dates.pageDateISO(p);
    const hasEtag = (p, tag) => {
      const etags = (p && p.file && (p.file.etags && p.file.etags.values ? p.file.etags.values : p.file.etags)) || [];
      try { return Array.from(etags).includes(tag); } catch (_) { return false; }
    };

    // -- ONE scan per tag (cached), single pass each ----------------------------
    // Energy: State Check `energy` (0-10), averaged across every reading in a week.
    try {
        for (const p of this._queries.safePagesByTag(TAGS.STATE_CHECK)) {
        const w = winIndex(dateOf(p));
        if (w < 0) continue;
        const v = (typeof p.restedness === "number" && Number.isFinite(p.restedness)) ? p.restedness : (typeof p.energy === "number" && Number.isFinite(p.energy)) ? p.energy : null;
        if (v === null) continue;
        energySum[w] += v; energyCount[w] += 1; energyDaySet[w].add(dateOf(p));
      }
    } catch (_) { /* leave zeros */ }

    // Sleep: hours_slept, MIN per day (matches buildData's per-day sleep agg).
    try {
        for (const p of this._queries.safePagesByTag(TAGS.SLEEP)) {
        if (hasEtag(p, "#type/night-routine")) continue; // exclude cross-tagged routine
        const d = dateOf(p);
        const w = winIndex(d);
        if (w < 0) continue;
        const h = (typeof p.hours_slept === "number") ? p.hours_slept
          : (typeof p.hours_slept === "string" && p.hours_slept.trim() !== "" && Number.isFinite(parseFloat(p.hours_slept)))
            ? parseFloat(p.hours_slept) : null;
        if (h === null) continue;
        const cur = sleepDayVal[w].get(d);
        if (cur === undefined || h < cur) sleepDayVal[w].set(d, h);
      }
      // Fold per-day mins into a per-week sum + day set.
      for (let w = 0; w < windows.length; w++) {
        for (const [d, h] of sleepDayVal[w]) { sleepSum[w] += h; sleepDaySet[w].add(d); }
      }
    } catch (_) { /* leave zeros */ }

    // Cannabis flower g: role-aware cap contribution per dose, summed per week.
    try {
      for (const p of this._queries.safePagesByTag(TAGS.CANNABIS)) {
        const w = winIndex(dateOf(p));
        if (w < 0) continue;
        flowerG[w] += this._derive.cannabisCapContribution(p);
      }
    } catch (_) { /* leave zeros */ }

    // Regulation events: count per week.
    try {
        for (const p of this._queries.safePagesByTag(TAGS.QUICK_LOG)) {
        const w = winIndex(dateOf(p));
        if (w >= 0) regEvents[w] += 1;
      }
    } catch (_) { /* leave zeros */ }

    // Dominant inferred state per week — ONE inferDailyState call over the full
    // span's days (it scans its own tags once, TTL-cached), bucketed per window.
    try {
      const allDays = [];
      for (const win of windows) {
        let d = win.start;
        for (let k = 0; k < 7 && d <= todayISO; k++) { allDays.push(d); d = this._addDaysISO(d, 1); }
      }
      const stateMap = this._derive.inferDailyState(dv, allDays);
      if (stateMap && stateMap.size) {
        for (const [d, v] of stateMap) {
          const w = winIndex(d);
          if (w < 0 || !v || typeof v.score !== "number") continue;
          if (v.score <= 1) stateTally[w].calm++; else if (v.score <= 2) stateTally[w].edge++; else stateTally[w].hard++;
        }
      }
    } catch (_) { /* leave dominant null */ }

    // -- Assemble rows + derive the energy arrow from consecutive week means -----
    const rows = windows.map((win, w) => {
      const energyAvg = energyCount[w] > 0 ? energySum[w] / energyCount[w] : null;
      const sleepAvg = sleepDaySet[w].size > 0 ? sleepSum[w] / sleepDaySet[w].size : null;
      const st = stateTally[w];
      let dominantState = null;
      const max = Math.max(st.calm, st.edge, st.hard);
      if (max > 0) dominantState = st.hard === max ? "hard" : st.edge === max ? "edged" : "calm";
      return {
        weekStartISO: win.start,
        weekEndISO: win.end,
        label: this._weekLabel(win.start, win.end),
        isCurrent: win.start === curWeekStart,
        energyAvg,
        energyArrow: null, // filled below
        sleepAvg,
        flowerG: flowerG[w],
        regEvents: regEvents[w],
        dominantState,
      };
    });
    // Energy arrow: this week's mean vs the PREVIOUS week's mean (same pass data).
    for (let w = 0; w < rows.length; w++) {
      const cur = rows[w].energyAvg;
      const prev = w > 0 ? rows[w - 1].energyAvg : null;
      if (cur === null || prev === null) { rows[w].energyArrow = "→"; continue; }
      const delta = cur - prev;
      rows[w].energyArrow = delta >= 0.5 ? "↗" : delta <= -0.5 ? "↘" : "→";
    }

    // Newest-first for the browse table.
    return rows.reverse();
  }

  // ===== Phase 1: data (the only phase that queries) =====

  /**
   * Assemble the FULL Mon-Sun week into a plain object with a per-day array.
   *
   * TWO INDEPENDENT INPUTS — kept strictly separate (this separation is the fix
   * for the mid-week mis-classification bug, where the week ANCHOR was wrongly
   * used as "today"):
   *   1. The week ANCHOR (opts.weekAnchorISO, alias opts.refISO) — SELECTS which
   *      Mon-Sun week to render. ANY date inside the target week works; we derive
   *      the Monday from it. It is a week SELECTOR ONLY — it NEVER means "today".
   *      Omitted -> the current week.
   *   2. The REAL current date — TrackerDates.todayISO() (local-frame, BST-correct),
   *      computed independently. EVERY actual/incomplete/future classification,
   *      daysElapsed, cadence, the energy trend, and all predictions key off this,
   *      CLAMPED to the selected week. So a past week re-derives as all-actuals
   *      (real today is after weekEnd); the current week shows Mon..today as
   *      actual/incomplete and today+1..Sun as future.
   *
   * @param {Object} dv - Dataview API (app.plugins.plugins.dataview.api).
   * @param {Object} [opts] - { weekAnchorISO?: "YYYY-MM-DD", refISO?: "YYYY-MM-DD" }
   *   — a date inside the week to render; defaults to the current week. `refISO`
   *   is accepted as a back-compat alias and is ALSO treated purely as a week
   *   selector (never as "today").
   * @returns {Promise<Object>} structured figures (see shape inline below).
   */
  async buildData(dv, opts) {
    const o = opts || {};

    // -- (1) Week SELECTOR — picks the Mon-Sun week to render. Anchor is any date
    //    inside the target week; NEVER interpreted as "today". refISO is a legacy
    //    alias with identical (selector-only) semantics.
    const anchorRaw = (typeof o.weekAnchorISO === "string" && /^\d{4}-\d{2}-\d{2}/.test(o.weekAnchorISO))
      ? o.weekAnchorISO
      : (typeof o.refISO === "string" && /^\d{4}-\d{2}-\d{2}/.test(o.refISO))
        ? o.refISO
        : null;
    const weekAnchorISO = anchorRaw ? anchorRaw.slice(0, 10) : this._dates.todayISO();
    const weekStartISO = this._dates.weekStartISO(weekAnchorISO); // Monday of the SELECTED week
    const weekEndISO = this._addDaysISO(weekStartISO, 6);          // Sunday (Mon+6)
    // The FULL 7-day Mon-Sun window (NOT "up to today"). lastNDays(7, Sunday)
    // yields Mon...Sun inclusive, local-frame.
    const weekDays = this._dates.lastNDays(7, weekEndISO);

    // -- (2) REAL current date — computed INDEPENDENTLY of the week selector, then
    //    CLAMPED into the selected week so per-day logic reads as the boundary
    //    between past and future for THIS week:
    //      * current week  -> clamped = real today (Mon..today actual, rest future).
    //      * past week      -> real today > weekEnd => clamped = weekEnd => every day
    //                         <= clamped => ALL actual, none future/predicted.
    //      * future week    -> real today < weekStart => clamped = (weekStart - 1) =>
    //                         every day > clamped => all future (defensive; the UI
    //                         does not offer future weeks today).
    const realTodayISO = this._dates.todayISO();
    const isCurrentWeek = realTodayISO >= weekStartISO && realTodayISO <= weekEndISO;
    const isPastWeek = realTodayISO > weekEndISO;
    // The classification boundary for this week ("today, as seen from this week").
    const refISO = realTodayISO > weekEndISO ? weekEndISO
      : realTodayISO < weekStartISO ? this._addDaysISO(weekStartISO, -1)
      : realTodayISO;
    // Days elapsed = Mon->ref inclusive (7 for any past/complete week; e.g. 6 on a
    // Saturday in the current week). Framing for "X/Y so far".
    const daysElapsed = weekDays.filter((d) => d <= refISO).length;

    // Day classification helper (used by every per-day metric). Keyed off the
    // clamped real-today boundary `ref`, NOT the week selector.
    //   "actual"     — d <= ref AND the metric has a value for d.
    //   "incomplete" — d <= ref but the metric value is missing.
    //   "future"     — d > ref.
    const dayKind = (d, hasValue) => {
      if (d > refISO) return "future";
      return hasValue ? "actual" : "incomplete";
    };

    const inWeek = (d) => d && d >= weekStartISO && d <= weekEndISO;
    const inWeekSoFar = (d) => d && d >= weekStartISO && d <= refISO;
    const dateOf = (p) => this._dates.pageDateISO(p);

    const data = {
      meta: {
        weekStartISO,
        weekEndISO,
        // `todayISO` is the per-week classification boundary (real today CLAMPED
        // into this week). The widget keys its future-tint / past-vs-current
        // framing off this. For a past week it equals weekEnd (whole week is
        // "past"); for the current week it equals the real today.
        todayISO: refISO,
        // The genuine, unclamped current date + week-state flags — for the widget
        // to decide which column (if any) is the LIVE "today" highlight.
        realTodayISO,
        isCurrentWeek,
        isPastWeek,
        weekLabel: this._weekLabel(weekStartISO, weekEndISO),
        daysElapsed,
        days: weekDays.slice(),
        // dow labels for the per-day grid (Mon-first).
        dow: weekDays.map((d) => this._dow(d)),
        // day-of-month numbers for the pinned 7-slot header (Mon-first), so each
        // slot is labelled day-of-week + date (e.g. "Mon 1 . Tue 2 . ... . Sun 7").
        dom: weekDays.map((d) => this._dom(d)),
      },
      foundations: null,   // per-day sleep + completion strips
      state: null,         // per-day energy + self-care/burn rollups
      cannabis: null,      // week flower + month pace
      audhd: null,         // AuDHD trait moments — domain x valence, COLLECTED (solid)
      capacity: null,      // capacity early-warning — DERIVED (inferred styling)
      events: null,        // regulation + panic so-far counts (not predicted)
      cadence: null,       // review-cadence framing
      intake: null,        // supporting-tracker weekly totals + sparklines
      observation: null,   // observation-log weekly count + recent links (light)
      comparison: null,    // prior-week overlays (energy/sleep arrays) + deltas
      correlations: null,  // "what drove this week" — TrackerCorrelations surfaced
      insight: null,
    };

    // -- Shared per-day source maps (each tag scanned ONCE via the engines) -----
    // Energy daily-mean (State Check) + sleep hours (min) -> per-day actual values.
    const energyMap = this._safe(() => this._derive.dateMapNumber(dv, "type/state-check-log", "energy", "mean")) || new Map();
    const sleepMap = this._safe(() => this._derive.dateMapNumber(dv, "type/sleep", "hours_slept", "min")) || new Map();

    // Recent-average prediction baselines (reuse windowMeanFromMap — NOT a bespoke
    // model). Trailing PRED_WINDOW_DAYS up to the week's classification boundary
    // (`refISO`), inclusive — so a past week's predictions (if any remain) draw
    // from data current to that week, not to the live today.
    const predWinStart = this._addDaysISO(refISO, -(this.PRED_WINDOW_DAYS - 1));
    const energyRecent = this._derive.windowMeanFromMap(energyMap, predWinStart, refISO);
    const sleepRecent = this._derive.windowMeanFromMap(sleepMap, predWinStart, refISO);

    // Energy: also fetch the weekly trend (avg/arrow vs prior week) for the header,
    // anchored to the SELECTED week's boundary (refISO), not the live today.
    let energyTrend = null;
    energyTrend = this._safe(() => this._derive.weeklyEnergyTrend(dv, refISO));

    // --- Foundations (per-day sleep + done/not for sleep/morning/wind-down) ---
    try {
      const sleepPages = this._copy(this._queries.safePagesByTag(TAGS.SLEEP)).filter((p) => {
        const etags = p.file?.etags?.values ?? p.file?.etags ?? [];
        return         !Array.from(etags).includes("#type/night-routine"); // no TAGS constant for night-routine yet
      });
      const morningPages = this._copy(this._queries.safePagesByTag(TAGS.MORNING_ROUTINE));
      const windDownPages = this._copy(this._queries.safePagesByTag("#type/night-routine")); // no TAGS constant for night-routine yet

      const sleepDays = this._daySet(sleepPages, dateOf, inWeek);
      const morningDays = this._daySet(morningPages, dateOf, inWeek);
      const windDownDays = this._daySet(windDownPages, dateOf, inWeek);

      // Per-day sleep hours: actual when that night was logged; otherwise predicted
      // from the recent-average (reuse windowMeanFromMap baseline) for d <= today
      // incomplete OR d future. Sleep logs cover the night you wake on that date.
      const sleepRow = weekDays.map((d) => {
        const has = sleepMap.has(d);
        const kind = dayKind(d, has);
        if (kind === "actual") {
          return { date: d, kind, value: sleepMap.get(d) };
        }
        // Predicted (incomplete/future) — recent average, min-N gated.
        if (sleepRecent.avg !== null && sleepRecent.n >= this.PRED_MIN_N) {
          return { date: d, kind, value: sleepRecent.avg, predicted: true };
        }
        return { date: d, kind, value: null }; // pending — can't predict
      });

      data.foundations = {
        sleep: {
          row: sleepRow,
          predBasis: (sleepRecent.avg !== null && sleepRecent.n >= this.PRED_MIN_N)
            ? { avg: sleepRecent.avg, n: sleepRecent.n }
            : null,
        },
        // Completion strips: logged / not-yet (<=today) / future.
        completion: [
          { label: "💤 Sleep", shortLabel: "Sleep ✓", strip: this._completionStrip(weekDays, sleepDays, refISO), days: sleepDays.size },
          { label: "🌞 Morning", shortLabel: "Morn ✓", strip: this._completionStrip(weekDays, morningDays, refISO), days: morningDays.size },
          { label: "🌙 Wind-Down", shortLabel: "Wind ✓", strip: this._completionStrip(weekDays, windDownDays, refISO), days: windDownDays.size },
        ],
      };
    } catch (_) { /* leave null */ }

    // --- State sensors (per-day energy + self-care/burn weekly rollups) ---
    try {
      const selfCarePages = this._copy(this._queries.safePagesByTag(TAGS.SELFCARE)).filter((p) => {
        const etags = p.file?.etags?.values ?? p.file?.etags ?? [];
        const list = Array.from(etags);
        return !list.includes(TAGS.MORNING_ROUTINE) && !list.includes("#type/night-routine");
      });
      const burnPages = this._copy(this._queries.safePagesByTag("#type/calorie-tracker"));

      // Per-day energy: actual = that day's State Check daily-mean; predicted =
      // recent-average (windowMeanFromMap) for incomplete + future days.
      const energyRow = weekDays.map((d) => {
        const has = energyMap.has(d);
        const kind = dayKind(d, has);
        if (kind === "actual") {
          return { date: d, kind, value: energyMap.get(d) };
        }
        if (energyRecent.avg !== null && energyRecent.n >= this.PRED_MIN_N) {
          return { date: d, kind, value: energyRecent.avg, predicted: true };
        }
        return { date: d, kind, value: null };
      });

      // Per-day INFERRED state — the THREE-STATE model (per memory
      // tracker-inferred-capture / the monitoring data model):
      //   * a PAST day (<= ref) where inferDailyState could reconstruct a score ->
      //     source "inferred" (the field's own logged state is absent; this is the
      //     proxy reconstruction). kind kept "actual" so existing colour/label
      //     paths (which key off kind==="actual" + a numeric score) still light up.
      //   * a PAST day with no reconstruction -> source "inferred", kind
      //     "incomplete", null (pending — nothing to infer from).
      //   * a FUTURE day (> ref) -> source "forecast" with a projected score (see
      //     stateForecast below) so coming days carry a distinctly-typed forecast
      //     value, NEVER an inferred/actual one.
      let stateRow = null;
      const stateMap = this._safe(() => this._derive.inferDailyState(dv, weekDays.filter((d) => d <= refISO)));
      // Recent-mean state forecast for COMING days — projected from the recent
      // logged+inferred state scores (mirrors energy's recent-average projection;
      // reuses inferDailyState's scores, no bespoke model). Computed up-front so
      // the future cells can carry it.
      const stateForecast = this._stateForecast(dv, refISO, stateMap);
      if (stateMap && stateMap.size > 0) {
        stateRow = weekDays.map((d) => {
          if (d > refISO) {
            // FUTURE — a forecast value (distinctly typed), or null when we have no
            // recent baseline to project from.
            if (stateForecast && stateForecast.score !== null) {
              return {
                date: d, kind: "forecast", source: "forecast",
                label: this._stateBandLabel(stateForecast.score),
                score: stateForecast.score, signals: [], forecast: true,
              };
            }
            return { date: d, kind: "future", source: "forecast", label: null, score: null, signals: [] };
          }
          if (stateMap.has(d)) {
            const v = stateMap.get(d);
            // Carry the contributing SIGNALS through (the "why" behind the score)
            // so the board can surface them per day. inferDailyState already
            // returns {score,label,signals}; we just stop dropping signals.
            return { date: d, kind: "actual", source: "inferred", label: v.label, score: v.score, signals: Array.isArray(v.signals) ? v.signals.slice() : [] };
          }
          return { date: d, kind: "incomplete", source: "inferred", label: null, score: null, signals: [] }; // pending — nothing to infer
        });
      }

      // Per-day LOGGED state (the user's DIRECTLY-recorded State Check `state`,
      // 0-5 dysregulation) — surfaced SIDE BY SIDE with the inferred row so the
      // measured truth can be compared against the proxy reconstruction. This is
      // the TRUE value, not a derivation, so it is ACTUAL-ONLY: a day with at
      // least one reading carries its value; a day with none carries null (kind
      // "none") and is NEVER predicted/fabricated (empty = simply not logged).
      //
      // AGGREGATE = MEAN of the day's readings (parity with the energy daily-mean
      // and the 0-5 inferred score). NOTE: `max` (the day's worst moment) is a
      // reasonable alternative the user might prefer — see the report.
      //
      // The `state` FileClass field is a worded Select stored as a STRING
      // ("0 — calm", "1 — mild edge", ...), NOT a bare number, so TrackerDerive.
      // dateMapNumber (which only accepts numeric fields) cannot read it. We
      // therefore reuse the engines' canonical worded-value parser —
      // TrackerDates.parseLeadingNum — over the SAME cached state-check pages,
      // accumulating sum/count per LOCAL day exactly as dateMapNumber's "mean"
      // path does. No bespoke parsing, no new vault scan, no cached-array mutation.
      let loggedRow = null;
      const loggedTally = this._safe(() => {
        const t = new Map(); // local dayISO -> { sum, count }
        for (const p of this._copy(this._queries.safePagesByTag("#type/state-check-log"))) {
          const d = dateOf(p);
          if (!d || !inWeekSoFar(d)) continue; // window to Mon->ref; never future
          const n = this._dates.parseLeadingNum(p.state);
          if (n === null) continue;
          const cur = t.get(d) || { sum: 0, count: 0 };
          cur.sum += n; cur.count += 1;
          t.set(d, cur);
        }
        return t;
      }) || new Map();
      // Build the full Mon-Sun row under the THREE-STATE model:
      //   * a PAST day with >=1 reading -> source "actual" (SOLID — directly logged,
      //     the measured truth). * a PAST day with NO reading -> source "actual",
      //     kind "none" (genuinely unlogged — NEVER inferred/fabricated; the logged
      //     row is the measured channel, so an empty day is simply empty). * a
      //     FUTURE day -> source "forecast" carrying the recent-mean state forecast
      //     (same projection as the inferred row) so coming days show a distinctly-
      //     typed forecast rather than a blank.
      loggedRow = weekDays.map((d) => {
        const rec = loggedTally.get(d);
        if (d > refISO) {
          // FUTURE — forecast value (distinctly typed), or a bare "future" when no
          // baseline exists to project from.
          if (stateForecast && stateForecast.score !== null) {
            return {
              date: d, kind: "forecast", source: "forecast",
              value: stateForecast.score, score: stateForecast.score,
              label: this._stateBandLabel(stateForecast.score), count: 0, forecast: true,
            };
          }
          return { date: d, kind: "future", source: "forecast", value: null, score: null, label: null, count: 0 };
        }
        if (!rec || rec.count === 0) {
          // Past/today, no reading — genuinely unlogged (the logged channel is
          // measured-only; we do NOT infer it here).
          return { date: d, kind: "none", source: "actual", value: null, score: null, label: null, count: 0 };
        }
        const value = rec.sum / rec.count;
        // Round the displayed score to a whole 0-5 band for the heatmap cell +
        // colour (the heatmap keys colour/label off an integer-ish score); keep
        // the precise mean available for the hover.
        const score = Math.round(value);
        return {
          date: d, kind: "actual", source: "actual",
          value,                       // precise daily mean (for the hover)
          score,                       // rounded 0-5 band (for cell colour/label)
          label: this._stateBandLabel(score),
          count: rec.count,            // how many readings fed the mean
        };
      });

      const selfCareDays = this._daySet(selfCarePages, dateOf, inWeekSoFar);
      const burnDays = this._daySet(burnPages, dateOf, inWeekSoFar);

      data.state = {
        energy: {
          row: energyRow,
          predBasis: (energyRecent.avg !== null && energyRecent.n >= this.PRED_MIN_N)
            ? { avg: energyRecent.avg, n: energyRecent.n }
            : null,
          trend: energyTrend && energyTrend.thisAvg !== null && energyTrend.daysThisWeek >= this.MIN_ENERGY_DAYS
            ? { avg: energyTrend.thisAvg, arrow: energyTrend.arrow, comparison: energyTrend.comparison, days: energyTrend.daysThisWeek }
            : null,
        },
        selfCare: { daysSoFar: selfCareDays.size, target: 5, daysElapsed },
        burn: { daysSoFar: burnDays.size, target: 3, daysElapsed },
        inferred: stateRow,
        // Directly-logged State Check `state` (0-5), per-day mean. PAST days are
        // measured (source "actual", solid) or genuinely unlogged ("none"); FUTURE
        // days carry a forecast (source "forecast"). Rendered side by side with
        // `inferred` so measured/inferred/forecast read against each other.
        logged: loggedRow,
        // The recent-mean state FORECAST applied to coming days (for the caption /
        // basis line). null when there was no recent baseline to project from.
        forecast: stateForecast,
      };
    } catch (_) { /* leave null */ }

    // --- Cannabis (week flower + month-to-date vs cap + month-end pace) ---
    try {
      const flowerCap = this._flowerCapG || this.FALLBACK_FLOWER_CAP_G;
      const monthPrefix = refISO.slice(0, 7);
      const dosePages = this._copy(this._queries.safePagesByTag(TAGS.CANNABIS));

      // Per-day flower g this week (actual only — you cannot predict future doses;
      // future days show "pending", incomplete past days simply read 0 for what
      // was logged, which IS the actual so-far figure).
      const perDayFlower = new Map();
      let flowerWeekG = 0;
      let weekSessions = 0;
      let flowerMonthG = 0;
      for (const p of dosePages) {
        const d = dateOf(p);
        if (!d) continue;
        const contrib = this._derive.cannabisCapContribution(p);
        if (d.startsWith(monthPrefix)) flowerMonthG += contrib;
        if (inWeek(d)) {
          perDayFlower.set(d, (perDayFlower.get(d) || 0) + contrib);
          flowerWeekG += contrib;
          weekSessions++;
        }
      }
      const flowerRow = weekDays.map((d) => {
        if (d > refISO) return { date: d, kind: "future", value: null }; // pending — events unpredictable
        return { date: d, kind: "actual", value: perDayFlower.get(d) || 0 };
      });

      // Month-end projection — the SAME engine the dashboards use. This is the
      // legitimate cannabis "prediction": pace, not a fabricated per-day dose.
      // Paced from the selected week's boundary (refISO), not the live today.
      const proj = this._derive.projectMonthEnd(flowerMonthG, refISO);
      if (flowerMonthG > 0 || weekSessions > 0) {
        const projected = proj ? proj.projected : null;
        let pace = "n/a";
        if (projected !== null) pace = projected <= flowerCap ? "on track" : "over pace";
        data.cannabis = {
          row: flowerRow,
          flowerWeekG,
          weekSessions,
          flowerMonthG,
          flowerCap,
          monthPct: flowerCap > 0 ? (flowerMonthG / flowerCap) * 100 : null,
          projected,
          pace,
          dayOfMonth: proj ? proj.dayOfMonth : null,
        };
      }
    } catch (_) { /* leave null */ }

    // --- AuDHD trait moments (domain x valence, intensity) — COLLECTED ---
    try {
      const audhdPages = this._copy(this._queries.safePagesByTag(TAGS.AHDH))
        .filter((p) => inWeek(dateOf(p)));
      const total = audhdPages.length;

      // Per-domain accumulator: strength/strain counts + the intensity samples.
      const byDomain = new Map(); // domain -> { strength, strain, intensities:[] }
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
        // intensity is optional — count only finite numeric values.
        const iv = (typeof p.intensity === "number" && Number.isFinite(p.intensity)) ? p.intensity
          : (typeof p.intensity === "string" && p.intensity.trim() !== "" && Number.isFinite(parseFloat(p.intensity)))
            ? parseFloat(p.intensity) : null;
        if (iv !== null) { rec.intensities.push(iv); allIntensities.push(iv); }
      }

      // Build a per-domain row in a STABLE known-domain order (then any unknown
      // domains appended), each with counts + intensity mean/median (null-safe).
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

      // Only attach when something was captured — a fully empty week omits cleanly.
      if (total > 0) {
        data.audhd = {
          total,
          strengthTotal,
          strainTotal,
          domains,
          intensityMean: allIntensities.length
            ? allIntensities.reduce((a, b) => a + b, 0) / allIntensities.length : null,
          intensityN: allIntensities.length,
          // The widget uses this to size the diverging bars consistently.
          maxDomainCount: domains.reduce((m, d) => Math.max(m, d.strength, d.strain), 0),
        };
      }
    } catch (_) { /* leave null — sparse / no moments reads cleanly as omitted */ }

    // --- Capacity early-warning (DERIVED -> rendered with inferred styling) ---
    try {
      if (this._capacity && typeof this._capacity.history === "function") {
        // Engine returns days back from REAL today. For the current/most-recent week
        // that already lands inside Mon-Sun; for an older selected week the 7-day
        // window won't reach it, so we request enough days to cover the gap then
        // window to this week. Cap the look-back so a very old week stays cheap.
        const gap = this._daySpan(weekStartISO, realTodayISO); // >=1; days from this Mon to real today
        const lookback = Math.min(THRESHOLDS.WEEKLY_REVIEW_MAX_LOOKBACK_DAYS, Math.max(this.CAPACITY_HISTORY_DAYS, gap));
        const hist = this._safe(() => this._capacity.history(dv, lookback)) || [];

        // Index newest-> by date, keep only in-week days, then order Mon-Sun.
        const byDate = new Map();
        for (const h of hist) { if (h && h.date && inWeek(h.date)) byDate.set(h.date, h); }

        // -- Per-day FORECAST levels for COMING days (current week only). --
        const fcByDate = new Map();
        try {
          // Only the current week has genuine "coming" days to project; a past week
          // has none (every day <= ref), and the engine forecasts from REAL today.
          if (isCurrentWeek && typeof this._capacity.forecast === "function") {
            const comingInWeek = weekDays.filter((d) => d > refISO).length;
            const fc = this._safe(() => this._capacity.forecast(dv, Math.max(THRESHOLDS.FORECAST_HORIZON_DAYS, comingInWeek)));
            const scenarios = fc && Array.isArray(fc.scenarios) ? fc.scenarios : [];
            const persists = scenarios.length ? scenarios[scenarios.length - 1] : null;
            if (persists && Array.isArray(persists.days)) {
              for (const pd of persists.days) {
                if (pd && pd.date && pd.level) fcByDate.set(pd.date, pd.level);
              }
            }
          }
        } catch (_) { /* no forecast — coming days stay null */ }

        // Capacity is a SINGLE per-day classification (no manual-vs-inferred pair):
        //   * source "actual"  — a PAST day (<= ref) the engine COULD ground (a real
        //     read exists for it: a level other than no-data). Capacity is derived
        //     from that day's own present source logs, so it is grounded/actual.
        //   * source "inferred"— a PAST day the engine could NOT ground (no-data /
        //     no read — a gap where the source logs capacity needs were absent).
        //   * source "forecast"— a COMING/future day, projected from the capacity
        //     forecast scenario (or left level-less when beyond the horizon).
        const days = weekDays.map((d) => {
          if (d > refISO) {
            // FUTURE — a forecast level where the scenario reaches it, else null.
            const fl = fcByDate.get(d) || null;
            return {
              date: d, level: fl, strain: null, signals: [], driver: null,
              future: true, source: "forecast", forecast: true,
            };
          }
          const h = byDate.get(d);
          if (!h) {
            // PAST day the engine returned nothing for -> an ungroundable gap.
            return { date: d, level: null, strain: null, signals: [], driver: null, future: false, source: "inferred" };
          }
          // no-data = the engine had no source logs to ground this past day -> gap
          // (inferred); a real level = grounded in that day's own data (actual).
          const grounded = h.level !== "no-data" && h.level != null;
          const level = grounded ? h.level : null;
          return {
            date: d,
            level,
            strain: (typeof h.strain === "number") ? h.strain : null,
            signals: Array.isArray(h.signals) ? h.signals.slice() : [],
            driver: h.driver || null,
            future: false,
            source: grounded ? "actual" : "inferred",
          };
        });

        // Weekly strain average over the days that actually had a read (<= boundary).
        const strained = days.filter((x) => typeof x.strain === "number");
        const avgStrain = strained.length
          ? strained.reduce((a, x) => a + x.strain, 0) / strained.length : null;

        // The worst (highest-strain) day with its driver + signals — the "why".
        let worst = null;
        for (const x of days) {
          if (typeof x.strain !== "number") continue;
          if (!worst || x.strain > worst.strain) worst = x;
        }
        // Count the level mix for a quick summary chip row.
        const levelCounts = { low: 0, moderate: 0, good: 0 };
        for (const x of days) { if (x.level && levelCounts[x.level] !== undefined) levelCounts[x.level]++; }
        const readDays = days.filter((x) => x.level !== null).length;

        if (readDays > 0) {
          data.capacity = {
            days,                 // Mon-Sun strip (level/strain/driver per day)
            avgStrain,
            worst: worst ? { date: worst.date, level: worst.level, strain: worst.strain, driver: worst.driver, signals: worst.signals } : null,
            levelCounts,
            readDays,
          };
        }
      }
    } catch (_) { /* leave null */ }

    // --- Events (regulation + panic counts — NOT predicted, "so far") ---
    try {
      const reg = this._copy(this._queries.safePagesByTag(TAGS.QUICK_LOG));
      const panic = this._copy(this._queries.safePagesByTag("#self-care/panic")); // no TAGS constant for self-care/panic yet
      let regCount = 0, panicCount = 0;
      for (const p of reg) { if (inWeekSoFar(dateOf(p))) regCount++; }
      for (const p of panic) { if (inWeekSoFar(dateOf(p))) panicCount++; }
      data.events = {
        regulation: { countSoFar: regCount },
        panic: { countSoFar: panicCount },
        // Whole-week elapsed (past week, or the live week reached Sunday) -> these
        // are full-week totals, not "so far". Keyed off the clamped boundary.
        complete: refISO >= weekEndISO,
      };
    } catch (_) { /* leave null */ }

    // --- Review cadence (this review itself; the day it closes) ---
    try {
      const isSunday = refISO === weekEndISO;
      const daysToClose = this._daySpan(refISO, weekEndISO) - 1; // 0 on Sunday / past week
      data.cadence = {
        weekEndISO,
        isSunday,
        daysToClose: Math.max(0, daysToClose),
        daysElapsed,
        daysTotal: 7,
      };
    } catch (_) { /* leave null */ }

    // --- Supporting trackers (the dimensions the core view ignores) ---
    // Compact weekly total/avg + a 7-day per-day series (for a sparkline / mini-bar
    // row) for each supporting tracker. Each metric REUSES the generic engine
    // aggregator (dateMapSum / countByDate) — no bespoke maths, no extra raw scans
    // beyond the one cached scan each aggregator performs. Trackers with no in-week
    // data carry hasData:false so the widget can gracefully omit them.
    try {
      const items = [];
      for (const cfg of this.SUPPORTING_TRACKERS) {
        // Per-day map for the WHOLE vault (cached), windowed to this week below.
        const map = cfg.mode === "count"
          ? this._safe(() => this._derive.countByDate(dv, cfg.tag))
          : this._safe(() => this._derive.dateMapSum(dv, cfg.tag, cfg.field));
        if (!(map instanceof Map)) continue;

        // Per-day series Mon-Sun (actual so-far only; future days -> null/pending).
        let total = 0;
        let daysWithData = 0;
        const series = weekDays.map((d) => {
          if (d > refISO) return null; // future — not yet happened, never predicted
          const v = map.get(d);
          if (typeof v === "number" && Number.isFinite(v) && v > 0) {
            total += v;
            daysWithData++;
            return v;
          }
          return 0; // a logged-but-zero or no-entry past day reads 0 in the bar/spark
        });

        const hasData = daysWithData > 0 || total > 0;
        items.push({
          key: cfg.key,
          icon: cfg.icon,
          label: cfg.label,
          unit: cfg.unit,
          dp: cfg.dp,
          mode: cfg.mode,
          total,
          // Average per ACTIVE day (days that actually had a reading) — more honest
          // than dividing by 7 when logging is sparse. Only surfaced if showAvg.
          avgPerActiveDay: cfg.showAvg && daysWithData > 0 ? total / daysWithData : null,
          daysWithData,
          series,
          hasData,
        });
      }
      // Only attach the section if at least one tracker has data this week.
      if (items.some((it) => it.hasData)) {
        data.intake = { items };
      }
    } catch (_) { /* leave null */ }

    // --- Observation log (light weekly summary — a count + the week's entries) ---
    try {
      const obsPages = this._copy(this._queries.safePagesByTag(TAGS.OBSERVATION))
        .filter((p) => inWeekSoFar(dateOf(p)));
      if (obsPages.length > 0) {
        // Sort newest-first by date for the skim list; cap to a sensible few.
        const entries = obsPages
          .map((p) => ({
            date: dateOf(p),
            time: (typeof p.observed_time === "string") ? p.observed_time : null,
            text: (typeof p.observation === "string" && p.observation.trim()) ? p.observation.trim() : "(no summary)",
            link: (p.file && p.file.link) ? p.file.link : null,
            name: (p.file && p.file.name) ? p.file.name : null,
          }))
          .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
        data.observation = {
          count: obsPages.length,
          // Cap the surfaced list so a chatty week doesn't bloat the board.
          entries: entries.slice(0, THRESHOLDS.WEEKLY_REVIEW_SLICE_LIMIT),
          more: Math.max(0, entries.length - THRESHOLDS.WEEKLY_REVIEW_SLICE_LIMIT),
        };
      }
    } catch (_) { /* leave null */ }

    // --- Week-over-week comparison (PRIOR week, reusing the same engine) ---
    try {
      const priorStart = this._addDaysISO(weekStartISO, -7);
      const priorEnd = this._addDaysISO(weekStartISO, -1); // the Sunday before this Mon
      const priorDays = this._dates.lastNDays(7, priorEnd); // Mon...Sun of prior week
      const inPrior = (d) => d && d >= priorStart && d <= priorEnd;

      // Prior-week per-day arrays for the chart overlays (actuals only; null gap
      // where unlogged). Same source maps as this week — no new query.
      const priorEnergyRow = priorDays.map((d) => energyMap.has(d) ? energyMap.get(d) : null);
      const priorSleepRow = priorDays.map((d) => sleepMap.has(d) ? sleepMap.get(d) : null);

      // Prior-week aggregates (for the deltas). windowMeanFromMap reused for the
      // means; flower g + event counts summed from the SAME cached page lists.
      const priorEnergy = this._derive.windowMeanFromMap(energyMap, priorStart, priorEnd);
      const priorSleep = this._derive.windowMeanFromMap(sleepMap, priorStart, priorEnd);

      let priorFlowerG = 0, priorReg = 0, priorPanic = 0;
      try {
        for (const p of this._queries.safePagesByTag(TAGS.CANNABIS)) {
          if (inPrior(dateOf(p))) priorFlowerG += this._derive.cannabisCapContribution(p);
        }
      } catch (_) { /* leave 0 */ }
      try {
        for (const p of this._queries.safePagesByTag(TAGS.QUICK_LOG)) {
          if (inPrior(dateOf(p))) priorReg++;
        }
        for (const p of this._queries.safePagesByTag("#self-care/panic")) { // no TAGS constant for self-care/panic yet
          if (inPrior(dateOf(p))) priorPanic++;
        }
      } catch (_) { /* leave 0 */ }

      // THIS week's matching aggregates, sourced from the already-built sections so
      // the delta compares like-for-like (energy avg from the trend; sleep avg from
      // actual nights; flower from the cannabis section; counts from events).
      const thisEnergyAvg = (data.state && data.state.energy && data.state.energy.trend)
        ? data.state.energy.trend.avg : (energyTrend && typeof energyTrend.thisAvg === "number" ? energyTrend.thisAvg : null);
      const thisSleepActuals = (data.foundations && data.foundations.sleep)
        ? data.foundations.sleep.row.filter((r) => r.kind === "actual" && typeof r.value === "number").map((r) => r.value)
        : [];
      const thisSleepAvg = thisSleepActuals.length
        ? thisSleepActuals.reduce((a, b) => a + b, 0) / thisSleepActuals.length : null;
      const thisFlowerG = (data.cannabis && typeof data.cannabis.flowerWeekG === "number") ? data.cannabis.flowerWeekG : 0;
      const thisReg = (data.events && data.events.regulation) ? data.events.regulation.countSoFar : 0;
      const thisPanic = (data.events && data.events.panic) ? data.events.panic.countSoFar : 0;

      // A delta descriptor: the signed difference + a direction, plus whether "up"
      // is good (energy/sleep) or bad (cannabis/regulation/panic) so the widget can
      // colour it correctly. null `this`/`prior` -> not comparable.
      const delta = (cur, prev, upIsGood, eps) => {
        if (typeof cur !== "number" || typeof prev !== "number") return { comparable: false };
        const diff = cur - prev;
        const e = typeof eps === "number" ? eps : 0;
        const dir = diff > e ? "up" : diff < -e ? "down" : "flat";
        return { comparable: true, cur, prev, diff, dir, upIsGood: !!upIsGood };
      };

      data.comparison = {
        priorWeekStartISO: priorStart,
        priorWeekEndISO: priorEnd,
        priorWeekLabel: this._weekLabel(priorStart, priorEnd),
        // Per-day overlay arrays (Mon-Sun, prior week) for the energy + sleep charts.
        energyRow: priorEnergyRow,
        sleepRow: priorSleepRow,
        // Headline deltas (this week vs last). Energy/sleep up = good; cannabis +
        // regulation + panic up = bad. epsilons damp tiny non-meaningful wobble.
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

    // --- "What drove this week" correlations (surface TrackerCorrelations) ---
    try {
      if (this._correlations && typeof this._correlations.correlate === "function") {
        // Correlate over the full Mon-Sun window (actuals only matter; future days
        // simply have no entries to pair).
        const corr = this._safe(() => this._correlations.correlate(dv, weekDays));
        const st = corr && corr.stats ? corr.stats : null;
        if (st) {
          const findings = [];

          // (1) Sleep on cannabis nights vs non-cannabis nights.
          if (st.cannabisDayCount >= this.CORR_MIN_PAIRS
              && typeof st.avgSleepAfterCannabis === "number"
              && typeof st.avgSleepAfterNoCannabis === "number") {
            const diff = st.avgSleepAfterCannabis - st.avgSleepAfterNoCannabis;
            findings.push({
              key: "sleep_x_cannabis",
              label: "Sleep on cannabis nights",
              detail: `${st.avgSleepAfterCannabis.toFixed(1)} h vs ${st.avgSleepAfterNoCannabis.toFixed(1)} h without`,
              diff,
              direction: diff > 0.2 ? "more" : diff < -0.2 ? "less" : "similar",
              n: st.cannabisDayCount,
            });
          }

          // (2) Next-day energy after cannabis vs after a cannabis-free night.
          if (typeof st.avgEnergyAfterCannabis === "number"
              && typeof st.avgEnergyAfterNoCannabis === "number"
              && st.cannabisDayCount >= this.CORR_MIN_PAIRS) {
            const diff = st.avgEnergyAfterCannabis - st.avgEnergyAfterNoCannabis;
            findings.push({
              key: "energy_x_cannabis",
              label: "Next-day energy after cannabis",
              detail: `${st.avgEnergyAfterCannabis.toFixed(1)}/10 vs ${st.avgEnergyAfterNoCannabis.toFixed(1)}/10 without`,
              diff,
              direction: diff > 0.3 ? "higher" : diff < -0.3 ? "lower" : "similar",
              n: st.cannabisDayCount,
            });
          }

          data.correlations = {
            findings,
            // Surface WHY there's nothing when sparse, so the panel reads honestly.
            insufficient: findings.length === 0,
            minPairs: this.CORR_MIN_PAIRS,
            cannabisDayCount: st.cannabisDayCount,
            nonCannabisDayCount: st.nonCannabisDayCount,
            pairedCannabisWithSleep: st.pairedCannabisWithSleep,
          };
        }
      }
    } catch (_) { /* leave null */ }

    data.insight = this._deriveInsight(data);
    return data;
  }

  // One cheap rule-based insight from figures already gathered (no extra query).
  _deriveInsight(data) {
    if (data.events && data.events.panic.countSoFar > 0) {
      const n = data.events.panic.countSoFar;
      return `Flag: ${n} panic episode${n === 1 ? "" : "s"} this week — worth a closer look at the triggers.`;
    }
    if (data.capacity && data.capacity.levelCounts && data.capacity.levelCounts.low >= 2) {
      const lo = data.capacity.levelCounts.low;
      const why = data.capacity.worst && data.capacity.worst.driver ? ` (mostly ${data.capacity.worst.driver})` : "";
      return `Capacity read low on ${lo} day${lo === 1 ? "" : "s"} this week${why} — protect rest and lower the bar.`;
    }
    if (data.state && data.state.inferred) {
      const hard = data.state.inferred.filter((r) => r.kind === "actual" && typeof r.score === "number" && r.score > 2).length;
      if (hard >= 3) return `Several hard days (${hard}) so far — capacity ran low; protect rest for the rest of the week.`;
    }
    if (data.cannabis && data.cannabis.pace === "over pace") {
      return `Cannabis is pacing over the ${data.cannabis.flowerCap} g cap — ease the daily burn to land under.`;
    }
    if (data.state && data.state.energy && data.state.energy.trend && data.state.energy.trend.avg <= 3) {
      return "Energy sat low this week — small wins and recovery over ambition.";
    }
    if (data.state && data.state.energy && data.state.energy.trend && data.state.energy.trend.arrow === "↗") {
      return "Energy trended up — whatever changed, keep doing it.";
    }
    return null;
  }

  // ----- per-day strip helper (pure) -----

  // logged / missing-and-past / still-ahead.
  _completionStrip(weekDays, daySet, todayISO) {
    return weekDays.map((d) => {
      if (daySet.has(d)) return "●";
      if (d > todayISO) return "·";
      return "○";
    }).join("");
  }

  // Recent-mean STATE forecast for coming days. Projects a single 0-5 state score
  // from the recent run of logged+inferred daily state scores — the same spirit as
  // the energy recent-average projection (windowMeanFromMap), but state lives in
  // inferDailyState's score map (a worded Select, not a numeric field), so we
  // average that engine's own scores over a trailing window rather than re-deriving.
  // No bespoke model: it reuses inferDailyState's per-day scores (passed in as
  // `stateMap`, already computed for the week's <=ref days) AND extends the window
  // backwards with a short look-back so an early-week review still has a baseline.
  //   refISO   : the week's classification boundary (real today, clamped)
  //   stateMap : inferDailyState result for the in-week <=ref days (may be sparse)
  // Returns { score: rounded 0-5 | null, mean: precise | null, n } — null when
  // there are fewer than PRED_MIN_N recent scores to project from.
  _stateForecast(dv, refISO, stateMap) {
    try {
      // Trailing window of recent days up to and including ref.
      const winStart = this._addDaysISO(refISO, -(this.PRED_WINDOW_DAYS - 1));
      const days = this._dates.lastNDays(this.PRED_WINDOW_DAYS, refISO); // winStart..ref
      // Reuse the same inferDailyState scores over the recent window (one cached
      // call; the engine scans its own tags once). This covers days OUTSIDE the
      // current week too, so an early-week review still has a baseline.
      const recentMap = this._safe(() => this._derive.inferDailyState(dv, days)) || new Map();
      const scores = [];
      for (const d of days) {
        if (d < winStart || d > refISO) continue;
        // Prefer the week's already-computed map where it overlaps; else the
        // recent-window map. Both are inferDailyState scores (same scale).
        const v = (stateMap && stateMap.has && stateMap.has(d)) ? stateMap.get(d) : recentMap.get(d);
        if (v && typeof v.score === "number" && Number.isFinite(v.score)) scores.push(v.score);
      }
      if (scores.length < this.PRED_MIN_N) return { score: null, mean: null, n: scores.length };
      const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
      return { score: Math.max(0, Math.min(5, Math.round(mean))), mean, n: scores.length };
    } catch (_) {
      return { score: null, mean: null, n: 0 };
    }
  }

  // Map a 0-5 state score to the shared calm/edged/hard band LABEL — the same
  // vocabulary the inferred-state row + the board's tallies already use (<=1 calm,
  // <=2 edged, >=3 hard), so the logged and inferred rows read in one language.
  _stateBandLabel(score) {
    if (typeof score !== "number" || !Number.isFinite(score)) return null;
    if (score <= 1) return "calm";
    if (score <= 2) return "edged";
    return "hard";
  }

  // ----- date / collection utilities (pure) -----

  // Copy a (possibly TTL-cached) page array so downstream filters never mutate the
  // shared cached array. safePagesByTag returns the SAME array on cache hits.
  _copy(arr) { return Array.isArray(arr) ? arr.slice() : Array.from(arr || []); }

  // Run a thunk, swallow errors -> null (keeps buildData resilient per-metric).
  _safe(fn) { try { return fn(); } catch (_) { return null; } }

  // Distinct in-window day Set from a page list.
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

  // Mon/Tue/... short day-of-week label for a local YYYY-MM-DD key.
  _dow(iso) {
    const ms = Date.parse(iso + "T00:00:00");
    if (!Number.isFinite(ms)) return iso;
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return names[new Date(ms).getDay()];
  }

  // Day-of-month number (local frame) for a YYYY-MM-DD key — e.g. "2026-06-01" -> 1.
  _dom(iso) {
    const m = /^\d{4}-\d{2}-(\d{2})$/.exec(iso);
    return m ? parseInt(m[1], 10) : iso;
  }

  // Inclusive day span between two local YYYY-MM-DD keys (>=1).
  _daySpan(startISO, endISO) {
    const a = Date.parse(startISO + "T00:00:00");
    const b = Date.parse(endISO + "T00:00:00");
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 7;
    return Math.max(1, Math.round((b - a) / TIMEOUTS.ONE_DAY_MS) + 1);
  }

  // Median of a numeric array (null when empty). Pure — used by the AuDHD
  // intensity aggregation (intensity samples are sparse/optional).
  _median(nums) {
    if (!Array.isArray(nums) || !nums.length) return null;
    const xs = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(xs.length / 2);
    return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
  }

  // Friendly "1-7 Jun 2026" / "26 May - 1 Jun 2026" label from local keys.
  _weekLabel(startISO, endISO) {
    const fmt = (iso, withMonthYear) => {
      const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return iso;
      const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                     "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const d = parseInt(m[3], 10);
      const mon = names[parseInt(m[2], 10) - 1] || m[2];
      return withMonthYear ? `${d} ${mon} ${m[1]}` : `${d} ${mon}`;
    };
    const sameMonth = startISO.slice(0, 7) === endISO.slice(0, 7);
    if (sameMonth) {
      const sm = startISO.match(/^\d{4}-\d{2}-(\d{2})$/);
      return `${sm ? parseInt(sm[1], 10) : startISO}–${fmt(endISO, true)}`;
    }
    return `${fmt(startISO, false)} – ${fmt(endISO, true)}`;
  }
}
