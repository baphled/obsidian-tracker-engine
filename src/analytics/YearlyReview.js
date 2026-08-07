// @ts-nocheck
import { TIMEOUTS } from "../constants/timeouts.js";
import { TAGS } from "../constants/tags.js";
import { TrackerStats } from "../atoms/TrackerStats.js";
import { buildYearlyCannabisReview, cannabisFlowerTotalInRange, cannabisFlowerTotalsByWindow } from "./CannabisReview.js";
/**
 * YearlyReview — a pure DATA ENGINE for the dynamic Year lens.
 *
 * Mirrors `WeeklyReview` but at the YEARLY aggregation level: per-MONTH (not
 * per-day) buckets across a full Jan-Dec year, with quarterly (Q1-Q4) seasonal
 * breakdowns and multi-year macro trends for burnout detection.
 *
 * Accepts all dependencies via constructor injection (same shape as
 * WeeklyReview). Queries the vault via the shared tracker engines and returns
 * structured objects; it does NOT render and it does NOT generate notes. All
 * rendering is done downstream in the DOM by `widgets/YearlyBoardWidget.js`.
 *
 * Two public methods (matching WeeklyReview's contract):
 *   buildData(dv, opts)   — the FULL per-year object: monthly arrays (12
 *                           buckets) plus section aggregates (foundations,
 *                           state sensors, cannabis, AuDHD, capacity, events,
 *                           intake, seasons Q1-Q4, trends) and a one-line
 *                           macro insight. Heavy — multiple tag scans — so it
 *                           runs only when a single year is opened.
 *   yearsOverview(dv, n)  — LIGHT summaries for the last `n` years
 *                           (newest-first) for the browse table, so a year can
 *                           be picked without running the full buildData. Each
 *                           tag is scanned once and bucketed per year in a
 *                           single pass.
 *
 * LOCAL date keys throughout (BST, UTC+1) — never toISOString() for any window
 * or key. Mobile-safe: dv-only queries routed through the TTL cache; no charts,
 * no IntersectionObserver needed.
 *
 * British English throughout.
 *
 * @module
 */

export class YearlyReview {
  /**
   * @param {Object} opts
   * @param {Object} opts.queries — TrackerQueries instance
   * @param {Object} opts.dates — TrackerDates instance
   * @param {Object} opts.derive — TrackerDerive instance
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
    this._capacity = opts.capacity || null;

    const thresholdStore = opts.thresholdStore;
    /** @type {number} */
    this._flowerCapG = typeof opts.flowerCapG === "number" ? opts.flowerCapG
      : thresholdStore?.get("CANNABIS_FLOWER_CAP_G");

    // Supporting trackers — the same set WeeklyReview aggregates, reused here
    // at the monthly level. `mode` picks the aggregator:
    //   "sum"   — TrackerDerive.dateMapSum(tag, field) per day, summed/month.
    //   "count" — TrackerDerive.countByDate(tag) per day (entries as the metric).
    /** @type {Array<Object>} */
    this.SUPPORTING_TRACKERS = [
      { key: "hydration", tag: "type/hydration-log", icon: "💧", label: "Hydration", mode: "count", unit: "drinks", dp: 0, showAvg: true },
      { key: "nicotine", tag: "type/nicotine-log", icon: "🚬", label: "Nicotine", mode: "sum", field: "amount", unit: "", dp: 0, showAvg: true },
      { key: "caffeine", tag: "type/caffeine-log", icon: "☕", label: "Caffeine", mode: "sum", field: "mg_estimated", unit: "mg", dp: 0, showAvg: true },
      { key: "alcohol", tag: "type/alcohol-log", icon: "🍷", label: "Alcohol", mode: "sum", field: "units", unit: "units", dp: 1, showAvg: false },
      { key: "exercise", tag: "type/exercise-log", icon: "💪", label: "Exercise", mode: "sum", field: "calories_burned", unit: "kcal", dp: 0, showAvg: false },
      { key: "supplement", tag: "type/supplement-log", icon: "💊", label: "Supplement", mode: "count", unit: "doses", dp: 0, showAvg: true },
    ];

    // AuDHD trait domains — same as WeeklyReview.
    /** @type {string} */
    this.AUDHD_TAG = TAGS.AHDH;
    /** @type {Array<string>} */
    this.AUDHD_DOMAINS = ["executive", "sensory", "emotional", "hyperfocus", "social-masking"];
    /** @type {Object<string, string>} */
    this.AUDHD_DOMAIN_ICON = {
      executive: "🧠", sensory: "👂", emotional: "💗", hyperfocus: "🎯", "social-masking": "🎭",
    };

