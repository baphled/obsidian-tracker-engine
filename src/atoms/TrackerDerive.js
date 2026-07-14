// @ts-nocheck
/*
 * TrackerDerive — generic, reusable cross-tracker derivation engine.
 *
 * Loaded by the customJS Obsidian plugin. Invoke via:
 *   const { TrackerDerive } = await cJS();             // .md / dataviewjs entry
 *   const eaten = TrackerDerive.dateMapSum(dv, "type/food-log", "calories_estimated");
 *   // inside a .js class method (after an entry already awaited cJS):
 *   const eaten = customJS.TrackerDerive.dateMapSum(dv, "type/food-log", "calories_estimated");
 *
 * WHY this exists
 *   The Daily Burn refactor (CalorieTracker.js / CalorieObject.js) proved the
 *   pattern: query each source log ONCE for the window, reduce it to a
 *   `date → value` map, then look up per consumer entry. That removes manual
 *   re-asks ("did I sleep 7h?", "was caffeine on board?") and lets each datum
 *   live in ONE canonical home while consumers DERIVE the cross-tracker view.
 *   This class generalises CalorieTracker's private `_sumByDate` /
 *   `_presenceByDate` / `_anyTrueByDate` helpers into a shared, reusable engine
 *   so every consolidation (see the Consolidation Playbook) reuses ONE tested
 *   implementation instead of re-implementing date-map reduction per tracker.
 *
 * TWO derivation modes
 *   1. Date-keyed  — reduce a source log to one value per calendar date
 *      (sum / presence / any-true / numeric aggregate). Use when the consumer
 *      is itself a once-per-day entry (Burn, Sleep, Self-Care, Daily Energy).
 *   2. Timestamp-window — find the source entries whose precise datetime falls
 *      within ±N hours of a reference datetime. Use for "stack composition at
 *      dose time" — was a nicotine / caffeine / alcohol entry logged within N
 *      hours of this dose? This preserves amount + exact timing the old
 *      dose-log booleans threw away.
 *
 * MOBILE-SAFE
 *   No top-level require, no fs/path, no window.prompt. Reads only the Dataview
 *   API (`dv`) passed by each caller and `app.metadataCache` indirectly via
 *   Dataview. `require("obsidian")` is intentionally NOT used here — this class
 *   needs no TFile / Modal. Date resolution defers to customJS.TrackerDates so
 *   there is one date-parsing contract across the whole tracker system.
 *
 * PERFORMANCE
 *   Each public method queries its source tag ONCE (via dv.pages) and builds a
 *   map / array in a single pass. Callers should hoist these calls out of
 *   per-entry loops: build the map once, then do O(1) lookups per consumer row.
 *
 * BRITISH ENGLISH throughout. ISO dates are YYYY-MM-DD, local-day semantics
 * matching TrackerDates.pageDateISO (see dates.js for the timezone note).
 */

import { THRESHOLDS } from "../constants/thresholds.js";
import { TIMEOUTS } from "../constants/timeouts.js";
import { TrackerDates } from "./TrackerDates.js";
const _td = new TrackerDates();

/**
 * Normalise a raw session_role value to a canonical lowercase string.
 * Returns "" for null/undefined/unrecognised values (pre-migration compat).
 * @param {unknown} raw
 * @returns {"fresh"|"standalone"|"top-up"|"re-vape"|""}
 */
export function normalizeSessionRole(raw) {
  if (typeof raw !== "string") return "";
  const lower = raw.toLowerCase().trim();
  if (["fresh", "standalone", "top-up", "re-vape"].includes(lower)) return lower;
  return "";
}

/**
 * Normalise a raw dose_intent value to a canonical lowercase string.
 * Returns "" for null/undefined/unrecognised values (pre-migration compat).
 * @param {unknown} raw
 * @returns {"restorative"|"maintenance"|"acute"|"exploratory"|""}
 */
export function normalizeDoseIntent(raw) {
  if (typeof raw !== "string") return "";
  const lower = raw.toLowerCase().trim();
  if (["restorative", "maintenance", "acute", "exploratory"].includes(lower)) return lower;
  return "";
}

/**
 * Returns true if the dose intent contributes to the load signal.
 * Maintenance and restorative doses are diagnostic — they do not add load.
 * Unknown/pre-migration intents are treated conservatively as load-bearing
 * so the system never silently under-reads a legacy entry's grams.
 * @param {string} intent — canonical value from normalizeDoseIntent()
 * @returns {boolean}
 */
export function isLoadBearingIntent(intent) {
  return intent !== "maintenance" && intent !== "restorative";
}

export class TrackerDerive {
  constructor() {
    // No obsidian imports needed; pure aggregation over the dv argument.
  }

  // ---------------------------------------------------------------------------
  // Internal plumbing
  // ---------------------------------------------------------------------------

  /**
   * Resolve a page's ISO date (YYYY-MM-DD). Prefers the shared TrackerDates
   * helper (same resolution the dashboards use); falls back to a self-contained
   * implementation so derivation never throws if the helper is unavailable.
   *
   * @param {Object} p - Dataview page object.
   * @returns {string|null} ISO date or null when none can be derived.
   */
  _pageDateISO(p) {
    if (!p) return null;
    try {
      return _td.pageDateISO(p);
    } catch (_) { /* fall through to local resolution */ }
    if (p.file && p.file.day) {
      try { return p.file.day.toISODate(); } catch (_) { /* ignore */ }
    }
    if (p.created) {
      try {
        if (typeof p.created === "string") return p.created.slice(0, 10);
        if (p.created.toISODate) return p.created.toISODate();
      } catch (_) { /* ignore */ }
    }
    if (p.file && p.file.name) {
      const m = String(p.file.name).match(/(\d{4}-\d{2}-\d{2})/);
      if (m) return m[1];
    }
    return null;
  }

  /**
   * Query a single source log ONCE and return a plain JS array. Accepts a tag
   * with or without a leading "#" (Dataview wants "#tag"; the consolidation
   * specs pass bare "type/foo" tags for readability). Defers to
   * TrackerQueries.safePagesByTag when present (returns [] on error), else
   * falls back to dv.pages directly.
   *
   * @param {Object} dv - Dataview API.
   * @param {string} sourceTag - e.g. "type/food-log" or "#type/food-log".
   * @returns {Array} Dataview page objects (always an array).
   */
  _pagesByTag(dv, sourceTag) {
    if (!dv || !sourceTag) return [];
    const tag = String(sourceTag).startsWith("#") ? String(sourceTag) : `#${sourceTag}`;
    try {
      const r = dv.pages(tag);
      return r ? Array.from(r) : [];
    } catch (err) {
      console.warn("[tracker-derive] _pagesByTag failed for", tag, err);
      return [];
    }
  }

