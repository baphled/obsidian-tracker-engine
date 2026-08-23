// @ts-check
/**
 * TodayBoardWidget — phase-adaptive at-a-glance "Today" board.
 *
 * Four grouped widgets from the Check-in Dashboard's "⚡ Today" block, mounted
 * in a phase-driven order (morning/day/evening/night). Constructor injection
 * for all dependencies — no cJS() calls.
 *
 * Migrated from `widgets/today-board.js` (556 lines).
 *
 * British English throughout.
 * @module
 */

import { TAGS } from "../constants/tags.js";
import { PARAMS } from "../constants/params.js";
import { PhaseChecklistWidget } from "./PhaseChecklistWidget.js";
import { ALL_TRACKER_CONFIGS } from "../plugin/settings.js";
import { fileClassNameForTag } from "../plugin/capture/TrackerTypePicker.js";

export class TodayBoardWidget {
  /**
   * @param {Object} deps
 * @param {Object} deps.queries  - TrackerQueries-like
 * @param {Object} deps.dates    - TrackerDates-like
 * @param {Object} deps.derive   - TrackerDerive-like
 * @param {Object} deps.cannabisCapWidget - CannabisCapWidget instance
 * @param {Object} deps.doseLogReader - CannabisDoseLogReader seam
 * @param {Object} [deps.settings] - SettingsStore-like (for allowance cycle)
 * @param {Object} [deps.modals] - TrackerModals-like (for PhaseChecklistWidget)
 * @param {Object} [deps.obsAdapter] - ObsidianAdapter instance (for PhaseChecklistWidget)
 * @param {Object} [deps.fsAdapter] - FileSystemAdapter instance (for PhaseChecklistWidget)
 * @param {Object} [deps.i18n] - LocalisationAdapter instance (for PhaseChecklistWidget)
 * @param {Object} [deps.fileClassReader] - FileClassReader instance (for PhaseChecklistWidget)
   */
  constructor(deps) {
    this._queries = deps.queries;
    this._dates = deps.dates;
    this._derive = deps.derive;
    this._cannabisCap = deps.cannabisCapWidget;
    this._doseLogReader = deps.doseLogReader || (deps.cannabisCapWidget && deps.cannabisCapWidget.doseLogReader) || null;
    this._settings = deps.settings || null;
    this._hiddenFoundations = new Set();

    this._i18n = deps.i18n || null;

    const hasPhaseChecklistDeps = deps.i18n && deps.queries && deps.dates;
    this._phaseChecklist = hasPhaseChecklistDeps
      ? new PhaseChecklistWidget({
          i18n: deps.i18n,
          queries: deps.queries,
          dates: deps.dates,
          modals: deps.modals || null,
          obsAdapter: deps.obsAdapter || null,
          fsAdapter: deps.fsAdapter || null,
          fileClassReader: deps.fileClassReader || null,
        })
      : null;
  }

