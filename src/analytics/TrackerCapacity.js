// @ts-check
/**
 * TrackerCapacity — derives a daily "capacity / early-warning" read from the
 * trackers you ALREADY log, so you don't have to self-read your state in real
 * time (the hard part of AuDHD). It surfaces the build-up BEFORE you have to
 * notice it: "today looks low-capacity — here's why, go slower."
 *
 * Reads (all existing signals, nothing new to log):
 *   - Sleep        (#type/sleep)            recent hours + fragmentation
 *   - State Check  (#type/state-check-log)  today's first state (0–5) + energy (0–10) vs your baseline
 *   - Prior-day load (cannabis + nicotine)  heavy day = depletion/stress carry-over
 *
 * Returns { level: "low"|"moderate"|"good", strain, signals[], guidance, levers[] }.
 * Heuristic + TRANSPARENT — every flag names its reason.
 *
 * Ported from `scripts/tracker-base/capacity.js` in the vault.
 * Accepts all dependencies via constructor injection instead of customJS globals.
 *
 * LOCAL date keys throughout — never toISOString().
 * British English throughout.
 *
 * @module
 */

export class TrackerCapacity {
  /**
   * @param {Object} opts
   * @param {Object} opts.queries — TrackerQueries instance
   * @param {Object} opts.dates — TrackerDates instance
   */
  constructor(opts = {}) {
    /** @type {Object} */
    this._dates = opts.dates;
    /** @type {Object} */
    this._queries = opts.queries;

    this.SLEEP_TAG = "#type/sleep";
    this.STATE_TAG = "#type/state-check-log";
    this.CANNABIS_TAG = "#type/cannabis-dose-log";
    this.NICOTINE_TAG = "#type/nicotine-log";
    this.SELFCARE_TAG = "#type/self-care";
    this.CAFFEINE_TAG = "#type/caffeine-log";
    this.ALCOHOL_TAG = "#type/alcohol-log";

    // Thresholds (calibrated; tune via confirms later).
    this.SHORT_SLEEP_H = 6.5;     // a night at/under this is short
    this.HEAVY_CANNABIS = 12;     // prior-day session count = heavy
    this.HEAVY_NICOTINE = 6;      // prior-day spray/gum count = heavy
    this.ENERGY_DIP = 2;          // today's energy this far below baseline = a dip
  }

  // The capacity read for `dateISO` (defaults to today).
  //
  // Delegates to the SAME index-based flag path as history()/forecast()/
  // recoveryPath() so the four methods can never diverge — one set of helpers,
  // one set of thresholds. `read()` keeps its public shape: it ADDS `guidance`
  // and `levers` (which history() omits) on top of the shared day-read, and it
  // treats a no-data day as "good" (an empty read still renders cleanly), which
  // is the prior behaviour (no signals → "good").
  read(dv, dateISO) {
    const day = dateISO || this._dates.todayISO();
    const today = this._dates.todayISO();
    const idx = this._buildIndex();

    // The current-day read uses newest-sleep fallback (read() is "live today");
    // an explicit historical dateISO reads that calendar day strictly.
    const dr = this._dayRead(day, idx, day === today ? today : null);

    const level = dr.level === "no-data" ? "good" : dr.level;
    // Re-derive the sleep/load flag objects for _levers (same index, consistent).
    const sleep = this._sleepStrainFromIndex(idx, day, day === today);
    const load = this._loadStrainFromIndex(idx, this._shiftISO(day, -1));

    return {
      level,
      strain: dr.strain,
      signals: dr.signals,
      guidance: this._guidance(level),
      levers: this._levers(level, sleep, load),
    };
  }

  // ── Guidance + levers ────────────────────────────────────────────────────
  _guidance(level) {
    if (level === "low") return "Low-capacity day likely — reduced focus & decisions, low drive. Lower the bar, go slower, and don't force the push-through.";
    if (level === "moderate") return "Some strain showing — pace yourself and watch for it building.";
    return "Capacity looks clear today.";
  }

