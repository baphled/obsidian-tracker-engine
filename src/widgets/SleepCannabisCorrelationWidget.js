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
   * @param {Object} deps.correlations — TrackerCorrelations-like (has correlate)
   * @param {Object} deps.dates — TrackerDates-like (has lastNDays, todayISO)
   */
  constructor(deps) {
    /** @private */ this._correlations = deps.correlations;
    /** @private */ this._dates = deps.dates;
  }

  async render(dv, container, opts) {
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
      dv.paragraph("⚠ _Sleep × Cannabis unavailable: " + (err && err.message ? err.message : String(err)) + "_");
      return;
    }

    // Check minimum data threshold
    const minDataPoints = 5;
    if (stats.pairedCannabisWithSleep < minDataPoints) {
      dv.paragraph("_Not enough paired cannabis+sleep data yet — " + stats.pairedCannabisWithSleep + "/" + minDataPoints + " nights with both entries in the last " + days + " days._");
      return;
    }

    try {
      if (mode === "compact") {
        this._renderCompact(dv, stats, days);
      } else if (mode === "detailed") {
        this._renderDetailed(dv, container, rows, stats, days);
      }
    } catch (err) {
      console.error("[sleep-cannabis] render failed:", err);
      dv.paragraph("⚠ _Sleep × Cannabis render failed: " + (err && err.message ? err.message : String(err)) + "_");
    }
  }

  _renderCompact(dv, stats, days) {
    const fmtNum = (n, digits) => {
      if (n === null || Number.isNaN(n)) return "—";
      return Number.isFinite(n) ? n.toFixed(digits) : "—";
    };

    const cannabisDays = stats.cannabisDayCount;
    const nonCannabisDays = stats.nonCannabisDayCount;
    const avgSleepCannabis = stats.avgSleepAfterCannabis;
    const avgSleepNoCannabis = stats.avgSleepAfterNoCannabis;

    dv.paragraph("**Sleep × Cannabis (" + days + "d)**: " + cannabisDays + " cannabis days (avg " + fmtNum(avgSleepCannabis, 1) + "h sleep), " + nonCannabisDays + " cannabis-free days (avg " + fmtNum(avgSleepNoCannabis, 1) + "h sleep).");

    // Delta and interpretation
    if (avgSleepCannabis !== null && avgSleepNoCannabis !== null) {
      const delta = avgSleepCannabis - avgSleepNoCannabis;
      const direction = delta > 0.3 ? "+" : delta < -0.3 ? "−" : "~";
      const absValue = Math.abs(delta).toFixed(1);
      dv.paragraph(direction + " **Sleep differential**: " + absValue + "h (cannabis nights " + (delta > 0 ? "longer" : delta < 0 ? "shorter" : "equal") + ").");
    }
  }

  _renderDetailed(dv, container, rows, stats, days) {
    const fmtNum = (n, digits) => {
      if (n === null || Number.isNaN(n)) return "—";
      return Number.isFinite(n) ? n.toFixed(digits) : "—";
    };

    // Header
    dv.header(3, "🛏 Sleep × Cannabis correlation (" + days + "d)");

    // Summary paragraph
    const avgSleepC = stats.avgSleepAfterCannabis;
    const avgSleepN = stats.avgSleepAfterNoCannabis;
    const avgEnergyC = stats.avgEnergyAfterCannabis;
    const avgEnergyN = stats.avgEnergyAfterNoCannabis;

    const summaryLines = [];
    summaryLines.push(
      "**Paired data**: " + stats.pairedCannabisWithSleep + " nights with both cannabis logs and sleep records."
    );

    if (avgSleepC !== null && avgSleepN !== null) {
      const delta = avgSleepC - avgSleepN;
      summaryLines.push(
        "**Sleep duration**: Cannabis nights avg " + fmtNum(avgSleepC, 1) + "h, cannabis-free nights avg " + fmtNum(avgSleepN, 1) + "h. Delta: " + (delta > 0 ? "+" : "") + fmtNum(delta, 1) + "h."
      );
    }

    if (avgEnergyC !== null && avgEnergyN !== null) {
      const energyDelta = avgEnergyC - avgEnergyN;
      summaryLines.push(
        "**Next-day energy**: After cannabis " + fmtNum(avgEnergyC, 1) + "/5, after rest " + fmtNum(avgEnergyN, 1) + "/5. Delta: " + (energyDelta > 0 ? "+" : "") + fmtNum(energyDelta, 1) + "."
      );
    }

    for (const line of summaryLines) {
      dv.paragraph(line);
    }

    // Table
    dv.header(4, "Cannabis days with sleep data");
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
        ["Date", "Dose (g/ml)", "Sessions", "Sleep (h)", "Next sleep (h)", "Next energy"],
        tableRows
      );
    }

    // Rule-based observations
    dv.header(4, "Observations");
    const observations = this._computeObservations(stats, days);
    if (observations.length) {
      dv.list(observations);
    } else {
      dv.paragraph("_No clear sleep-cannabis pattern detected in this window._");
    }
  }

  _computeObservations(stats, days) {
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
          "Sleep duration trending longer on cannabis nights (" + fmtNum(avgC, 1) + "h vs " + fmtNum(avgN, 1) + "h, +" + fmtNum(delta, 1) + "h) — may reflect sedative profile or CBN-forward products."
        );
      } else if (delta < -0.5) {
        obs.push(
          "Sleep duration trending shorter on cannabis nights (" + fmtNum(avgC, 1) + "h vs " + fmtNum(avgN, 1) + "h, " + fmtNum(delta, 1) + "h) — consider REM suppression or earlier morning wake pattern."
        );
      }
    }

    // O2: Energy penalty (next-day grogginess)
    if (energyC !== null && energyN !== null) {
      const energyDelta = energyC - energyN;
      if (energyDelta < -0.5) {
        obs.push(
          "Next-day energy lower after cannabis (" + fmtNum(energyC, 1) + "/5 vs " + fmtNum(energyN, 1) + "/5, " + fmtNum(energyDelta, 1) + ") — grogginess or residual sedation signal."
        );
      }
    }

    // O3: No clear pattern
    if (obs.length === 0) {
      if (avgC !== null && avgN !== null) {
        const delta = Math.abs(avgC - avgN);
        if (delta < 0.5) {
          obs.push("Sleep duration showing minimal variation between cannabis and rest days (delta < 0.5h) — no clear sleep impact yet.");
        }
      }
    }

    return obs;
  }
}