  /**
   * Render the today board into the container.
   *
 * @param {Object} dv - Dataview API
   * @param {HTMLElement} container
   * @param {Object} [opts]
   */
  async render(dv, container, opts) {
    const tq = this._queries;
    const td = this._dates;
    const tderive = this._derive;
    const app = globalThis.app;
    const CANNABIS_MONTHLY_CAP_FLOWER_G = this._resolveCannabisFlowerCap();
    const allowanceCycleEndDay = this._resolveAllowanceCycleEndDay(opts);

    const now = new Date();
    const todayISO = td.todayISO();
    const yesterdayISO = td.daysAgoISO(1);
    const monthPrefix = todayISO.slice(0, 7);
    const weekStartISO = td.weekStartISO(todayISO);

    const hasTag = (p, tag) => {
      const etags = (p.file && (p.file.etags && p.file.etags.values ? p.file.etags.values : p.file.etags)) || [];
      return Array.from(etags).includes(tag);
    };

    const pageISO = (p) => td.pageDateISO(p);
    const dayISOSet = (pages) => tq.dayISOSet(pages, pageISO);
    const streak = (daysSet) => td.streakEndingToday(daysSet, todayISO);
    const last7Strip = (daysSet) => td.last7Strip(daysSet, todayISO);
    const loggedToday = (daysSet) => daysSet.has(todayISO);
    const isLogged = (tracker, daysSet) =>
      daysSet.has(tracker.nightBefore ? yesterdayISO : todayISO);

    const countThisWeek = (pages) => tq.countInWeek(pages, weekStartISO, todayISO, pageISO);
    const countThisMonth = (pages) => tq.countInMonth(pages, monthPrefix, pageISO);
    const lastLabel = (pages) => tq.lastEntryLabel(pages, todayISO, pageISO);

    const dashLink = (text, target, opts2) => {
      opts2 = opts2 || {};
      const span = document.createElement("span");
      span.textContent = text;
      span.title = opts2.title || `Open ${text}`;
      span.style.cssText = "text-decoration: underline; cursor: pointer; "
        + (opts2.muted ? "opacity: 0.85; " : "")
        + (opts2.bold ? "font-weight: 500; " : "");
      span.addEventListener("click", async (e) => {
        e.preventDefault();
        try { await app.workspace.openLinkText(target, "", false); }
        catch (err) { console.error("[today:dashLink]", target, err); }
      });
      return span;
    };

    const DASH = {
      sleep:    "3. Resources/Health/Sleep/💤 Sleep Dashboard",
      cannabis: "3. Resources/Health/Medical Cannabis/Dose Log Dashboard",
      energy:   "3. Resources/Health/Stack Tracking/📊 State Check Dashboard",
      selfcare: (this._settings && this._settings.trackerConfigs && this._settings.trackerConfigs["type/self-care"] && this._settings.trackerConfigs["type/self-care"].dashboard)
        || (ALL_TRACKER_CONFIGS["type/self-care"] && ALL_TRACKER_CONFIGS["type/self-care"].dashboard)
        || "3. Resources/Personal Development/🌱 Self-Care Dashboard",
      burn:     "3. Resources/Health/Calories/🔥 Daily Burn Dashboard",
      regulation: "3. Resources/Health/Mental Health Modalities/Quick Regulation Dashboard",
      panic:    "3. Resources/Health/Mental Health Modalities/Panic Debrief Dashboard",
      supplement: (this._settings && this._settings.trackerConfigs && this._settings.trackerConfigs["type/supplement-log"] && this._settings.trackerConfigs["type/supplement-log"].folder)
        || (ALL_TRACKER_CONFIGS["type/supplement-log"] && ALL_TRACKER_CONFIGS["type/supplement-log"].folder),
      checkin:  "🧭 Check-in Dashboard",
    };

    const TONES = {
      foundation: { accent: "var(--text-accent)", width: "4px", tint: "rgba(255, 200, 100, 0.04)" },
      state:      { accent: "var(--text-muted)", width: "3px", tint: "var(--background-secondary)" },
      clinical:   { accent: "var(--color-green, #4a8a3a)", width: "5px", tint: "rgba(74, 138, 58, 0.05)" },
      events:     { accent: "var(--color-orange, #c8763a)", width: "3px", tint: "transparent" },
    };

    const widgetCard = (titleText, subtitle, tone, headingLink) => {
      const t = TONES[tone] || TONES.foundation;
      const w = document.createElement("div");
      w.style.cssText = `margin: 12px 0; padding: 12px 16px; border-radius: 8px; background: ${t.tint}; border-left: ${t.width} solid ${t.accent}; overflow-x: auto; max-width: 100%;`;
      if (titleText) {
        const h = document.createElement("h4");
        h.style.cssText = "margin: 0 0 2px 0; font-weight: 600;";
        if (headingLink) {
          h.textContent = titleText + " ";
          const arrow = dashLink("→ dashboard", headingLink.target, { title: headingLink.title, muted: true });
          arrow.style.fontSize = "0.75em";
          arrow.style.fontWeight = "400";
          h.appendChild(arrow);
        } else {
          h.textContent = titleText;
        }
        w.appendChild(h);
      }
      if (subtitle) {
        const s = document.createElement("div");
        s.textContent = subtitle;
        s.style.cssText = "margin: 0 0 10px 0; color: var(--text-muted); font-size: 0.85em; font-style: italic;";
        w.appendChild(s);
      }
      return w;
    };

    const widgetGrid = () => {
      const g = document.createElement("div");
      g.style.cssText = "display: grid; grid-template-columns: max-content 1fr max-content; gap: 6px 14px; align-items: center;";
      return g;
    };

    const rowCell = (text, o) => {
      o = o || {};
      const c = document.createElement("div");
      c.textContent = text;
      if (o.muted) c.style.color = "var(--text-muted)";
      if (o.mono)  c.style.fontFamily = "var(--font-monospace, monospace)";
      if (o.bold)  c.style.fontWeight = "500";
      return c;
    };

    const hour = now.getHours();
    const minute = now.getMinutes();
    let phase = "night";
    if (hour >= 5 && hour < 12) phase = "morning";
      else if (hour >= PARAMS.PHASE_DAY_HOUR && hour < PARAMS.PHASE_EVENING_HOUR) phase = "day";
      else if ((hour >= PARAMS.PHASE_EVENING_HOUR && hour < PARAMS.PHASE_NIGHT_HOUR) || (hour === PARAMS.PHASE_NIGHT_HOUR && minute < 30)) phase = "evening";

    const PHASE_CONFIG = {
      morning: {
        emoji: "☀️", label: "Morning",
        prompt: "Capture Sleep + Morning routine before the day starts",
        widgetOrder: ["foundations", "cannabis", "state", "events"],
        spotlight: { foundations: ["Sleep", "Morning"] },
      },
      day: {
        emoji: "🌤", label: "Day",
        prompt: "Mid-day check — log any Cannabis use, review state sensors",
        widgetOrder: ["cannabis", "state", "foundations", "events"],
        spotlight: {},
      },
      evening: {
        emoji: "🌆", label: "Evening",
        prompt: "Wind-down window — capture the Wind-Down routine",
        widgetOrder: ["foundations", "cannabis", "events", "state"],
        spotlight: { foundations: ["Wind-Down"] },
      },
      night: {
        emoji: "🌙", label: "Night",
        prompt: "Sleep prep — minimise interaction; catch the morning rhythm tomorrow",
        widgetOrder: ["foundations", "cannabis", "events", "state"],
        spotlight: { foundations: ["Sleep"] },
      },
    };
    const config = PHASE_CONFIG[phase];
    const spotlightTokens = (config.spotlight && config.spotlight.foundations) || [];

    const root = document.createElement("div");
    root.style.cssText = "margin: 8px 0 4px 0;";

    const sectionFail = (name, err) => {
      console.error(`[today:${name}]`, err);
      const div = document.createElement("div");
      const msg = (err && err.message) ? err.message : String(err);
      div.textContent = `⚠ ${name} unavailable: ${msg}`;
      div.style.cssText = "margin: 6px 0; opacity: 0.6; font-size: 0.85em; font-style: italic;";
      root.appendChild(div);
    };

    // ═══ Phase banner ═════════════════════════════════════════════════════════
    try {
      const banner = document.createElement("div");
      banner.style.cssText = "display: flex; align-items: center; gap: 12px; padding: 10px 16px; margin: 4px 0 12px 0; background: var(--background-secondary); border-left: 3px solid var(--text-accent); border-radius: 6px; font-size: 0.95em;";
      const emojiSpan = document.createElement("span");
      emojiSpan.textContent = config.emoji;
      emojiSpan.style.fontSize = "1.5em";
      const textWrap = document.createElement("div");
      const label = document.createElement("strong");
      label.textContent = config.label;
      const prompt = document.createElement("div");
      prompt.style.cssText = "color: var(--text-muted); font-size: 0.9em;";
      prompt.textContent = config.prompt;
      textWrap.appendChild(label);
      textWrap.appendChild(prompt);
      banner.appendChild(emojiSpan);
      banner.appendChild(textWrap);
      root.appendChild(banner);
    } catch (err) {
      sectionFail("Phase banner", err);
    }

    // ═══ Phase checklist — HERO CARD ═══════════════════════════════════════
    if (this._phaseChecklist) {
      try {
        const pcPhase = phase === "morning" ? "morning"
          : phase === "evening" ? "evening"
          : "off";
        const pcCard = document.createElement("div");
        pcCard.style.cssText =
          "margin: 8px 0 16px 0; padding: 4px 0;"
          + "border-left: 4px solid var(--text-accent);"
          + "border-radius: 6px;"
          + "background: var(--background-primary);"
          + "box-shadow: 0 1px 3px rgba(0,0,0,0.08);";
        this._phaseChecklist.render(dv, pcCard, { phaseOverride: pcPhase });
        if (pcCard.children.length > 0) {
          root.appendChild(pcCard);
        }
      } catch (err) {
        sectionFail("Phase checklist", err);
      }
    }

    // ═══ Headline direction line ═════════════════════════════════════════════
    try {
      const teasers = [];
      const MIN_N = 3;
      const sleepMap = tderive.dateMapNumber(dv, "type/sleep", "hours_slept", "first");
      const rec = tderive.windowMeanFromMap(sleepMap, td.daysAgoISO(2), td.todayISO());
      const pri = tderive.windowMeanFromMap(sleepMap, td.daysAgoISO(PARAMS.FORECAST_PRIOR_LOOKBACK_DAYS), td.daysAgoISO(3));
      if (rec.n >= MIN_N && pri.n >= MIN_N && rec.avg !== null && pri.avg !== null) {
        const delta = rec.avg - pri.avg;
        if (delta <= -PARAMS.TREND_DELTA_SLEEP) teasers.push(`📉 Sleep trending down (${rec.avg.toFixed(1)}h vs ${pri.avg.toFixed(1)}h)`);
        else if (delta >= PARAMS.TREND_DELTA_SLEEP) teasers.push(`📈 Sleep trending up (${rec.avg.toFixed(1)}h vs ${pri.avg.toFixed(1)}h)`);
        else teasers.push(`📊 Sleep steady (~${rec.avg.toFixed(1)}h)`);
      }

      const dosePagesAll = this._doseLogReader.pages(dv);
      const allowancePages = this._doseLogReader.allowancePages(dosePagesAll, todayISO, allowanceCycleEndDay);
      const allowanceTotals = this._doseLogReader.totals(allowancePages, tderive);
      const flowerG = allowanceTotals.flowerG;
      const allowancePeriod = td.allowancePeriod(todayISO, allowanceCycleEndDay);
      const periodStartMs = Date.parse(`${allowancePeriod.start}T00:00:00`);
      const periodEndMs = Date.parse(`${allowancePeriod.end}T00:00:00`);
      const periodDays = Math.max(1, Math.floor((periodEndMs - periodStartMs) / 86400000) + 1);
      const daysElapsed = Math.max(1, Math.floor((Date.parse(`${todayISO}T00:00:00`) - periodStartMs) / 86400000) + 1);
      const projected = flowerG > 0 ? (flowerG / daysElapsed) * periodDays : 0;
      if (daysElapsed >= 3 && flowerG > 0) {
        teasers.push(`🌿 ~${projected.toFixed(0)}g flower projected by allowance end / ${CANNABIS_MONTHLY_CAP_FLOWER_G}g`);
      }

      if (teasers.length) {
        const head = document.createElement("div");
        head.style.cssText = "margin: 0 0 12px 0; padding: 8px 12px; border-radius: 6px; background: var(--background-secondary); border-left: 3px solid var(--text-faint); font-size: 0.9em; display: flex; flex-wrap: wrap; gap: 6px 16px;";
        for (const t of teasers) {
          const span = document.createElement("span");
          span.textContent = t;
          head.appendChild(span);
        }
        root.appendChild(head);
      }
    } catch (err) {
      sectionFail("Headline", err);
    }

    // ── Build the four widget groups ─────────────────────────────────────
    const widgetMap = {};

    // ═══ 1. Foundations ═══════════════════════════════════════════════════
    try {
      const sleepPages = tq.safePagesByTag(dv, TAGS.SLEEP)
        .filter((p) => !hasTag(p, TAGS.NIGHT_ROUTINE));
      const morningPages = tq.safePagesByTag(dv, TAGS.MORNING_ROUTINE);
      const windDownPages = tq.safePagesByTag(dv, TAGS.NIGHT_ROUTINE);
      const stateCheckPages = tq.safePagesByTag(dv, TAGS.STATE_CHECK);
      const supplementPages = tq.safePagesByTag(dv, TAGS.SUPPLEMENT);

      const foundations = [
        { tag: TAGS.SLEEP, label: "💤 Sleep", pages: sleepPages, dash: DASH.sleep, nightBefore: true, showExtras: true },
        { tag: TAGS.MORNING_ROUTINE, label: "🌞 Morning", pages: morningPages, dash: DASH.checkin, dashLabel: "Check-in" },
        { tag: TAGS.NIGHT_ROUTINE, label: "🌙 Wind-Down", pages: windDownPages, dash: DASH.checkin, dashLabel: "Check-in" },
        { tag: TAGS.STATE_CHECK, label: "📊 Daily State", pages: stateCheckPages, dash: DASH.checkin, dashLabel: "Check-in" },
        { tag: TAGS.SUPPLEMENT, label: "💊 Supplements", pages: supplementPages, dash: DASH.supplement, dashLabel: "Dashboard" },
      ];

      const filteredFoundations = foundations;

      const card = widgetCard("🏛 Foundations", "Daily anchors — rhythm tracking", "foundation");
      const grid = widgetGrid();

      const relevantEntry = (pages, nightBefore) => {
        const targetISO = nightBefore ? yesterdayISO : todayISO;
        for (const p of pages) if (td.pageDateISO(p) === targetISO) return p;
        return null;
      };

      for (const t of filteredFoundations) {
        if (this._hiddenFoundations.has(t.tag)) continue;

        const set = dayISOSet(t.pages);
        const done = isLogged(t, set);
        const s = streak(set);
        const status = done
          ? (t.nightBefore ? "✅ last night" : "✅ today")
          : (t.nightBefore ? "⚠️ last night missing" : "⚠️ missing");
        const isSpotlight = spotlightTokens.some((tok) => t.label.includes(tok));

        const labelEl = rowCell((isSpotlight ? "★ " : "") + t.label, { bold: true });
        if (isSpotlight) { labelEl.style.fontWeight = "700"; labelEl.style.color = "var(--text-accent)"; }

        const row = document.createElement("div");
        row.style.display = "contents";
        row.appendChild(labelEl);

        const metric = document.createElement("div");
        metric.style.cssText = "display: flex; gap: 10px; align-items: center; flex-wrap: wrap;";
        const statusEl = rowCell(status);
        statusEl.style.minWidth = "5.5em";
        metric.appendChild(statusEl);

        if (done && t.showExtras) {
          const entry = relevantEntry(t.pages, t.nightBefore);
          if (entry) {
            const parts = [];
            const hours = entry.hours_slept;
            if (typeof hours === "number") parts.push(`${hours}h`);
            else if (typeof hours === "string" && hours.trim()) parts.push(`${hours}h`);
            const quality = entry.quality;
            if (typeof quality === "string" && quality.trim()) parts.push(`quality: ${quality}`);
            if (parts.length) metric.appendChild(rowCell(parts.join(" · "), { muted: true }));
          }
        }

        metric.appendChild(rowCell(`streak ${s}`, { muted: true }));

        const pageByISO = new Map();
        for (const p of t.pages) {
          const iso = td.pageDateISO(p);
          if (iso) pageByISO.set(iso, p);
        }

        const dayCircles = document.createElement("span");
        dayCircles.style.cssText = "white-space: nowrap; font-family: var(--font-monospace, monospace); display: inline-flex; gap: 1px; align-items: center;";
        dayCircles.title = "Leftmost = 6 days ago, rightmost = today";

        const baseMs = Date.parse(todayISO + "T00:00:00");
        const oneDay = 86400000;
        for (let i = 6; i >= 0; i--) {
          const d = new Date(baseMs - i * oneDay);
          const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          const hasEntry = set.has(iso);
          const circle = document.createElement("span");
          circle.textContent = hasEntry ? "\u25cf" : "\u25cb";

          if (hasEntry) {
            const page = pageByISO.get(iso);
            if (page && t.showExtras) {
              const info = [];
              const hours = page.hours_slept;
              if (typeof hours === "number") info.push(`${hours}h`);
              else if (typeof hours === "string" && hours.trim()) info.push(`${hours}h`);
              const quality = page.quality;
              if (typeof quality === "string" && quality.trim()) info.push(`quality: ${quality}`);
              if (info.length) {
                circle.title = `${iso}: ${info.join(" · ")}`;
              } else {
                circle.title = `${iso}: logged`;
              }
            } else {
              circle.title = `${iso}: logged`;
            }
            if (page) {
              circle.style.cursor = "pointer";
              circle.addEventListener("click", async (e) => {
                e.stopPropagation();
                try {
                  await app.workspace.openLinkText(page.file.path, "", false);
                } catch (err) {
                  console.error("[today:openEntry]", err);
                }
              });
            }
          } else {
            circle.style.cursor = "pointer";
            circle.addEventListener("click", async (e) => {
              e.stopPropagation();
              try {
                const fileClassName = fileClassNameForTag(t.tag);
                const plugin = typeof window !== "undefined"
                  ? /** @type {any} */ (window).TrackerEngine?.plugin
                  : null;
                if (plugin && typeof plugin.openEntryModal === "function" && fileClassName) {
                  plugin.openEntryModal({ fileClassName, initialValues: { date: iso } });
                }
              } catch (err) {
                console.error("[today:createEntry]", err);
              }
            });
          }

          dayCircles.appendChild(circle);
        }
        metric.appendChild(dayCircles);
        row.appendChild(metric);

        const linkCell = document.createElement("div");
        if (done) {
          const hideBtn = document.createElement("button");
          hideBtn.type = "button";
          hideBtn.textContent = "✕";
          hideBtn.title = "Hide this foundation";
          hideBtn.style.cssText = "opacity: 0.5; cursor: pointer; font-size: 0.8em; background: none; border: none; padding: 0; margin-right: 6px;";
          hideBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            this._hiddenFoundations.add(t.tag);
            row.style.display = "none";
          });
          linkCell.appendChild(hideBtn);
        }
        linkCell.appendChild(dashLink(t.dashLabel || "dashboard", t.dash, { title: `Open ${t.label} detail`, muted: true }));
        row.appendChild(linkCell);

        grid.appendChild(row);
      }
      card.appendChild(grid);
      widgetMap.foundations = card;
    } catch (err) {
      sectionFail("Foundations", err);
    }

    // ═══ 2. State sensors ═════════════════════════════════════════════════
    try {
      const selfCarePages = tq.safePagesByTag(dv, TAGS.SELFCARE)
        .filter((p) => !hasTag(p, TAGS.MORNING_ROUTINE) && !hasTag(p, TAGS.NIGHT_ROUTINE));
      const burnPages = tq.safePagesByTag(dv, TAGS.CALORIE_TRACKER);

      const card = widgetCard("🎯 State sensors", "This week's trends", "state");
      const grid = widgetGrid();

      {
        const trend = tderive.weeklyEnergyTrend(dv, todayISO);
        const thisAvg = trend.thisAvg;
        const arrow = trend.arrow;
        const comparison = trend.comparison;
        const wkDays = trend.daysThisWeek;
        const avgStr = thisAvg !== null ? `${thisAvg.toFixed(1)} avg this wk` : "no entries this wk";

        grid.appendChild(rowCell("🔋 Energy", { bold: true }));
        const metric = document.createElement("div");
        metric.style.cssText = "display: flex; gap: 10px; align-items: center; flex-wrap: wrap;";
        metric.appendChild(rowCell(avgStr));
        metric.appendChild(rowCell(`${arrow} (${comparison})`, { muted: true }));
        metric.appendChild(rowCell(`${wkDays}/7 days`, { muted: true }));
        grid.appendChild(metric);
        const linkCell = document.createElement("div");
        linkCell.appendChild(dashLink("dashboard", DASH.energy, { title: "Open State Check detail", muted: true }));
        grid.appendChild(linkCell);
      }

      {
        const set = dayISOSet(selfCarePages);
        const isToday = loggedToday(set);
        const wkDays = countThisWeek(selfCarePages);
        grid.appendChild(rowCell("🌱 Self-Care", { bold: true }));
        const metric = document.createElement("div");
        metric.style.cssText = "display: flex; gap: 10px; align-items: center; flex-wrap: wrap;";
        metric.appendChild(rowCell(`${wkDays}/5 days this wk`));
        metric.appendChild(rowCell(`today: ${isToday ? "✅" : "⚠️"}`, { muted: true }));
        grid.appendChild(metric);
        const linkCell = document.createElement("div");
        linkCell.appendChild(dashLink("dashboard", DASH.selfcare, { title: "Open Self-Care detail", muted: true }));
        grid.appendChild(linkCell);
      }

      {
        const set = dayISOSet(burnPages);
        const isToday = loggedToday(set);
        const wkDays = countThisWeek(burnPages);
        grid.appendChild(rowCell("🔥 Burn", { bold: true }));
        const metric = document.createElement("div");
        metric.style.cssText = "display: flex; gap: 10px; align-items: center; flex-wrap: wrap;";
        metric.appendChild(rowCell(`${wkDays}/3 days this wk`));
        metric.appendChild(rowCell(`today: ${isToday ? "✅" : "⚠️"}`, { muted: true }));
        grid.appendChild(metric);
        const linkCell = document.createElement("div");
        linkCell.appendChild(dashLink("dashboard", DASH.burn, { title: "Open Daily Burn detail", muted: true }));
        grid.appendChild(linkCell);
      }

      card.appendChild(grid);
      widgetMap.state = card;
    } catch (err) {
      sectionFail("State sensors", err);
    }

    // ═══ 3. Cannabis ══════════════════════════════════════════════════════
    try {
      const dosePages = this._doseLogReader.pages(dv);
      const card = widgetCard("🌿 Cannabis treatment", "Clinical priority — prescribed treatment", "clinical", {
        target: DASH.cannabis, title: "Open the Cannabis Dose Log Dashboard",
      });
      await this._cannabisCap.render(card, "compact", { i18n: this._i18n, pages: dosePages });

      const monthCount = countThisMonth(dosePages);
      const weekCount = countThisWeek(dosePages);
      const lastDoseLabel = this._doseLogReader.lastDoseLabel(dosePages);
      const summary = document.createElement("div");
      summary.style.cssText = "font-size: 0.9em; opacity: 0.85; margin-top: 4px;";
      summary.textContent = `Last dose: ${lastDoseLabel} · ${weekCount} sessions this week · ${monthCount} this month`;
      card.appendChild(summary);
      widgetMap.cannabis = card;
    } catch (err) {
      sectionFail("Cannabis", err);
    }

    // ═══ 4. Events ════════════════════════════════════════════════════════
    try {
      const regulationPages = tq.safePagesByTag(dv, TAGS.QUICK_LOG);
      const panicPages = tq.safePagesByTag(dv, "#self-care/panic");

      const events = [
        { label: "🧠 Regulation", pages: regulationPages, dash: DASH.regulation },
        { label: "🚨 Panic", pages: panicPages, dash: DASH.panic },
      ];

      const card = widgetCard("⚡ Events this month", "Logged when they happen", "events");
      const grid = widgetGrid();
      for (const t of events) {
        const monthCount = countThisMonth(t.pages);
        grid.appendChild(rowCell(t.label, { bold: true }));
        const metric = document.createElement("div");
        metric.style.cssText = "display: flex; gap: 10px; align-items: center; flex-wrap: wrap;";
        metric.appendChild(rowCell(`${monthCount} events`));
        metric.appendChild(rowCell(`last: ${lastLabel(t.pages)}`, { muted: true }));
        grid.appendChild(metric);
        const linkCell = document.createElement("div");
        linkCell.appendChild(dashLink("dashboard", t.dash, { title: `Open ${t.label} detail`, muted: true }));
        grid.appendChild(linkCell);
      }
      card.appendChild(grid);
      widgetMap.events = card;
    } catch (err) {
      sectionFail("Events", err);
    }

    // ── Mount groups in phase order ──────────────────────────────────────
    for (const name of config.widgetOrder) {
      const w = widgetMap[name];
      if (w) root.appendChild(w);
    }

    container.appendChild(root);
  }

  /**
   * Resolve the allowance-cycle end day from settings.
   * @param {Object} [opts]
   * @returns {number}
   */
  _resolveAllowanceCycleEndDay(opts) {
    const store = (opts && opts.settingsStore) || this._settings;
    if (!store || store.initialized !== true || typeof store.get !== 'function') {
      return 23;
    }

    const value = store.get('cannabis_allowance_cycle_end_day');
    return typeof value === 'number' && Number.isFinite(value) ? value : 23;
  }

  /**
   * Resolve the flower cap from the nested cannabis widget or settings.
   * @returns {number}
   */
  _resolveCannabisFlowerCap() {
    const store = this._cannabisCap && this._cannabisCap._settings ? this._cannabisCap._settings : this._settings;
    if (store && store.initialized === true && typeof store.get === 'function') {
      const value = store.get('cannabis_flower_cap_g');
      if (typeof value === 'number' && Number.isFinite(value)) return value;
    }

    if (this._cannabisCap && typeof this._cannabisCap.CANNABIS_MONTHLY_CAP_FLOWER_G === 'number') {
      return this._cannabisCap.CANNABIS_MONTHLY_CAP_FLOWER_G;
    }

    return 60;
  }
}
