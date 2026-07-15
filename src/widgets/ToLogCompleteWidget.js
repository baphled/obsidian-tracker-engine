// @ts-nocheck
/**
 * ToLogCompleteWidget — time-aware "what do I need to deal with right now?" board.
 *
 * Two sections: "Due now" (phase-aware tracker expectations) and "Incomplete"
 * (delegates to IncompleteLogsWidget). Constructor injection for all deps.
 *
 * British English throughout.
 * @module
 */

import { TAGS } from "../constants/tags.js";
import { THRESHOLDS } from "../constants/thresholds.js";

import { TIMEOUTS } from "../constants/timeouts.js";

export class ToLogCompleteWidget {
  /**
     * @param {Object} deps
     * @param {Object} deps.queries - TrackerQueries-like (has safePagesByTag(dv, tag))
     * @param {Object} deps.dates - TrackerDates-like (has pageDateISO(page))
     * @param {Object} deps.widgetLoader - WidgetLoader-like (has load(name))
     * @param {Object} [deps.app] - optional app-like (has workspace.openLinkText)
     * @param {Object} [deps.i18n] - LocalisationAdapter instance
   */
  constructor(deps) {
    /** @private */ this._queries = deps.queries;
    /** @private */ this._dates = deps.dates;
    /** @private */ this._widgetLoader = deps.widgetLoader;
    /** @private */ this._app = deps.app || (typeof globalThis !== "undefined" ? globalThis.app : null);
    /** @private */ this._i18n = deps.i18n || null;
  }

  /**
   * Render the widget into the given container.
   *
   * @param {Object} dv — Dataview API
   * @param {HTMLElement} container
   * @param {Object} [opts]
   */
  async render(dv, container, opts = {}) {
    opts = opts || {};
    const i18n = opts.i18n || this._i18n;
    const t = i18n && typeof i18n.t === 'function' ? i18n.t.bind(i18n) : (k) => k;
    const tq = this._queries;
    const td = this._dates;

    // Local-time today/yesterday — matches renderHighlights (avoids the UTC
    // drift of td.todayISO()).
    const localISO = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };
    const now = new Date();
    const todayISO = localISO(now);
     const yesterdayISO = localISO(new Date(now.getTime() - TIMEOUTS.ONE_DAY_MS));

    // Build a Set of logged ISO dates for a page list (via pageDateISO).
    const dayISOSet = (pages) => {
      const s = new Set();
      for (const p of pages) {
        const iso = td.pageDateISO(p);
        if (iso) s.add(iso);
      }
      return s;
    };

    // Sleep logs cover the night BEFORE you wake, so "done" checks yesterday.
    const isLogged = (tracker, daysSet) =>
      daysSet.has(tracker.nightBefore ? yesterdayISO : todayISO);

    // Tag-membership helper (entries can carry several #type tags; filter out
    // cross-tagged routine notes exactly as Home/Check-in/Highlights do).
    const hasTag = (p, tag) => {
      const etags = (p.file && (p.file.etags && p.file.etags.values ? p.file.etags.values : p.file.etags)) || [];
      return Array.from(etags).includes(tag);
    };

    // Outer wrapper. Built section-by-section; each section guards itself.
    const root = document.createElement("div");
    root.style.cssText = "margin: 8px 0;";

    // A small "⚠ … unavailable" line — used by each section's catch so a
    // single failing section degrades gracefully instead of blanking out.
    const sectionFail = (name, err) => {
      console.error(`[to-log-complete:${name}]`, err);
      const div = document.createElement("div");
      div.textContent = t('to_log_complete.widget_failed', { name });
      div.style.cssText = "margin: 6px 0; opacity: 0.6; font-size: 0.85em; font-style: italic;";
      root.appendChild(div);
    };

