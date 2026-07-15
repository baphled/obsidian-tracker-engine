// @ts-check
/**
 * ForecastWidget — the "🔮 Forecast" multi-signal projection panel.
 *
 * Four forecast bands, each independently gated and wrapped so one failing band
 * never blanks the panel:
 *   1.  Sleep / energy trend — last 3d vs prior 4-11d hours_slept (+ energy).
 *   1b. Energy trend — State Check `energy` (0–10), logged-preferred daily mean.
 *   2.  Routine-streak risk — Morning + Wind-Down days logged in the last 4.
 *   3.  Stack-pattern drift — % of cannabis doses with nicotine (and caffeine)
 *                             within ±2h this week vs the prior week.
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 * @module
 */

import { TAGS } from "../constants/tags.js";
import { THRESHOLDS } from "../constants/thresholds.js";

export class ForecastWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.derive - TrackerDerive-like (has dateMapNumber, countByDate, presentWithinHours)
   * @param {Object} deps.queries - TrackerQueries-like (has safePagesByTag)
   * @param {Object} deps.dates - TrackerDates-like (has todayISO, daysAgoISO, pageDateISO, parseLeadingNum)
   * @param {Object} [deps.i18n] - Localisation adapter
   */
  constructor(deps) {
    /** @private */ this._derive = deps.derive;
    /** @private */ this._queries = deps.queries;
    /** @private */ this._dates = deps.dates;
    /** @private */ this._i18n = deps.i18n || null;
  }

  async render(dv, container, opts) {
    const ctx = opts || {};
    // Null-safe i18n: fall back to identity (returns the key) when i18n not injected.
    const i18n = ctx.i18n || this._i18n;
    const t = i18n ? i18n.t.bind(i18n) : (k) => k;
    const tderive = this._derive;
    const tq = this._queries;
    const td = this._dates;

    const fmt = (n, digits) =>
      (n === null || n === undefined || Number.isNaN(n) || !Number.isFinite(n))
        ? "—"
        : n.toFixed(digits);

    // Outer card — mirrors renderInsights' shell exactly for visual consistency.
    const root = document.createElement("div");
    root.style.cssText = "margin: 8px 0; padding: 8px 12px; border-radius: 6px; background: var(--background-secondary); border-left: 3px solid var(--text-accent);";

    const head = document.createElement("div");
    head.style.cssText = "font-weight: 600; margin-bottom: 6px; font-size: 0.9em;";
    head.textContent = t('forecast.heading');
    root.appendChild(head);

    let realForecasts = 0; // count of above-threshold (non-gated) forecasts.

    // Render one forecast line. `ready` true → an above-threshold projection;
    // false → a muted "need more days" gate line (still informative, italic).
    const line = (text, ready) => {
      const div = document.createElement("div");
      div.textContent = text;
      div.style.cssText = ready
        ? "margin: 4px 0; font-size: 0.9em;"
        : "margin: 4px 0; font-size: 0.85em; opacity: 0.6; font-style: italic;";
      root.appendChild(div);
      if (ready) realForecasts++;
    };

    // Per-forecast failure line — one forecast failing never blanks the widget.
    const forecastFail = (name, err) => {
      console.error("[forecast:" + name + "]", err);
      const div = document.createElement("div");
      div.textContent = "⚠ " + name + " unavailable";
      div.style.cssText = "margin: 4px 0; font-size: 0.85em; opacity: 0.55; font-style: italic;";
      root.appendChild(div);
    };

    // Mean of a date→number map restricted to a [startISO, endISO] window
    // (inclusive). Returns { avg, n } — avg null when no usable values.
    const windowMean = (map, startISO, endISO) => {
      let sum = 0;
      let n = 0;
      for (const [d, v] of map.entries()) {
        if (d < startISO || d > endISO) continue;
        if (typeof v === "number" && Number.isFinite(v)) { sum += v; n++; }
      }
      return { avg: n > 0 ? sum / n : null, n };
    };

    // ═══ 1. Sleep / energy trend (last 3d vs prior 4-11d) ═════════════════════
    try {
      const MIN_N = 3;
      const DELTA_H = THRESHOLDS.TREND_DELTA_SLEEP;
      const DELTA_ENERGY = THRESHOLDS.TREND_DELTA_ENERGY;
      const todayISO = td.todayISO();
      const recentStart = td.daysAgoISO(2);
      const recentEnd = todayISO;
      const priorStart = td.daysAgoISO(THRESHOLDS.FORECAST_PRIOR_LOOKBACK_DAYS);
      const priorEnd = td.daysAgoISO(3);

      const sleepMap = tderive.dateMapNumber(dv, "type/sleep", "hours_slept", "first");
      const rec = windowMean(sleepMap, recentStart, recentEnd);
      const pri = windowMean(sleepMap, priorStart, priorEnd);

      if (rec.n >= MIN_N && pri.n >= MIN_N && rec.avg !== null && pri.avg !== null) {
        const delta = rec.avg - pri.avg;
        let sleepLine;
        if (delta <= -DELTA_H) {
          sleepLine = t('forecast.sleep_trend_down', { avg: fmt(rec.avg, 1), prior: fmt(pri.avg, 1), recent_n: rec.n, prior_n: pri.n });
        } else if (delta >= DELTA_H) {
          sleepLine = t('forecast.sleep_trend_up', { avg: fmt(rec.avg, 1), prior: fmt(pri.avg, 1), recent_n: rec.n, prior_n: pri.n });
        } else {
          sleepLine = t('forecast.sleep_stable', { avg: fmt(rec.avg, 1), prior: fmt(pri.avg, 1), recent_n: rec.n, prior_n: pri.n });
        }
        line(sleepLine, true);

        // Energy direction, only when both windows have enough readings.
        const energyMap = tderive.dateMapNumber(dv, "type/sleep", "energy", "first");
        const recE = windowMean(energyMap, recentStart, recentEnd);
        const priE = windowMean(energyMap, priorStart, priorEnd);
        if (recE.n >= MIN_N && priE.n >= MIN_N && recE.avg !== null && priE.avg !== null) {
          const dE = recE.avg - priE.avg;
          let energyLine;
        if (dE <= -DELTA_ENERGY) {
          energyLine = t('forecast.energy_trend_down', { avg: fmt(recE.avg, 1), prior: fmt(priE.avg, 1), recent_n: recE.n, prior_n: priE.n });
        } else if (dE >= DELTA_ENERGY) {
          energyLine = t('forecast.energy_trend_up', { avg: fmt(recE.avg, 1), prior: fmt(priE.avg, 1), recent_n: recE.n, prior_n: priE.n });
        } else {
          energyLine = t('forecast.energy_stable', { avg: fmt(recE.avg, 1), prior: fmt(priE.avg, 1), recent_n: recE.n, prior_n: priE.n });
          }
          line(energyLine, true);
        }
      } else {
        const needRec = Math.max(0, MIN_N - rec.n);
        const needPri = Math.max(0, MIN_N - pri.n);
        const need = Math.max(needRec, needPri);
        line(t('forecast.need_more_nights', { need, recent_n: rec.n, prior_n: pri.n, min_n: MIN_N }), false);
      }
    } catch (err) {
      forecastFail("Sleep trend", err);
    }

    // ═══ 1b. Energy trend — State Check `energy` (last 3d vs prior 4-11d) ══════
    try {
      const MIN_DAYS = 3;
      const DELTA_E = THRESHOLDS.TREND_DELTA_ENERGY;
      const todayISO = td.todayISO();
      const recentStart = td.daysAgoISO(2);
      const recentEnd = todayISO;
      const priorStart = td.daysAgoISO(THRESHOLDS.FORECAST_PRIOR_LOOKBACK_DAYS);
      const priorEnd = td.daysAgoISO(3);

      // date → { logged:[nums], recon:[nums] } from State Check energy readings.
      const byDate = new Map();
      const pages = tq.safePagesByTag(dv, TAGS.STATE_CHECK);
      for (const p of pages) {
        const d = td.pageDateISO(p);
        if (!d) continue;
        const v = (typeof p.energy === "number") ? p.energy : td.parseLeadingNum(p.energy);
        if (v === null || !Number.isFinite(v)) continue;
        const src = (p.energy_source ? String(p.energy_source).toLowerCase().trim() : "");
        if (!byDate.has(d)) byDate.set(d, { logged: [], recon: [] });
        const b = byDate.get(d);
        if (src === "reconstructed") b.recon.push(v);
        else b.logged.push(v);
      }

      // Collapse to a single daily mean, logged-preferred.
      const energyMap = new Map();
      const reconOnly = new Set();
      for (const [d, b] of byDate.entries()) {
        const src = b.logged.length ? b.logged : b.recon;
        if (!src.length) continue;
        if (!b.logged.length) reconOnly.add(d);
        energyMap.set(d, src.reduce((a, x) => a + x, 0) / src.length);
      }

      const rec = windowMean(energyMap, recentStart, recentEnd);
      const pri = windowMean(energyMap, priorStart, priorEnd);
      let recReconDays = 0;
      for (const d of reconOnly) if (d >= recentStart && d <= recentEnd) recReconDays++;
      const reconNote = (recReconDays > 0 && recReconDays >= rec.n)
        ? " (reconstructed)"
        : "";

      if (rec.n >= MIN_DAYS && pri.n >= MIN_DAYS && rec.avg !== null && pri.avg !== null) {
        const dE = rec.avg - pri.avg;
        let eLine;
        if (dE <= -DELTA_E) {
          eLine = t('forecast.energy_trend_down', { avg: fmt(rec.avg, 1), prior: fmt(pri.avg, 1), recent_n: rec.n, prior_n: pri.n, reconNote });
        } else if (dE >= DELTA_E) {
          eLine = t('forecast.energy_trend_up', { avg: fmt(rec.avg, 1), prior: fmt(pri.avg, 1), recent_n: rec.n, prior_n: pri.n, reconNote });
        } else {
          eLine = t('forecast.energy_stable', { avg: fmt(rec.avg, 1), prior: fmt(pri.avg, 1), recent_n: rec.n, prior_n: pri.n, reconNote });
        }
        line(eLine, true);
      } else {
        const need = Math.max(MIN_DAYS - rec.n, MIN_DAYS - pri.n, 0);
        line(t('forecast.need_more_days', { need, recent_n: rec.n, prior_n: pri.n, min_n: MIN_DAYS }), false);
      }
    } catch (err) {
      forecastFail("Energy trend", err);
    }

    // ═══ 2. Routine-streak risk (last 4 days) ═════════════════════════════════
    try {
      const WINDOW = 4;
      const startISO = td.daysAgoISO(WINDOW - 1);
      const endISO = td.todayISO();
      const daysInWindow = (map) => {
        let n = 0;
        for (const d of map.keys()) if (d >= startISO && d <= endISO) n++;
        return n;
      };

      const routines = [
        { emoji: "🌞", name: "Morning", tag: "type/morning-routine", unit: "days" },
        { emoji: "🌙", name: "Wind-Down", tag: "type/night-routine", unit: "nights" },
      ];

      let anyRendered = false;
      for (const r of routines) {
        const map = tderive.countByDate(dv, r.tag);
        if (map.size === 0) continue;
        anyRendered = true;
        const logged = daysInWindow(map);
        let rLine;
        if (logged >= WINDOW) {
          rLine = t('forecast.routine_streak', { emoji: r.emoji, name: r.name, logged, window: WINDOW, unit: r.unit });
        } else if (logged <= 1) {
          rLine = t('forecast.routine_slipping', { emoji: r.emoji, name: r.name, logged, window: WINDOW, unit: r.unit });
        } else {
          rLine = t('forecast.routine_partial', { emoji: r.emoji, name: r.name, logged, window: WINDOW, unit: r.unit });
        }
        line(rLine, true);
      }

      if (!anyRendered) {
        line(t('forecast.accumulating'), false);
      }
    } catch (err) {
      forecastFail("Routine-streak risk", err);
    }

    // ═══ 3. Stack-pattern drift (this week vs prior week) ═════════════════════
    try {
      const MIN_DOSES = 3;
      const DRIFT_PP = THRESHOLDS.DRIFT_THRESHOLD_PCT;
      const HALF_WINDOW_H = 2;
      const recentStart = td.daysAgoISO(6);
      const recentEnd = td.todayISO();
      const priorStart = td.daysAgoISO(13);
      const priorEnd = td.daysAgoISO(7);

      const allDoses = tq.safePagesByTag(dv, TAGS.CANNABIS);
      const doseRefISO = (p) => {
        const d = td.pageDateISO(p);
        if (!d) return null;
        const time = (typeof p.dose_time === "string" || typeof p.dose_time === "number")
          ? String(p.dose_time).trim()
          : "";
        return (/^\d{1,2}:\d{2}/.test(time)) ? d + "T" + time.slice(0, 5) : d;
      };
      const inWindow = (p, s, e) => { const d = td.pageDateISO(p); return d && d >= s && d <= e; };

      const presencePct = (s, e, inputTag) => {
        const doses = allDoses.filter((p) => inWindow(p, s, e));
        if (doses.length < MIN_DOSES) return { pct: null, with: 0, total: doses.length };
        let withInput = 0;
        for (const p of doses) {
          const refISO = doseRefISO(p);
          if (refISO && tderive.presentWithinHours(dv, inputTag, refISO, HALF_WINDOW_H, "consumed_time")) {
            withInput++;
          }
        }
        return { pct: Math.round((withInput / doses.length) * 100), with: withInput, total: doses.length };
      };

      const inputs = [
        { label: "Nicotine", emoji: "🚬", tag: "type/nicotine-log" },
        { label: "Caffeine", emoji: "☕", tag: "type/caffeine-log" },
      ];

      let anyDrift = false;
      let gateNote = null;
      for (const inp of inputs) {
        const rec = presencePct(recentStart, recentEnd, inp.tag);
        const pri = presencePct(priorStart, priorEnd, inp.tag);
        if (rec.pct === null || pri.pct === null) {
          if (gateNote === null) {
            const recNeed = Math.max(0, MIN_DOSES - rec.total);
            const priNeed = Math.max(0, MIN_DOSES - pri.total);
            const need = Math.max(recNeed, priNeed);
            gateNote = t('forecast.need_more_days', { need, recent_n: rec.total, prior_n: pri.total, min_n: MIN_DOSES });
          }
          continue;
        }
        anyDrift = true;
        const dpp = rec.pct - pri.pct;
        let dLine;
        if (dpp >= DRIFT_PP) {
          dLine = t('forecast.stack_drift_up', { label: inp.label, recent_pct: rec.pct, recent_with: rec.with, recent_total: rec.total, prior_pct: pri.pct, prior_with: pri.with, prior_total: pri.total });
        } else if (dpp <= -DRIFT_PP) {
          dLine = t('forecast.stack_drift_down', { label: inp.label, recent_pct: rec.pct, recent_with: rec.with, recent_total: rec.total, prior_pct: pri.pct, prior_with: pri.with, prior_total: pri.total });
        } else {
          dLine = t('forecast.stack_drift_steady', { label: inp.label, pct: rec.pct, recent_with: rec.with, recent_total: rec.total, prior_with: pri.with, prior_total: pri.total });
        }
        line(dLine, true);
      }

      if (!anyDrift && gateNote) line(gateNote, false);
    } catch (err) {
      forecastFail("Stack-pattern drift", err);
    }

    // ═══ All-gated nudge ══════════════════════════════════════════════════════
    if (realForecasts === 0) {
      const nudge = document.createElement("div");
      nudge.textContent = t('forecast.accumulating');
      nudge.style.cssText = "margin: 4px 0; font-size: 0.85em; opacity: 0.7; font-style: italic;";
      root.appendChild(nudge);
    }

    container.appendChild(root);
  }
}
