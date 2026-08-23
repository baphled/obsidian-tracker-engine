// @ts-check
/**
 * ExploreLensBuilders — lens builder functions for the 4 ExplorerView dashboard lenses.
 *
 * Each exported function receives (containerEl, sharedDeps) and asynchronously
 * renders its lens content. Every widget render is guarded with try/catch so
 * one failure doesn't kill the whole lens.
 *
 * Shared deps should include: dvAdapter, dates, derive, correlations, tq,
 * dailySnapshot, insightsWidget, weeklyReview, dv, app, viz, modals, files, notify.
 *
 * @module
 */

import { DayOverviewWidget } from '../widgets/DayOverviewWidget.js';
import { CannabisDoseLogReader } from '../components/CannabisDoseLogReader.js';
import { MonthlyBoardWidget } from '../widgets/MonthlyBoardWidget.js';
import { WeeklyBoardWidget } from '../widgets/WeeklyBoardWidget.js';
import { YearlyBoardWidget } from '../widgets/YearlyBoardWidget.js';
import { TAGS } from '../constants/tags.js';

/**
 * Convert a Date to YYYY-MM-DD in local time (mirrors TrackerDates._localISO).
 * @param {Date} d
 * @returns {string}
 */
function toLocalISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Append a styled error div to a container.
 * @param {HTMLElement} parent
 * @param {string} label — human label for the failing section
 * @param {Error|unknown} err
 */
function appendError(parent, label, err) {
  const msg = err && err instanceof Error ? err.message : String(err || 'unknown error');
  console.error(`[ExploreLensBuilders:${label}]`, err);
  const div = document.createElement('div');
  div.textContent = `\u26a0 ${label}: ${msg}`;
  div.style.cssText = 'color: var(--text-error); margin: 8px 0; font-size: 0.85em;';
  parent.appendChild(div);
}

// ── Reflect lens — cross-tracker insights ─────────────────────────────────

/**
 * Reflect lens: cross-tracker insights with section header.
 * Each widget render is independently try/catch-guarded.
 *
 * @param {HTMLElement} el
 * @param {Object} deps
 * @param {Object} deps.insightsWidget — pre-constructed InsightsWidget instance
 */
export async function buildReflect(el, deps) {
  el.innerHTML = '';

  try {
    const header = document.createElement('h3');
    header.textContent = 'Reflect';
    header.style.cssText = 'margin: 0 0 12px 0;';
    el.appendChild(header);
  } catch (err) {
    appendError(el, 'Header', err);
  }

  // Insights widget — independently guarded so a failure here never blanks
  // the whole lens (in case other widgets are added later).
  try {
    const { insightsWidget } = deps;
    if (insightsWidget && typeof insightsWidget.render === 'function') {
      await insightsWidget.render(el, {
        settingsStore: deps.settingsStore || null,
        thresholdStore: deps.thresholdStore || null,
      });
    } else {
      const msg = document.createElement('div');
      msg.textContent = 'Insights engine not available.';
      msg.style.cssText = 'color: var(--text-muted); font-style: italic;';
      el.appendChild(msg);
    }
  } catch (err) {
    appendError(el, 'Insights', err);
  }
}

// ── History lens — 7-day snapshot table + 14-day energy strip ─────────────

/**
 * History lens: last-7-days composite table (DailySnapshot) plus a 14-day
 * energy dot-strip from state-check-log pages. All table-based — no Chart.js.
 *
 * @param {HTMLElement} el
 * @param {Object} deps
 * @param {Object} deps.dates — TrackerDates instance
 * @param {Object} deps.tq — TrackerQueries instance (safePagesByTag)
 * @param {Object} deps.dailySnapshot — DailySnapshot instance
 * @param {Object} deps.dv — raw Dataview API (for dailySnapshot.lookup)
 */
