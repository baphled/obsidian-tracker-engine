// @ts-nocheck
import { TIMEOUTS } from "../constants/timeouts.js";
import { TAGS } from "../constants/tags.js";

/**
 * SpoonsMeter — spoon-theory energy accounting for a day: what you BELIEVED
 * you had at day start (self-estimate, noisy interoception), what the MODEL
 * says you had (computed from last night's sleep + prior-day State Check
 * energy), and what you SPENT (believed − evening actual). The DIVERGENCE
 * between believed and modelled is the signal:
 *
 *   believed − modelled ≥ +2  → overspend risk (you're running on borrowed spoons)
 *   believed − modelled ≤ −2  → under-confidence (learned low self-estimate)
 *
 * Modelled spoons (0–12, matching Miserandino's classic budget):
 *   base 6
 *   + sleep component  (hours vs 7.5h target, ±3)
 *   + restedness       (0–5 → −1.5…+1.5)
 *   + prior-day energy (0–10 → −1…+1)
 *   clamped to [0, 12]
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
    * @param {number} [opts.divergenceThreshold] - |believed − modelled| at which to flag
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

    this.MAX_SPOONS = 12;
    this.BASE_SPOONS = 6;
    this.SLEEP_TARGET_H = typeof opts.sleepTargetH === "number" ? opts.sleepTargetH : 7.5;
    this.DIVERGENCE_THRESHOLD = typeof opts.divergenceThreshold === "number" ? opts.divergenceThreshold : 2;
    this.WINDOW_DAYS = 7;
  }

  // The full read for `dateISO` (defaults to today): believed / modelled /
  // spent plus the divergence verdict.
  read(dv, dateISO) {
    const day = dateISO || this._dates.todayISO();
    const believed = this._believedFor(day);
    const modelled = this.modelled(dv, day);
    const divergence = this.divergence(believed, modelled);
    return {
      date: day,
      believed,
      modelled,
      spent: this._spentFromPage(believed, this._spoonsPage(day)),
      divergence,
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
  // BEFORE the day and the prior day's State Check energy. Scale 0–12.
  modelled(dv, dateISO) {
    const day = dateISO || this._dates.todayISO();
    const sleep = this._lastNight(day);
    const priorEnergy = this._priorDayEnergy(day);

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

    // Prior-day State Check energy 0–10 → ±1 spoon (centred on 5): yesterday's
    // depletion carries into today (crash/debt is delayed, per spoon theory).
    if (priorEnergy !== null) {
      score += ((priorEnergy - 5) / 5) * 1;
    }

    return Math.round(Math.max(0, Math.min(this.MAX_SPOONS, score)));
  }

  // Divergence verdict for a believed/modelled pair. Flag when |delta| ≥
  // threshold (default 2): believed > modelled = overspend risk; believed <
  // modelled = under-confidence.
  divergence(believed, modelled) {
    if (believed === null || modelled === null) {
      return { flag: false, delta: null, kind: null };
    }
    const delta = Math.round((believed - modelled) * 10) / 10;
    const flag = Math.abs(delta) >= this.DIVERGENCE_THRESHOLD;
    const kind = !flag ? null : delta > 0 ? "overspend-risk" : "under-confidence";
    return { flag, delta, kind };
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
    const yday = this._shiftISO(dayISO, -1);
    const byDate = this._pagesByDate(this.STATE_TAG);
    const pages = byDate.get(yday);
    if (!pages || !pages.length) return null;
    const energies = pages
      .map((p) => (typeof p.energy === "number") ? p.energy : null)
      .filter((e) => e !== null);
    if (!energies.length) return null;
    return energies.reduce((a, b) => a + b, 0) / energies.length;
  }

  // The day's spoons-check page (believed/actual live on one entry per day).
  _spoonsPage(dayISO) {
    const byDate = this._pagesByDate(this.SPOONS_TAG);
    const pages = byDate.get(dayISO);
    return pages && pages.length ? pages[0] : null;
  }

  _believedFor(dayISO) {
    const p = this._spoonsPage(dayISO);
    return p && (typeof p.believed_spoons === "number") ? p.believed_spoons : null;
  }

  // SPENT = believed − evening actual_spoons (never negative; null until the
  // evening read exists).
  _spentFromPage(believed, page) {
    if (believed === null || !page) return null;
    const actual = (typeof page.actual_spoons === "number") ? page.actual_spoons : null;
    if (actual === null) return null;
    return Math.max(0, believed - actual);
  }

  _shiftISO(iso, days) {
    const ms = Date.parse(`${iso}T00:00:00`) + days * TIMEOUTS.ONE_DAY_MS;
    const dt = new Date(ms); // local frame (parse was local midnight)
    const pad = (n) => String(n).padStart(2, "0");
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  }
}
