// @ts-check
/**
 * SleepCannabisCorrelationWidget — sleep-quality impact from cannabis use.
 *
 * Modes:
 *   "compact"  — 3-4 line summary with mean comparison
 *   "detailed" — table + rule-based insights
 * opts: { days: number, mode: "compact"|"detailed" }
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 * @module
 */

export class SleepCannabisCorrelationWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.correlations - TrackerCorrelations-like (has correlate)
   * @param {Object} deps.dates - TrackerDates-like (has lastNDays, todayISO)
   * @param {Object} [deps.i18n] - Localisation adapter
   */
  constructor(deps) {
    /** @private */ this._correlations = deps.correlations;
    /** @private */ this._dates = deps.dates;
    /** @private */ this._i18n = deps.i18n || null;
  }

  async render(dv, container, opts) {
    const ctx = opts || {};
    const t = ctx.i18n.t.bind(ctx.i18n);
    const tc = this._correlations;
    const td = this._dates;

    const days = (opts && opts.days) || 30;
    const mode = (opts && opts.mode) || "compact";
    const daysToCheck = td.lastNDays(days, td.todayISO());

    // Per-section try/catch (matches the isolation in today-board/day-overview/
    // insights): if the correlation engine throws, surface one line rather than
    // blanking the host dashboard. NB OOM is not a catchable throw — this is for
    // correctness/graceful-degradation only.
    let rows, stats;
    try {
      ({ rows, stats } = tc.correlate(dv, daysToCheck));
    } catch (err) {
      console.error("[sleep-cannabis] correlate failed:", err);
      dv.paragraph(t('correlation.render_failed', { message: err && err.message ? err.message : String(err) }));
      return;
    }

    // Check minimum data threshold
    const minDataPoints = 5;
    if (stats.pairedCannabisWithSleep < minDataPoints) {
      dv.paragraph(t('correlation.not_enough_data', { got: stats.pairedCannabisWithSleep, min: minDataPoints, days }));
      return;
    }

    try {
      if (mode === "compact") {
        this._renderCompact(dv, stats, days, t);
      } else if (mode === "detailed") {
        this._renderDetailed(dv, container, rows, stats, days, t);
      }
    } catch (err) {
      console.error("[sleep-cannabis] render failed:", err);
      dv.paragraph(t('correlation.render_failed', { message: err && err.message ? err.message : String(err) }));
    }
  }

  _renderCompact(dv, stats, days, t) {
    const fmtNum = (n, digits) => {
      if (n === null || Number.isNaN(n)) return "—";
      return Number.isFinite(n) ? n.toFixed(digits) : "—";
    };

    const cannabisDays = stats.cannabisDayCount;
    const nonCannabisDays = stats.nonCannabisDayCount;
    const avgSleepCannabis = stats.avgSleepAfterCannabis;
    const avgSleepNoCannabis = stats.avgSleepAfterNoCannabis;

    dv.paragraph(t('correlation.summary_line', { days, cannabis_days: cannabisDays, non_cannabis_days: nonCannabisDays, sleep_cannabis: fmtNum(avgSleepCannabis, 1), sleep_no_cannabis: fmtNum(avgSleepNoCannabis, 1) }));

    // Delta and interpretation
    if (avgSleepCannabis !== null && avgSleepNoCannabis !== null) {
      const delta = avgSleepCannabis - avgSleepNoCannabis;
      const direction = delta > 0.3 ? "+" : delta < -0.3 ? "−" : "~";
      const absValue = Math.abs(delta).toFixed(1);
      dv.paragraph(t('correlation.sleep_differential', { direction, delta: absValue, direction_text: delta > 0 ? "longer" : delta < 0 ? "shorter" : "equal" }));
    }
  }

  _renderDetailed(dv, container, rows, stats, days, t) {
    const fmtNum = (n, digits) => {
      if (n === null || Number.isNaN(n)) return "—";
      return Number.isFinite(n) ? n.toFixed(digits) : "—";
    };

    // Header
    dv.header(3, t('correlation.header', { days }));

    // Summary paragraph
    const avgSleepC = stats.avgSleepAfterCannabis;
    const avgSleepN = stats.avgSleepAfterNoCannabis;
    const avgEnergyC = stats.avgEnergyAfterCannabis;
    const avgEnergyN = stats.avgEnergyAfterNoCannabis;

    const summaryLines = [];
    summaryLines.push(
      t('correlation.paired_data', { count: stats.pairedCannabisWithSleep })
    );

    if (avgSleepC !== null && avgSleepN !== null) {
      const delta = avgSleepC - avgSleepN;
      summaryLines.push(
        t('correlation.sleep_duration_breakdown', { cannabis: fmtNum(avgSleepC, 1), non_cannabis: fmtNum(avgSleepN, 1), delta: (delta > 0 ? "+" : "") + fmtNum(delta, 1) })
      );
    }

    if (avgEnergyC !== null && avgEnergyN !== null) {
      const energyDelta = avgEnergyC - avgEnergyN;
      summaryLines.push(
        t('correlation.next_day_energy', { cannabis: fmtNum(avgEnergyC, 1), non_cannabis: fmtNum(avgEnergyN, 1), delta: (energyDelta > 0 ? "+" : "") + fmtNum(energyDelta, 1) })
      );
    }

    for (const line of summaryLines) {
      dv.paragraph(line);
    }

    // Table
    dv.header(4, t('correlation.table_dose'));
    if (rows.length) {
      const tableRows = rows.map((r) => [
        r.dateISO,
        fmtNum(r.cannabisG, 1) + "g / " + fmtNum(r.cannabisMl, 1) + "ml",
        r.cannabisSessions,
        fmtNum(r.sleepThatNight_h, 1),
        fmtNum(r.sleepNextNight_h, 1),
        fmtNum(r.energyNextDay, 0)
      ]);
      dv.table(
        [t('correlation.table_date'), t('correlation.table_dose'), t('correlation.table_sessions'), t('correlation.table_sleep'), t('correlation.table_next_sleep'), t('correlation.table_next_energy')],
        tableRows
      );
    }

    // Rule-based observations
    dv.header(4, t('correlation.observations_heading'));
    const observations = this._computeObservations(stats, days, t);
    if (observations.length) {
      dv.list(observations);
    } else {
      dv.paragraph("_No clear sleep-cannabis pattern detected in this window._");
    }
  }

  _computeObservations(stats, days, t) {
    const obs = [];
    const fmtNum = (n, digits) => {
      if (n === null || Number.isNaN(n)) return "—";
      return Number.isFinite(n) ? n.toFixed(1) : "—";
    };

    const avgC = stats.avgSleepAfterCannabis;
    const avgN = stats.avgSleepAfterNoCannabis;
    const energyC = stats.avgEnergyAfterCannabis;
    const energyN = stats.avgEnergyAfterNoCannabis;

    // O1: Sleep benefit (cannabis nights longer)
    if (avgC !== null && avgN !== null) {
      const delta = avgC - avgN;
      if (delta > 0.5) {
        obs.push(
          t('correlation.observation_trend_longer', { cannabis: fmtNum(avgC, 1), non_cannabis: fmtNum(avgN, 1), delta: "+" + fmtNum(delta, 1) })
        );
      } else if (delta < -0.5) {
        obs.push(
          t('correlation.observation_trend_shorter', { cannabis: fmtNum(avgC, 1), non_cannabis: fmtNum(avgN, 1), delta: fmtNum(delta, 1) })
        );
      }
    }

    // O2: Energy penalty (next-day grogginess)
    if (energyC !== null && energyN !== null) {
      const energyDelta = energyC - energyN;
      if (energyDelta < -0.5) {
        obs.push(
          t('correlation.observation_energy_lower', { cannabis: fmtNum(energyC, 1), non_cannabis: fmtNum(energyN, 1), delta: fmtNum(energyDelta, 1) })
        );
      }
    }

    // O3: No clear pattern
    if (obs.length === 0) {
      if (avgC !== null && avgN !== null) {
        const delta = Math.abs(avgC - avgN);
        if (delta < 0.5) {
          obs.push(t('correlation.observation_minimal_variation'));
        }
      }
    }

    return obs;
  }
}