  /**
   * Parse a time-of-day field ("HH:mm" or "HH:mm:ss") to minutes since midnight.
   * Defers to TrackerDates.timeToMinutes when present. Unparseable → null.
   *
   * @param {*} hhmm - Time-of-day string.
   * @returns {number|null} Minutes since midnight, or null.
   */
  _timeToMinutes(hhmm) {
    if (hhmm === null || hhmm === undefined || hhmm === "") return null;
    try {
      const m = _td.timeToMinutes(hhmm);
      return Number.isFinite(m) ? m : null;
    } catch (_) { /* fall through */ }
    const m = String(hhmm).match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  // ---------------------------------------------------------------------------
  // Mode 1 — date-keyed reductions (one value per calendar date)
  // ---------------------------------------------------------------------------

  /**
   * Sum a numeric frontmatter `field` across all entries of `sourceTag`,
   * grouped by ISO date. Non-numeric / missing values are ignored. A date that
   * has at least one entry but no numeric value still appears in the map with 0.
   *
   * Replaces CalorieTracker._sumByDate. Example:
   *   dateMapSum(dv, "type/exercise-log", "calories_burned") → Map<dateISO, kcal>
   *
   * @param {Object} dv - Dataview API.
   * @param {string} sourceTag - Source log tag (e.g. "type/food-log").
   * @param {string} field - Numeric frontmatter field to sum.
   * @returns {Map<string, number>} date → sum.
   */
  dateMapSum(dv, sourceTag, field) {
    const out = new Map();
    for (const p of this._pagesByTag(dv, sourceTag)) {
      const d = this._pageDateISO(p);
      if (!d) continue;
      const v = p[field];
      if (typeof v === "number" && Number.isFinite(v)) {
        out.set(d, (out.get(d) || 0) + v);
      } else if (!out.has(d)) {
        out.set(d, 0);
      }
    }
    return out;
  }

  /**
   * Map of date → true for any date that has at least one entry of `sourceTag`.
   * Use for "did this happen at all today?" (e.g. any hydration entry exists).
   *
   * Replaces CalorieTracker._presenceByDate. Example:
   *   dateMapAny(dv, "type/hydration-log") → Map<dateISO, true>
   *
   * @param {Object} dv - Dataview API.
   * @param {string} sourceTag - Source log tag.
   * @returns {Map<string, boolean>} date → presence flag (true).
   */
  dateMapAny(dv, sourceTag) {
    const out = new Map();
    for (const p of this._pagesByTag(dv, sourceTag)) {
      const d = this._pageDateISO(p);
      if (d) out.set(d, true);
    }
    return out;
  }

  /**
   * Map of date → true when ANY of the boolean `fields` is strictly true on any
   * entry of `sourceTag` that date; false when entries exist but none is true;
   * absent when no entry exists. Use for single-source boolean OR (e.g. "moved
   * body" from one routine log). For OR-merging ACROSS several logs, see
   * mergeAnyTrue.
   *
   * Single-source generalisation of CalorieTracker._anyTrueByDate. Example:
   *   dateMapAnyTrue(dv, "type/self-care", ["grounding_breathing"])
   *
   * @param {Object} dv - Dataview API.
   * @param {string} sourceTag - Source log tag.
   * @param {string[]} fields - Boolean field names to OR together.
   * @returns {Map<string, boolean>} date → boolean.
   */
  dateMapAnyTrue(dv, sourceTag, fields) {
    const fs = Array.isArray(fields) ? fields : [fields];
    const out = new Map();
    for (const p of this._pagesByTag(dv, sourceTag)) {
      const d = this._pageDateISO(p);
      if (!d) continue;
      const hit = fs.some((f) => p[f] === true);
      if (hit) out.set(d, true);
      else if (!out.has(d)) out.set(d, false);
    }
    return out;
  }

  /**
   * OR-merge several (sourceTag, fields) sources into one date → boolean map.
   * A date is true if ANY field on ANY entry from ANY source is strictly true.
   * This is the multi-log merge CalorieTracker._buildDerivedMaps performs for
   * daylightOutside / groundingBreathing / screenBreak / restorativeMovement.
   *
   * Each source queries its tag ONCE.
   *
   * Example (restorativeMovement):
   *   mergeAnyTrue(dv, [
   *     ["type/energy-restoration", ["first_stabiliser_walk", "first_stabiliser_stretch"]],
   *     ["type/self-care",          ["moved_body"]],
   *     ["type/morning-routine",    ["light_move"]],
   *   ])
   *
   * @param {Object} dv - Dataview API.
   * @param {Array<[string, string[]]>} sources - [tag, fieldNames] pairs.
   * @returns {Map<string, boolean>} date → boolean.
   */
  mergeAnyTrue(dv, sources) {
    const out = new Map();
    for (const [tag, fields] of (sources || [])) {
      const fs = Array.isArray(fields) ? fields : [fields];
      for (const p of this._pagesByTag(dv, tag)) {
        const d = this._pageDateISO(p);
        if (!d) continue;
        const hit = fs.some((f) => p[f] === true);
        if (hit) out.set(d, true);
        else if (!out.has(d)) out.set(d, false);
      }
    }
    return out;
  }

  /**
   * Per-date aggregate of a numeric `field` using the chosen aggregator. Use for
   * Sleep `hours_slept` and similar: one canonical number per date, from which
   * consumers derive their own thresholds (e.g. `>= 7` Burn, `>= 6` Self-Care /
   * Daily Energy) WITHOUT re-typing the boolean.
   *
   * @param {Object} dv - Dataview API.
   * @param {string} sourceTag - Source log tag (e.g. "type/sleep").
   * @param {string} field - Numeric frontmatter field (e.g. "hours_slept").
   * @param {("first"|"max"|"min"|"sum"|"last"|"mean")} [agg="first"] - Aggregator
   *   when a date has multiple entries. "first"/"last" are by query order. "mean"
   *   is the arithmetic mean of all that date's values (used for State Check
   *   `energy`, where a day can hold several readings).
   * @returns {Map<string, number>} date → aggregated value.
   */
  dateMapNumber(dv, sourceTag, field, agg = "first") {
    const out = new Map();
    // Side tally of (sum, count) per date, used only by the "mean" aggregator so
    // the other paths stay allocation-free. Resolved into `out` at the end.
    const tally = agg === "mean" ? new Map() : null;
    for (const p of this._pagesByTag(dv, sourceTag)) {
      const d = this._pageDateISO(p);
      if (!d) continue;
      const v = p[field];
      if (typeof v !== "number" || !Number.isFinite(v)) continue;
      if (agg === "mean") {
        const t = tally.get(d) || { sum: 0, count: 0 };
        t.sum += v;
        t.count += 1;
        tally.set(d, t);
        continue;
      }
      if (!out.has(d)) {
        out.set(d, v);
        continue;
      }
      const cur = out.get(d);
      switch (agg) {
        case "max":  out.set(d, Math.max(cur, v)); break;
        case "min":  out.set(d, Math.min(cur, v)); break;
        case "sum":  out.set(d, cur + v); break;
        case "last": out.set(d, v); break;
        case "first":
        default:     /* keep the first value seen */ break;
      }
    }
    if (tally) {
      for (const [d, t] of tally.entries()) out.set(d, t.sum / t.count);
    }
    return out;
  }

  /**
   * Convenience: derive a boolean threshold map from a numeric date-map.
   * `slept_7h` becomes `dateMapThreshold(sleepHoursMap, 7)`. Pure transform —
   * does not query. cmp defaults to ">=".
   *
   * @param {Map<string, number>} numberMap - Output of dateMapNumber.
   * @param {number} threshold - Comparison threshold.
   * @param {(">="|">"|"<="|"<"|"==")} [cmp=">="] - Comparison operator.
   * @returns {Map<string, boolean>} date → boolean.
   */
  dateMapThreshold(numberMap, threshold, cmp = ">=") {
    const out = new Map();
    if (!(numberMap instanceof Map)) return out;
    for (const [d, v] of numberMap.entries()) {
      let r;
      switch (cmp) {
        case ">":  r = v > threshold; break;
        case "<=": r = v <= threshold; break;
        case "<":  r = v < threshold; break;
        case "==": r = v === threshold; break;
        case ">=":
        default:   r = v >= threshold; break;
      }
      out.set(d, r);
    }
    return out;
  }

  /**
   * Windowed mean over a date→number Map (e.g. the output of dateMapNumber).
   * Averages every finite numeric value whose ISO date key falls within the
   * inclusive window [startISO, endISO] (lexicographic YYYY-MM-DD compare).
   * Returns BOTH the mean (null when no value qualifies) and the count `n`, so
   * callers can min-N gate a trend before showing it. Pure transform — does not
   * query. Mirrors the Today board headline teaser's inline `windowMean`.
   *
   * @param {Map<string, number>} map - date → value (e.g. from dateMapNumber).
   * @param {string} startISO - Inclusive window start "YYYY-MM-DD".
   * @param {string} endISO - Inclusive window end "YYYY-MM-DD".
   * @returns {{ avg:(number|null), n:number }} mean + sample count in the window.
   */
  windowMeanFromMap(map, startISO, endISO) {
    let sum = 0, n = 0;
    if (map instanceof Map) {
      for (const [d, v] of map.entries()) {
        if (d < startISO || d > endISO) continue;
        if (typeof v === "number" && Number.isFinite(v)) { sum += v; n++; }
      }
    }
    return { avg: n > 0 ? sum / n : null, n };
  }

  /**
   * Per-date entry COUNT for a source log. Use for meal / glass counts:
   * `ate_2_meals` becomes `(countByDate(dv, "type/food-log").get(date) || 0) >= 2`.
   *
   * @param {Object} dv - Dataview API.
   * @param {string} sourceTag - Source log tag.
   * @returns {Map<string, number>} date → entry count.
   */
  countByDate(dv, sourceTag) {
    const out = new Map();
    for (const p of this._pagesByTag(dv, sourceTag)) {
      const d = this._pageDateISO(p);
      if (!d) continue;
      out.set(d, (out.get(d) || 0) + 1);
    }
    return out;
  }

  /**
   * Canonical drink-volume → millilitres map used by the Hydration log. The
   * Hydration log records a `volume` enum (sip / glass / mug / bottle / pint),
   * not a number; this is the single conversion table so every consumer sums to
   * the same millilitres. Unknown / missing volumes contribute 0.
   *
   * @returns {Object<string, number>} volume label → ml.
   */
  hydrationVolumeMlMap() {
    return THRESHOLDS.HYDRATION_VOLUMES;
  }

  /**
   * Sum the Hydration log's `volume` enum to millilitres per ISO date. Each
   * entry's `volume` label is resolved via hydrationVolumeMlMap; unknown labels
   * add 0. Use this for the "hydrated" basic: a day is hydrated when its summed
   * volume meets a millilitre target (default 2000 ml), e.g.
   *   (hydrationMlByDate(dv).get(date) || 0) >= 2000
   *
   * Replaces the old "5 glasses" tick / count semantics with a volume target so
   * the canonical Hydration log owns the datum. Queries the source tag ONCE.
   *
   * @param {Object} dv - Dataview API.
   * @param {string} [sourceTag="type/hydration-log"] - Hydration log tag.
   * @returns {Map<string, number>} date → total millilitres.
   */
  hydrationMlByDate(dv, sourceTag = "type/hydration-log") {
    const map = this.hydrationVolumeMlMap();
    const out = new Map();
    for (const p of this._pagesByTag(dv, sourceTag)) {
      const d = this._pageDateISO(p);
      if (!d) continue;
      const label = p && p.volume != null ? String(p.volume).trim().toLowerCase() : "";
      const ml = Object.prototype.hasOwnProperty.call(map, label) ? map[label] : 0;
      out.set(d, (out.get(d) || 0) + ml);
    }
    return out;
  }

  /**
   * Build the "daily basics" derivation set — the sleep / meals / hydration /
   * movement / daylight maps that the Self-Care, Daily Energy and Monthly Review
   * surfaces all derive from their CANONICAL logs (Batch B) instead of collecting
   * on the entry. This is the ONE shared implementation of a block that was
   * hand-copied across six sites; each consumer now calls this ONCE per render
   * (hoisted above any per-entry loop) and does O(1) date lookups.
   *
   * Returns the RAW date-keyed maps (not pre-resolved booleans) so each caller
   * keeps its own null-vs-false / threshold semantics intact byte-for-byte:
   *   - slept    Map<date, boolean>  — only keyed for dates with a Sleep entry,
   *              so `slept.has(d)` distinguishes "no sleep logged" (→ the caller's
   *              null) from a logged-but-below-threshold false. Derived as
   *              dateMapThreshold(dateMapNumber(sleep, hours_slept, sleepAgg),
   *              sleepThreshold). sleepThreshold is PARAMETERISED (default 6;
   *              Daily Burn passes 7) — see the threshold note below.
   *   - meals    Map<date, number>   — Food log entry count (caller tests `>= 2`).
   *   - hydrated Map<date, number>   — Hydration log summed millilitres (caller
   *              tests `>= 2000`).
   *   - moved    Map<date, true>     — any Exercise log entry exists that date.
   *   - daylight Map<date, boolean>|null — Morning `daylight` OR Self-Care
   *              `daylight_10_min`, OR-merged. Only built when opts.daylight is
   *              true (Self-Care / Monthly Review never derive it); null otherwise
   *              so callers that don't ask never pay for the two extra queries.
   *
   * SLEEP THRESHOLD DRIFT — deliberately parameterised, NOT unified. Self-Care /
   * Daily Energy / Monthly Review use `>= 6`; Daily Burn uses `>= 7`. Whether that
   * is an intentional metric difference or accidental drift is left to a later
   * decision; this method preserves each caller's value via `sleepThreshold` so
   * nothing changes behaviourally here.
   *
   * Each source tag is queried ONCE (via the existing date-map engines).
   * Mobile-safe: dv / metadataCache only.
   *
   * @param {Object} dv - Dataview API.
   * @param {Object} [opts]
   * @param {number}  [opts.sleepThreshold=6] - hours_slept comparison (>=).
   * @param {("first"|"max"|"min"|"sum"|"last")} [opts.sleepAgg="max"] - per-date
   *   sleep aggregator when a date has several Sleep entries.
   * @param {boolean} [opts.daylight=false] - also build the daylight merge map.
   * @returns {{ slept: Map<string,boolean>, meals: Map<string,number>,
   *   hydrated: Map<string,number>, moved: Map<string,boolean>,
   *   daylight: (Map<string,boolean>|null) }}
   */
  dailyBasics(dv, opts) {
    opts = opts || {};
    const sleepThreshold = Number.isFinite(opts.sleepThreshold) ? opts.sleepThreshold : 6;
    const sleepAgg = opts.sleepAgg || "max";

    const sleepHours = this.dateMapNumber(dv, "type/sleep", "hours_slept", sleepAgg);
    const slept = this.dateMapThreshold(sleepHours, sleepThreshold);
    const meals = this.countByDate(dv, "type/food-log");
    const hydrated = this.hydrationMlByDate(dv);
    const moved = this.dateMapAny(dv, "type/exercise-log");
    const daylight = opts.daylight
      ? this.mergeAnyTrue(dv, [
          ["type/morning-routine", ["daylight"]],
          ["type/self-care", ["daylight_10_min"]],
        ])
      : null;

    return { slept, meals, hydrated, moved, daylight };
  }

  // ---------------------------------------------------------------------------
  // Mode 2 — timestamp-window join (stack composition at dose time)
  // ---------------------------------------------------------------------------

  /**
   * Resolve an entry's full datetime (a JS Date / epoch ms) from its calendar
   * date + a time-of-day field. The date comes from _pageDateISO (file.day /
   * created / filename); the time comes from `timeField` ("HH:mm"). When the
   * time is missing / unparseable, falls back to midnight of that date so the
   * entry still has a comparable instant (callers can widen the window to cope).
   *
   * @param {Object} p - Dataview page object.
   * @param {string} timeField - Time-of-day field name (e.g. "consumed_time",
   *   "dose_time", "exercise_time").
   * @returns {{ ms: number, iso: string, hadTime: boolean }|null} resolved
   *   instant, or null when no date can be derived at all.
   */
  timeOf(p, timeField) {
    const dateISO = this._pageDateISO(p);
    if (!dateISO) return null;
    const mins = timeField ? this._timeToMinutes(p[timeField]) : null;
    const baseMs = Date.parse(`${dateISO}T00:00:00`);
    if (!Number.isFinite(baseMs)) return null;
    const hadTime = mins !== null;
    const ms = baseMs + (hadTime ? mins * 60000 : 0);
    return { ms, iso: dateISO, hadTime };
  }

  /**
   * Find source-log entries whose timestamp falls within ±`hours` of a reference
   * datetime. This is the "was there a nicotine / caffeine / alcohol entry near
   * this dose?" join — richer than the old dose-log boolean because it returns
   * the actual entries (carrying amount + exact timing).
   *
   * The reference is an ISO datetime; if only a date is supplied it is treated
   * as midnight. Each candidate entry's instant is resolved via timeOf using the
   * supplied `timeField` (defaults to "consumed_time", the intake-log convention;
   * pass "dose_time" for cannabis, "exercise_time" for exercise). Entries with no
   * parseable time fall back to midnight of their date — include them only when
   * the window spans that far, by design.
   *
   * Queries the source tag ONCE; O(n) scan. Returns entries sorted by absolute
   * distance from the reference (nearest first), each annotated with `_deltaMin`
   * (signed minutes: negative = before the reference, positive = after).
   *
   * @param {Object} dv - Dataview API.
   * @param {string} sourceTag - Source log tag (e.g. "type/nicotine-log").
   * @param {string} refDateTimeISO - Reference instant, e.g.
   *   "2026-05-28T21:30" or a bare "2026-05-28".
   * @param {number} hours - Half-window in hours (±hours around the reference).
   * @param {string} [timeField="consumed_time"] - Time-of-day field on the
   *   source entries.
   * @returns {Array<Object>} matching page objects (sorted nearest-first), each
   *   with a `_deltaMin` annotation. Empty array on no match / bad input.
   */
  entriesWithinHours(dv, sourceTag, refDateTimeISO, hours, timeField = "consumed_time") {
    if (!refDateTimeISO || !Number.isFinite(hours)) return [];
    const refMs = this._refToMs(refDateTimeISO);
    if (refMs === null) return [];
    const windowMs = Math.abs(hours) * 3600000;

    const hits = [];
    for (const p of this._pagesByTag(dv, sourceTag)) {
      const inst = this.timeOf(p, timeField);
      if (!inst) continue;
      const delta = inst.ms - refMs; // signed: <0 before ref, >0 after ref
      if (Math.abs(delta) <= windowMs) {
        // Annotate without mutating the proxy's own keys destructively: copy ref.
        try { p._deltaMin = Math.round(delta / 60000); } catch (_) { /* proxy may be frozen */ }
        hits.push({ page: p, deltaMin: Math.round(delta / 60000), absMs: Math.abs(delta) });
      }
    }
    hits.sort((a, b) => a.absMs - b.absMs);
    return hits.map((h) => {
      // Return the page, ensuring _deltaMin is present even if proxy assignment failed.
      if (h.page && (h.page._deltaMin === undefined || h.page._deltaMin === null)) {
        try { h.page._deltaMin = h.deltaMin; } catch (_) { /* ignore */ }
      }
      return h.page;
    });
  }

  /**
   * Boolean convenience over entriesWithinHours: was there AT LEAST ONE source
   * entry within ±hours of the reference? This is the direct replacement for the
   * dose-log stack booleans (nicotine_used_last_2h etc.) — derived from the input
   * log's timestamps instead of a manual re-ask.
   *
   * @param {Object} dv - Dataview API.
   * @param {string} sourceTag - Source log tag.
   * @param {string} refDateTimeISO - Reference instant.
   * @param {number} hours - Half-window in hours.
   * @param {string} [timeField="consumed_time"] - Time-of-day field.
   * @returns {boolean} true when any entry falls within the window.
   */
  presentWithinHours(dv, sourceTag, refDateTimeISO, hours, timeField = "consumed_time") {
    return this.entriesWithinHours(dv, sourceTag, refDateTimeISO, hours, timeField).length > 0;
  }

  /**
   * Resolve a reference ISO string (date or datetime) to epoch ms. Accepts
   * "YYYY-MM-DD", "YYYY-MM-DDTHH:mm", "YYYY-MM-DD HH:mm". Bare date → midnight.
   *
   * @param {string} refISO - Reference ISO string.
   * @returns {number|null} epoch ms, or null when unparseable.
   */
  _refToMs(refISO) {
    if (!refISO) return null;
    let s = String(refISO).trim();
    // Date-only → pin to local midnight.
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s = `${s}T00:00:00`;
    // "YYYY-MM-DD HH:mm" → ISO 'T'.
    s = s.replace(" ", "T");
    const ms = Date.parse(s);
    return Number.isFinite(ms) ? ms : null;
  }

  // ---------------------------------------------------------------------------
  // Inferred daily state (HEURISTIC — comparison aid, NOT truth)
  // ---------------------------------------------------------------------------

  /**
   * Parse a leading integer from a labelled-scale string ("3 — heavy" → 3,
   * "0 — calm" → 0). Defers to TrackerDates.parseLeadingNum when present (the
   * one canonical parser for "N — label" scales across the tracker system);
   * falls back to a self-contained regex so inference never throws if the
   * helper is unavailable. Returns null for anything without a leading digit.
   *
   * @param {*} value - Scale value (string "N — label", or a bare number).
   * @returns {number|null} Leading integer, or null.
   */
  _parseLeadingNum(value) {
    if (value === null || value === undefined) return null;
    try {
      return _td.parseLeadingNum(value);
    } catch (_) { /* fall through to local parse */ }
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    const m = String(value).trim().match(/^(\d+)/);
    if (!m) return null;
    const n = parseInt(m[1], 10);
    return Number.isNaN(n) ? null : n;
  }

  /**
   * Infer a per-day 0-5 "state" score from the day's LOGS — a transparent,
   * tunable HEURISTIC for the manual-vs-inferred comparison widget. It is NOT a
   * truth signal: the point is to let the user judge whether inference tracks
   * their lived reality before trusting it. Same 0-5 scale as the manual
   * STATES field (0 = calm … 5 = crisis; higher = more dysregulated).
   *
   * For each requested date we start at 0 and ADD weighted contributions from
   * the day's logs, clamping to 0-5. Every contribution records a human-readable
   * `signal` so the widget can show WHY a day scored as it did. A date with NO
   * logs at all produces NO inference (skipped from the returned map) — we never
   * invent a "calm 0" from absence of data.
   *
   * All weights / thresholds are named constants below so they are trivial to
   * tune later without hunting through the logic.
   *
   * Sources + contributions (see WEIGHTS):
   *   - #type/quick-log (regulation event): +2 per event, capped at +3 total.
   *   - #self-care/panic (panic debrief):   +4 (strong dysregulation marker).
   *   - #type/sleep hours_slept:            < 6h → +1; < 4h → +2 (night-of entry).
   *   - low energy: State Check energy daily-mean ≤ 3 OR Sleep energy ≤ 1 → +1.
   *   - strong somatic: state-check somatic_intensity ≥ 3 → +1. (The former
   *     cannabis tail_descriptor signal was dropped in the 2.4 state decoupling —
   *     dose logs no longer carry a state/tail score; the State Check is the sole
   *     somatic source.)
   *   - dose targeting dysregulation: a cannabis dose whose target_effect names a
   *     down-regulation intent ("reduce thought chaining" / "reduce body
   *     activation" / "anger downshift") → +1 (signals a state being managed).
   *
   * Queries each source tag ONCE (via the shared date-map engines) and does O(1)
   * lookups per requested date. Mobile-safe: dv / metadataCache only.
   *
   * @param {Object} dv - Dataview API.
   * @param {string[]} daysArray - ISO dates (YYYY-MM-DD) to infer for.
   * @returns {Map<string, {score:number, label:string, signals:string[]}>}
   *   date → inferred state. Dates with no logs are absent from the map.
   */
  inferDailyState(dv, daysArray) {
    // ----- Tunable weights / thresholds (edit here to retune the heuristic) -----
    const W = {
      REGULATION_PER_EVENT: 2,   // + per #type/quick-log event that day
      REGULATION_CAP:       3,   // …but this source contributes at most +3
      PANIC:                4,   // + per day with a #self-care/panic debrief
      SLEEP_SHORT:          1,   // + when hours_slept < SLEEP_SHORT_H
      SLEEP_VERY_SHORT:     2,   // + when hours_slept < SLEEP_VERY_SHORT_H (replaces above)
      LOW_ENERGY:           1,   // + when State Check energy mean ≤ max OR sleep energy ≤ max
      SOMATIC:              1,   // + when strong somatic (state-check) that day
      DOSE_INTENT:          1,   // + when a dose targets down-regulation that day
    };
    const SLEEP_SHORT_H      = 6;  // hours_slept below this → SLEEP_SHORT
    const SLEEP_VERY_SHORT_H = 4;  // hours_slept below this → SLEEP_VERY_SHORT
    const LOW_ENERGY_MAX     = 1;  // sleep `energy` (1–5 scale) at/below this counts as low
    // State Check `energy` is a 0–10 capacity scale (5 = steady baseline). A
    // daily-mean at/below this sits in the depleted/low band → counts as low
    // energy (replaces the retired Daily Energy `energy_low` boolean).
    const STATE_ENERGY_LOW_MAX = 3;
    const SOMATIC_MIN        = 3;  // state-check somatic_intensity at/above this is "strong"
    // target_effect substrings (lower-cased) that signal a state being managed.
    const DYSREG_INTENTS = ["reduce thought chaining", "reduce body activation", "anger downshift"];
    // Canonical STATES labels (must match the 📊 State Check wizard scale).
    const STATE_LABELS = [
      "0 — calm", "1 — mild edge", "2 — uncomfortable",
      "3 — struggling", "4 — urgent", "5 — crisis",
    ];

    const out = new Map();
    const days = Array.isArray(daysArray) ? daysArray : [];
    if (!days.length) return out;
    const wanted = new Set(days);

    // ----- Build per-date source maps ONCE (then O(1) per requested date) -----
    // Counts / presence.
    const regCount   = this.countByDate(dv, "type/quick-log");        // Map<date, count>
    const panicCount = this.countByDate(dv, "self-care/panic");        // Map<date, count>
    const anyLog = new Map();                                          // date → true if ANY log exists
    const noteAny = (m) => { for (const d of m.keys()) anyLog.set(d, true); };

    // Sleep: hours_slept (min so the worst night that date dominates) + energy.
    const sleepHours  = this.dateMapNumber(dv, "type/sleep", "hours_slept", "min");
    // Sleep 'energy' renamed to 'restedness' (v3.0). Read both for backwards compat.
    const sleepRestedness = this.dateMapNumber(dv, "type/sleep", "restedness", "min");
    const sleepEnergyLegacy = this.dateMapNumber(dv, "type/sleep", "energy", "min");
    const sleepEnergy = new Map();
    for (const [d, v] of sleepEnergyLegacy) sleepEnergy.set(d, v);
    for (const [d, v] of sleepRestedness) sleepEnergy.set(d, v); // restedness wins
    // State Check energy daily-mean (replaces the retired Daily Energy `energy_low`
    // boolean). A date's mean energy at/below STATE_ENERGY_LOW_MAX is "low".
    const stateEnergyMean = this.dateMapNumber(dv, "type/state-check-log", "energy", "mean");

    // Strong somatic (state-check somatic_intensity ≥ MIN). The former cannabis
    // tail_descriptor contribution was removed in the 2.4 state decoupling — dose
    // logs no longer carry a tail/state score, so the State Check is the sole
    // somatic source for this signal.
    const strongSomatic = new Map(); // date → true
    for (const p of this._pagesByTag(dv, "type/state-check-log")) {
      const d = this._pageDateISO(p);
      if (!d) continue;
      anyLog.set(d, true);
      const si = this._parseLeadingNum(p.somatic_intensity);
      if (si !== null && si >= SOMATIC_MIN) strongSomatic.set(d, true);
    }
    // Dose intent targeting down-regulation (target_effect substring match).
    const doseIntent = new Map();  // date → true
    for (const p of this._pagesByTag(dv, "type/cannabis-dose-log")) {
      const d = this._pageDateISO(p);
      if (!d) continue;
      anyLog.set(d, true);
      // target_effect can be a single string or a Dataview list — handle both.
      const raw = p.target_effect;
      const vals = [];
      if (raw && (Array.isArray(raw) || raw.values)) {
        for (const v of Array.from(raw.values ? raw.values : raw)) vals.push(String(v));
      } else if (raw !== null && raw !== undefined) {
        vals.push(String(raw));
      }
      const blob = vals.join(" ").toLowerCase();
      if (DYSREG_INTENTS.some((kw) => blob.includes(kw))) doseIntent.set(d, true);
    }

    // Mark any date carrying a regulation / panic / sleep / energy log as "has data".
    noteAny(regCount);
    noteAny(panicCount);
    noteAny(sleepHours);
    noteAny(sleepEnergy);
    noteAny(stateEnergyMean);

    const clamp = (n) => Math.max(0, Math.min(5, n));

    for (const d of wanted) {
      // No logs at all that day → no inference (do not invent a calm 0).
      if (!anyLog.has(d)) continue;

      let score = 0;
      const signals = [];

      // Regulation events (capped).
      const rc = regCount.get(d) || 0;
      if (rc > 0) {
        const add = Math.min(W.REGULATION_CAP, rc * W.REGULATION_PER_EVENT);
        score += add;
        signals.push(`regulation ×${rc}`);
      }

      // Panic debrief.
      const pc = panicCount.get(d) || 0;
      if (pc > 0) {
        score += W.PANIC;
        signals.push(pc === 1 ? "panic episode" : `panic episode ×${pc}`);
      }

      // Sleep (night-of entry): very-short takes precedence over short.
      const hrs = sleepHours.has(d) ? sleepHours.get(d) : null;
      if (hrs !== null) {
        if (hrs < SLEEP_VERY_SHORT_H) {
          score += W.SLEEP_VERY_SHORT;
          signals.push(`short sleep (${hrs}h)`);
        } else if (hrs < SLEEP_SHORT_H) {
          score += W.SLEEP_SHORT;
          signals.push(`short sleep (${hrs}h)`);
        }
      }

      // Low energy: State Check energy daily-mean ≤ max OR sleep energy ≤ max.
      const sEnergy = sleepEnergy.has(d) ? sleepEnergy.get(d) : null;
      const stEnergy = stateEnergyMean.has(d) ? stateEnergyMean.get(d) : null;
      const isLowEnergy =
        (stEnergy !== null && stEnergy <= STATE_ENERGY_LOW_MAX) ||
        (sEnergy !== null && sEnergy <= LOW_ENERGY_MAX);
      if (isLowEnergy) {
        score += W.LOW_ENERGY;
        signals.push("low energy");
      }

      // Strong somatic (state-check somatic_intensity).
      if (strongSomatic.get(d) === true) {
        score += W.SOMATIC;
        signals.push("strong somatic");
      }

      // Dose targeting dysregulation.
      if (doseIntent.get(d) === true) {
        score += W.DOSE_INTENT;
        signals.push("dose targeting dysregulation");
      }

      const finalScore = clamp(score);
      out.set(d, {
        score: finalScore,
        label: STATE_LABELS[finalScore] || `${finalScore}`,
        signals,
      });
    }

    return out;
  }

  // ---------------------------------------------------------------------------
  // State → action → state triplet reconstruction (suggestion engine v1)
  // ---------------------------------------------------------------------------

  /**
   * THE single source of truth for per-tracker action-log config: tag, type,
   * icon, the entry's time-of-day field, and BOTH one-line text builders the two
   * consumers need. This is the de-duplicated config that `_actionLogTable`
   * (suggestion engine) and `TrackerWidgets.renderDayOverview` (timeline) used to
   * hold as two hand-copied lists. Keyed by `type` so each consumer can pick the
   * subset and ordering it wants without re-declaring the tag/icon/builders.
   *
   * Two builders are carried per spec because the consumers format differently
   * (preserved verbatim — this extraction changes no output):
   *   - `actionLabel(p)` — icon-prefixed, space-joined, falls back to the tracker
   *     name (e.g. "🌿 OG Kush 0.2g"). Used by the suggestion engine's action set.
   *   - `summary(p)`     — NO icon, " · "-joined, falls back to "?" (the timeline
   *     prepends the icon itself). Used by renderDayOverview's timeline rows.
   *
   * State Check carries a `summary` only (it is a sensor row in the timeline, NOT
   * an action) and `actionLabel: null`, so the action set excludes it by filtering
   * on `actionLabel`.
   *
   * Non-consumption actions (exercise, hydration) are deliberately included: the
   * suggestion engine must never be consumption-biased.
   *
   * @returns {Array<{type:string, tag:string, icon:string, timeField:string,
   *   actionLabel:((p:Object)=>string)|null, summary:(p:Object)=>string}>}
   */
  get ACTION_LOG_SPECS() {
    const numOrNull = (v) => (typeof v === "number" && Number.isFinite(v)) ? v : null;
    const cleanStr = (v) =>
      (v === null || v === undefined || String(v).trim() === "") ? null : String(v).trim();
    const amountGorMl = (p) => numOrNull(p.amount_g) !== null
      ? `${p.amount_g}g`
      : (numOrNull(p.amount_ml) !== null ? `${p.amount_ml}ml` : null);
    return [
      {
        type: "cannabis", tag: "type/cannabis-dose-log", icon: "🌿", timeField: "dose_time",
        actionLabel: (p) =>
          ["🌿", cleanStr(p.product) || "cannabis", amountGorMl(p)].filter(Boolean).join(" "),
        summary: (p) =>
          [cleanStr(p.product) || "?", amountGorMl(p)].filter(Boolean).join(" · "),
      },
      {
        type: "exercise", tag: "type/exercise-log", icon: "💪", timeField: "exercise_time",
        actionLabel: (p) => {
          const dur = numOrNull(p.duration_min);
          return ["💪", cleanStr(p.type) || "exercise", dur !== null ? `${dur} min` : null]
            .filter(Boolean).join(" ");
        },
        summary: (p) => {
          const dur = numOrNull(p.duration_min);
          return [cleanStr(p.type) || "?", dur !== null ? `${dur} min` : null]
            .filter(Boolean).join(" · ");
        },
      },
      {
        type: "hydration", tag: "type/hydration-log", icon: "💧", timeField: "consumed_time",
        actionLabel: (p) => ["💧", cleanStr(p.type) || "hydration", cleanStr(p.volume)]
          .filter(Boolean).join(" "),
        summary: (p) => [cleanStr(p.type) || "?", cleanStr(p.volume)].filter(Boolean).join(" · "),
      },
      {
        type: "nicotine", tag: "type/nicotine-log", icon: "🚬", timeField: "consumed_time",
        actionLabel: (p) => ["🚬", cleanStr(p.amount), cleanStr(p.form) || "nicotine"]
          .filter(Boolean).join(" "),
        summary: (p) => {
          const amt = cleanStr(p.amount);
          return [amt ? `${amt} ` : "", cleanStr(p.form) || "?"].join("").trim();
        },
      },
      {
        type: "caffeine", tag: "type/caffeine-log", icon: "☕", timeField: "consumed_time",
        actionLabel: (p) => {
          const mg = numOrNull(p.mg_estimated);
          return ["☕", cleanStr(p.source) || "caffeine", mg !== null ? `${mg}mg` : null]
            .filter(Boolean).join(" ");
        },
        summary: (p) => {
          const mg = numOrNull(p.mg_estimated);
          return [cleanStr(p.source) || "?", mg !== null ? `${mg}mg` : null]
            .filter(Boolean).join(" · ");
        },
      },
      {
        type: "alcohol", tag: "type/alcohol-log", icon: "🍷", timeField: "consumed_time",
        actionLabel: (p) => {
          const units = numOrNull(p.units);
          return ["🍷", cleanStr(p.type) || "alcohol", units !== null ? `${units} units` : null]
            .filter(Boolean).join(" ");
        },
        summary: (p) => {
          const units = numOrNull(p.units);
          return [cleanStr(p.type) || "?", units !== null ? `${units} units` : null]
            .filter(Boolean).join(" · ");
        },
      },
      {
        type: "food", tag: "type/food-log", icon: "🍞", timeField: "consumed_time",
        actionLabel: (p) => {
          const cal = numOrNull(p.calories_estimated);
          return ["🍞", cleanStr(p.item) || "food", cal !== null ? `~${cal} cal` : null]
            .filter(Boolean).join(" ");
        },
        summary: (p) => {
          const cal = numOrNull(p.calories_estimated);
          return [cleanStr(p.item) || "?", cal !== null ? `~${cal} cal` : null]
            .filter(Boolean).join(" · ");
        },
      },
      {
        type: "state-check", tag: "type/state-check-log", icon: "📊", timeField: "check_time",
        actionLabel: null, // sensor row, not an action — excluded from the action set
        summary: (p) => {
          // descriptor removed in 2.8 — summary is state + somatic fallback only.
          const state = cleanStr(p.state);
          let somatic = null;
          const sq = p.somatic_quality;
          if (sq && (Array.isArray(sq) || sq.values)) {
            const arr = Array.from(sq.values ? sq.values : sq);
            if (arr.length) somatic = arr.join("/");
          } else {
            somatic = cleanStr(sq);
          }
          return [state, !state ? somatic : null].filter(Boolean).join(" — ") || "?";
        },
      },
    ];
  }

  /**
   * The action-log table for the suggestion engine: the ACTION_LOG_SPECS subset
   * that are real actions (have an `actionLabel`), projected to the
   * {tag, type, icon, timeField, label} shape `stateActionTriplets` consumes.
   * Order is the ACTION_LOG_SPECS order (cannabis FIRST so a dose — the richest
   * action — is preferred on ties; selection is by time, not list order).
   *
   * @returns {Array<{tag:string, type:string, icon:string, timeField:string,
   *   label:(p:Object)=>string}>}
   */
  _actionLogTable() {
    return this.ACTION_LOG_SPECS
      .filter((s) => typeof s.actionLabel === "function")
      .map((s) => ({
        tag: s.tag, type: s.type, icon: s.icon, timeField: s.timeField, label: s.actionLabel,
      }));
  }

  /**
   * Resolve a State Check's `linked_dose` File field to the matching cannabis
   * dose page, or null when unset / unresolvable. The link is normalised to a
   * base filename (mirrors StateCheckLogDashboard.linkedDoseKey) and matched
   * against the dose pages' own filenames.
   *
   * @param {*} linkedDose - The `linked_dose` field value (link/object/string).
   * @param {Array<Object>} dosePages - Cached cannabis-dose-log pages.
   * @returns {Object|null} The matching dose page, or null.
   */
  _resolveLinkedDose(linkedDose, dosePages) {
    if (linkedDose === null || linkedDose === undefined) return null;
    let key = null;
    if (typeof linkedDose === "object") {
      if (linkedDose.path) key = String(linkedDose.path).split("/").pop().replace(/\.md$/, "");
      else if (linkedDose.display) key = String(linkedDose.display).replace(/\.md$/, "");
    } else {
      const s = String(linkedDose).trim();
      if (s !== "") {
        key = s.replace(/^\[\[|\]\]$/g, "").split("|")[0].split("/").pop().replace(/\.md$/, "");
      }
    }
    if (!key) return null;
    for (const dp of dosePages) {
      const name = dp && dp.file && dp.file.name ? String(dp.file.name).replace(/\.md$/, "") : null;
      if (name === key) return dp;
    }
    return null;
  }

  /**
   * Parse an "intent" field to its canonical lower-case label. The State Check
   * stores worded labels ("chill out", "wind down", …). Blank / whitespace →
   * null. "just noticing" is a valid stored value but signals NO desired shift,
   * so callers exclude it (handled in stateActionTriplets, not here).
   *
   * @param {*} value - The `intent` field value.
   * @returns {string|null} Lower-cased intent label, or null when blank.
   */
  _intentLabel(value) {
    if (value === null || value === undefined) return null;
    const s = String(value).trim().toLowerCase();
    return s === "" ? null : s;
  }

  /**
   * Reconstruct State(before) + intent → action → State(after) triplets on the
   * decoupled state→action→state model. State lives ONLY in the 📊 State Check
   * (`state` 0-5 dysregulation ladder, `intent` = desired shift). Action /
   * consumption logs carry NO state; this method JOINS them back by time.
   *
   * For each State Check carrying a non-blank `intent` (excluding "just
   * noticing" — no desired shift to measure):
   *   - BEFORE = that check's `state` + `intent` + instant.
   *   - ACTION = the FIRST action-log entry across ALL action tags within
   *     `actionWindowH` (default 2h) AFTER the before check. If the check has a
   *     `linked_dose`, that explicitly-linked cannabis dose is used as the action
   *     instead (an explicit link overrides time-adjacency).
   *   - AFTER  = the FIRST 📊 State Check within `afterWindowH` (default 3h)
   *     AFTER the action's instant — its `state` is the outcome.
   *
   * Triplets missing any of before/action/after (or an unparseable state) are
   * skipped — we never fabricate a leg. Each source tag is queried ONCE.
   *
   * deltaState = afterState − beforeState (NEGATIVE = dysregulation dropped,
   * the desired direction for calming intents).
   *
   * Mobile-safe: dv / metadataCache only.
   *
   * @param {Object} dv - Dataview API.
   * @param {Object} [opts] - { actionWindowH=2, afterWindowH=3 }.
   * @returns {Array<{intent:string, beforeState:number, action:{type:string,
   *   label:string}, afterState:number, deltaState:number, dateISO:string}>}
   */
  stateActionTriplets(dv, opts) {
    opts = opts || {};
    const actionWindowH = Number.isFinite(opts.actionWindowH) ? opts.actionWindowH : 2;
    const afterWindowH = Number.isFinite(opts.afterWindowH) ? opts.afterWindowH : 3;
    const actionMs = Math.abs(actionWindowH) * 3600000;
    const afterMs = Math.abs(afterWindowH) * 3600000;

    // Query every source tag ONCE up-front.
    const stateChecks = this._pagesByTag(dv, "type/state-check-log");
    const dosePages = this._pagesByTag(dv, "type/cannabis-dose-log");
    const actionTable = this._actionLogTable();

    // Resolve each State Check to an instant once (state + intent carried along).
    const checks = [];
    for (const p of stateChecks) {
      const inst = this.timeOf(p, "check_time");
      if (!inst) continue;
      checks.push({
        page: p,
        ms: inst.ms,
        state: this._parseLeadingNum(p.state),
        intent: this._intentLabel(p.intent),
      });
    }
    checks.sort((a, b) => a.ms - b.ms);

    // Pre-resolve every action-log entry to a flat { ms, type, label } record.
    const actions = [];
    for (const def of actionTable) {
      for (const p of this._pagesByTag(dv, def.tag)) {
        const inst = this.timeOf(p, def.timeField);
        if (!inst) continue;
        actions.push({ ms: inst.ms, type: def.type, label: def.label(p) });
      }
    }
    actions.sort((a, b) => a.ms - b.ms);

    // Builder for a dose page used as an explicit linked action.
    const cannabisDef = actionTable.find((d) => d.type === "cannabis");
    const doseAction = (dosePage) => {
      const inst = this.timeOf(dosePage, cannabisDef.timeField);
      if (!inst) return null;
      return { ms: inst.ms, type: "cannabis", label: cannabisDef.label(dosePage) };
    };

    const triplets = [];
    for (const before of checks) {
      // BEFORE must have a non-blank, non-"just noticing" intent and a state.
      if (before.intent === null || before.intent === "just noticing") continue;
      if (before.state === null) continue;

      // ACTION — explicit linked_dose overrides time-adjacency.
      let action = null;
      const linked = this._resolveLinkedDose(before.page.linked_dose, dosePages);
      if (linked) {
        action = doseAction(linked);
      } else {
        // First action entry strictly after the before check, within the window.
        for (const a of actions) {
          if (a.ms <= before.ms) continue;
          if (a.ms - before.ms > actionMs) break; // sorted: nothing nearer beyond here
          action = a;
          break;
        }
      }
      if (!action) continue;

      // AFTER — first State Check strictly after the action, within the window,
      // with a parseable state.
      let afterState = null;
      for (const c of checks) {
        if (c.ms <= action.ms) continue;
        if (c.ms - action.ms > afterMs) break;
        if (c.state === null) continue;
        afterState = c.state;
        break;
      }
      if (afterState === null) continue;

      triplets.push({
        intent: before.intent,
        beforeState: before.state,
        action: { type: action.type, label: action.label },
        afterState,
        deltaState: afterState - before.state,
        dateISO: this._pageDateISO(before.page),
      });
    }

    return triplets;
  }

  // ---------------------------------------------------------------------------
  // Month-end pace projection (display-only — does NOT touch caps / cap-sum)
  // ---------------------------------------------------------------------------

  /**
   * Project a month-to-date running total to month-end at the current daily rate.
   * Pure arithmetic over a SUPPLIED `used` total + a reference ISO date — it does
   * NOT query, NOT read caps, and NOT alter any cap-sum; callers compute `used`
   * exactly as they do today and pass it in, so the projection can be surfaced in
   * several places without a third hand-rolled copy of the day-of-month maths.
   *
   * LOCAL-FRAME: dayOfMonth and daysInMonth are derived from the LOCAL calendar
   * components of `todayISO` (a "YYYY-MM-DD" string built local-side by the
   * caller), never from toISOString — matching the month-to-date totals which are
   * keyed off pageDateISO (local). daysInMonth uses `new Date(year, month, 0)`
   * (the 0th day of the next month = last day of this month), local-frame.
   *
   * @param {number} used - Month-to-date running total (g flower / ml oil / £ / …).
   * @param {string} todayISO - Reference date "YYYY-MM-DD" (local-frame).
   * @returns {{ projected:number, dayOfMonth:number, daysInMonth:number }|null}
   *   null when inputs are unusable (non-finite `used`, unparseable date, or
   *   dayOfMonth ≤ 0 so no rate can be inferred).
   */
  projectMonthEnd(used, todayISO) {
    if (typeof used !== "number" || !Number.isFinite(used)) return null;
    const m = typeof todayISO === "string" ? todayISO.match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
    if (!m) return null;
    const year = parseInt(m[1], 10);
    const month = parseInt(m[2], 10);
    const dayOfMonth = parseInt(m[3], 10);
    if (!Number.isFinite(dayOfMonth) || dayOfMonth <= 0) return null;
    const daysInMonth = new Date(year, month, 0).getDate(); // 0th of next month, local
    const projected = (used / dayOfMonth) * daysInMonth;
    return { projected, dayOfMonth, daysInMonth };
  }

  // ---------------------------------------------------------------------------
  // Cannabis monthly-cap contribution (single source of truth)
  // ---------------------------------------------------------------------------

  /**
   * The flower-grams a single cannabis dose entry contributes to the monthly
   * FLOWER cap total. ONE place so every cap-sum site (cap widget, Insights,
   * dose-log dashboard/view, monthly review, Today board) computes an entry's
   * contribution identically and cannot drift.
   *
   * BACKWARD-COMPATIBLE / NO-OP PRE-MIGRATION (critical — legally-capped substance):
   *   Entries carry no `session_role` until the (separate, user-approved)
   *   migration runs. For ANY entry WITHOUT a recognised `session_role`, this
   *   returns EXACTLY what the old inline sum returned:
   *     `(route === "flower" && typeof amount_g === "number") ? amount_g : 0`
   *   — including the literal `amount_g: 0` rows. So shipping this code changes
   *   no total until entries are migrated.
   *
   * ROLE-AWARE (post-migration only — takes effect once `session_role` is set):
   *   - fresh / standalone               → contribute `amount_g` (the new flower).
   *   - top-up                           → contribute 0. The `fresh` entry for
   *                                        this session is the single source of
   *                                        truth for the gram load; counting the
   *                                        top-up would double-count. Per the
   *                                        Cannabis Dose Tracking Convention,
   *                                        top-up entries carry `amount_g: 0` by
   *                                        convention, but we enforce this in
   *                                        code to remove reliance on data hygiene.
   *   - re-vape                          → contribute 0 (reused spent ABV = no
   *                                        new flower entered the chamber).
   * The route + numeric guards are applied in every branch, so a non-flower or
   * non-numeric `amount_g` always contributes 0 exactly as the old sums did.
   *
   * This only changes HOW one entry's contribution is computed — it does NOT
   * touch cap CONSTANTS or the month-end projection maths.
   *
   * @param {Object} page - A #type/cannabis-dose-log Dataview page.
   * @returns {number} Flower grams this entry adds to the monthly cap total.
   */
  cannabisCapContribution(page) {
    if (!page) return 0;
    // Old-sum guards: only flower entries with a numeric amount_g ever counted.
    if (page.route !== "flower") return 0;
    if (typeof page.amount_g !== "number" || !Number.isFinite(page.amount_g)) return 0;

    const roleRaw = page.session_role;
    const role = (typeof roleRaw === "string" ? roleRaw.trim().toLowerCase() : "");

    // No (or unrecognised) role → behave EXACTLY as the pre-migration inline sum:
    // count amount_g as-is (this is every current pre-migration entry, incl. the
    // literal 0s). Only recognised continuation roles override amount_g to 0.
    //   - re-vape: reused spent ABV, no new flower entered the chamber.
    //   - top-up:  the fresh entry for this session already recorded the gram
    //              load; counting the top-up would double-count. Enforced in
    //              code (not just by the amount_g:0 convention) for robustness.
    if (role === "re-vape" || role === "top-up") return 0;

    // fresh / standalone / unset / unknown → amount_g as-is.
    return page.amount_g;
  }

  // ---------------------------------------------------------------------------
  // Prescription inventory — ordered vs consumed → remaining + re-order flag
  // ---------------------------------------------------------------------------
  //
  // The SUPPLY side is the 📦 Prescription Order Log (#type/prescription-order):
  // each entry is one order of one product, with `amount` + `unit` (g | ml). The
  // CONSUMPTION side is the cannabis dose log (#type/cannabis-dose-log): flower g
  // via cannabisCapContribution (re-vape already → 0, so reused ABV never double-
  // counts), oil ml via amount_ml on oil-route entries. The two JOIN on `product`
  // — values are kept byte-identical across both logs (esp. "SOMAÍ T10:C10" with
  // the colon), so a Map keyed on the product string lines them up.
  //
  // Each method queries its source tag ONCE (via _pagesByTag → TTL-cached
  // safePagesByTag) and reduces in a single pass. Mobile-safe: dv only.

  // Re-order thresholds (single source of truth). A product is flagged when
  // remaining ≤ floor OR days-of-cover < FLOOR_DAYS_COVER.
  get INVENTORY_FLOOR_FLOWER_G() { return THRESHOLDS.INVENTORY_FLOOR_FLOWER_G; }
  get INVENTORY_FLOOR_OIL_ML() { return THRESHOLDS.INVENTORY_FLOOR_OIL_ML; }
  get INVENTORY_DAYS_COVER_MIN() { return THRESHOLDS.INVENTORY_DAYS_COVER_MIN; }
  get INVENTORY_BURN_WINDOW_DAYS() { return THRESHOLDS.INVENTORY_BURN_WINDOW_DAYS; }
  /** Typical gap between logged remaining & physical jar weight (g). */
  get INVENTORY_PHYSICAL_VARIANCE_G() { return THRESHOLDS.INVENTORY_PHYSICAL_VARIANCE_G; }

  /**
   * The MAINTAINED prescription — the explicit list of products the user has been
   * prescribed, kept by hand (NOT auto-derived from order records). This is the
   * single source of truth for WHICH products the inventory dashboard shows: every
   * prescribed product appears, including ones not yet ordered (e.g. Apple Gelato,
   * `deferred`), so a prescribed-but-unstocked product stays VISIBLE rather than
   * silently dropping out of the board the way an order-derived set would.
   *
   * "we keep the prescription, not automatic" — the order log remains the SUPPLY
   * record (ordered/consumed/remaining still derive from it), but the SET of rows
   * is driven by this maintained list. To add/retire a prescribed product, edit
   * THIS array (one line) — nothing else.
   *
   * Each entry:
   *   - product : EXACT dose-log / order valuesList spelling (the JOIN KEY — esp.
   *               "SOMAÍ T10:C10" with the colon). A near-miss silently fails to
   *               join to orders/consumption, so do NOT paraphrase.
   *   - type    : "flower" | "oil" — which unit/floor the product is measured in.
   *   - status  : "active" | "deferred" — `deferred` = prescribed but not currently
   *               being ordered (informational; still listed).
   *
   * Pure / static: no dv, no I/O — mobile-safe.
   *
   * @returns {Array<{product:string, type:("flower"|"oil"),
   *   status:("active"|"deferred")}>}
   */
  get CANNABIS_PRESCRIPTION() {
    return [
      { product: "Blackberry CBG",  type: "flower", status: "active" },
      { product: "Tangerine Boost", type: "flower", status: "active" },
      { product: "SOMAÍ T10:C10",   type: "oil",    status: "active" },
      { product: "Apple Gelato",    type: "flower", status: "active" },
    ];
  }

  /**
   * Total ORDERED amount per product, split by unit, summed across every
   * #type/prescription-order entry. g and ml are tracked separately (by the
   * entry's `unit`) so a product is never mixed across units.
   *
   * @param {Object} dv - Dataview API.
   * @returns {Map<string, {g:number, ml:number}>} product → ordered totals.
   */
  cannabisOrderedByProduct(dv) {
    const out = new Map();
    for (const p of this._pagesByTag(dv, "type/prescription-order")) {
      const product = (p && p.product !== null && p.product !== undefined)
        ? String(p.product).trim() : "";
      if (!product) continue;
      const amount = this._asFiniteNumber(p.amount);
      if (amount === null) continue;
      const unit = (p.unit !== null && p.unit !== undefined) ? String(p.unit).trim().toLowerCase() : "";
      if (!out.has(product)) out.set(product, { g: 0, ml: 0 });
      const rec = out.get(product);
      if (unit === "ml") rec.ml += amount;
      else if (unit === "g") rec.g += amount;
      // Unknown unit → ignored (kept out of both totals rather than guessed).
    }
    return out;
  }

  /**
   * Total CONSUMED amount per product, split by unit, across every
   * #type/cannabis-dose-log entry. Flower g uses cannabisCapContribution (so a
   * re-vape contributes 0 — reused spent ABV is not fresh flower drawn from
   * stock); oil ml uses amount_ml on oil-route entries. JOINS to the order log on
   * the `product` string.
   *
   * @param {Object} dv - Dataview API.
   * @returns {Map<string, {g:number, ml:number}>} product → consumed totals.
   */
  cannabisConsumedByProduct(dv) {
    const out = new Map();
    for (const p of this._pagesByTag(dv, "type/cannabis-dose-log")) {
      const product = (p && p.product !== null && p.product !== undefined)
        ? String(p.product).trim() : "";
      if (!product) continue;
      if (!out.has(product)) out.set(product, { g: 0, ml: 0 });
      const rec = out.get(product);
      // Flower grams drawn from stock — re-vape already → 0 via the shared helper.
      rec.g += this.cannabisCapContribution(p);
      // Oil ml — only oil-route entries with a numeric amount_ml.
      if (p.route === "oil") {
        const ml = this._asFiniteNumber(p.amount_ml);
        if (ml !== null) rec.ml += ml;
      }
    }
    return out;
  }

  /**
   * Average daily CONSUMPTION per product over the last `windowDays` days, split
   * by unit. Used for the days-of-cover calc. Divides the windowed total by the
   * window length (not by active days) so a sparse pattern yields a low burn —
   * matching "how fast am I getting through stock day-to-day". `todayISO` is a
   * local-frame "YYYY-MM-DD" (reuse td.todayISO()); the window is the last
   * windowDays calendar days inclusive of today.
   *
   * @param {Object} dv - Dataview API.
   * @param {string} todayISO - Local-frame reference date "YYYY-MM-DD".
   * @param {number} [windowDays] - Look-back window (default INVENTORY_BURN_WINDOW_DAYS).
   * @returns {Map<string, {gPerDay:number, mlPerDay:number}>} product → daily burn.
   */
  cannabisDailyBurnByProduct(dv, todayISO, windowDays) {
    const days = Number.isFinite(windowDays) && windowDays > 0
      ? windowDays : this.INVENTORY_BURN_WINDOW_DAYS;
    const out = new Map();
    const endMs = Date.parse(String(todayISO) + "T00:00:00");
    if (!Number.isFinite(endMs)) return out;
    // Window start = (days - 1) days before today, inclusive of today → `days` days.
    const startMs = endMs - (days - 1) * TIMEOUTS.ONE_DAY_MS;

    for (const p of this._pagesByTag(dv, "type/cannabis-dose-log")) {
      const d = this._pageDateISO(p);
      if (!d) continue;
      const ms = Date.parse(d + "T00:00:00");
      if (!Number.isFinite(ms) || ms < startMs || ms > endMs) continue;
      const product = (p && p.product !== null && p.product !== undefined)
        ? String(p.product).trim() : "";
      if (!product) continue;
      if (!out.has(product)) out.set(product, { gPerDay: 0, mlPerDay: 0 });
      const rec = out.get(product);
      rec.gPerDay += this.cannabisCapContribution(p);
      if (p.route === "oil") {
        const ml = this._asFiniteNumber(p.amount_ml);
        if (ml !== null) rec.mlPerDay += ml;
      }
    }
    // Convert windowed totals → per-day averages.
    for (const rec of out.values()) {
      rec.gPerDay = rec.gPerDay / days;
      rec.mlPerDay = rec.mlPerDay / days;
    }
    return out;
  }

  /**
   * Per-product inventory snapshot: ordered − consumed → remaining, plus daily
   * burn (last INVENTORY_BURN_WINDOW_DAYS), days-of-cover and a re-order flag.
   *
   * Iterates the MAINTAINED prescription (CANNABIS_PRESCRIPTION) — NOT the
   * order-derived product set — so EVERY prescribed product appears, including
   * ones with zero orders (a `deferred` product like Apple Gelato shows ordered 0
   * / remaining 0, still visible). The product's `type` (flower | oil) fixes its
   * unit + floor up-front, so a 0-order product still picks the right unit (an
   * order-inferred unit can't, since it has no orders). The snapshot carries
   * `status` ("active" | "deferred") + an `ordered` flag so the dashboard can
   * label "deferred · not ordered" / "none ordered" without re-deriving.
   *
   * Re-order rule (BOTH conditions OR-ed): a product is flagged when
   *   remaining ≤ floor (10 g flower / 5 ml oil)  OR  daysCover < 7 —
   * but ONLY for `active` products that actually have stock (ordered > 0): a
   * deferred / never-ordered product is at remaining 0 by definition and must not
   * nag a re-order. Divide-by-zero is guarded: no burn → daysCover = Infinity →
   * NOT flagged on cover (only the floor can flag it).
   *
   * @param {Object} dv - Dataview API.
   * @param {string} todayISO - Local-frame reference date "YYYY-MM-DD".
   * NOTE ON PHYSICAL VARIANCE: logged consumption is subject to pharmacy fill
   * tolerance + logging granularity (observed ~0.6g gap on Blackberry CBG:
   * 2.79g logged vs 3.39g physical). The `INVENTORY_PHYSICAL_VARIANCE_G`
   * threshold documents the expected range. Consumers should treat remaining
   * as "remaining ± variance" rather than an exact physical measurement, and
   * `INVENTORY_FLOOR_FLOWER_G` (currently 2g) is set low enough that this
   * variance doesn't trigger false re-order flags.
   *
   * @returns {Map<string, {unit:("g"|"ml"), status:string, ordered:boolean,
   *   orderedG:number, consumedG:number, remainingG:number, orderedMl:number,
   *   consumedMl:number, remainingMl:number, remaining:number, floor:number,
   *   physicalVarianceG:number, dailyBurn:number, daysCover:number,
   *   reorder:boolean}>} product → snapshot,
   *   keyed + ordered by the maintained prescription.
   */
  cannabisRemainingByProduct(dv, todayISO) {
    const ordered = this.cannabisOrderedByProduct(dv);
    const consumed = this.cannabisConsumedByProduct(dv);
    const burn = this.cannabisDailyBurnByProduct(dv, todayISO);

    const out = new Map();
    for (const rx of this.CANNABIS_PRESCRIPTION) {
      const product = rx.product;
      const o = ordered.get(product) || { g: 0, ml: 0 };
      const c = consumed.get(product) || { g: 0, ml: 0 };
      const b = burn.get(product) || { gPerDay: 0, mlPerDay: 0 };

      const remainingG = o.g - c.g;
      const remainingMl = o.ml - c.ml;

      // The prescription's `type` is authoritative for unit + floor — it works
      // even with zero orders (unlike inferring the unit from order records).
      const isOil = rx.type === "oil";
      const unit = isOil ? "ml" : "g";
      const remaining = isOil ? remainingMl : remainingG;
      const dailyBurn = isOil ? b.mlPerDay : b.gPerDay;
      const floor = isOil ? this.INVENTORY_FLOOR_OIL_ML : this.INVENTORY_FLOOR_FLOWER_G;

      // Has this product actually been ordered? (Drives the dashboard label and
      // gates the re-order flag — a never-ordered product never nags.)
      const hasOrders = (o.g > 0 || o.ml > 0);

      // Days of cover — guard divide-by-zero: no burn → Infinity (never flagged
      // on cover, only the floor can flag). Negative/zero remaining → 0 days.
      let daysCover;
      if (!(dailyBurn > 0)) daysCover = Infinity;
      else if (remaining <= 0) daysCover = 0;
      else daysCover = remaining / dailyBurn;

      // Only flag ACTIVE, STOCKED products: a deferred / never-ordered product
      // sits at remaining 0 by definition and must not trigger a re-order nag.
      const reorder = rx.status === "active" && hasOrders &&
        (remaining <= floor || daysCover < this.INVENTORY_DAYS_COVER_MIN);

      out.set(product, {
        unit,
        status: rx.status,
        ordered: hasOrders,
        orderedG: o.g, consumedG: c.g, remainingG,
        orderedMl: o.ml, consumedMl: c.ml, remainingMl,
        remaining, floor, dailyBurn, daysCover, reorder,
        physicalVarianceG: this.INVENTORY_PHYSICAL_VARIANCE_G,
      });
    }
    return out;
  }

  /**
   * Products with at least one ORDER record. HELPER ONLY — this is NO LONGER the
   * source of the inventory dashboard's displayed product set: that is now the
   * maintained CANNABIS_PRESCRIPTION (so prescribed-but-unordered products like a
   * deferred Apple Gelato still show). Retained for any caller that genuinely
   * wants "products with stock activity". Does NOT touch the dose-log product
   * valuesList (which keeps the full menu for ad-hoc logging).
   *
   * @param {Object} dv - Dataview API.
   * @returns {string[]} ordered product names (sorted for stable display).
   */
  cannabisAvailableProducts(dv) {
    const ordered = this.cannabisOrderedByProduct(dv);
    const products = [];
    for (const [product, rec] of ordered.entries()) {
      if ((rec.g > 0 || rec.ml > 0)) products.push(product);
    }
    return products.sort();
  }

  // ---------------------------------------------------------------------------
  // Cannabis dose-entry smart defaults (single source of truth)
  // ---------------------------------------------------------------------------
  //
  // ONE place that maps a chosen product → its habitual route / device / session
  // role, and a device → its habitual temperature pre-select. BOTH capture
  // surfaces consume these so the creation wizard (templates/🌿 Cannabis Dose
  // Log.md) and the post-creation editor (scripts/cannabis-dose-log/view.js)
  // can never drift. Every returned string is the EXACT FileClass valuesList
  // option (Class/Cannabis Dose Log.md) — a near-miss would silently fail to
  // match the suggester / Select field, so do NOT paraphrase these.
  //
  // These are DEFAULTS (pre-selects), never locks — every consumer leaves the
  // user free to override. `null` means "no opinion, ask the user".
  //
  // Pure / static: no dv, no obsidian, no I/O — mobile-safe and callable from a
  // Templater context that has already `await cJS()`-ed TrackerDerive.

  /**
   * The habitual ROUTE for a product, or null when the product doesn't resolve
   * one (so the wizard falls through to asking). SOMAÍ → oil; the flowers and
   * ABV re-vape → flower.
   *
   * @param {string} product - Exact product valuesList option.
   * @returns {("oil"|"flower"|null)} Route, or null to ask.
   */
  cannabisProductRoute(product) {
    const map = {
      "SOMAÍ T10:C10": "oil",
      "Blackberry CBG": "flower",
      "Tangerine Boost": "flower",
      "Apple Gelato": "flower",
      "ABV (re-vape)": "flower",
    };
    const key = (product === null || product === undefined) ? "" : String(product).trim();
    return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
  }

  /**
   * The habitual DEVICE pre-select for a product (exact device valuesList
   * option), or null to ask. SOMAÍ → sublingual; the PAX flowers → PAX Mini;
   * ABV re-vape → S&B Craft+. Apple Gelato is intentionally absent (no entries
   * yet — leave the device to the user).
   *
   * @param {string} product - Exact product valuesList option.
   * @returns {(string|null)} Exact device option, or null to ask.
   */
  cannabisProductDefaultDevice(product) {
    const map = {
      "SOMAÍ T10:C10": "sublingual",
      "Blackberry CBG": "PAX Mini",
      "Tangerine Boost": "PAX Mini",
      "ABV (re-vape)": "S&B Craft+",
    };
    const key = (product === null || product === undefined) ? "" : String(product).trim();
    return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
  }

  /**
   * The `session_role` a product forces, or null. Only "ABV (re-vape)" forces a
   * role — `re-vape` — so its cap contribution is 0g (consistent with
   * cannabisCapContribution). All other products leave session_role to the
   * wizard default (`standalone`) / the user.
   *
   * @param {string} product - Exact product valuesList option.
   * @returns {("re-vape"|null)} Forced session role, or null.
   */
  cannabisProductSessionRole(product) {
    const key = (product === null || product === undefined) ? "" : String(product).trim();
    return key === "ABV (re-vape)" ? "re-vape" : null;
  }

  /**
   * The habitual TEMPERATURE pre-select for a device, or null when the device has
   * no habit default (Volcano = ask; sublingual = no temp). This encodes a DEVICE
   * habit only (no product nuance):
   *   - PAX Mini   → "Green ~193°C"  (a `pax_mode` Select OPTION STRING)
   *   - S&B Craft+ → "175°C"         (a `craft_temp` Select OPTION STRING)
   *   - S&B Crafty → "180°C — basic" (a `crafty_temp` Select OPTION STRING)
   *   - everything else             → null (ask / not applicable)
   *
   * RETURN SHAPE — every device default is now an exact Select `valuesList` option
   * STRING (Class/Cannabis Dose Log.md), including the Crafty: on factory defaults
   * the Crafty exposes 3 fixed levels (Basic/Booster/Super-Boost), so `crafty_temp`
   * is a Select like the Craft+ (no longer a free Number). Both consumers front the
   * returned string in a suggester / write it into the matching Select field:
   *   - templates/🌿 Cannabis Dose Log.md: string → fronted in a suggester via
   *     withDefaultFirst (PAX / Craft+ / Crafty all the same idiom now).
   *   - scripts/cannabis-dose-log/view.js: written straight into the matching
   *     blank temp field (pax_mode / craft_temp / crafty_temp) on a product change.
   * Do NOT paraphrase the string options — a near-miss silently fails to match.
   *
   * @param {string} device - Exact device valuesList option.
   * @returns {(string|null)} Temp default (exact Select option string), or null
   *   when the device has no default.
   */
  cannabisDeviceTempDefault(device) {
    const map = {
      "PAX Mini": "Green ~193°C",
      "S&B Craft+": "175°C",
      "S&B Crafty": "180°C — basic",
    };
    const key = (device === null || device === undefined) ? "" : String(device).trim();
    return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
  }

  // ---------------------------------------------------------------------------
  // Weekly energy trend (State Check `energy`, 0–10) — this week vs prior week
  // ---------------------------------------------------------------------------

  /**
   * Compute the State Check `energy` (0–10) weekly mean for THIS week and the
   * PRIOR week, plus a trend arrow comparing them. This is the same weekly-avg +
   * arrow-vs-prior-week calc the Today board's 🎯 State sensors energy row shows,
   * lifted into ONE shared place so the Power dashboard energy strip can append
   * the arrow without re-deriving week windows.
   *
   * LOCAL-FRAME throughout: week boundaries are built from the LOCAL calendar
   * components of `todayISO` (a "YYYY-MM-DD" string built local-side by the
   * caller — e.g. td.todayISO()), Monday-start (mirrors the Today board). Every
   * page date is resolved via _pageDateISO (local, file.day-based). No
   * toISOString, so BST never drifts the window.
   *
   * Averages EVERY numeric `energy` reading in each window (a day can hold
   * several checks), matching the Today board's avgFieldInRange semantics.
   *
   * Also returns `daysThisWeek` — the count of DISTINCT days in this week's
   * window that carry at least one numeric `energy` reading (the Today board's
   * "N/7 days" coverage figure). This uses a strict `typeof === "number"` check
   * (NOT the string-coerce the averages use), matching the board's inline tally.
   *
   * @param {Object} dv - Dataview API.
   * @param {string} todayISO - Reference date "YYYY-MM-DD" (local-frame).
   * @returns {{ thisAvg:(number|null), lastAvg:(number|null), arrow:string,
   *   comparison:string, daysThisWeek:number }} arrow ∈ {↗,↘,→}; comparison is a
   *   short human label; daysThisWeek is the distinct-days coverage this week.
   */
  weeklyEnergyTrend(dv, todayISO) {
    const m = typeof todayISO === "string" ? todayISO.match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
    if (!m) return { thisAvg: null, lastAvg: null, arrow: "→", comparison: "no data", daysThisWeek: 0 };

    // Local-frame ISO from a Date's calendar fields.
    const localISO = (d) => {
      const y = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return `${y}-${mm}-${dd}`;
    };
    // Monday-start week containing `ref` (JS getDay 0=Sun … 6=Sat).
    const startOfWeekISO = (ref) => {
      const d = new Date(ref.getTime());
      const mondayOffset = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() - mondayOffset);
      return localISO(d);
    };

    const now = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    const weekStartISO = startOfWeekISO(now);
    const lastWeekEnd = new Date(Date.parse(weekStartISO + "T00:00:00") - TIMEOUTS.ONE_DAY_MS);
    const lastWeekEndISO = localISO(lastWeekEnd);
    const lastWeekStartISO = startOfWeekISO(lastWeekEnd);
    const refISO = localISO(now);

    // Mean of every numeric `energy` over [startISO, endISO] inclusive.
    const meanInRange = (startISO, endISO) => {
      const xs = [];
      for (const p of this._pagesByTag(dv, "type/state-check-log")) {
        const d = this._pageDateISO(p);
        if (!d || d < startISO || d > endISO) continue;
        let v = (typeof p.restedness === "number") ? p.restedness : p.energy;
        if (typeof v === "string") { const nn = parseFloat(v); v = Number.isNaN(nn) ? null : nn; }
        if (typeof v === "number" && Number.isFinite(v)) xs.push(v);
      }
      if (!xs.length) return null;
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };

    const thisAvg = meanInRange(weekStartISO, refISO);
    const lastAvg = meanInRange(lastWeekStartISO, lastWeekEndISO);

    // Distinct days THIS week carrying a numeric `energy` reading (coverage,
    // "N/7 days"). Strict numeric check — NOT the parseFloat coerce the averages
    // use — matching the Today board's inline tally exactly.
    const energyDaysThisWeek = new Set();
    for (const p of this._pagesByTag(dv, "type/state-check-log")) {
      const d = this._pageDateISO(p);
      if (d && d >= weekStartISO && d <= refISO &&
          typeof (p.restedness ?? p.energy) === "number" && Number.isFinite(p.restedness ?? p.energy)) {
        energyDaysThisWeek.add(d);
      }
    }
    const daysThisWeek = energyDaysThisWeek.size;

    let arrow = "→";
    let comparison = "no prior data";
    if (thisAvg !== null && lastAvg !== null) {
      const delta = thisAvg - lastAvg;
      if (delta > THRESHOLDS.TREND_DELTA_DERIVE) arrow = "↗";
      else if (delta < -THRESHOLDS.TREND_DELTA_DERIVE) arrow = "↘";
      comparison = `vs ${lastAvg.toFixed(1)} last wk`;
    } else if (lastAvg !== null) {
      comparison = `vs ${lastAvg.toFixed(1)} last wk`;
    }
    return { thisAvg, lastAvg, arrow, comparison, daysThisWeek };
  }