  _levers(level, sleep, load) {
    if (level === "good") return [];
    const out = [];
    if (level === "low") {
      out.push("Lower the bar — rest-without-guilt is a valid plan today.");
      out.push("Single-task and defer non-urgent decisions.");
      out.push("If you need to start something, a small Boost micro-dose lifts initiation without grogginess (your own pattern).");
    } else {
      out.push("Protect your buffer — keep today's load lighter where you can.");
    }
    if (sleep && sleep.flag) out.push("Protect tonight's sleep — it's the biggest lever back to baseline.");
    if (load && load.flag) out.push("A lighter day on the stack helps you recover.");
    return out;
  }

  // ── Helpers ──────────────────────────────────────────────────────────────
  _time(p) {
    const c = p.check_time;
    if (c === null || c === undefined) return null;
    const s = String(c).trim();
    return /^\d{1,2}:\d{2}/.test(s) ? s.slice(0, 5) : null;
  }

  _stateNum(state) {
    if (state === null || state === undefined) return null;
    const m = String(state).match(/-?\d+/);
    return m ? parseInt(m[0], 10) : null;
  }

  _median(nums) {
    if (!nums || !nums.length) return null;
    const xs = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(xs.length / 2);
    return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
  }

  _shiftISO(iso, days) {
    const ms = Date.parse(`${iso}T00:00:00`) + days * 86400000;
    const dt = new Date(ms); // local frame (parse was local midnight)
    const pad = (n) => String(n).padStart(2, "0");
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  }

  // ── History (last N days) ────────────────────────────────────────────────
  // A read() for EACH of the last `days` days, newest-first, reusing the SAME
  // flag thresholds as read(). EFFICIENCY: every source tag is fetched ONCE here
  // (sleep / state-check / cannabis / nicotine), indexed into per-date structures,
  // then each day is computed by O(1) lookups — never a per-day re-query.
  // Returns [{date, level, strain, signals, driver}]. `driver` = the dominant
  // firing category ("sleep"|"load"|"state"|null). A day with NO sleep AND NO
  // state-check AND NO load data → level "no-data".
  history(dv, days = 28) {
    const idx = this._buildIndex();
    const today = this._dates.todayISO();
    const out = [];
    for (let i = 0; i < days; i++) {
      const day = this._shiftISO(today, -i);
      out.push(this._dayRead(day, idx, today));
    }
    return out; // already newest-first (i = 0 is today)
  }

