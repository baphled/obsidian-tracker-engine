// @ts-check
/**
 * DayOverviewWidget — single-day cross-tracker overview.
 *
 * Renders a header, cross-tracker timeline, and day summary (sleep, energy,
 * cannabis, calories) for a given ISO date. Constructor injection for all
 * dependencies — no cJS() calls.
 *
 * Migrated from `widgets/day-overview.js` (334 lines).
 *
 * British English throughout.
 * @module
 */

import { TAGS } from "../constants/tags.js";
import { CrossTrackerTimeline } from "../components/CrossTrackerTimeline.js";
import { TimelineWidget } from "./TimelineWidget.js";

export class DayOverviewWidget {
  /**
    * @param {Object} deps
    * @param {Object} deps.queries   - TrackerQueries-like (safePagesByTag)
    * @param {Object} deps.dates     - TrackerDates-like (pageDateISO, timeToMinutes)
    * @param {Object} deps.modals    - TrackerModals-like (pickFrom)
   * @param {Object} deps.files     - TrackerFiles-like (createDatedEntry)
   * @param {Object} deps.derive    - TrackerDerive-like (ACTION_LOG_SPECS)
   * @param {Object} [deps.doseLogReader] - CannabisDoseLogReader-like seam
   * @param {{ notify: (msg: string) => void }} [deps.notify] - Notice-like
   * @param {Object} [deps.i18n] - LocalisationAdapter instance
   */
  constructor(deps) {
    this._queries = deps.queries;
    this._dates = deps.dates;
    this._modals = deps.modals;
    this._files = deps.files;
    this._derive = deps.derive;
    this._doseLogReader = deps.doseLogReader || null;
    this._notify = deps.notify || { notify: () => {} };
    this._i18n = deps.i18n || null;
  }