  // ---------------------------------------------------------------------------
  // Required-field derivations (close the "never captured" completion gaps)
  // ---------------------------------------------------------------------------
  //
  // Each helper derives a tracker's required-for-complete field from inputs the
  // wizard ALREADY captures, so the deferred-completion model can PRE-FILL the
  // value (always overridable) instead of leaving it blank forever. Pure / static
  // — no dv, no obsidian, no I/O — mobile-safe and callable from a Templater
  // context that has already `await cJS()`-ed TrackerDerive.

  /**
   * UK alcohol units for a drink = volume(ml) × ABV(%) ÷ 1000.
   *   1 UK unit = 10 ml pure alcohol; ml × (abv/100) gives ml pure alcohol, ÷10
   *   gives units, i.e. (ml × abv) / 1000. Rounded to 1 dp.
   * Returns null when either input is missing / non-numeric, so the caller keeps
   * `units` as a manual override when volume/ABV are blank.
   *
   * Worked example: 175 ml × 12 % ÷ 1000 = 2.1 units.
   *
   * @param {*} volumeMl - Drink volume in millilitres.
   * @param {*} abvPct - Alcohol by volume as a percentage (e.g. 12 for 12 %).
   * @returns {number|null} UK units rounded to 1 dp, or null when inputs missing.
   */
  alcoholUnits(volumeMl, abvPct) {
    const v = this._asFiniteNumber(volumeMl);
    const a = this._asFiniteNumber(abvPct);
    if (v === null || a === null) return null;
    return Math.round(((v * a) / 1000) * 10) / 10;
  }