  // Build the once-per-render index every map-based method reads from. Each tag
  // is queried ONCE via safePagesByTag, then reduced into date-keyed structures.
  _buildIndex() {
    // Sleep: newest-first list of { d, hrs, fragmented } for recent-window reads.
    const sleepPages = this._queries.safePagesByTag(this.SLEEP_TAG) || [];
    const sleepList = sleepPages
      .map((p) => ({
        d: this._dates.pageDateISO(p),
        hrs: (typeof p.hours_slept === "number") ? p.hours_slept : null,
        fragmented: p.slept_fragmented === true
          || String(p.quality || "").toLowerCase() === "fragmented",
      }))
      .filter((x) => x.d)
      .sort((a, b) => (a.d < b.d ? 1 : -1)); // newest first
    // date → hours_slept (first seen, newest-first order) for per-day debt sums.
    const sleepHoursByDate = new Map();
    for (const s of sleepList) {
      if (s.hrs !== null && !sleepHoursByDate.has(s.d)) sleepHoursByDate.set(s.d, s.hrs);
    }

    // State Check: date → first (earliest) check's { state, energy } for the day,
    // plus the full energy series for the rolling baseline.
    const statePages = this._queries.safePagesByTag(this.STATE_TAG) || [];
    const stateByDate = new Map(); // date → { mins, state, energy } (earliest check)
    const energyByDate = new Map(); // date → first energy value (legacy; unused by baseline now)
    const energySumByDate = new Map(); // date → { sum, n } over ALL logged energies
    const checksByDate = new Map(); // date → [{ mins, state, energy }] ALL checks that day
    for (const p of statePages) {
      const d = this._dates.pageDateISO(p);
      if (!d) continue;
      const mins = this._dates.timeToMinutes(this._time(p));
      const energy = (typeof p.energy === "number") ? p.energy : null;
      const cur = stateByDate.get(d);
      if (!cur || mins < cur.mins) {
        stateByDate.set(d, { mins, state: p.state, energy });
      }
      const arr = checksByDate.get(d) || [];
      arr.push({ mins, state: p.state, energy });
      checksByDate.set(d, arr);
      if (energy !== null) {
        const acc = energySumByDate.get(d) || { sum: 0, n: 0 };
        acc.sum += energy; acc.n += 1;
        energySumByDate.set(d, acc);
      }
    }
    for (const [d, v] of stateByDate.entries()) {
      if (typeof v.energy === "number") energyByDate.set(d, v.energy);
    }
    // date → MEAN of all that day's State Check energy readings (for the breakdown
    // display, so each day shows the energy you actually logged — blank = none).
    const energyMeanByDate = new Map();
    for (const [d, a] of energySumByDate.entries()) energyMeanByDate.set(d, a.sum / a.n);

    // Load: date → count for cannabis + nicotine (yesterday's load per read).
    const countBy = (tag) => {
      const m = new Map();
      for (const p of (this._queries.safePagesByTag(tag) || [])) {
        const d = this._dates.pageDateISO(p);
        if (d) m.set(d, (m.get(d) || 0) + 1);
      }
      return m;
    };

    // Self-care: date → how many self-care booleans were DONE that day. A day can
    // carry several #type/self-care pages (Self-Care Tracker + Morning + Wind-Down);
    // we take the MAX true-count across them — the most self-care that day shows —
    // rather than summing (booleans repeat across templates) or first-seen (order
    // is undefined). Only `=== true` counts (blank/false frontmatter is "not done").
    const selfcareTrueByDate = new Map();
    for (const p of (this._queries.safePagesByTag(this.SELFCARE_TAG) || [])) {
      const d = this._dates.pageDateISO(p);
      if (!d) continue;
      let cnt = 0;
      for (const k in p) {
        if (k === "file") continue;
        if (p[k] === true) cnt += 1;
      }
      const prev = selfcareTrueByDate.get(d);
      if (prev === undefined || cnt > prev) selfcareTrueByDate.set(d, cnt);
    }

    // Caffeine: date → number of caffeine-log entries that day (cups/doses).
    const caffeineCountByDate = countBy(this.CAFFEINE_TAG);

    // Alcohol: date → SUM of the numeric `units` field across that day's logs.
    const alcoholUnitsByDate = new Map();
    for (const p of (this._queries.safePagesByTag(this.ALCOHOL_TAG) || [])) {
      const d = this._dates.pageDateISO(p);
      if (!d) continue;
      const u = (typeof p.units === "number") ? p.units : 0;
      alcoholUnitsByDate.set(d, (alcoholUnitsByDate.get(d) || 0) + u);
    }

    return {
      sleepList,
      sleepHoursByDate,
      stateByDate,
      energyByDate,
      cannabisByDate: countBy(this.CANNABIS_TAG),
      nicotineByDate: countBy(this.NICOTINE_TAG),
      energyMeanByDate,
      checksByDate,
      selfcareTrueByDate,
      caffeineCountByDate,
      alcoholUnitsByDate,
    };
  }