    // ═══ 1. Due now ═══════════════════════════════════════════════════════
    try {
      // Mirror Check-in's getPhase boundaries exactly.
      const hour = now.getHours();
      const minute = now.getMinutes();
      let phase = "night";
      if (hour >= 5 && hour < 12) phase = "morning";
      else       if (hour >= THRESHOLDS.PHASE_DAY_HOUR && hour < THRESHOLDS.PHASE_EVENING_HOUR) phase = "day";
      else if ((hour >= THRESHOLDS.PHASE_EVENING_HOUR && hour < THRESHOLDS.PHASE_NIGHT_HOUR) || (hour === THRESHOLDS.PHASE_NIGHT_HOUR && minute < 30)) phase = "evening";

      // Tracker definitions — resolved page sets, with cross-tag filtering
      // matching the rest of the dashboard. nightBefore shifts the "logged?"
      // check to yesterday (sleep). optional rows are surfaced as a softer
      // nudge rather than a hard "due" item.
      const sleepPages = tq.safePagesByTag(dv, TAGS.SLEEP).filter((p) => !hasTag(p, TAGS.NIGHT_ROUTINE));
      const morningPages = tq.safePagesByTag(dv, TAGS.MORNING_ROUTINE);
      const stateCheckPages = tq.safePagesByTag(dv, TAGS.STATE_CHECK);
      const windDownPages = tq.safePagesByTag(dv, TAGS.NIGHT_ROUTINE);
      const restorationPages = tq.safePagesByTag(dv, TAGS.ENERGY_RESTORATION);

      // Daily Energy retired (May 2026) — the 📊 State Check now carries the
      // morning/day energy reading, so it takes Daily Energy's slots in the
      // phase expectations below.
      const TR = {
        sleep:       { label: t('to_log_complete.phase.sleep'),             pages: sleepPages,       nightBefore: true },
        morning:     { label: t('to_log_complete.phase.morning_routine'),   pages: morningPages },
        stateCheck:  { label: t('to_log_complete.phase.state_check'),       pages: stateCheckPages },
        windDown:    { label: t('to_log_complete.phase.wind_down'),         pages: windDownPages },
        restoration: { label: t('to_log_complete.phase.energy_restoration'), pages: restorationPages },
      };

      // Phase → expected trackers (intent mirrors Check-in PHASE_CONFIG). The
      // State Check stands in for the retired Daily Energy in the morning/day
      // energy slots.
      const PHASE_EXPECTED = {
        morning: ["sleep", "morning", "stateCheck"],
        day:     ["stateCheck"],
        evening: ["windDown", "restoration"],
        night:   ["windDown"],
      };
      const PHASE_META = {
        morning: { emoji: "☀️", label: "Morning" },
        day:     { emoji: "🌤", label: "Day" },
        evening: { emoji: "🌆", label: "Evening" },
        night:   { emoji: "🌙", label: "Night" },
      };

      const expectedKeys = PHASE_EXPECTED[phase] || [];
      const meta = PHASE_META[phase];

      // Split into hard "due" (required this phase + not logged) and soft
      // "optional" nudges (e.g. State Check during the day).
      const due = [];
      const optional = [];
      for (const key of expectedKeys) {
        const t = TR[key];
        if (!t) continue;
        const done = isLogged(t, dayISOSet(t.pages));
        if (done) continue;
        if (t.optional) optional.push(t);
        else due.push(t);
      }

      // Card shell.
      const card = document.createElement("div");
      card.style.cssText = "margin: 8px 0; padding: 8px 12px; border-radius: 6px; background: var(--background-secondary); border-left: 3px solid var(--text-accent);";

      const head = document.createElement("div");
      head.style.cssText = "font-weight: 600; margin-bottom: 4px; font-size: 0.9em;";
      head.textContent = t('to_log_complete.due_now', { emoji: meta.emoji, label: meta.label });
      card.appendChild(head);

      if (due.length === 0 && optional.length === 0) {
        const ok = document.createElement("div");
        ok.style.cssText = "font-size: 0.9em; opacity: 0.85;";
        ok.textContent = phase === "night"
          ? t('to_log_complete.nothing_due_night')
          : t('to_log_complete.nothing_due');
        card.appendChild(ok);
      } else {
        // Each due tracker: a row with its emoji + label + a Quick-Log hint
        // that opens the Check-in Dashboard (the canonical capture surface).
        for (const tr of due) {
          const row = document.createElement("div");
          row.style.cssText = "display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; padding: 2px 0; font-size: 0.9em;";

          const lbl = document.createElement("span");
          lbl.textContent = tr.label;
          row.appendChild(lbl);

          const hint = document.createElement("a");
          hint.textContent = tr.nightBefore ? t('to_log_complete.log_last_night') : t('to_log_complete.log_now');
          hint.href = "#";
          hint.title = t('to_log_complete.open_checkin');
          hint.style.cssText = "text-decoration: underline; cursor: pointer; opacity: 0.85;";
          hint.onclick = async (e) => {
            e.preventDefault();
            const appRef = this._app;
            if (appRef && appRef.workspace) {
              await appRef.workspace.openLinkText("🧭 Check-in Dashboard", "", false);
            }
          };
          row.appendChild(hint);
          card.appendChild(row);
        }

        // Optional nudges rendered softer, beneath the hard-due rows.
        for (const tr of optional) {
          const row = document.createElement("div");
          row.style.cssText = "display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; padding: 2px 0; font-size: 0.85em; opacity: 0.7;";
          const lbl = document.createElement("span");
          lbl.textContent = `${tr.label} ${t('to_log_complete.optional')}`;
          row.appendChild(lbl);
          card.appendChild(row);
        }
      }
      root.appendChild(card);
    } catch (err) {
      sectionFail("Due now", err);
    }

    // ═══ 2. Incomplete ════════════════════════════════════════════════════
    // Delegate verbatim to the lazy "incomplete-logs" widget (full mode, last
    // 14 days) into its own sub-container. No logic duplicated. That widget
    // already guards itself internally, but we add a section-level try/catch so
    // any failure (including a failed lazy load) degrades to "⚠ … unavailable".
    try {
      const header = document.createElement("div");
      header.style.cssText = "font-weight: 600; margin: 12px 0 4px 0; font-size: 0.9em;";
      header.textContent = t('to_log_complete.incomplete_heading');
      root.appendChild(header);

      const sub = document.createElement("div");
      root.appendChild(sub);
      const incomplete = await this._widgetLoader.load("incomplete-logs");
      if (incomplete) {
        await incomplete.render(dv, sub, { mode: "full", days: 14 });
      } else {
        sectionFail("Incomplete", new Error("incomplete-logs widget failed to load"));
      }
    } catch (err) {
      sectionFail("Incomplete", err);
    }

    container.appendChild(root);
  }
}
