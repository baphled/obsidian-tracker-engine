// @ts-nocheck
import { TIMEOUTS } from "../constants/timeouts.js";
import { TAGS } from "../constants/tags.js";

/**
 * SpoonsMeter — spoon-theory energy accounting for a day: what you PLANNED
 * to spend at day start (planned_spoons, morning), what you ACTUALLY spent
 * (actual_spend_spoons, evening), and the MODELLED capacity for the day (computed
 * from last night's sleep + prior-day State Check energy − carry-over debt
 * + restoration credit).
 *
 * Two comparisons, both signals:
 *
 *   actual − planned  ≥ +2 → spent more than planned (forecast missed high)
 *   actual − planned  ≤ −2 → spent less than planned (spare budget went unused)
 *   actual − modelled ≥ +2 → overran capacity (ran on borrowed spoons)
 *   actual − modelled ≤ −2 → had spare capacity (more in the tank than used)
 *
 * Legacy migration: believed_spoons (the old "what you think you HAVE"
 * field) is still read as a fallback for planned_spoons so existing notes
 * keep rendering until they are re-captured under the new field name.
 *
 * Modelled spoons (0–12, matching Miserandino's classic budget):
 *   base 6
 *   + sleep component  (hours vs 7.5h target, ±3)
 *   + restedness       (0–5 → −1.5…+1.5)
 *   + prior-day energy (0–10 → ±1…+1)
 *   − carry-over debt  (see _debtFor)
 *   clamped to [0, 12]
 *
 * Derived daily SPENT (until the evening actual_spend_spoons read exists):
 *   in-day State Check energy decline (max − min energy, capped 4)
 *   + activity load (routine/self-care completions × 0.25 + exercise 0.5 per 30 min, capped 5)
 *   + social/masking load (AuDHD social-masking strain entries × intensity, capped 5)
 *
 * Carry-over DEBT (delayed spoon costs billed to today):
 *   yesterday's social/masking load × 1.0 (masking bills ~1 day late)
 *   + yesterday's activity load × 0.5
 *   + day-before-yesterday's (weekend) social + activity load × 0.5
 *   + yesterday's in-day energy decline × 0.5
 *   capped at 4 total
 *
 * Mirrors TrackerCapacity's constructor-injection pattern — all dependencies
 * injected, no customJS globals, LOCAL date keys throughout (never toISOString).
 *
 * British English throughout.
 *
 * @module
 */
export class SpoonsMeter {
  /**
    * @param {Object} opts
    * @param {Object} opts.queries - TrackerQueries instance
    * @param {Object} opts.dates - TrackerDates instance
    * @param {number} [opts.divergenceThreshold] - |actual − planned/capacity| at which to flag
    * @param {number} [opts.sleepTargetH] - hours of sleep treated as fully restorative
   */
  constructor(opts = {}) {
    /** @type {Object} */
    this._queries = opts.queries;
    /** @type {Object} */
    this._dates = opts.dates;

    this.SLEEP_TAG = TAGS.SLEEP;
    this.STATE_TAG = TAGS.STATE_CHECK;
    this.SPOONS_TAG = TAGS.SPOONS_CHECK;
    this.AUDHD_TAG = TAGS.AHDH;
    this.MORNING_TAG = TAGS.MORNING_ROUTINE;
    this.NIGHT_TAG = TAGS.NIGHT_ROUTINE;
    this.SELFCARE_TAG = TAGS.SELFCARE;
    this.EXERCISE_TAG = TAGS.EXERCISE;
    this.RESTORATION_TAG = TAGS.ENERGY_RESTORATION;

    this.MAX_SPOONS = 12;
    this.BASE_SPOONS = 6;
    this.SLEEP_TARGET_H = typeof opts.sleepTargetH === "number" ? opts.sleepTargetH : 7.5;
    this.DIVERGENCE_THRESHOLD = typeof opts.divergenceThreshold === "number" ? opts.divergenceThreshold : 2;
    this.WINDOW_DAYS = 7;
    this.MAX_DEBT = 4;
    this.DECLINE_CAP = 4;
    this.ACTIVITY_CAP = 5;
    this.SOCIAL_CAP = 5;
    this.MAX_RESTORATION = 3;
  }