  // Compute a single day's read from the pre-built index. Mirrors read()'s flag
  // logic + level rules EXACTLY — both now derive from the same _*FromIndex
  // helpers, so they cannot diverge.
  //
  // WEIGHTED SCORE (not a raw flag count): each fired flag contributes a weight —
  // primaries (sleep / morning-state / prior-day load) weigh 1.0; softer
  // corroborating signals (energy dip, yesterday's drinking, low self-care,
  // caffeine spike) weigh 0.5. `strain` is that weighted sum. Level thresholds:
  // score ≥ 2.5 → low, ≥ 1.0 → moderate, else good. This lets two soft signals
  // add up to a "moderate" while a single primary already reaches it, and keeps a
  // lone soft signal from over-reading as strain.
  _dayRead(dayISO, idx, todayISO) {
    const yday = this._shiftISO(dayISO, -1);
    // For TODAY specifically, mirror read()'s "newest sleep entry" behaviour:
    // tonight's sleep is logged the morning after, so before it exists today's
    // read should still surface last night's night (the newest entry). Past days
    // read their OWN dated night. `todayISO` is only passed by history()/the
    // current-day callers; absent → strict calendar-day (used by past-day reads).
    const useNewestSleep = !!todayISO && dayISO === todayISO;
    const sleep = this._sleepStrainFromIndex(idx, dayISO, useNewestSleep);
    const state = this._stateStrainFromIndex(idx, dayISO);
    const load = this._loadStrainFromIndex(idx, yday);
    const selfcare = this._selfcareStrainFromIndex(idx, dayISO);
    const caffeine = this._caffeineStrainFromIndex(idx, dayISO);
    const alcohol = this._alcoholStrainFromIndex(idx, yday);

    const energy = idx.energyMeanByDate.has(dayISO) ? idx.energyMeanByDate.get(dayISO) : null;

    const hasData = sleep.hasData || state.hasData || load.hasData
      || selfcare.hasData || caffeine.hasData || alcohol.hasData;
    if (!hasData) {
      return { date: dayISO, level: "no-data", strain: 0, signals: [], driver: null, energy };
    }

    // Each fired flag → { w (weight), detail, cat (category) }.
    const flags = [];
    if (sleep.flag) flags.push({ w: 1.0, detail: sleep.detail, cat: "sleep" });
    if (state.stateFlag) flags.push({ w: 1.0, detail: state.stateDetail, cat: "state" });
    if (state.energyFlag) flags.push({ w: 0.5, detail: state.energyDetail, cat: "energy" });
    if (load.flag) flags.push({ w: 1.0, detail: load.detail, cat: "load" });
    if (alcohol.flag) flags.push({ w: 0.5, detail: alcohol.detail, cat: "alcohol" });
    if (selfcare.flag) flags.push({ w: 0.5, detail: selfcare.detail, cat: "self-care" });
    if (caffeine.flag) flags.push({ w: 0.5, detail: caffeine.detail, cat: "caffeine" });

    const score = flags.reduce((a, f) => a + f.w, 0);
    const signals = flags.map((f) => f.detail);

    let level = "good";
    if (score >= 2.5) level = "low";
    else if (score >= 1.0) level = "moderate";

    // Driver = the highest-weight fired flag's category. Ties resolve by recovery
    // leverage: primaries first (sleep, load, state), then the soft signals.
    const PRIORITY = ["sleep", "load", "state", "alcohol", "self-care", "caffeine", "energy"];
    let driver = null;
    let best = -1;
    for (const f of flags) {
      const rank = PRIORITY.indexOf(f.cat);
      // Replace on a strictly higher weight, or an equal weight with a better
      // (earlier) priority rank.
      if (driver === null || f.w > best
          || (f.w === best && rank < PRIORITY.indexOf(driver))) {
        driver = f.cat;
        best = f.w;
      }
    }

    return { date: dayISO, level, strain: score, signals, driver, energy };
  }

  // Index-based sleep strain for `dayISO`: the night logged ON dayISO (short or
  // fragmented), plus a 3-night-avg debt anchored at dayISO. Mirrors
  // _sleepStrain()'s thresholds. hasData = a sleep entry exists for dayISO.
  _sleepStrainFromIndex(idx, dayISO, useNewest = false) {
    // Anchor: the night attributed to this read. Normally dayISO's own entry;
    // for the current day (useNewest) fall back to the newest entry when today
    // has none yet — exactly read()'s original behaviour.
    let anchorDate = dayISO;
    if (!idx.sleepHoursByDate.has(dayISO) && useNewest && idx.sleepList.length) {
      anchorDate = idx.sleepList[0].d; // newest first
    }
    const hrs = idx.sleepHoursByDate.has(anchorDate) ? idx.sleepHoursByDate.get(anchorDate) : null;
    // Fragmented flag for the anchor night (from the newest matching entry).
    let fragmented = false;
    let hasData = idx.sleepHoursByDate.has(anchorDate);
    for (const s of idx.sleepList) {
      if (s.d === anchorDate) { hasData = true; if (s.fragmented) fragmented = true; break; }
    }
    // 3-night window ending at the anchor night (anchor and the two before).
    const recent3 = [];
    for (let i = 0; i < 3; i++) {
      const d = this._shiftISO(anchorDate, -i);
      if (idx.sleepHoursByDate.has(d)) recent3.push(idx.sleepHoursByDate.get(d));
    }
    const avg3 = recent3.length ? recent3.reduce((a, b) => a + b, 0) / recent3.length : null;

    const shortLast = hrs !== null && hrs <= this.SHORT_SLEEP_H;
    const debt = avg3 !== null && avg3 < 7;
    if (!shortLast && !fragmented && !debt) return { flag: false, hasData, shortLast: false, fragmented: false, debt: false };

    const bits = [];
    if (hrs !== null) bits.push(`${hrs}h`);
    if (fragmented) bits.push("fragmented");
    let detail = `Short sleep (${bits.join(", ") || "recent"} last night`;
    if (debt) detail += `; ${avg3.toFixed(1)}h avg over 3 nights`;
    detail += ")";
    return { flag: true, detail, hasData, shortLast, fragmented, debt };
  }