export async function buildHistory(el, deps) {
  const { dates, tq, dailySnapshot, dv } = deps;
  el.innerHTML = '';

  try {
    const header = document.createElement('h3');
    header.textContent = 'History';
    header.style.cssText = 'margin: 0 0 12px 0;';
    el.appendChild(header);
  } catch (err) {
    appendError(el, 'Header', err);
  }

  // ── 7-day snapshot table ──────────────────────────────────────────────
  try {
    const days = dates.lastNDays(7);
    const snapshot = (dailySnapshot && dv)
      ? dailySnapshot.lookup(dv)
      : new Map();

    const table = document.createElement('table');
    table.style.cssText = 'border-collapse: collapse; width: 100%; font-size: 0.85em;';

    // Header
    const thead = document.createElement('thead');
    const hRow = document.createElement('tr');
    ['Date', 'Cal In', 'Cal Out', 'Deficit', 'Sleep \u22657h', 'Daylight', 'Hydration', 'Meals'].forEach((label) => {
      const th = document.createElement('th');
      th.textContent = label;
      th.style.cssText = 'text-align: left; padding: 4px 8px; border-bottom: 2px solid var(--background-modifier-border); white-space: nowrap;';
      hRow.appendChild(th);
    });
    thead.appendChild(hRow);
    table.appendChild(thead);

    // Body — newest first
    const tbody = document.createElement('tbody');
    const ordered = days.slice().reverse();
    for (const day of ordered) {
      const row = snapshot.get(day);
      const tr = document.createElement('tr');

      const dateTd = document.createElement('td');
      dateTd.textContent = day.slice(5); // MM-DD
      dateTd.style.cssText = 'padding: 4px 8px; border-bottom: 1px solid var(--background-modifier-border); white-space: nowrap;';
      tr.appendChild(dateTd);

      const cells = [
        row && row.caloriesEaten != null ? Math.round(row.caloriesEaten) : '\u2014',
        row && row.exerciseBurn != null ? Math.round(row.exerciseBurn) : '\u2014',
        row && row.deficit != null ? Math.round(row.deficit) : '\u2014',
        row && row.slept7h === true ? '\u2713' : row && row.slept7h === false ? '\u2717' : '\u2014',
        row && row.daylightOutside === true ? '\u2713' : row && row.daylightOutside === false ? '\u2717' : '\u2014',
        row && row.hydration != null ? `${row.hydration}ml` : '\u2014',
        row ? row.mealCount : '\u2014',
      ];

      for (const cell of cells) {
        const td = document.createElement('td');
        td.textContent = String(cell);
        td.style.cssText = 'padding: 4px 8px; border-bottom: 1px solid var(--background-modifier-border); white-space: nowrap;';
        tr.appendChild(td);
      }

      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    el.appendChild(table);
  } catch (err) {
    appendError(el, '7-day table', err);
  }

  // ── 14-day energy dot-strip ───────────────────────────────────────────
  try {
    const stripHeader = document.createElement('div');
    stripHeader.textContent = 'Energy (14 days)';
    stripHeader.style.cssText = 'font-weight: 600; margin: 16px 0 8px 0;';
    el.appendChild(stripHeader);

    const stripDays = dates.lastNDays(14);
    const statePages = tq ? tq.safePagesByTag('#type/state-check-log') : [];

    // Aggregate energy per date (mean of all readings that day)
    const energyByDate = /** @type {Map<string, {sum: number, count: number}>} */ (new Map());
    for (const p of statePages) {
      const iso = dates.pageDateISO(p);
      if (!iso) continue;
      const raw = p.energy;
      let e = null;
      if (typeof raw === 'number' && Number.isFinite(raw)) e = raw;
      else if (typeof raw === 'string') { const n = parseInt(raw, 10); if (!Number.isNaN(n)) e = n; }
      if (e === null) continue;
      const acc = energyByDate.get(iso) || { sum: 0, count: 0 };
      acc.sum += e;
      acc.count += 1;
      energyByDate.set(iso, acc);
    }

    const stripContainer = document.createElement('div');
    stripContainer.style.cssText = 'display: flex; gap: 4px; align-items: flex-end; flex-wrap: wrap;';

    const reversed = stripDays.slice().reverse();
    for (const day of reversed) {
      const acc = energyByDate.get(day);
      const avg = acc ? acc.sum / acc.count : null;

      const dot = document.createElement('div');
      const colour = avg === null
        ? 'var(--text-faint)'
        : avg >= 7 ? 'var(--color-green, #4a8a3a)'
        : avg >= 4 ? 'var(--color-orange, #c8763a)'
        : 'var(--color-red, #c84a4a)';
      dot.style.cssText = `width: 12px; height: 12px; border-radius: 50%; background: ${colour};`;
      dot.title = `${day.slice(5)}: ${avg !== null ? avg.toFixed(1) : 'no data'}`;
      stripContainer.appendChild(dot);
    }

    el.appendChild(stripContainer);
  } catch (err) {
    appendError(el, 'Energy strip', err);
  }
}

// ── Day lens — date picker + DayOverviewWidget ────────────────────────────

/**
 * Day lens: date-picker controls (prev/next/date-input/Today) rendering a
 * DayOverviewWidget for the selected date. Reads window.__powerExploreDay on
 * mount for deep-linking and exposes window.__powerSetDay for cross-lens
 * navigation (e.g. clicking a day in the Week lens jumps here).
 *
 * @param {HTMLElement} el
 * @param {Object} deps
 * @param {Object} deps.dates — TrackerDates instance
 * @param {Object} deps.tq — TrackerQueries instance
 * @param {Object} deps.derive — TrackerDerive instance
 * @param {Object} deps.dv — raw Dataview API
 * @param {Object} deps.modals — TrackerModals instance
 * @param {Object} deps.files — TrackerFiles instance
 * @param {Object} [deps.notify] — { notify: (msg: string) => void }
 */
export async function buildDay(el, deps) {
  const { dates, tq, derive, dv, modals, files, notify } = deps;
  const doseLogReader = new CannabisDoseLogReader({
    dates,
    queryPages: (dvArg) => tq.safePagesByTag(dvArg, TAGS.CANNABIS),
  });
  el.innerHTML = '';

  try {
    const header = document.createElement('h3');
    header.textContent = 'Day';
    header.style.cssText = 'margin: 0 0 12px 0;';
    el.appendChild(header);
  } catch (err) {
    appendError(el, 'Header', err);
  }

  try {
    // Resolve initial date: deep-link → today
    let currentDate = /** @type {string} */ (window.__powerExploreDay) || dates.todayISO();
    window.__powerExploreDay = null; // consumed

    const dateInput = document.createElement('input');
    dateInput.type = 'date';
    dateInput.value = currentDate;

    const prevBtn = document.createElement('button');
    prevBtn.textContent = '\u2190 Prev';

    const nextBtn = document.createElement('button');
    nextBtn.textContent = 'Next \u2192';

    const todayBtn = document.createElement('button');
    todayBtn.textContent = 'Today';

    [prevBtn, nextBtn, todayBtn].forEach((btn) => {
      btn.style.cssText = 'padding: 4px 12px; border: 1px solid var(--background-modifier-border); border-radius: 4px; background: var(--background-secondary); cursor: pointer; font-size: 0.85em;';
    });
    dateInput.style.cssText = 'padding: 4px 8px; border: 1px solid var(--background-modifier-border); border-radius: 4px; background: var(--background-secondary); font-size: 0.85em;';

    const controls = document.createElement('div');
    controls.style.cssText = 'display: flex; align-items: center; gap: 8px; margin-bottom: 16px; flex-wrap: wrap;';
    controls.appendChild(prevBtn);
    controls.appendChild(dateInput);
    controls.appendChild(nextBtn);
    controls.appendChild(todayBtn);
    el.appendChild(controls);

    // Content area
    const contentArea = document.createElement('div');
    el.appendChild(contentArea);

    // Expose cross-lens navigation setter
    window.__powerSetDay = (iso) => {
      currentDate = iso;
      dateInput.value = iso;
      renderDay(iso);
    };

    // DayOverviewWidget — constructed once, reused per date
    const dayWidget = new DayOverviewWidget({
      queries: tq,
      dates,
      modals,
      files,
      derive,
      doseLogReader,
      notify,
    });

    /**
     * Render the day overview for a given ISO date into contentArea.
     * @param {string} iso
     */
    async function renderDay(iso) {
      contentArea.innerHTML = '';
      try {
        await dayWidget.render(dv, contentArea, iso);
      } catch (err) {
        appendError(contentArea, 'Day render', err);
      }
    }

    // Button handlers
    prevBtn.addEventListener('click', () => {
      const d = new Date(currentDate + 'T00:00:00');
      d.setDate(d.getDate() - 1);
      currentDate = toLocalISO(d);
      dateInput.value = currentDate;
      renderDay(currentDate);
    });

    nextBtn.addEventListener('click', () => {
      const d = new Date(currentDate + 'T00:00:00');
      d.setDate(d.getDate() + 1);
      currentDate = toLocalISO(d);
      dateInput.value = currentDate;
      renderDay(currentDate);
    });

    todayBtn.addEventListener('click', () => {
      currentDate = dates.todayISO();
      dateInput.value = currentDate;
      renderDay(currentDate);
    });

    dateInput.addEventListener('change', () => {
      currentDate = dateInput.value;
      renderDay(currentDate);
    });

    // Initial render
    await renderDay(currentDate);
  } catch (err) {
    appendError(el, 'Day lens', err);
  }
}

// ── Week lens — overview table + WeeklyBoardWidget detail ─────────────────

/**
 * Week lens: last-8-weeks clickable browse table (via WeeklyReview.weeksOverview)
 * plus a WeeklyBoardWidget detail panel that renders when a week row is clicked.
 * Auto-renders the current week on open.
 *
 * @param {HTMLElement} el
 * @param {Object} deps
 * @param {Object} deps.weeklyReview — WeeklyReview instance
 * @param {Object} deps.dv — raw Dataview API
 * @param {Object} deps.viz — TrackerViz (static methods for WeeklyBoardWidget)
 */
export async function buildWeek(el, deps) {
  const { weeklyReview, dv, viz } = deps;
  el.innerHTML = '';

  try {
    const header = document.createElement('h3');
    header.textContent = 'Week';
    header.style.cssText = 'margin: 0 0 12px 0;';
    el.appendChild(header);
  } catch (err) {
    appendError(el, 'Header', err);
  }

  try {
    if (!weeklyReview || !dv) {
      const msg = document.createElement('div');
      msg.textContent = 'Weekly review engine not available.';
      msg.style.cssText = 'color: var(--text-muted); font-style: italic;';
      el.appendChild(msg);
      return;
    }

    // Layout: overview table on top, detail panel below
    const tableArea = document.createElement('div');
    el.appendChild(tableArea);

    const detailArea = document.createElement('div');
    el.appendChild(detailArea);

    // Cross-lens day-click callback — sets the deep-link and triggers lens switch
    const onDayClick = (iso) => {
      window.__powerExploreDay = iso;
      window.__powerExploreLens = 'day';
    };

    /**
     * Render the weeks overview browse table.
     */
    async function renderOverview() {
      tableArea.innerHTML = '';
      const weeks = await weeklyReview.weeksOverview(dv, 8);

      if (!weeks || !weeks.length) {
        const msg = document.createElement('div');
        msg.textContent = 'No weekly data available yet.';
        msg.style.cssText = 'color: var(--text-muted); font-style: italic; margin: 8px 0;';
        tableArea.appendChild(msg);
        return weeks;
      }

      const table = document.createElement('table');
      table.style.cssText = 'border-collapse: collapse; width: 100%; font-size: 0.85em;';

      const thead = document.createElement('thead');
      const hRow = document.createElement('tr');
      ['Week', 'Energy', 'Sleep', 'Flower (g)', 'Regulation', 'State'].forEach((label) => {
        const th = document.createElement('th');
        th.textContent = label;
        th.style.cssText = 'text-align: left; padding: 4px 8px; border-bottom: 2px solid var(--background-modifier-border); white-space: nowrap;';
        hRow.appendChild(th);
      });
      thead.appendChild(hRow);
      table.appendChild(thead);

      const tbody = document.createElement('tbody');

      for (const w of weeks) {
        const tr = document.createElement('tr');
        tr.style.cssText = 'cursor: pointer;';

        if (w.isCurrent) {
          tr.style.background = 'var(--background-modifier-hover, rgba(0,0,0,0.05))';
        }

        const cells = [
          w.label || `${w.weekStartISO} \u2014 ${w.weekEndISO}`,
          w.energyAvg !== null ? `${w.energyAvg.toFixed(1)} ${w.energyArrow || '\u2192'}` : '\u2014',
          w.sleepAvg !== null ? `${w.sleepAvg.toFixed(1)}h` : '\u2014',
          w.flowerG.toFixed(1),
          String(w.regEvents),
          w.dominantState || '\u2014',
        ];

        for (const cell of cells) {
          const td = document.createElement('td');
          td.textContent = String(cell);
          td.style.cssText = 'padding: 4px 8px; border-bottom: 1px solid var(--background-modifier-border); white-space: nowrap;';
          tr.appendChild(td);
        }

        tr.addEventListener('click', async () => {
          // Highlight selected row; clear others
          for (const child of Array.from(tbody.children)) {
            /** @type {HTMLElement} */ (child).style.background = '';
          }
          tr.style.background = 'var(--background-modifier-hover, rgba(0,0,0,0.05))';
          await renderWeekDetail(w.weekStartISO);
        });

        tbody.appendChild(tr);
      }

      table.appendChild(tbody);
      tableArea.appendChild(table);
      return weeks;
    }

    /**
     * Render the WeeklyBoardWidget detail for a given week.
     * @param {string} weekStartISO
     */
    async function renderWeekDetail(weekStartISO) {
      detailArea.innerHTML = '';

      // Spacer after table
      const spacer = document.createElement('div');
      spacer.style.cssText = 'margin-top: 16px; border-top: 1px solid var(--background-modifier-border);';
      detailArea.appendChild(spacer);

      const boardWidget = new WeeklyBoardWidget({
        weeklyReview,
        viz: viz || /** @type {any} */ ({}),
      });

      try {
        await boardWidget.render(dv, detailArea, {
          weekStartISO,
          onDayClick,
        });
      } catch (err) {
        appendError(detailArea, 'Weekly board render', err);
      }
    }

    // Render overview, then auto-render the current week
    const weeks = await renderOverview();
    const currentWeek = weeks ? weeks.find((w) => w.isCurrent) : null;
    if (currentWeek) {
      await renderWeekDetail(currentWeek.weekStartISO);
    }
  } catch (err) {
    appendError(el, 'Week lens', err);
  }
}

/**
 * Month lens: last-6-months clickable browse table (via MonthlyReview.monthsOverview)
 * plus a MonthlyBoardWidget detail panel that renders when a month row is clicked.
 * Auto-renders the current month on open.
 *
 * @param {HTMLElement} el
 * @param {Object} deps
 * @param {Object} deps.monthlyReview — MonthlyReview instance
 * @param {Object} deps.dv — raw Dataview API
 * @param {Object} deps.viz — TrackerViz (static methods for MonthlyBoardWidget)
 */
export async function buildMonth(el, deps) {
  const { monthlyReview, dv, viz } = deps;
  el.innerHTML = '';

  try {
    const header = document.createElement('h3');
    header.textContent = 'Month';
    header.style.cssText = 'margin: 0 0 12px 0;';
    el.appendChild(header);
  } catch (err) {
    appendError(el, 'Header', err);
  }

  try {
    if (!monthlyReview || !dv) {
      const msg = document.createElement('div');
      msg.textContent = 'Monthly review engine not available.';
      msg.style.cssText = 'color: var(--text-muted); font-style: italic;';
      el.appendChild(msg);
      return;
    }

    const tableArea = document.createElement('div');
    el.appendChild(tableArea);

    const detailArea = document.createElement('div');
    el.appendChild(detailArea);

    const onDayClick = (iso) => {
      window.__powerExploreDay = iso;
      window.__powerExploreLens = 'day';
    };

    async function renderOverview() {
      tableArea.innerHTML = '';
      const months = await monthlyReview.monthsOverview(dv, 6);

      if (!months || !months.length) {
        const msg = document.createElement('div');
        msg.textContent = 'No monthly data available yet.';
        msg.style.cssText = 'color: var(--text-muted); font-style: italic; margin: 8px 0;';
        tableArea.appendChild(msg);
        return months;
      }

      const table = document.createElement('table');
      table.style.cssText = 'border-collapse: collapse; width: 100%; font-size: 0.85em;';

      const thead = document.createElement('thead');
      const hRow = document.createElement('tr');
      ['Month', 'Energy', 'Sleep', 'Flower (g)', 'Regulation', 'State'].forEach((label) => {
        const th = document.createElement('th');
        th.textContent = label;
        th.style.cssText = 'text-align: left; padding: 4px 8px; border-bottom: 2px solid var(--background-modifier-border); white-space: nowrap;';
        hRow.appendChild(th);
      });
      thead.appendChild(hRow);
      table.appendChild(thead);

      const tbody = document.createElement('tbody');

      for (const m of months) {
        const tr = document.createElement('tr');
        tr.style.cssText = 'cursor: pointer;';

        if (m.isCurrent) {
          tr.style.background = 'var(--background-modifier-hover, rgba(0,0,0,0.05))';
        }

        const cells = [
          m.label || m.monthStartISO,
          m.energyAvg !== null ? `${m.energyAvg.toFixed(1)} ${m.energyArrow || '\u2192'}` : '\u2014',
          m.sleepAvg !== null ? `${m.sleepAvg.toFixed(1)}h` : '\u2014',
          m.flowerG.toFixed(1),
          String(m.regEvents),
          m.dominantState || '\u2014',
        ];

        for (const cell of cells) {
          const td = document.createElement('td');
          td.textContent = String(cell);
          td.style.cssText = 'padding: 4px 8px; border-bottom: 1px solid var(--background-modifier-border); white-space: nowrap;';
          tr.appendChild(td);
        }

        tr.addEventListener('click', async () => {
          for (const child of Array.from(tbody.children)) {
            if (child instanceof HTMLElement) child.style.background = '';
          }
          tr.style.background = 'var(--background-modifier-hover, rgba(0,0,0,0.05))';
          await renderMonthDetail(m.monthStartISO);
        });

        tbody.appendChild(tr);
      }

      table.appendChild(tbody);
      tableArea.appendChild(table);
      return months;
    }

    async function renderMonthDetail(monthStartISO) {
      detailArea.innerHTML = '';

      const spacer = document.createElement('div');
      spacer.style.cssText = 'margin-top: 16px; border-top: 1px solid var(--background-modifier-border);';
      detailArea.appendChild(spacer);

      const boardWidget = new MonthlyBoardWidget({
        monthlyReview,
        viz: viz || {},
      });

      try {
        await boardWidget.render(dv, detailArea, {
          monthStartISO,
          onDayClick,
        });
      } catch (err) {
        appendError(detailArea, 'Monthly board render', err);
      }
    }

    const months = await renderOverview();
    const currentMonth = months ? months.find((m) => m.isCurrent) : null;
    if (currentMonth) {
      await renderMonthDetail(currentMonth.monthStartISO);
    }
  } catch (err) {
    appendError(el, 'Month lens', err);
  }
}

/**
 * Year lens: last-3-years clickable browse table (via YearlyReview.yearsOverview)
 * plus a YearlyBoardWidget detail panel that renders when a year row is clicked.
 * Auto-renders the current year on open.
 *
 * @param {HTMLElement} el
 * @param {Object} deps
 * @param {Object} deps.yearlyReview — YearlyReview instance
 * @param {Object} deps.dv — raw Dataview API
 * @param {Object} deps.viz — TrackerViz (static methods for YearlyBoardWidget)
 */
export async function buildYear(el, deps) {
  const { yearlyReview, dv, viz } = deps;
  el.innerHTML = '';

  try {
    const header = document.createElement('h3');
    header.textContent = 'Year';
    header.style.cssText = 'margin: 0 0 12px 0;';
    el.appendChild(header);
  } catch (err) {
    appendError(el, 'Header', err);
  }

  try {
    if (!yearlyReview || !dv) {
      const msg = document.createElement('div');
      msg.textContent = 'Yearly review engine not available.';
      msg.style.cssText = 'color: var(--text-muted); font-style: italic;';
      el.appendChild(msg);
      return;
    }

    const tableArea = document.createElement('div');
    el.appendChild(tableArea);

    const detailArea = document.createElement('div');
    el.appendChild(detailArea);

    const onDayClick = (iso) => {
      window.__powerExploreDay = iso;
      window.__powerExploreLens = 'day';
    };

    async function renderOverview() {
      tableArea.innerHTML = '';
      const years = await yearlyReview.yearsOverview(dv, 3);

      if (!years || !years.length) {
        const msg = document.createElement('div');
        msg.textContent = 'No yearly data available yet.';
        msg.style.cssText = 'color: var(--text-muted); font-style: italic; margin: 8px 0;';
        tableArea.appendChild(msg);
        return years;
      }

      const table = document.createElement('table');
      table.style.cssText = 'border-collapse: collapse; width: 100%; font-size: 0.85em;';

      const thead = document.createElement('thead');
      const hRow = document.createElement('tr');
      ['Year', 'Energy Avg', 'Sleep Avg', 'Flower (g)', 'State'].forEach((label) => {
        const th = document.createElement('th');
        th.textContent = label;
        th.style.cssText = 'text-align: left; padding: 4px 8px; border-bottom: 2px solid var(--background-modifier-border); white-space: nowrap;';
        hRow.appendChild(th);
      });
      thead.appendChild(hRow);
      table.appendChild(thead);

      const tbody = document.createElement('tbody');

      for (const y of years) {
        const tr = document.createElement('tr');
        tr.style.cssText = 'cursor: pointer;';

        if (y.isCurrent) {
          tr.style.background = 'var(--background-modifier-hover, rgba(0,0,0,0.05))';
        }

        const cells = [
          y.yearLabel || y.yearStartISO,
          y.energyAvg !== null ? `${y.energyAvg.toFixed(1)} ${y.energyArrow || '\u2192'}` : '\u2014',
          y.sleepAvg !== null ? `${y.sleepAvg.toFixed(1)}h` : '\u2014',
          y.flowerG.toFixed(1),
          y.dominantState || '\u2014',
        ];

        for (const cell of cells) {
          const td = document.createElement('td');
          td.textContent = String(cell);
          td.style.cssText = 'padding: 4px 8px; border-bottom: 1px solid var(--background-modifier-border); white-space: nowrap;';
          tr.appendChild(td);
        }

        tr.addEventListener('click', async () => {
          for (const child of Array.from(tbody.children)) {
            if (child instanceof HTMLElement) child.style.background = '';
          }
          tr.style.background = 'var(--background-modifier-hover, rgba(0,0,0,0.05))';
          await renderYearDetail(y.yearStartISO);
        });

        tbody.appendChild(tr);
      }

      table.appendChild(tbody);
      tableArea.appendChild(table);
      return years;
    }

    // Hoist the widget instance: the YearlyBoardWidget keeps a per-year DOM
    // cache (keyed by yearStartISO + content hash), so re-rendering an
    // unchanged year across clicks must reuse the SAME instance to hit it.
    const boardWidget = new YearlyBoardWidget({
      yearlyReview,
      viz: viz || {},
    });

    async function renderYearDetail(yearStartISO) {
      detailArea.innerHTML = '';

      const spacer = document.createElement('div');
      spacer.style.cssText = 'margin-top: 16px; border-top: 1px solid var(--background-modifier-border);';
      detailArea.appendChild(spacer);

      try {
        await boardWidget.render(dv, detailArea, {
          yearStartISO,
          onDayClick,
        });
      } catch (err) {
        appendError(detailArea, 'Yearly board render', err);
      }
    }

    const years = await renderOverview();
    const currentYear = years ? years.find((y) => y.isCurrent) : null;
    if (currentYear) {
      await renderYearDetail(currentYear.yearStartISO);
    }
  } catch (err) {
    appendError(el, 'Year lens', err);
  }
}