  // The full read for `dateISO` (defaults to today): planned / modelled /
  // actualSpent / derivedSpent plus the planned-vs-actual and
  // actual-vs-capacity verdicts and carry-over debt breakdown.
  read(dv, dateISO) {
    const day = dateISO || this._dates.todayISO();
    const planned = this._plannedFor(day);
    const restorationCredit = this.restorationCredit(day);
    const modelled = this.modelled(dv, day, { restorationCredit });
    const { actualSpent, derived } = this._actualSpentFor(day, planned);
    const spent = actualSpent !== null ? actualSpent : derived;
    const plannedDelta = this.plannedDelta(planned, spent, actualSpent === null);
    const capacityDelta = this.capacityDelta(spent, modelled, actualSpent === null);
    return {
      date: day,
      // Legacy alias: believed == planned (renamed field).
      believed: planned,
      planned,
      modelled,
      restorationCredit,
      spent,
      actualSpent,
      derivedSpent: derived,
      debt: this.debt(day),
      plannedDelta,
      capacityDelta,
      divergence: capacityDelta,
    };
  }

  // History over the rolling window (default 7 days), newest-first.
  history(dv, days) {
    const n = days !== undefined ? days : this.WINDOW_DAYS;
    const today = this._dates.todayISO();
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push(this.read(dv, this._shiftISO(today, -i)));
    }
    return out;
  }

  // MODELLED spoons for the day starting `dateISO` — a function of the night
  // BEFORE the day, the prior day's State Check energy, minus carry-over debt
  // from the last two days' activity and social/masking load. Scale 0–12.
  // opts.restorationCredit lets read() pass a precomputed credit so both are
  // derived from the same Energy Restoration entries.
  modelled(dv, dateISO, opts = {}) {
    const day = dateISO || this._dates.todayISO();
    const sleep = this._lastNight(day);
    const priorEnergy = this._priorDayEnergy(day);
    const debt = this.debt(day);
    const restoration = typeof opts.restorationCredit === "number"
      ? opts.restorationCredit
      : this.restorationCredit(day);

    let score = this.BASE_SPOONS;

    if (sleep) {
      // Sleep hours: ±1 spoon per 1h deviation from target, capped ±3.
      const dev = sleep.hours !== null ? sleep.hours - this.SLEEP_TARGET_H : 0;
      const capped = Math.max(-3, Math.min(3, dev));
      score += capped;

      // Restedness 0–5 → ±1.5 spoons (centred on 2.5).
      if (sleep.restedness !== null) {
        score += ((sleep.restedness - 2.5) / 2.5) * 1.5;
      }
    }

    // Prior-day State Check energy 0–10 → ±1 spoon (centred on 5).
    if (priorEnergy !== null) {
      score += ((priorEnergy - 5) / 5) * 1;
    }

    // Carry-over debt: yesterday/weekend activity and masking load billed late.
    score -= debt.total;

    // Restoration credit from today's 🔋 Energy Restoration entries, added
    // AFTER the debt subtraction (it cannot mask debt beyond its own cap of
    // +3) and inside the existing 0–12 clamp.
    score += restoration;

    return Math.round(Math.max(0, Math.min(this.MAX_SPOONS, score)));
  }

  // DERIVED restoration credit for `dateISO` — how many spoons today's 🔋
  // Energy Restoration tracker entries "built back". Zero new logging: the
  // credit is computed from the entry's stabiliser strategies and recovery
  // pocket. Weighting: each entry earns a per-strategy credit, weighted by
  // the entry's sleep duration field when present (sleep hours × 0.3/strategy,
  // i.e. a restorative night multiplies what each strategy is worth); without
  // a duration each strategy is a flat 0.5 credit. Total capped at +3/day.
  restorationCredit(dateISO) {
    const day = dateISO || this._dates.todayISO();
    const byDate = this._pagesByDate(this.RESTORATION_TAG);
    const pages = byDate.get(day) || [];
    let credit = 0;
    for (const p of pages) {
      const strategies = this._restorationStrategies(p);
      if (!strategies) continue;
      const duration = (typeof p.sleep === "number") ? p.sleep : null;
      const per = duration !== null ? Math.max(0.25, duration * 0.3) : 0.5;
      credit += strategies * per;
    }
    return Math.min(this.MAX_RESTORATION, this._r2(credit));
  }

  // Count the restorative strategies on an Energy Restoration entry: the
  // first-stabiliser booleans plus a protected recovery pocket. wake_capacity
  // / internal-state fields are descriptive, not restorative acts.
  _restorationStrategies(page) {
    let n = 0;
    for (const key of [
      "first_stabiliser_water",
      "first_stabiliser_walk",
      "first_stabiliser_stretch",
      "first_stabiliser_silence",
      "first_stabiliser_other",
    ]) {
      if (page[key] === true) n++;
    }
    if (page.recovery_pocket_protected === true) n++;
    return n;
  }

  // Carry-over debt for the day starting `dateISO`: delayed spoon costs from
  // the previous two days. Masking/social bills at full weight ~1 day late;
  // activity load half-weight on both prior days; yesterday's in-day energy
  // decline counts as evidence of overspend that bleeds into today.
  debt(dayISO) {
    const day = dayISO || this._dates.todayISO();
    const yday = this._shiftISO(day, -1);
    const day2 = this._shiftISO(day, -2);

    const ySocial = this._socialLoad(yday);
    const yActivity = this._activityLoad(yday);
    const d2Social = this._socialLoad(day2);
    const d2Activity = this._activityLoad(day2);
    const yDecline = this._inDayDecline(yday);

    const breakdown = {
      maskingYesterday: ySocial,
      activityYesterday: this._r2(yActivity * 0.5),
      weekendSocial: this._r2(d2Social * 0.5),
      weekendActivity: this._r2(d2Activity * 0.5),
      declineYesterday: this._r2(yDecline * 0.5),
    };
    const total = Math.min(
      this.MAX_DEBT,
      this._r2(ySocial + yActivity * 0.5 + (d2Social + d2Activity) * 0.5 + yDecline * 0.5)
    );
    return { total, breakdown };
  }

  // PLANNED-vs-ACTUAL verdict (primary). delta = actual − planned spent;
  // only conclusive once the evening actual read exists. Kinds:
  // "over-plan" (spent more than planned) / "under-plan" (spent less).
  plannedDelta(planned, spent, provisional = false) {
    if (planned === null || spent === null) {
      return { flag: false, delta: null, kind: null, provisional: false };
    }
    const delta = Math.round((spent - planned) * 10) / 10;
    const flag = !provisional && Math.abs(delta) >= this.DIVERGENCE_THRESHOLD;
    const kind = !flag ? null : delta > 0 ? "over-plan" : "under-plan";
    return { flag, delta, kind, provisional };
  }

  // ACTUAL-vs-CAPACITY verdict (context). delta = actual spent − modelled
  // capacity; conclusive only once the evening read exists. Kinds:
  // "over-capacity" (overran capacity) / "spare-capacity".
  capacityDelta(spent, modelled, provisional = false) {
    if (spent === null || modelled === null) {
      return { flag: false, delta: null, kind: null, provisional: false };
    }
    const delta = Math.round((spent - modelled) * 10) / 10;
    const flag = !provisional && Math.abs(delta) >= this.DIVERGENCE_THRESHOLD;
    const kind = !flag ? null : delta > 0 ? "over-capacity" : "spare-capacity";
    return { flag, delta, kind, provisional };
  }

  // Human-readable "why is today low" line built from the debt breakdown —
  // the divergence banner's explanatory suffix.
  debtExplanation(dayISO) {
    const debt = this.debt(dayISO);
    if (debt.total < 0.5) return null;
    const yday = this._shiftISO(dayISO || this._dates.todayISO(), -1);
    const day2 = this._shiftISO(dayISO || this._dates.todayISO(), -2);
    const parts = [];
    if (debt.breakdown.maskingYesterday >= 1) {
      parts.push(`${debt.breakdown.maskingYesterday} social/masking from ${yday}`);
    }
    const weekend = debt.breakdown.weekendSocial + debt.breakdown.weekendActivity;
    if (weekend >= 1) {
      parts.push(`${this._r2(weekend)} load from ${day2}`);
    }
    if (debt.breakdown.activityYesterday >= 1) {
      parts.push(`${debt.breakdown.activityYesterday} activity from ${yday}`);
    }
    if (debt.breakdown.declineYesterday >= 1) {
      parts.push(`${debt.breakdown.declineYesterday} decline through ${yday}`);
    }
    return `−${debt.total} carry-over` + (parts.length ? ` (${parts.join(", ")})` : "");
  }

  // ── Helpers ──────────────────────────────────────────────────────────────
  _pagesByDate(tag) {
    const byDate = new Map();
    for (const p of (this._queries.safePagesByTag(tag) || [])) {
      const d = this._dates.pageDateISO(p);
      if (!d) continue;
      const arr = byDate.get(d) || [];
      arr.push(p);
      byDate.set(d, arr);
    }
    return byDate;
  }

  _lastNight(dayISO) {
    const byDate = this._pagesByDate(this.SLEEP_TAG);
    const pages = byDate.get(dayISO);
    if (!pages || !pages.length) return null;
    const p = pages[0];
    return {
      hours: (typeof p.hours_slept === "number") ? p.hours_slept : null,
      restedness: (typeof p.restedness === "number") ? p.restedness : null,
    };
  }

  _priorDayEnergy(dayISO) {
    const energies = this._dayEnergies(this._shiftISO(dayISO, -1));
    if (!energies.length) return null;
    return energies.reduce((a, b) => a + b, 0) / energies.length;
  }

  _dayEnergies(dayISO) {
    const byDate = this._pagesByDate(this.STATE_TAG);
    const pages = byDate.get(dayISO) || [];
    return pages
      .map((p) => (typeof p.energy === "number") ? p.energy : null)
      .filter((e) => e !== null);
  }

  // In-day decline: State Check energies that sag across the day (max − min).
  _inDayDecline(dayISO) {
    const energies = this._dayEnergies(dayISO);
    if (energies.length < 2) return 0;
    return Math.max(0, Math.max(...energies) - Math.min(...energies));
  }

  // Social/masking load for a day: AuDHD Log strain entries in the
  // social-masking domain (or masking/social-drain manifestation), weighted
  // by intensity (0–5 → 0–1.5 spoons each), capped.
  _socialLoad(dayISO) {
    const byDate = this._pagesByDate(this.AUDHD_TAG);
    const pages = byDate.get(dayISO) || [];
    let load = 0;
    for (const p of pages) {
      const social = p.domain === "social-masking" || p.manifestation === "masking" || p.manifestation === "social-drain";
      if (!social) continue;
      const strain = p.valence !== "strength";
      if (!strain) continue;
      const intensity = (typeof p.intensity === "number") ? p.intensity : 2;
      load += (intensity / 5) * 1.5;
    }
    return Math.min(this.SOCIAL_CAP, this._r2(load));
  }

  // Activity load for a day: completed routine/self-care checklist items and
  // exercise duration. Each completion costs 0.25 spoons; exercise 0.5 per
  // 30 minutes. Capped.
  _activityLoad(dayISO) {
    let load = 0;
    for (const tag of [this.MORNING_TAG, this.NIGHT_TAG, this.SELFCARE_TAG]) {
      const byDate = this._pagesByDate(tag);
      for (const p of byDate.get(dayISO) || []) {
        load += this._countTrueBooleans(p) * 0.25;
      }
    }
    const exByDate = this._pagesByDate(this.EXERCISE_TAG);
    for (const p of exByDate.get(dayISO) || []) {
      if (typeof p.duration_min === "number") load += (p.duration_min / 30) * 0.5;
    }
    return Math.min(this.ACTIVITY_CAP, this._r2(load));
  }

  _countTrueBooleans(page) {
    let n = 0;
    for (const k of Object.keys(page)) {
      const v = page[k];
      if (v === true) n++;
    }
    return n;
  }

  // The day's spoons-check page (believed/actual live on one entry per day).
  _spoonsPage(dayISO) {
    const byDate = this._pagesByDate(this.SPOONS_TAG);
    const pages = byDate.get(dayISO);
    return pages && pages.length ? pages[0] : null;
  }

  // The day's planned spend — planned_spoons (morning), falling back to the
  // legacy believed_spoons field so pre-rename notes keep rendering.
  _plannedFor(dayISO) {
    const p = this._spoonsPage(dayISO);
    if (!p) return null;
    if (typeof p.planned_spoons === "number") return p.planned_spoons;
    return (typeof p.believed_spoons === "number") ? p.believed_spoons : null;
  }

  // ACTUAL SPENT = the evening actual_spend_spoons read (what you actually
  // spent today, 0–12), falling back to the legacy actual_spoons field name
  // so pre-rename notes keep rendering. Until the evening read exists,
  // derive a provisional
  // estimate from the day's own tracker activity: in-day energy decline +
  // activity + social/masking load, capped by the planned budget.
  _actualSpentFor(dayISO, planned) {
    const page = this._spoonsPage(dayISO);
    let actual = null;
    if (page) {
      if (typeof page.actual_spend_spoons === "number") actual = page.actual_spend_spoons;
      else if (typeof page.actual_spoons === "number") actual = page.actual_spoons;
    }
    if (actual !== null) {
      return { actualSpent: actual, derived: null };
    }
    const decline = this._inDayDecline(dayISO);
    if (decline === 0) {
      const activity = this._activityLoad(dayISO);
      const social = this._socialLoad(dayISO);
      if (activity === 0 && social === 0) return { actualSpent: null, derived: null };
    }
    const derived = Math.min(
      planned !== null ? planned : this.MAX_SPOONS,
      this._r2(Math.min(this.DECLINE_CAP, decline) + this._activityLoad(dayISO) + this._socialLoad(dayISO))
    );
    return { actualSpent: null, derived };
  }

  _r2(n) {
    return Math.round(n * 10) / 10;
  }

  _shiftISO(iso, days) {
    const ms = Date.parse(`${iso}T00:00:00`) + days * TIMEOUTS.ONE_DAY_MS;
    const dt = new Date(ms); // local frame (parse was local midnight)
    const pad = (n) => String(n).padStart(2, "0");
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  }
}