  // Index-based state strain for `dayISO`: first check's state ≥ 1, or energy a
  // dip below the rolling baseline. Mirrors _stateStrain(). hasData = a State
  // Check exists for dayISO.
  // State strain from ALL of a day's checks (not just the first):
  //  • state read is MORNING-PREFERRED — a check before 11:00 is a true "start of
  //    day" signal; a late-only check can't speak to the morning, so we fall back
  //    to the day's median state and SAY so ("no morning check"). This stops an
  //    afternoon/evening check being mistaken for a morning baseline.
  //  • energy uses the day's MEAN (across every check) vs the rolling baseline.
  _stateStrainFromIndex(idx, dayISO) {
    const checks = (idx.checksByDate.get(dayISO) || [])
      .slice()
      .sort((a, b) => ((a.mins ?? 1e9) - (b.mins ?? 1e9)));
    const out = { stateFlag: false, energyFlag: false, hasData: checks.length > 0 };
    if (!checks.length) return out;

    const MORNING_CUTOFF = 11 * 60; // 11:00
    const morning = checks.find((c) => c.mins !== null && c.mins < MORNING_CUTOFF);
    const stateNums = checks.map((c) => this._stateNum(c.state)).filter((n) => n !== null);
    let repState = null;
    let fromMorning = false;
    if (morning && this._stateNum(morning.state) !== null) {
      repState = this._stateNum(morning.state);
      fromMorning = true;
    } else if (stateNums.length) {
      repState = this._median(stateNums);
    }
    if (repState !== null && repState >= 1) {
      out.stateFlag = true;
      out.stateDetail = fromMorning
        ? `Started at "${String(morning.state).trim()}" (above your usual calm)`
        : `Mostly non-calm (~level ${Math.round(repState)}, no morning check)`;
    }

    const energies = checks.map((c) => c.energy).filter((e) => typeof e === "number");
    const energyMean = energies.length ? energies.reduce((a, b) => a + b, 0) / energies.length : null;
    const baseline = this._energyBaselineFromIndex(idx, dayISO);
    if (energyMean !== null && baseline !== null && energyMean <= baseline - this.ENERGY_DIP) {
      out.energyFlag = true;
      out.energyDetail = `Energy ${Math.round(energyMean * 10) / 10} (day avg) vs ~${baseline} baseline`;
    }
    return out;
  }

  // Median State Check energy over the 14 days BEFORE dayISO, from the index.
  _energyBaselineFromIndex(idx, dayISO) {
    const cutoff = this._shiftISO(dayISO, -14);
    const xs = [];
    for (const [d, e] of idx.energyMeanByDate.entries()) {
      if (d >= cutoff && d < dayISO && typeof e === "number") xs.push(e);
    }
    if (!xs.length) return null;
    const med = this._median(xs);
    return med === null ? null : Math.round(med);
  }

  // Index-based load strain for `ydayISO`. Mirrors _loadStrain(). hasData = any
  // cannabis or nicotine entry exists for ydayISO.
  _loadStrainFromIndex(idx, ydayISO) {
    const can = idx.cannabisByDate.get(ydayISO) || 0;
    const nic = idx.nicotineByDate.get(ydayISO) || 0;
    const hasData = idx.cannabisByDate.has(ydayISO) || idx.nicotineByDate.has(ydayISO);
    if (can < this.HEAVY_CANNABIS && nic < this.HEAVY_NICOTINE) return { flag: false, can, nic, hasData };
    return { flag: true, can, nic, hasData, detail: `Heavy day yesterday (${can} cannabis, ${nic} nicotine) — recovery cost` };
  }