  /**
   * Standard milligrams of caffeine for a Caffeine Log `source` option. The keys
   * are the EXACT FileClass valuesList options (Class/☕ Caffeine Log.md):
   *   coffee · tea · cola · energy drink · supplement · other
   * Figures are sensible per-serving standards (a mug of brewed coffee ~95 mg; a
   * cup of black tea ~47 mg; a can of cola ~34 mg; a standard energy drink ~80 mg;
   * a caffeine supplement tablet ~100 mg). "other" is unknown → null (ask the
   * user). Unrecognised / blank source → null.
   *
   * @param {*} source - The chosen `source` value (exact valuesList option).
   * @returns {number|null} Estimated mg for one serving, or null to ask.
   */
  caffeineMgForSource(source) {
    const map = {
      "coffee": THRESHOLDS.CAFFEINE_MG_COFFEE_DEFAULT,
      "tea": THRESHOLDS.CAFFEINE_MG_TEA,
      "cola": THRESHOLDS.CAFFEINE_MG_COLA,
      "energy drink": THRESHOLDS.CAFFEINE_MG_ENERGY_DRINK,
      "supplement": THRESHOLDS.CAFFEINE_MG_SUPPLEMENT_DEFAULT,
    };
    const key = (source === null || source === undefined) ? "" : String(source).trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
  }

