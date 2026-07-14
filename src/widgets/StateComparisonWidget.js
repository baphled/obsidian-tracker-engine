// @ts-check
/**
 * StateComparisonWidget — manual vs inferred daily-state comparison table.
 *
 * Builds a pure-DOM HTML table into the passed `container` (mountable
 * anywhere — same approach as renderIncompleteLogs). Below the table: an
 * agreement summary (within ±1 on N of M shared days) + one neutral factual
 * line on any visible pattern. Low data → a "_need more days_" gate.
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 * @module
 */

import { TIMEOUTS } from "../constants/timeouts.js";

export class StateComparisonWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.derive  — TrackerDerive-like (has inferDailyState)
   * @param {Object} deps.queries — TrackerQueries-like (has safePagesByTag)
   * @param {Object} deps.dates   — TrackerDates-like (has pageDateISO, parseLeadingNum, todayISO)
   */
  constructor(deps) {
    /** @private */ this._derive = deps.derive;
    /** @private */ this._queries = deps.queries;
    /** @private */ this._dates = deps.dates;
  }

  async render(dv, container, opts) {
    opts = opts || {};
    const tderive = this._derive;
    const tq = this._queries;
    const td = this._dates;

    const days = (opts && opts.days) || 14;
    // Local-frame day window (oldest-first ISO strings). pageDateISO keys each
    // log by its LOCAL calendar date (Dataview's file.day is local), so the
    // window MUST be built in that same local frame or it would drop the user's
    // LOCAL "today" at a tz boundary (e.g. BST/UTC+1) — dropping today's manual
    // State Check rating from the comparison while inferred (also windowed)
    // still shows past days, i.e. "manual missing". Built locally here via
    // localDayISO below. (TrackerDates' own helpers are already local-frame,
    // but this widget keeps its own formatter to stay self-contained.)
    const localDayISO = (dt) => {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, "0");
      const day = String(dt.getDate()).padStart(2, "0");
      return y + "-" + m + "-" + day;
    };
    const dayList = [];
    const anchor = new Date();
    anchor.setHours(0, 0, 0, 0); // local midnight today
    for (let i = days - 1; i >= 0; i--) {
      dayList.push(localDayISO(new Date(anchor.getTime() - i * TIMEOUTS.ONE_DAY_MS)));
    }

    // ----- Manual state per day -----
    // State-check `state` (last reading of the day wins). Parse "N — label".
    // Per-section try/catch: if the cached query or parse throws, the manual
    // column degrades to empty rather than blanking the whole widget (matches
    // the isolation in today-board/day-overview/insights). NB OOM is not a
    // catchable throw — this is correctness/graceful-degradation only.
    const manualByDate = new Map(); // date → 0-5 int
    const manualLabel = new Map();  // date → scale word (e.g. "calm")
    const manualSource = new Map(); // date → "state-check" (sole source since 2.4)
    try {
      for (const p of tq.safePagesByTag(dv, "#type/state-check-log")) {
        const d = td.pageDateISO(p);
        if (!d) continue;
        const n = td.parseLeadingNum(p.state);
        if (n === null) continue;
        // Last entry of the day wins (query order is roughly chronological).
        manualByDate.set(d, n);
        // Strip the leading "N — " prefix to keep the scale word (dash-type agnostic).
        manualLabel.set(d, String(p.state).replace(/^\s*\d+\s*[—–-]\s*/, "").trim());
        manualSource.set(d, "state-check");
      }
    } catch (err) {
      console.error("[state-comparison] manual-state read failed:", err);
    }

    // ----- Inferred state per day -----
    let inferredByDate = new Map(); // Map<date,{score,label,signals}>
    try {
      inferredByDate = tderive.inferDailyState(dv, dayList) || new Map();
    } catch (err) {
      console.error("[state-comparison] inferDailyState failed:", err);
    }

    // ----- Rows: any day with EITHER a manual OR an inferred state -----
    const rows = [];
    let bothCount = 0;
    let agreeCount = 0;      // |Δ| ≤ 1 among shared days
    let inferHigherOnReg = 0; // inferred > manual on a day carrying a regulation signal
    let regDays = 0;          // shared days carrying a regulation signal
    for (let i = dayList.length - 1; i >= 0; i--) { // newest-first display
      const d = dayList[i];
      const hasManual = manualByDate.has(d);
      const inf = inferredByDate.get(d);
      const hasInferred = !!inf;
      if (!hasManual && !hasInferred) continue;

      const manual = hasManual ? manualByDate.get(d) : null;
      const manualLbl = hasManual ? manualLabel.get(d) : "";
      const inferred = hasInferred ? inf.score : null;
      const inferredLbl = hasInferred ? (inf.label || "") : "";
      const signals = hasInferred ? inf.signals : [];
      const topSignal = signals.length ? signals[0] : "";

      let delta = null;
      if (hasManual && hasInferred) {
        delta = Math.abs(manual - inferred);
        bothCount++;
        if (delta <= 1) agreeCount++;
        const carriesReg = signals.some((s) => s.startsWith("regulation"));
        if (carriesReg) {
          regDays++;
          if (inferred > manual) inferHigherOnReg++;
        }
      }
      rows.push({ date: d, manual, manualLbl, inferred, inferredLbl, delta, topSignal });
    }

    // ----- Low-data gate -----
    if (rows.length === 0) {
      const p = document.createElement("p");
      p.textContent = "Need more days with both manual + inferred to compare.";
      p.style.cssText = "opacity: 0.7; font-style: italic; margin: 8px 0;";
      container.appendChild(p);
      return;
    }

    // ----- Intro / transparency line -----
    const intro = document.createElement("div");
    intro.style.cssText = "font-size: 0.85em; opacity: 0.75; margin: 0 0 8px 0;";
    intro.textContent = "Inferred state is a tunable estimate derived from the day's logs (regulation events, panic, sleep, energy, somatic intensity, dose intent) — shown alongside your manual rating so you can judge whether it tracks reality. Last " + days + " days.";
    container.appendChild(intro);

    // ----- Comparison table + summary (isolated) -----
    // Per-section try/catch so a DOM/render failure here surfaces one line and
    // can't blank the whole widget. (Correctness/graceful-degradation — OOM is
    // not catchable.)
    try {
    const table = document.createElement("table");
    table.style.cssText = "width: 100%; border-collapse: collapse; font-size: 0.9em;";
    const thead = document.createElement("thead");
    const htr = document.createElement("tr");
    for (const h of ["Date", "Manual", "Inferred", "Δ", "Top signal"]) {
      const th = document.createElement("th");
      th.textContent = h;
      th.style.cssText = "text-align: left; padding: 4px 8px; border-bottom: 2px solid var(--background-modifier-border); opacity: 0.7; font-size: 0.85em; text-transform: uppercase; letter-spacing: 0.05em;";
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (const r of rows) {
      const tr = document.createElement("tr");
      tr.style.cssText = "border-bottom: 1px solid var(--background-modifier-border);";

      const cell = (text, extra) => {
        const cd = document.createElement("td");
        cd.textContent = text;
        cd.style.cssText = "padding: 4px 8px;" + (extra || "");
        return cd;
      };

      tr.appendChild(cell(r.date, "white-space: nowrap; font-family: var(--font-monospace, monospace); opacity: 0.85;"));
      tr.appendChild(cell(r.manual !== null ? (r.manualLbl ? r.manual + " · " + r.manualLbl : String(r.manual)) : "—", "text-align: left;"));
      tr.appendChild(cell(r.inferred !== null ? (r.inferredLbl ? r.inferred + " · " + r.inferredLbl : String(r.inferred)) : "—", "text-align: left;"));
      // Δ — highlight disagreement (> 1) softly so big gaps are scannable.
      const deltaCell = cell(r.delta !== null ? String(r.delta) : "—",
        r.delta !== null && r.delta > 1 ? "opacity: 0.95; font-weight: 600;" : "opacity: 0.7;");
      tr.appendChild(deltaCell);
      tr.appendChild(cell(r.topSignal || "—", "opacity: 0.75;"));

      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    container.appendChild(table);

    // ----- Agreement summary + one neutral pattern line -----
    const summary = document.createElement("div");
    summary.style.cssText = "margin: 10px 0 2px 0; font-size: 0.9em;";
    if (bothCount === 0) {
      summary.textContent = "No days yet have BOTH a manual and an inferred state — log a 📊 State Check on a day that already has other logs to start comparing.";
      summary.style.opacity = "0.75";
      summary.style.fontStyle = "italic";
    } else {
      summary.textContent = "Manual and inferred agree within ±1 on " + agreeCount + " of " + bothCount + " day" + (bothCount === 1 ? "" : "s") + " where both exist.";
    }
    container.appendChild(summary);

    // Neutral, factual pattern note — only when there is something concrete to say.
    if (bothCount > 0) {
      const note = document.createElement("div");
      note.style.cssText = "margin: 2px 0 0 0; font-size: 0.85em; opacity: 0.7;";
      if (regDays >= 2 && inferHigherOnReg >= Math.ceil(regDays / 2)) {
        note.textContent = "Inference reads higher than your manual rating on " + inferHigherOnReg + " of " + regDays + " regulation-event day" + (regDays === 1 ? "" : "s") + ".";
      } else {
        const disagree = bothCount - agreeCount;
        note.textContent = disagree === 0
          ? "Inference and your manual rating line up across every shared day so far."
          : "They differ by more than 1 on " + disagree + " of " + bothCount + " shared day" + (bothCount === 1 ? "" : "s") + ".";
      }
      container.appendChild(note);
    }
    } catch (err) {
      console.error("[state-comparison] table/summary render failed:", err);
      const p = document.createElement("p");
      p.textContent = "⚠ State comparison table unavailable: " + (err && err.message ? err.message : String(err));
      p.style.cssText = "color: var(--text-error); font-size: 0.9em; margin: 6px 0;";
      container.appendChild(p);
    }
  }
}