  // Index-based self-care strain for `dayISO`: few self-care booleans done is a
  // soft strain signal (you weren't topping the tank up). hasData = a self-care
  // entry exists for dayISO. Fires when fewer than 3 were done.
  _selfcareStrainFromIndex(idx, dayISO) {
    const cnt = idx.selfcareTrueByDate.get(dayISO);
    const hasData = idx.selfcareTrueByDate.has(dayISO);
    const flag = hasData && cnt < 3;
    return { flag, detail: `Self-care low (${cnt} done)`, hasData };
  }

  // Index-based caffeine strain for `dayISO`: a notable jump over your own recent
  // typical intake (self-medicating a low day). Baseline = median caffeine-log
  // count over the 14 days BEFORE dayISO (excludes dayISO). Fires when today is
  // ≥ baseline + 2 AND ≥ 2 entries. hasData = a caffeine entry exists for dayISO.
  _caffeineStrainFromIndex(idx, dayISO) {
    const today = idx.caffeineCountByDate.get(dayISO) || 0;
    const hasData = idx.caffeineCountByDate.has(dayISO);
    const cutoff = this._shiftISO(dayISO, -14);
    const xs = [];
    for (const [d, c] of idx.caffeineCountByDate.entries()) {
      if (d >= cutoff && d < dayISO && typeof c === "number") xs.push(c);
    }
    const baseline = this._median(xs);
    const flag = baseline !== null && today >= baseline + 2 && today >= 2;
    return { flag, detail: `Caffeine up (${today} vs ~${baseline}/day)`, hasData };
  }

  // Index-based alcohol strain for `ydayISO` (yesterday): drinking the day before
  // carries a recovery cost into today. hasData = an alcohol entry exists for
  // ydayISO. Fires at ≥ 3 units summed across that day's logs.
  _alcoholStrainFromIndex(idx, ydayISO) {
    const units = idx.alcoholUnitsByDate.get(ydayISO) || 0;
    const hasData = idx.alcoholUnitsByDate.has(ydayISO);
    const flag = units >= 3;
    return { flag, detail: `Drinking yesterday (${units} units)`, hasData };
  }

  // ── Forecast (conditional projection, NOT prediction) ────────────────────
  // Two transparent scenarios keyed off sleep debt. Returns
  // { todayLevel, sleepDebtH, scenarios:[{label, days:[{date, level}]}], note }.
  forecast(dv, horizon = 3) {
    const idx = this._buildIndex();
    const today = this._dates.todayISO();
    const todayRead = this._dayRead(today, idx, today);
    const todayLevel = todayRead.level === "no-data" ? "good" : todayRead.level;

    // Sleep debt: sum over the last 3 nights of max(0, 7.5 - hours_slept).
    const TARGET = 7.5;
    let sleepDebtH = 0;
    for (let i = 0; i < 3; i++) {
      const d = this._shiftISO(today, -i);
      if (idx.sleepHoursByDate.has(d)) {
        sleepDebtH += Math.max(0, TARGET - idx.sleepHoursByDate.get(d));
      }
    }
    sleepDebtH = Math.round(sleepDebtH * 10) / 10;

    const order = ["low", "moderate", "good"];
    const stepUp = (lvl) => order[Math.min(order.length - 1, order.indexOf(lvl) + 1)];
    const stepDown = (lvl) => order[Math.max(0, order.indexOf(lvl) - 1)];

    // Short-circuit: already good and rested → nothing to project.
    if (todayLevel === "good" && sleepDebtH < 1) {
      const days = [];
      for (let i = 1; i <= horizon; i++) days.push({ date: this._shiftISO(today, i), level: "good" });
      return {
        todayLevel,
        sleepDebtH,
        scenarios: [{ label: "clear — maintaining", days }],
        note: `Capacity is clear and sleep debt is low (${sleepDebtH}h) — nothing to recover, just maintaining.`,
      };
    }

    // Scenario A — rest: each night clears ~1.5h debt; once debt < 1h AND no fresh
    // load, level steps up one rung per day toward "good".
    const CLEAR_PER_NIGHT = 1.5;
    const aDays = [];
    let debt = sleepDebtH;
    let aLevel = todayLevel;
    for (let i = 1; i <= horizon; i++) {
      debt = Math.max(0, debt - CLEAR_PER_NIGHT);
      if (debt < 1 && aLevel !== "good") aLevel = stepUp(aLevel);
      aDays.push({ date: this._shiftISO(today, i), level: aLevel });
    }

    // Scenario B — pattern persists: level holds at todayLevel, or worsens one
    // rung if debt is already high (≥ ~2 nights' worth) and would keep climbing.
    const bDays = [];
    let bLevel = todayLevel;
    const worsens = sleepDebtH >= 2 * (TARGET - this.SHORT_SLEEP_H); // debt keeps climbing
    for (let i = 1; i <= horizon; i++) {
      if (i === 1 && worsens && bLevel !== "low") bLevel = stepDown(bLevel);
      bDays.push({ date: this._shiftISO(today, i), level: bLevel });
    }

    return {
      todayLevel,
      sleepDebtH,
      scenarios: [
        { label: "if you rest (7.5h+ sleep, lighter day)", days: aDays },
        { label: "if the pattern persists (short sleep continues)", days: bDays },
      ],
      note: `Projection keys off sleep debt (${sleepDebtH}h) — it's conditional on what you actually do, not a prediction.`,
    };
  }