  /**
   * Render the day-overview for a given ISO date.
   *
   * @param {Object} dv — Dataview API
   * @param {HTMLElement} container
   * @param {string} dateISO — YYYY-MM-DD
   */
  async render(dv, container, dateISO, opts = {}) {
    opts = opts || {};
    // Null-safe i18n: prefer opts-level, fall back to constructor-injected, then identity.
    const i18n = opts.i18n || this._i18n;
    const t = i18n && typeof i18n.t === 'function' ? i18n.t.bind(i18n) : (k) => k;
    const app = globalThis.app;
    const tq = this._queries;
    const td = this._dates;
    const tm = this._modals;
    const tf = this._files;
    const notify = this._notify;

    const root = /** @type {HTMLDivElement} */ (document.createElement("div"));
    root.style.cssText = "margin: 8px 0;";

    const sectionFail = (name, err) => {
      console.error(`[day-overview:${name}]`, err);
      const div = document.createElement("div");
      div.textContent = t('day_overview.section_unavailable', { name });
      div.style.cssText = "margin: 6px 0; opacity: 0.6; font-size: 0.85em; font-style: italic;";
      root.appendChild(div);
    };

    /** @param {any} p */
    const resolveTime = (p, timeField) => {
      const c = p ? p[timeField] : null;
      if (c !== null && c !== undefined) {
        const s = String(c).trim();
        if (/^\d{1,2}:\d{2}/.test(s)) return s.slice(0, 5);
      }
      if (p && p.file && p.file.name) {
        const m = String(p.file.name).match(/(\d{4})\s*$/);
        if (m) return `${m[1].slice(0, 2)}:${m[1].slice(2, 4)}`;
      }
      return null;
    };

    const numOrNull = (v) =>
      (typeof v === "number" && Number.isFinite(v)) ? v : null;
    const cleanStr = (v) =>
      (v === null || v === undefined || String(v).trim() === "") ? null : String(v).trim();

    // ═══ 0. Add a log for this day ════════════════════════════════════════
    try {
      const LOGGABLE = [
        { label: t('day_overview.tracker_names.cannabis'), fileClassName: 'Cannabis Dose Log' },
        { label: t('day_overview.tracker_names.nicotine'), fileClassName: 'Nicotine Log' },
        { label: t('day_overview.tracker_names.caffeine'), fileClassName: 'Caffeine Log' },
        { label: t('day_overview.tracker_names.alcohol'),  fileClassName: 'Alcohol Log' },
        { label: t('day_overview.tracker_names.food'),     fileClassName: 'Food Log' },
        { label: t('day_overview.tracker_names.hydration'), fileClassName: 'Hydration Log' },
        { label: t('day_overview.tracker_names.exercise'), fileClassName: 'Exercise Log' },
        { label: t('day_overview.tracker_names.state_check'), fileClassName: 'State Check' },
      ];
      const byLabel = new Map(LOGGABLE.map((lg) => [lg.label, lg.fileClassName]));

      const addBtn = document.createElement("button");
      addBtn.textContent = t('day_overview.add_log_button');
      addBtn.style.cssText = `
        padding: 8px 16px;
        font-size: 0.95em;
        font-weight: 500;
        background: var(--interactive-accent);
        color: var(--text-on-accent);
        border: none;
        border-radius: 6px;
        cursor: pointer;
        margin: 0 0 10px 0;
      `;
      addBtn.addEventListener("click", async () => {
        try {
          const choice = await tm.pickFrom(
            LOGGABLE.map((lg) => lg.label),
            t('day_overview.add_log_prompt', { date: dateISO }),
          );
          if (!choice) return;
          const fileClassName = byLabel.get(choice);
          if (!fileClassName) {
            notify.notify(t('day_overview.no_template', { choice }));
            return;
          }
          const plugin = /** @type {any} */ (globalThis).TrackerEngine?.plugin;
          if (plugin && typeof plugin.openEntryModal === 'function') {
            plugin.openEntryModal({ fileClassName });
          } else {
            notify.notify(t('day_overview.plugin_unavailable'));
          }
        } catch (err) {
          notify.notify(t('day_overview.add_failed', { error: err && err.message ? err.message : err }));
        }
      });
      root.appendChild(addBtn);
    } catch (err) {
      sectionFail("Add a log", err);
    }

    // ═══ 1. Header ════════════════════════════════════════════════════════
    try {
      let label = dateISO;
      const moment = /** @type {any} */ (globalThis).moment;
      if (moment) {
        const m = moment(dateISO, "YYYY-MM-DD");
        if (m && m.isValid()) label = m.format("dddd D MMMM YYYY");
      } else {
        const ms = Date.parse(dateISO + "T00:00:00");
        if (Number.isFinite(ms)) {
          label = new Date(ms).toLocaleDateString("en-GB", {
            weekday: "long", day: "numeric", month: "long", year: "numeric",
          });
        }
      }
      const h = document.createElement("h3");
      h.textContent = t('day_overview.date_header', { label });
      h.style.cssText = "margin: 0 0 8px 0;";
      root.appendChild(h);
    } catch (err) {
      sectionFail("Header", err);
    }

    // ═══ 2. Visual cross-tracker timeline ════════════════════════════════
    // Uses CrossTrackerTimeline for data gathering and TimelineWidget for
    // visual vertical timeline rendering — grouped by time-of-day periods.
    try {
      /** @type {Array<Object>} */
      const timelineConfigs = [
        // ── Timed trackers only (daily entries shown in day summary) ──
        {
          tag: TAGS.SUPPLEMENT, kind: "supplement", label: "Supplement", icon: "💊",
          timeFields: ["consumed_time"],
          summaryFn: (p) => {
            const supp = cleanStr(p.supplement) || "?";
            const amount = p.amount;
            const unit = cleanStr(p.unit) || "";
            const context = cleanStr(p.context) || "";
            return [supp, amount !== null && amount !== "" ? `${amount}${unit}` : null, context || null]
              .filter(Boolean).join(" · ");
          },
        },
        {
          tag: TAGS.FOOD, kind: "food", label: "Food", icon: "🍞",
          timeFields: ["consumed_time"],
          summaryFn: (p) => {
            const item = cleanStr(p.item) || "?";
            const cal = numOrNull(p.calories_estimated);
            return [item, cal !== null ? `~${cal} cal` : null].filter(Boolean).join(" · ");
          },
        },
        {
          tag: TAGS.HYDRATION, kind: "hydration", label: "Hydration", icon: "💧",
          timeFields: ["consumed_time"],
          summaryFn: (p) => {
            const type = cleanStr(p.type) || "?";
            const vol = cleanStr(p.volume);
            return [type, vol].filter(Boolean).join(" · ");
          },
        },
        {
          tag: TAGS.STATE_CHECK, kind: "state-check", label: "State Check", icon: "📊",
          timeFields: ["check_time"],
          summaryFn: (p) => {
            const state = cleanStr(p.state) || "?";
            const energy = numOrNull(p.energy);
            const parts = [state, energy !== null ? `${energy}/10` : null];
            const trigger = cleanStr(p.trigger);
            if (trigger) parts.push(`trigger: ${trigger}`);
            const mood = cleanStr(p.mood);
            if (mood) parts.push(`mood: ${mood}`);
            return parts.filter(Boolean).join(" · ");
          },
        },
        {
          tag: TAGS.NICOTINE, kind: "nicotine", label: "Nicotine", icon: "🚬",
          timeFields: ["consumed_time"],
          summaryFn: (p) => {
            const amt = cleanStr(p.amount);
            const form = cleanStr(p.form) || "?";
            return [amt ? `${amt}mg` : null, form].filter(Boolean).join(" ");
          },
        },
        {
          tag: TAGS.CAFFEINE, kind: "caffeine", label: "Caffeine", icon: "☕",
          timeFields: ["consumed_time"],
          summaryFn: (p) => {
            const source = cleanStr(p.source) || "?";
            const mg = numOrNull(p.mg_estimated);
            return [source, mg !== null ? `${mg}mg` : null].filter(Boolean).join(" · ");
          },
        },
        {
          tag: TAGS.ALCOHOL, kind: "alcohol", label: "Alcohol", icon: "🍷",
          timeFields: ["consumed_time"],
          summaryFn: (p) => {
            const type = cleanStr(p.type) || "?";
            const units = numOrNull(p.units);
            return [type, units !== null ? `${units} units` : null].filter(Boolean).join(" · ");
          },
        },
        {
          tag: TAGS.EXERCISE, kind: "exercise", label: "Exercise", icon: "💪",
          timeFields: ["exercise_time"],
          summaryFn: (p) => {
            const type = cleanStr(p.type) || "?";
            const dur = numOrNull(p.duration_min);
            return [type, dur !== null ? `${dur} min` : null].filter(Boolean).join(" · ");
          },
        },
      ];

      const ctl = new CrossTrackerTimeline({ queries: tq, dates: td });
      const tly = new TimelineWidget({
        timeline: {
          gatherEvents: (dvArg, todayArg, configs) => {
            const events = ctl.gatherEvents(dvArg, todayArg, configs);
            const cannabisEvents = this._doseLogReader
              ? this._doseLogReader.dayTimelineEvents(dvArg, todayArg)
              : [];
            return events.concat(cannabisEvents).sort((a, b) => a.sortKey - b.sortKey);
          },
        },
        i18n: { t: (key, params) => t(key, params) },
      });

      const heading = document.createElement("div");
      heading.textContent = t('day_overview.timeline_heading');
      heading.style.cssText = "font-weight: 600; margin: 8px 0 4px 0;";
      root.appendChild(heading);

      tly.render(dv, root, dateISO, timelineConfigs);
    } catch (err) {
      sectionFail("Timeline", err);
    }

    // ═══ 3. Compact day summary ══════════════════════════════════════════
    // Quick-reference lines: sleep, energy avg, cannabis, calories.
    try {
      const summary = document.createElement("div");
      const openTitle = t("day_overview.open_title") || "Open this entry";
      const clickableLine = (page, text) => {
        const div = document.createElement("div");
        div.textContent = text;
        div.title = openTitle;
        div.style.cssText = "margin: 3px 0; cursor: pointer;";
        div.addEventListener("click", async (e) => {
          e.preventDefault();
          try {
            await app.workspace.openLinkText(page.file.path, "", false);
          } catch (err) {
            console.error("[day-overview:summary:open]", page?.file?.path, err);
          }
        });
        return div;
      };
      const textLine = (text) => {
        const div = document.createElement("div");
        div.textContent = text;
        div.style.cssText = "margin: 3px 0;";
        return div;
      };
      const addClickRow = (page, text) => summary.appendChild(clickableLine(page, text));
      const addTextRow = (text) => summary.appendChild(textLine(text));
      const pagesForTag = (tag) => tq.safePagesByTag(dv, tag)
        .filter((p) => td.pageDateISO(p) === dateISO);
      const dosePages = this._doseLogReader ? this._doseLogReader.pagesForDate(dv, dateISO) : [];

      try {
        const sleep = pagesForTag(TAGS.SLEEP);
        for (const s of sleep) {
          const hours = numOrNull(s.hours_slept);
          const quality = cleanStr(s.quality);
          const restedness = numOrNull(s.restedness);
          const parts = [hours !== null ? `${hours}h` : null, quality, restedness !== null ? `restedness ${restedness}/5` : null].filter(Boolean);
          const extra = [];
          const mood = cleanStr(s.sleep_mood);
          if (mood) extra.push(`mood: ${mood}`);
          const bedtime = cleanStr(s.bedtime);
          const waketime = cleanStr(s.wake_time);
          if (bedtime) extra.push(`bed ${bedtime}`);
          if (waketime) extra.push(`wake ${waketime}`);
          addClickRow(s, t('day_overview.sleep_line', {
            detail: [...parts, ...extra].length ? [...parts, ...extra].join(" · ") : "logged",
          }));
        }
      } catch (err) { console.error("[day-overview:summary:sleep]", err); }

      try {
        const mr = pagesForTag(TAGS.MORNING_ROUTINE);
        for (const p of mr) {
          const fields = [
            "wake_no_phone", "slow_breaths", "water",
            "brush_teeth", "light_move", "stillness",
            "daylight", "shower",
            "review_priorities", "scan_calendar", "set_intention",
            "music", "connect",
          ];
          const done = fields.filter((f) => p[f] === true);
          const detail = done.length
            ? `${done.length}/${fields.length} items`
            : "no items done";
          addClickRow(p, t('day_overview.morning_routine_line', { detail }));
        }
      } catch (err) { console.error("[day-overview:summary:morning-routine]", err); }

      try {
        const sc = pagesForTag(TAGS.SELFCARE);
        for (const p of sc) {
          const fields = [
            "daylight_10_min", "grounding_breathing", "journaling_reflection",
            "screen_break_30_min", "connected_safe", "feelings_named",
            "rest_without_guilt", "pleasure_activity",
          ];
          const done = fields.filter((f) => p[f] === true);
          const detail = done.length
            ? `${done.length}/${fields.length} items`
            : "no items done";
          addClickRow(p, t('day_overview.self_care_line', { detail }));
        }
      } catch (err) { console.error("[day-overview:summary:self-care]", err); }

      try {
        const wd = pagesForTag(TAGS.NIGHT_ROUTINE);
        for (const p of wd) {
          const fields = [
            "light_tidy", "prep_tomorrow", "regulating_drink",
            "warm_light", "stop_scroll", "calming_input",
            "gentle_move", "breathing", "offload_jot",
            "brush_teeth_wind", "phone_away", "lights_dimmed",
            "comfort_check", "goodnight_cue",
          ];
          const done = fields.filter((f) => p[f] === true);
          const detail = done.length
            ? `${done.length}/${fields.length} items`
            : "no items done";
          addClickRow(p, t('day_overview.wind_down_line', { detail }));
        }
      } catch (err) { console.error("[day-overview:summary:wind-down]", err); }

      try {
        const er = pagesForTag(TAGS.ENERGY_RESTORATION);
        for (const p of er) {
          const parts = [];
          const sleepHours = numOrNull(p.sleep);
          const wakeCap = numOrNull(p.wake_capacity);
          const finalCap = numOrNull(p.final_capacity);
          if (sleepHours !== null) parts.push(`sleep ${sleepHours}h`);
          if (wakeCap !== null) parts.push(`wake ${wakeCap}/10`);
          if (finalCap !== null) parts.push(`final ${finalCap}/10`);
          const stateFlags = ["internal_state_wide", "internal_state_narrow",
            "internal_state_flickering", "internal_state_opaque"];
          const active = stateFlags.filter((f) => p[f] === true);
          if (active.length) {
            parts.push(`state: ${active.map((f) => f.replace(/internal_state_/, "")).join(", ")}`);
          }
          const detail = parts.length ? parts.join(" · ") : "logged";
          addClickRow(p, t('day_overview.energy_restoration_line', { detail }));
        }
      } catch (err) { console.error("[day-overview:summary:energy-restoration]", err); }

      try {
        const checks = pagesForTag(TAGS.STATE_CHECK);
        const energies = checks
          .map((p) => numOrNull(p.energy))
          .filter((n) => n !== null);
        if (energies.length) {
          const mean = energies.reduce((a, b) => a + b, 0) / energies.length;
          const band = mean >= 7 ? "high" : mean >= 4 ? "steady" : "low";
          addTextRow(t('day_overview.energy_line', { band, mean: mean.toFixed(1) }));
        }
      } catch (err) { console.error("[day-overview:summary:energy]", err); }

      try {
        if (dosePages.length) {
          for (const p of dosePages) {
            addClickRow(p, t('day_overview.cannabis_line', { count: 1, detail: this._doseLogReader.describeDose(p) }));
          }
          addTextRow(t('day_overview.cannabis_line', {
            count: dosePages.length,
            detail: this._doseLogReader.daySummaryDetail(dosePages, this._derive),
          }));
        }
      } catch (err) { console.error("[day-overview:summary:cannabis]", err); }

      try {
        let calIn = 0, hadCalIn = false;
        const food = pagesForTag(TAGS.FOOD);
        for (const p of food) {
          const item = cleanStr(p.item) || "?";
          const cal = numOrNull(p.calories_estimated);
          const detail = [item, cal !== null ? `~${cal} cal` : null].filter(Boolean).join(" · ");
          addClickRow(p, `${t('day_overview.tracker_names.food')}: ${detail}`);
          if (cal !== null) { calIn += cal; hadCalIn = true; }
        }

        const hydration = pagesForTag(TAGS.HYDRATION);
        for (const p of hydration) {
          const type = cleanStr(p.type) || "?";
          const volume = cleanStr(p.volume);
          const cal = numOrNull(p.calories_estimated);
          const detail = [type, volume, cal !== null ? `~${cal} cal` : null].filter(Boolean).join(" · ");
          addClickRow(p, `${t('day_overview.tracker_names.hydration')}: ${detail}`);
          if (cal !== null) { calIn += cal; hadCalIn = true; }
        }

        let calOut = 0, hadCalOut = false;
        const exercise = pagesForTag(TAGS.EXERCISE);
        for (const p of exercise) {
          const type = cleanStr(p.type) || "?";
          const dur = numOrNull(p.duration_min);
          const burned = numOrNull(p.calories_burned);
          const detail = [type, dur !== null ? `${dur} min` : null, burned !== null ? `~${burned} cal` : null].filter(Boolean).join(" · ");
          addClickRow(p, `${t('day_overview.tracker_names.exercise')}: ${detail}`);
          if (burned !== null) { calOut += burned; hadCalOut = true; }
        }

        const nicotine = pagesForTag(TAGS.NICOTINE);
        for (const p of nicotine) {
          const amount = cleanStr(p.amount);
          const form = cleanStr(p.form) || "?";
          addClickRow(p, `${t('day_overview.tracker_names.nicotine')}: ${[amount ? `${amount}mg` : null, form].filter(Boolean).join(' ')}`);
        }

        const caffeine = pagesForTag(TAGS.CAFFEINE);
        for (const p of caffeine) {
          const source = cleanStr(p.source) || "?";
          const mg = numOrNull(p.mg_estimated);
          addClickRow(p, `${t('day_overview.tracker_names.caffeine')}: ${[source, mg !== null ? `${mg}mg` : null].filter(Boolean).join(' · ')}`);
        }

        const alcohol = pagesForTag(TAGS.ALCOHOL);
        for (const p of alcohol) {
          const type = cleanStr(p.type) || "?";
          const units = numOrNull(p.units);
          addClickRow(p, `${t('day_overview.tracker_names.alcohol')}: ${[type, units !== null ? `${units} units` : null].filter(Boolean).join(' · ')}`);
        }

        const supplements = pagesForTag(TAGS.SUPPLEMENT);
        for (const p of supplements) {
          const supp = cleanStr(p.supplement) || "?";
          const amount = p.amount;
          const unit = cleanStr(p.unit) || "";
          const context = cleanStr(p.context) || "";
          const detail = [supp, amount !== null && amount !== "" ? `${amount}${unit}` : null, context || null].filter(Boolean).join(" · ");
          addClickRow(p, `💊 Supplement: ${detail}`);
        }

        if (hadCalIn || hadCalOut) {
          const parts = [
            hadCalIn ? `in ~${calIn.toFixed(0)}` : null,
            hadCalOut ? `out ~${calOut.toFixed(0)}` : null,
          ].filter(Boolean);
          addTextRow(t('day_overview.calories_line', { detail: parts.join(" · ") }));
        }
      } catch (err) { console.error("[day-overview:summary:calories]", err); }

      if (summary.childElementCount) {
        const heading = document.createElement("div");
        heading.textContent = "📋 Day summary";
        heading.style.cssText = "font-weight: 600; margin: 12px 0 4px 0;";
        root.appendChild(heading);
        root.appendChild(summary);
      }
    } catch (err) {
      sectionFail("Day summary", err);
    }

    container.appendChild(root);
  }
}