  /**
   * Metabolic-equivalent (MET) value for an Exercise Log `type` option, scaled by
   * `intensity`. Keys are the EXACT FileClass valuesList options
   * (Class/💪 Exercise Log.md):
   *   walk · run · cycle · gym · swim · yoga · sport · other
   * Base METs are moderate-intensity standards (Compendium of Physical
   * Activities): walk ~3.5, run ~9, cycle ~7, gym/strength ~5, swim ~7, yoga ~2.8,
   * sport ~7, other ~4. The `intensity` option (low/moderate/high) scales the base
   * MET by ×0.75 / ×1 / ×1.25 so a "high" run burns more than a "low" one.
   * Unrecognised type → null (no MET, so no calorie estimate).
   *
   * @param {*} type - Exercise `type` (exact valuesList option).
   * @param {*} intensity - Exercise `intensity` (low/moderate/high), optional.
   * @returns {number|null} Effective MET, or null when type unrecognised.
   */
  exerciseMet(type, intensity) {
    const base = {
      "walk": 3.5,
      "run": 9,
      "cycle": 7,
      "gym": 5,
      "swim": 7,
      "yoga": 2.8,
      "sport": 7,
      "other": 4,
    };
    const tKey = (type === null || type === undefined) ? "" : String(type).trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(base, tKey)) return null;
    const scale = { "low": THRESHOLDS.EXERCISE_MET_LOW, "moderate": THRESHOLDS.EXERCISE_MET_MODERATE, "high": THRESHOLDS.EXERCISE_MET_HIGH };
    const iKey = (intensity === null || intensity === undefined) ? "" : String(intensity).trim().toLowerCase();
    const factor = Object.prototype.hasOwnProperty.call(scale, iKey) ? scale[iKey] : 1;
    return base[tKey] * factor;
  }

  /**
   * Default bodyweight (kg) for the calorie-burn estimate. The vault does NOT
   * track bodyweight in kilograms anywhere reliable (the 🔥 Daily Burn Tracker's
   * `weight` field is sparse, unit-ambiguous stone), so this is a single named
   * constant the user confirmed: 70 kg ≈ 11 st.
   * Change this one place to retune every calorie-burn estimate.
   *
   * @returns {number} Assumed bodyweight in kg (user-confirmable).
   */
  get DEFAULT_WEIGHT_KG() {
    return THRESHOLDS.DEFAULT_WEIGHT_KG;
  }

  /**
   * Estimated calories burned for an exercise entry:
   *   kcal = MET × weight(kg) × (duration_min / 60)
   * MET comes from exerciseMet(type, intensity); weight defaults to
   * DEFAULT_WEIGHT_KG when no `weight_kg` is supplied (the vault has no reliable
   * kg bodyweight source — see DEFAULT_WEIGHT_KG). Returns a whole number (the
   * FileClass `calories_burned` step is 1) or null when type/duration are missing
   * so the caller keeps `calories_burned` as a manual override.
   *
   * Worked example: a 30 min moderate run → MET 9 × 89 kg × 0.5 h ≈ 401 kcal.
   *
   * @param {Object} args
   * @param {*} args.type - Exercise `type` (exact valuesList option).
   * @param {*} args.duration_min - Duration in minutes.
   * @param {*} args.intensity - Exercise `intensity` (low/moderate/high), optional.
   * @param {*} [args.weight_kg] - Bodyweight in kg; falls back to DEFAULT_WEIGHT_KG.
   * @returns {number|null} Whole-number kcal, or null when type/duration missing.
   */
  exerciseCaloriesBurned(args) {
    const a = args || {};
    const met = this.exerciseMet(a.type, a.intensity);
    const mins = this._asFiniteNumber(a.duration_min);
    if (met === null || mins === null || mins <= 0) return null;
    const weight = this._asFiniteNumber(a.weight_kg);
    const kg = weight !== null && weight > 0 ? weight : this.DEFAULT_WEIGHT_KG;
    return Math.round(met * kg * (mins / 60));
  }

  /**
   * Estimate calories for a Hydration Log entry from its type × volume.
   * Keys are the EXACT FileClass valuesList options (Class/💧 Hydration Log.md):
   *   water · dilute · juice · tea · coffee · milk · soft drink · other
   * Volume labels are resolved via HYDRATION_VOLUMES (sip/glass/mug/bottle/pint).
   * Returns whole-number kcal, or null when type or volume is unrecognised.
   *
   * Follows the same silent-derive pattern as alcoholUnits() — the wizard
   * pre-fills the result and the field stays editable via the Captured table.
   *
   * @param {*} type - Hydration 'type' (exact valuesList option).
   * @param {*} volume - Hydration 'volume' (sip/glass/mug/bottle/pint).
   * @returns {number|null} Whole-number kcal, or null to ask.
   */
  hydrationCaloriesForType(type, volume) {
    const kcalMap = THRESHOLDS.HYDRATION_KCAL_PER_100ML;
    const volMap = THRESHOLDS.HYDRATION_VOLUMES;
    const t = (type === null || type === undefined) ? "" : String(type).trim().toLowerCase();
    const v = (volume === null || volume === undefined) ? "" : String(volume).trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(kcalMap, t)) return null;
    if (!Object.prototype.hasOwnProperty.call(volMap, v)) return null;
    const ml = volMap[v];
    const kcal = (ml / 100) * kcalMap[t];
    return Math.round(kcal);
  }

  /**
   * Coerce a value to a finite number, or null. Accepts numbers and numeric
   * strings ("12", "2.5"); blank / non-numeric → null. Shared guard for the
   * required-field derivations above (wizard prompts hand back strings).
   *
   * @param {*} v - Candidate value.
   * @returns {number|null} Finite number, or null.
   */
  _asFiniteNumber(v) {
    if (v === null || v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : parseFloat(String(v).trim());
    return Number.isFinite(n) ? n : null;
  }
}