    // Month names (short) for labels.
    /** @type {Array<string>} */
    this.MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    /** @type {Map<string, {data: Object, timestamp: number}>} */
    this._buildDataCache = new Map();
    /** @type {number} Cache TTL in ms (5 minutes) */
    this._buildDataCacheTTL = 300000;
  }

  // ===== Years-overview (the dynamic browse table; single-pass, light) =====
  //
  // yearsOverview powers the Power Dashboard Explore "Year" lens browse table:
  // the last `n` years (newest first), each with a SHORT summary so a year can
  // be picked WITHOUT running the full per-year buildData.
  //
  // EFFICIENCY: the full buildData is HEAVY; yearsOverview instead queries each
  // needed tag ONCE (via the TTL-cached safePagesByTag) and buckets every entry
  // into its year in a SINGLE pass — O(years x tags) scans total.

  /**
   * Light summaries for the last `n` years, newest-first.
   *
   * @param {Object} dv - Dataview API.
   * @param {number} [n=3] - how many years back to summarise.
   * @returns {Promise<Array<Object>>} one short-summary row per year, newest-first.
   */
  async yearsOverview(dv, n) {
    if (!dv) return [];
    const count = (typeof n === "number" && n > 0) ? Math.floor(n) : 3;

    const todayISO = this._dates.todayISO();
    const curYear = parseInt(todayISO.slice(0, 4), 10);

    // Build the n year windows (oldest->newest first; reversed at the end).
    const windows = [];
    for (let i = count - 1; i >= 0; i--) {
      const year = curYear - i;
      windows.push({
        start: `${year}-01-01`,
        end: `${year}-12-31`,
        year,
      });
    }
    const oldestStart = windows[0].start;
    const newestEnd = windows[windows.length - 1].end;

    // Map a year (int) -> window index.
    const winIndexOf = (iso) => {
      if (!iso || iso < oldestStart || iso > newestEnd) return -1;
      const y = parseInt(iso.slice(0, 4), 10);
      const idx = windows.findIndex((w) => w.year === y);
      return idx;
    };

    const dateOf = (p) => this._dates.pageDateISO(p);
    const hasEtag = (p, tag) => {
      const etags = (p && p.file && (p.file.etags && p.file.etags.values ? p.file.etags.values : p.file.etags)) || [];
      try { return Array.from(etags).includes(tag); } catch (_) { return false; }
    };

    // Per-window accumulators.
    const energySum = windows.map(() => 0);
    const energyCount = windows.map(() => 0);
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

    // Energy: State Check energy (0-10), averaged across every reading in a year.
    try {
      for (const p of this._queries.safePagesByTag(TAGS.STATE_CHECK)) {
        const w = winIndexOf(dateOf(p));
        if (w < 0) continue;
        const v = (typeof p.restedness === "number" && Number.isFinite(p.restedness))
          ? p.restedness
          : (typeof p.energy === "number" && Number.isFinite(p.energy)) ? p.energy : null;
        if (v === null) continue;
        energySum[w] += v; energyCount[w] += 1;
      }
    } catch (_) { /* leave zeros */ }

    // Sleep: hours_slept, MIN per day (matches WeeklyReview's per-day sleep agg).
    try {
      for (const p of this._queries.safePagesByTag(TAGS.SLEEP)) {
        if (hasEtag(p, "#type/night-routine")) continue;
        const d = dateOf(p);
        const w = winIndexOf(d);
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

    // Regulation events: count per year.
    try {
      for (const p of this._queries.safePagesByTag(TAGS.QUICK_LOG)) {
        const w = winIndexOf(dateOf(p));
        if (w >= 0) regEvents[w] += 1;
      }
    } catch (_) { /* leave zeros */ }

    // Dominant inferred state per year — lightweight proxy from energy data.
    // (Full inferDailyState is 8 Dataview queries — too heavy for the overview table.)
    try {
      for (let w = 0; w < windows.length; w++) {
        const avg = energyCount[w] > 0 ? energySum[w] / energyCount[w] : null;
        if (avg === null) continue;
        if (avg <= 3) stateTally[w].hard = Math.round(energyCount[w] * 0.3);
        else if (avg <= 5) stateTally[w].edge = Math.round(energyCount[w] * 0.4);
        else stateTally[w].calm = Math.round(energyCount[w] * 0.5);
      }
    } catch (_) { /* leave dominant null */ }

    // Assemble rows + derive the energy arrow from consecutive year means.
    const rows = windows.map((win, w) => {
      const energyAvg = energyCount[w] > 0 ? energySum[w] / energyCount[w] : null;
      const sleepAvg = sleepDaySet[w].size > 0 ? sleepSum[w] / sleepDaySet[w].size : null;
      const st = stateTally[w];
      let dominantState = null;
      const max = Math.max(st.calm, st.edge, st.hard);
      if (max > 0) dominantState = st.hard === max ? "hard" : st.edge === max ? "edged" : "calm";
      return {
        yearStartISO: win.start,
        yearEndISO: win.end,
        yearLabel: String(win.year),
        isCurrent: win.year === curYear,
        energyAvg,
        energyArrow: null,
        sleepAvg,
        flowerG: flowerG[w],
        regEvents: regEvents[w],
        dominantState,
      };
    });
    // Energy arrow: this year's mean vs the PREVIOUS year's mean.
    for (let w = 0; w < rows.length; w++) {
      const cur = rows[w].energyAvg;
      const prev = w > 0 ? rows[w - 1].energyAvg : null;
      if (cur === null || prev === null) { rows[w].energyArrow = "→"; continue; }
      const delta = cur - prev;
      rows[w].energyArrow = delta >= 0.3 ? "↗" : delta <= -0.3 ? "↘" : "→";
    }

    // Newest-first for the browse table.
    return rows.reverse();
  }

  // ===== Phase 1: data (the only phase that queries) =====

  /**
   * Assemble the FULL Jan-Dec year into a plain object with monthly arrays.
   *
   * TWO INDEPENDENT INPUTS — kept strictly separate (same separation as
   * WeeklyReview):
   *   1. The year SELECTOR (opts.yearStartISO, alias opts.refISO) — SELECTS
   *      which Jan-Dec year to render. Any date inside the target year works;
   *      we derive Jan 1 from it. Omitted -> the current year.
   *   2. The REAL current date — TrackerDates.todayISO(), computed
   *      independently. For the current year, months after today read as
   *      incomplete/future; for a past year, every month is complete.
   *
   * @param {Object} dv - Dataview API.
   * @param {Object} [opts] - { yearStartISO?: "YYYY-MM-DD", refISO?: "YYYY-MM-DD" }
   * @returns {Promise<Object>} structured figures (see shape inline below).
   */
  async buildData(dv, opts) {
    const o = opts || {};

    // -- (1) Year SELECTOR — picks the Jan-Dec year to render.
    const anchorRaw = (typeof o.yearStartISO === "string" && /^\d{4}-\d{2}-\d{2}/.test(o.yearStartISO))
      ? o.yearStartISO
      : (typeof o.refISO === "string" && /^\d{4}-\d{2}-\d{2}/.test(o.refISO))
        ? o.refISO
        : null;
    const anchorISO = anchorRaw ? anchorRaw.slice(0, 10) : this._dates.todayISO();
    const year = parseInt(anchorISO.slice(0, 4), 10);
    const yearStartISO = `${year}-01-01`;

    // Cache check: same yearStartISO → skip re-query.
    const cached = this._buildDataCache.get(yearStartISO);
    if (cached && (Date.now() - cached.timestamp) < this._buildDataCacheTTL) {
      return cached.data;
    }

    const yearEndISO = `${year}-12-31`;

    // -- (2) REAL current date — computed INDEPENDENTLY of the year selector.
    const realTodayISO = this._dates.todayISO();
    const isCurrentYear = realTodayISO >= yearStartISO && realTodayISO <= yearEndISO;
    const isPastYear = realTodayISO > yearEndISO;
    const refISO = realTodayISO > yearEndISO ? yearEndISO
      : realTodayISO < yearStartISO ? this._addDaysISO(yearStartISO, -1)
      : realTodayISO;

    // 12 month windows (Jan-Dec).
    const months = [];
    for (let m = 0; m < 12; m++) {
      months.push({
        start: this._monthStartISO(year, m),
        end: this._monthEndISO(year, m),
        label: `${this.MONTH_SHORT[m]} ${year}`,
        short: this.MONTH_SHORT[m],
        monthIdx: m,
      });
    }
    const daysInYear = isCurrentYear
      ? this._daySpan(yearStartISO, refISO)
      : (this._isLeapYear(year) ? 366 : 365);

    const inYear = (d) => d && d >= yearStartISO && d <= yearEndISO;
    const inYearSoFar = (d) => d && d >= yearStartISO && d <= refISO;
    const dateOf = (p) => this._dates.pageDateISO(p);

    // Month-of helper: which month bucket (0-11) does an ISO date fall in?
    const monthOf = (iso) => {
      if (!iso || iso < yearStartISO || iso > yearEndISO) return -1;
      return parseInt(iso.slice(5, 7), 10) - 1;
    };

    const data = {
      meta: {
        yearStartISO,
        yearEndISO,
        yearLabel: String(year),
        daysInYear,
        todayISO: refISO,
        realTodayISO,
        isCurrentYear,
        isPastYear,
        months,
        year,
        isLeapYear: this._isLeapYear(year),
      },
      foundations: null,
      state: null,
      cannabis: null,
      audhd: null,
      capacity: null,
      events: null,
      intake: null,
      seasons: null,
      trends: null,
      bestMonths: null,
      worstMonths: null,
      comparison: null,
      insight: null,
    };

    // -- Shared per-day source maps (each tag scanned ONCE via the engines) -----
    const energyMap = this._safe(() => this._derive.dateMapNumber(dv, "type/state-check-log", "energy", "mean")) || new Map();
    const sleepMap = this._safe(() => this._derive.dateMapNumber(dv, "type/sleep", "hours_slept", "min")) || new Map();

    // --- Foundations (per-month sleep) ---
    try {
      const monthlyAvgs = [];
      const monthlyStdDev = null;
      for (let m = 0; m < 12; m++) {
        const win = months[m];
        // For the current year, skip months that are entirely after refISO.
        const isFutureMonth = win.start > refISO;
        const wm = this._safe(() => this._derive.windowMeanFromMap(sleepMap, win.start, isFutureMonth ? refISO : win.end));
        monthlyAvgs.push(wm ? wm.avg : null);
      }
      const yearlySleep = this._safe(() => this._derive.windowMeanFromMap(sleepMap, yearStartISO, refISO));
      data.foundations = {
        sleep: {
          yearlyAvg: yearlySleep ? yearlySleep.avg : null,
          monthlyAvgs,
          monthlyStdDev: TrackerStats.stdDev(monthlyAvgs.filter((v) => typeof v === "number")),
          nights: yearlySleep ? yearlySleep.n : 0,
        },
      };
    } catch (_) { /* leave null */ }

    // --- State sensors (energy + state distribution + self-care/burn) ---
    try {
      // Energy: monthly averages.
      const energyMonthly = [];
      for (let m = 0; m < 12; m++) {
        const win = months[m];
        const isFutureMonth = win.start > refISO;
        const wm = this._safe(() => this._derive.windowMeanFromMap(energyMap, win.start, isFutureMonth ? refISO : win.end));
        energyMonthly.push(wm ? wm.avg : null);
      }
      const energyYearly = this._safe(() => this._derive.windowMeanFromMap(energyMap, yearStartISO, refISO));

      // Energy trend vs prior year (reuse windowMeanFromMap).
      let energyTrend = null;
      try {
        const priorYearStart = `${year - 1}-01-01`;
        const priorYearEnd = `${year - 1}-12-31`;
        const priorEnergy = this._derive.windowMeanFromMap(energyMap, priorYearStart, priorYearEnd);
        if (energyYearly && energyYearly.avg !== null && priorEnergy && priorEnergy.avg !== null) {
          const delta = energyYearly.avg - priorEnergy.avg;
          energyTrend = {
            avg: energyYearly.avg,
            priorAvg: priorEnergy.avg,
            delta,
            arrow: delta >= 0.3 ? "↗" : delta <= -0.3 ? "↘" : "→",
          };
        }
      } catch (_) { /* leave null */ }

      // State distribution: lightweight proxy from energyMap (already built at line 351).
      // Avoids calling inferDailyState which does 8 fresh Dataview queries.
      let stateDistribution = { calm: 0, edge: 0, hard: 0, total: 0 };
      try {
        const allDays = [];
        let d = yearStartISO;
        while (d <= refISO) { allDays.push(d); d = this._addDaysISO(d, 1); }
        for (const day of allDays) {
          const ev = energyMap.get(day);
          if (typeof ev !== "number" || !Number.isFinite(ev)) continue;
          stateDistribution.total++;
          if (ev <= 3) stateDistribution.hard++;
          else if (ev <= 5) stateDistribution.edge++;
          else stateDistribution.calm++;
        }
      } catch (_) { /* leave zeros */ }

      // Self-care + burn: monthly breakdown.
      const selfCarePages = this._copy(this._queries.safePagesByTag(TAGS.SELFCARE)).filter((p) => {
        const etags = p.file?.etags?.values ?? p.file?.etags ?? [];
        const list = Array.from(etags);
        return !list.includes(TAGS.MORNING_ROUTINE) && !list.includes("#type/night-routine");
      });
      const burnPages = this._copy(this._queries.safePagesByTag(TAGS.CALORIE_TRACKER));
      const selfCareDays = this._daySet(selfCarePages, dateOf, inYearSoFar);
      const burnDays = this._daySet(burnPages, dateOf, inYearSoFar);
      const selfCareMonthly = this._monthlyDayCounts(selfCarePages, dateOf, monthOf, refISO);
      const burnMonthly = this._monthlyDayCounts(burnPages, dateOf, monthOf, refISO);

      data.state = {
        energy: {
          yearlyAvg: energyYearly ? energyYearly.avg : null,
          monthlyAvgs: energyMonthly,
          trend: energyTrend,
          volatility: TrackerStats.stdDev(energyMonthly.filter((v) => typeof v === "number")),
          readings: energyYearly ? energyYearly.n : 0,
        },
        stateDistribution,
        selfCare: { totalDays: selfCareDays.size, monthlyBreakdown: selfCareMonthly },
        burn: { totalDays: burnDays.size, monthlyBreakdown: burnMonthly },
      };
    } catch (_) { /* leave null */ }

    // --- Cannabis (annual flower + monthly breakdown + cap analysis) ---
    try {
      const dosePages = this._copy(this._queries.safePagesByTag(TAGS.CANNABIS));
      data.cannabis = buildYearlyCannabisReview({
        dosePages,
        dates: this._dates,
        derive: this._derive,
        yearStartISO,
        yearEndISO,
        months,
        flowerCapG: this._flowerCapG || 60,
      });
    } catch (_) { /* leave null */ }

    // --- AuDHD trait moments (domain x valence, intensity) — COLLECTED ---
    try {
      const audhdPages = this._copy(this._queries.safePagesByTag(TAGS.AHDH))
        .filter((p) => inYear(dateOf(p)));
      const total = audhdPages.length;

      const byDomain = new Map();
      const monthlyTotals = new Array(12).fill(0);
      const dom = (d) => {
        if (!byDomain.has(d)) byDomain.set(d, { strength: 0, strain: 0, intensities: [] });
        return byDomain.get(d);
      };
      let strengthTotal = 0, strainTotal = 0;
      const allIntensities = [];
      for (const p of audhdPages) {
        const d = dateOf(p);
        const m = monthOf(d);
        if (m >= 0) monthlyTotals[m]++;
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

      // Dominant domains (sorted by total count).
      const orderedDomains = this.AUDHD_DOMAINS.slice();
      for (const d of byDomain.keys()) if (!orderedDomains.includes(d)) orderedDomains.push(d);
      const domainList = [];
      for (const d of orderedDomains) {
        const rec = byDomain.get(d);
        if (!rec || (rec.strength === 0 && rec.strain === 0 && rec.intensities.length === 0)) continue;
        domainList.push({
          domain: d,
          icon: this.AUDHD_DOMAIN_ICON[d] || "🧩",
          strength: rec.strength,
          strain: rec.strain,
          count: rec.strength + rec.strain,
          intensityMean: rec.intensities.length
            ? rec.intensities.reduce((a, b) => a + b, 0) / rec.intensities.length : null,
        });
      }
      domainList.sort((a, b) => b.count - a.count);

      if (total > 0) {
        data.audhd = {
          yearlyTotal: total,
          monthlyTotals,
          strengthTotal,
          strainTotal,
          dominantDomains: domainList.slice(0, 3),
          allDomains: domainList,
          intensityMean: allIntensities.length
            ? allIntensities.reduce((a, b) => a + b, 0) / allIntensities.length : null,
        };
      }
    } catch (_) { /* leave null */ }

    // --- Capacity (yearly avg + monthly avgs + low months + trend) ---
    try {
      if (this._capacity && typeof this._capacity.history === "function") {
        const hist = this._safe(() => this._capacity.history(dv, daysInYear)) || [];
        const byDate = new Map();
        for (const h of hist) { if (h && h.date && inYear(h.date)) byDate.set(h.date, h); }

        const monthlyAvgs = new Array(12).fill(null);
        const monthlyBuckets = Array.from({ length: 12 }, () => []);
        for (const [d, h] of byDate) {
          if (typeof h.strain !== "number") continue;
          const m = monthOf(d);
          if (m >= 0) monthlyBuckets[m].push(h.strain);
        }
        let lowMonths = 0;
        for (let m = 0; m < 12; m++) {
          if (monthlyBuckets[m].length > 0) {
            monthlyAvgs[m] = monthlyBuckets[m].reduce((a, b) => a + b, 0) / monthlyBuckets[m].length;
            if (monthlyAvgs[m] >= 2.5) lowMonths++;
          }
        }
        const allStrains = monthlyBuckets.flat();
        const yearlyAvg = allStrains.length
          ? allStrains.reduce((a, b) => a + b, 0) / allStrains.length : null;

        const capTrend = (() => {
          const h1 = monthlyAvgs.slice(0, 6).filter((v) => typeof v === "number");
          const h2 = monthlyAvgs.slice(6).filter((v) => typeof v === "number");
          if (h1.length < 1 || h2.length < 1) return "stable";
          const h1Avg = h1.reduce((a, b) => a + b, 0) / h1.length;
          const h2Avg = h2.reduce((a, b) => a + b, 0) / h2.length;
          const diff = h2Avg - h1Avg;
          return diff > 0.3 ? "declining" : diff < -0.3 ? "improving" : "stable";
        })();

        data.capacity = {
          yearlyAvg,
          monthlyAvgs,
          lowMonths,
          trend: capTrend,
          readDays: byDate.size,
        };
      }
    } catch (_) { /* leave null */ }

    // --- Events (regulation + panic yearly + monthly) ---
    try {
      const regPages = this._copy(this._queries.safePagesByTag(TAGS.QUICK_LOG));
      const panicPages = this._copy(this._queries.safePagesByTag("#self-care/panic"));
      const regMonthly = new Array(12).fill(0);
      const panicMonthly = new Array(12).fill(0);
      let regTotal = 0, panicTotal = 0;
      for (const p of regPages) {
        const d = dateOf(p);
        if (!inYearSoFar(d)) continue;
        regTotal++;
        const m = monthOf(d);
        if (m >= 0) regMonthly[m]++;
      }
      for (const p of panicPages) {
        const d = dateOf(p);
        if (!inYearSoFar(d)) continue;
        panicTotal++;
        const m = monthOf(d);
        if (m >= 0) panicMonthly[m]++;
      }
      // Regulation trend: compare H1 vs H2.
      const h1Reg = regMonthly.slice(0, 6).reduce((a, b) => a + b, 0);
      const h2Reg = regMonthly.slice(6).reduce((a, b) => a + b, 0);
      const trendDir = (h1Reg > 0 && h2Reg > h1Reg * 1.2) ? "rising"
        : (h2Reg > 0 && h2Reg < h1Reg * 0.8) ? "falling" : "steady";

      data.events = {
        regulation: { yearlyTotal: regTotal, monthlyTotals: regMonthly, trendDir },
        panic: { yearlyTotal: panicTotal, monthlyTotals: panicMonthly },
      };
    } catch (_) { /* leave null */ }

    // --- Supporting trackers (monthly averages) ---
    try {
      const intakeMonthly = {};
      for (const cfg of this.SUPPORTING_TRACKERS) {
        const map = cfg.mode === "count"
          ? this._safe(() => this._derive.countByDate(dv, cfg.tag))
          : this._safe(() => this._derive.dateMapSum(dv, cfg.tag, cfg.field));
        if (!(map instanceof Map)) continue;

        let total = 0;
        const monthly = new Array(12).fill(0);
        for (const [d, v] of map) {
          if (!inYearSoFar(d)) continue;
          if (typeof v === "number" && Number.isFinite(v)) {
            total += v;
            const m = monthOf(d);
            if (m >= 0) monthly[m] += v;
          }
        }
        if (total > 0) {
          intakeMonthly[cfg.key] = {
            icon: cfg.icon,
            label: cfg.label,
            unit: cfg.unit,
            dp: cfg.dp,
            yearlyTotal: total,
            monthlyAvgs: monthly,
          };
        }
      }
      if (Object.keys(intakeMonthly).length > 0) {
        data.intake = { monthlyAvgs: intakeMonthly };
      }
    } catch (_) { /* leave null */ }

    // --- Seasons (Q1-Q4 quarterly breakdown for seasonal pattern detection) ---
    try {
      const quarters = [
        { label: "Q1", months: [0, 1, 2] },
        { label: "Q2", months: [3, 4, 5] },
        { label: "Q3", months: [6, 7, 8] },
        { label: "Q4", months: [9, 10, 11] },
      ];
      const seasons = {};
      for (const q of quarters) {
        // Energy avg for the quarter.
        const eVals = q.months.map((m) => data.state?.energy?.monthlyAvgs?.[m]).filter((v) => typeof v === "number");
        const sVals = q.months.map((m) => data.foundations?.sleep?.monthlyAvgs?.[m]).filter((v) => typeof v === "number");
        const strainVals = q.months.map((m) => data.audhd?.monthlyTotals?.[m] || 0);
        const regVals = q.months.map((m) => data.events?.regulation?.monthlyTotals?.[m] || 0);
        seasons[q.label] = {
          energyAvg: eVals.length ? eVals.reduce((a, b) => a + b, 0) / eVals.length : null,
          sleepAvg: sVals.length ? sVals.reduce((a, b) => a + b, 0) / sVals.length : null,
          strainTotal: strainVals.reduce((a, b) => a + b, 0),
          regEvents: regVals.reduce((a, b) => a + b, 0),
        };
      }
      data.seasons = seasons;
    } catch (_) { /* leave null */ }

    // --- Trends (multi-month macro trends for burnout detection) ---
    try {
      const energyMA = data.state?.energy?.monthlyAvgs || new Array(12).fill(null);
      const sleepMA = data.foundations?.sleep?.monthlyAvgs || new Array(12).fill(null);
      const regMT = data.events?.regulation?.monthlyTotals || new Array(12).fill(0);
      const audhdMT = data.audhd?.monthlyTotals || new Array(12).fill(0);
      const capMA = data.capacity?.monthlyAvgs || new Array(12).fill(null);

      const h1h2 = (arr) => {
        const h1 = arr.slice(0, 6).filter((v) => typeof v === "number");
        const h2 = arr.slice(6).filter((v) => typeof v === "number");
        const h1Avg = h1.length ? h1.reduce((a, b) => a + b, 0) / h1.length : null;
        const h2Avg = h2.length ? h2.reduce((a, b) => a + b, 0) / h2.length : null;
        if (h1Avg === null || h2Avg === null) return { h1Avg, h2Avg, h1vsh2: "n/a", direction: "stable" };
        const diff = h2Avg - h1Avg;
        const h1vsh2 = diff > 0.001 ? "up" : diff < -0.001 ? "down" : "flat";
        // For energy/sleep/capacity: "up" = improving; for strain: "up" = declining.
        const direction = Math.abs(diff) < 0.3 ? "stable"
          : (h1vsh2 === "up" ? "improving" : "declining");
        return { h1Avg, h2Avg, h1vsh2, direction, diff };
      };
      const directionOf = (arr, eps) => {
        const valid = arr.filter((v) => typeof v === "number");
        if (valid.length < 2) return "stable";
        const first = valid.slice(0, Math.ceil(valid.length / 2));
        const second = valid.slice(Math.ceil(valid.length / 2));
        const fAvg = first.reduce((a, b) => a + b, 0) / first.length;
        const sAvg = second.reduce((a, b) => a + b, 0) / second.length;
        const d = sAvg - fAvg;
        const e = eps || 0.3;
        return d > e ? "improving" : d < -e ? "declining" : "stable";
      };

      data.trends = {
        energy: {
          monthlyAvgs: energyMA,
          ...h1h2(energyMA),
          volatility: TrackerStats.stdDev(energyMA.filter((v) => typeof v === "number")),
        },
        sleep: {
          monthlyAvgs: sleepMA,
          direction: directionOf(sleepMA, 0.2),
        },
        capacity: {
          monthlyAvgs: capMA,
          direction: directionOf(capMA, 0.3),
        },
        audhdStrain: {
          monthlyTotals: audhdMT,
          direction: directionOf(audhdMT.map((v) => -v), 1), // invert: more strain = declining
        },
        regulation: {
          monthlyTotals: regMT,
          trendDir: data.events?.regulation?.trendDir || "steady",
        },
      };
    } catch (_) { /* leave null */ }

    // --- Best/Worst months (top/bottom 3 by energy) ---
    try {
      const energyMA = data.state?.energy?.monthlyAvgs || [];
      const ranked = energyMA
        .map((v, m) => ({ month: m, label: this.MONTH_SHORT[m], value: v }))
        .filter((x) => typeof x.value === "number");
      ranked.sort((a, b) => b.value - a.value);
      data.bestMonths = ranked.slice(0, 3).map((x) => ({ month: x.label, value: x.value }));
      data.worstMonths = ranked.slice(-3).reverse().map((x) => ({ month: x.label, value: x.value }));
    } catch (_) { /* leave null */ }

    // --- Year-over-year comparison (PRIOR year) ---
    try {
      const priorYear = year - 1;
      const priorStart = `${priorYear}-01-01`;
      const priorEnd = `${priorYear}-12-31`;
      const priorEnergy = this._safe(() => this._derive.windowMeanFromMap(energyMap, priorStart, priorEnd));
      const priorSleep = this._safe(() => this._derive.windowMeanFromMap(sleepMap, priorStart, priorEnd));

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
          if (d && d >= priorStart && d <= priorEnd) priorReg++;
        }
        for (const p of this._queries.safePagesByTag("#self-care/panic")) {
          const d = dateOf(p);
          if (d && d >= priorStart && d <= priorEnd) priorPanic++;
        }
      } catch (_) { /* leave 0 */ }

      const thisEnergyAvg = (data.state && data.state.energy) ? data.state.energy.yearlyAvg : null;
      const thisSleepAvg = (data.foundations && data.foundations.sleep) ? data.foundations.sleep.yearlyAvg : null;
      const thisFlowerG = (data.cannabis && typeof data.cannabis.flowerYearG === "number") ? data.cannabis.flowerYearG : 0;
      const thisReg = (data.events && data.events.regulation) ? data.events.regulation.yearlyTotal : 0;
      const thisPanic = (data.events && data.events.panic) ? data.events.panic.yearlyTotal : 0;

      const delta = (cur, prev, upIsGood, eps) => {
        if (typeof cur !== "number" || typeof prev !== "number") return { comparable: false };
        const diff = cur - prev;
        const e = typeof eps === "number" ? eps : 0;
        const dir = diff > e ? "up" : diff < -e ? "down" : "flat";
        return { comparable: true, cur, prev, diff, dir, upIsGood: !!upIsGood };
      };

      data.comparison = {
        priorYear: priorYear,
        priorYearLabel: String(priorYear),
        deltas: {
          energy: delta(thisEnergyAvg, priorEnergy ? priorEnergy.avg : null, true, 0.2),
          sleep: delta(thisSleepAvg, priorSleep ? priorSleep.avg : null, true, 0.2),
          flowerG: delta(thisFlowerG, priorFlowerG, false, 0.5),
          regulation: delta(thisReg, priorReg, false, 0),
          panic: delta(thisPanic, priorPanic, false, 0),
        },
        priorAgg: {
          energyAvg: priorEnergy ? priorEnergy.avg : null,
          sleepAvg: priorSleep ? priorSleep.avg : null,
          flowerG: priorFlowerG,
          regulation: priorReg,
          panic: priorPanic,
        },
      };
    } catch (_) { /* leave null */ }

    data.insight = this._deriveInsight(data);

    // Cache the full result so re-visiting the same year is instant.
    this._buildDataCache.set(yearStartISO, { data, timestamp: Date.now() });
    return data;
  }

  // One cheap rule-based macro insight from figures already gathered (no extra query).
  _deriveInsight(data) {
    // Declining energy trend across the year.
    if (data.trends && data.trends.energy) {
      const e = data.trends.energy;
      if (e.direction === "declining" && e.diff !== undefined && e.diff < -0.5) {
        return `Energy declined from ${this._r(e.h1Avg)} to ${this._r(e.h2Avg)} across the year (H1→H2) — a burnout signal worth heeding.`;
      }
      if (e.direction === "improving" && e.diff !== undefined && e.diff > 0.5) {
        return `Energy improved from ${this._r(e.h1Avg)} to ${this._r(e.h2Avg)} across the year (H1→H2) — sustained recovery.`;
      }
    }
    // Rising regulation events.
    if (data.events && data.events.regulation) {
      const r = data.events.regulation;
      if (r.trendDir === "rising" && r.yearlyTotal > 10) {
        return `Regulation events rose through the year (${r.yearlyTotal} total) — demand on your nervous system increased.`;
      }
    }
    // Panic episodes.
    if (data.events && data.events.panic && data.events.panic.yearlyTotal > 0) {
      const n = data.events.panic.yearlyTotal;
      return `Flag: ${n} panic episode${n === 1 ? "" : "s"} this year — worth a closer look at the triggers.`;
    }
    // Cannabis cap breaches.
    if (data.cannabis && data.cannabis.capMonths > 0) {
      return `Cannabis exceeded the monthly cap in ${data.cannabis.capMonths} month${data.cannabis.capMonths === 1 ? "" : "s"} this year.`;
    }
    // Low capacity.
    if (data.capacity && data.capacity.lowMonths >= 3) {
      return `Capacity sat in the low band for ${data.capacity.lowMonths} months — a year of sustained strain.`;
    }
    // Seasonal pattern.
    if (data.seasons) {
      const qs = ["Q1", "Q2", "Q3", "Q4"].map((q) => data.seasons[q]).filter((s) => s && typeof s.energyAvg === "number");
      if (qs.length >= 2) {
        const energies = qs.map((s) => s.energyAvg);
        const max = Math.max(...energies);
        const min = Math.min(...energies);
        if (max - min > 1.5) {
          const bestQ = ["Q1", "Q2", "Q3", "Q4"][energies.indexOf(max)];
          return `Strong seasonal pattern: ${bestQ} was your highest-energy quarter (${this._r(max)}/10).`;
        }
      }
    }
    // Stable year.
    if (data.state && data.state.energy && data.state.energy.yearlyAvg !== null) {
      return `A steady year — energy averaged ${this._r(data.state.energy.yearlyAvg)}/10.`;
    }
    return null;
  }

  /**
   * Clear the buildData result cache.
   * Call this when you need to force a fresh query (e.g. after a vault edit).
   */
  clearBuildDataCache() {
    this._buildDataCache.clear();
  }

  // ----- date / collection utilities (pure) -----

  _copy(arr) { return Array.isArray(arr) ? arr.slice() : Array.from(arr || []); }
  _safe(fn) { try { return fn(); } catch (_) { return null; } }

  _daySet(pages, dateOf, inWin) {
    const set = new Set();
    for (const p of pages) { const d = dateOf(p); if (d && inWin(d)) set.add(d); }
    return set;
  }

  // Count distinct days per month bucket for a page list.
  _monthlyDayCounts(pages, dateOf, monthOf, refISO) {
    const out = new Array(12).fill(0);
    const seen = Array.from({ length: 12 }, () => new Set());
    for (const p of pages) {
      const d = dateOf(p);
      if (!d || d > refISO) continue;
      const m = monthOf(d);
      if (m >= 0) seen[m].add(d);
    }
    for (let m = 0; m < 12; m++) out[m] = seen[m].size;
    return out;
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

  // First day of month (local ISO) for a year + 0-based month index.
  _monthStartISO(year, monthIdx) {
    return `${year}-${String(monthIdx + 1).padStart(2, "0")}-01`;
  }

  // Last day of month (local ISO) for a year + 0-based month index.
  _monthEndISO(year, monthIdx) {
    const lastDay = new Date(year, monthIdx + 1, 0).getDate(); // 0th of next month
    return `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  }

  // Is the given year a leap year?
  _isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
  }

  // Inclusive day span between two local YYYY-MM-DD keys (>=1).
  _daySpan(startISO, endISO) {
    const a = Date.parse(startISO + "T00:00:00");
    const b = Date.parse(endISO + "T00:00:00");
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 365;
    return Math.max(1, Math.round((b - a) / TIMEOUTS.ONE_DAY_MS) + 1);
  }

  // Round helper for insight text.
  _r(n) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "—";
    return n.toFixed(1);
  }
}