  // ── Recovery path ────────────────────────────────────────────────────────
  // Grounded steps + an ETA, derived from which signals fire TODAY. Returns
  // { steps:[{order, action, why}], etaDays, etaNote }.
  recoveryPath(dv) {
    const idx = this._buildIndex();
    const today = this._dates.todayISO();
    const read = this._dayRead(today, idx, today);
    const level = read.level === "no-data" ? "good" : read.level;

    // Re-derive the firing flags (same index, so consistent with the read).
    const sleep = this._sleepStrainFromIndex(idx, today, true);
    const load = this._loadStrainFromIndex(idx, this._shiftISO(today, -1));

    // Sleep debt (same model as forecast) for the why-line and ETA.
    const TARGET = 7.5;
    let sleepDebtH = 0;
    for (let i = 0; i < 3; i++) {
      const d = this._shiftISO(today, -i);
      if (idx.sleepHoursByDate.has(d)) sleepDebtH += Math.max(0, TARGET - idx.sleepHoursByDate.get(d));
    }
    sleepDebtH = Math.round(sleepDebtH * 10) / 10;

    if (level === "good") {
      return {
        steps: [],
        etaDays: 0,
        etaNote: "Maintaining — no recovery needed.",
      };
    }

    const steps = [];
    if (sleep.flag) {
      steps.push({
        order: steps.length + 1,
        action: "Protect tonight's sleep — aim 7.5h+",
        why: `${sleepDebtH}h sleep debt; biggest lever back to baseline.`,
      });
    }
    if (load.flag) {
      steps.push({
        order: steps.length + 1,
        action: "Keep today's stack lighter",
        why: "Gives your system room to recover.",
      });
    }
    if (level === "low" || level === "moderate") {
      steps.push({
        order: steps.length + 1,
        action: "Lower the bar: single-task, defer non-urgent decisions",
        why: "Matches the day to the capacity you actually have.",
      });
    }

    // ETA: sleep driver → ceil(debt / 1.5) clamped 1-3; load-only → 1; good → 0.
    const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
    let etaDays;
    let etaNote;
    if (sleep.flag) {
      etaDays = clamp(Math.ceil(sleepDebtH / 1.5), 1, 3);
      etaNote = `~${etaDays} good-sleep night${etaDays === 1 ? "" : "s"} to baseline.`;
    } else if (load.flag) {
      etaDays = 1;
      etaNote = "~1 lighter day to recover.";
    } else {
      etaDays = 1;
      etaNote = "~1 paced day to settle.";
    }

    return { steps, etaDays, etaNote };
  }
}
