// @ts-check
/**
 * TimelineWidget — renders CrossTrackerTimeline data as a visual vertical
 * timeline grouped by time-of-day periods.
 *
 * Constructor injection for all dependencies — no cJS() calls.
 * British English throughout.
 *
 * @module
 */

/**
 * Time-of-day periods for grouping timeline entries.
 */
const PERIODS = [
  { key: "early",    labelKey: "timeline.period_early",    min: 0,   max: 359  },
  { key: "morning",  labelKey: "timeline.period_morning",  min: 360, max: 719  },
  { key: "afternoon",labelKey: "timeline.period_afternoon", min: 720, max: 1019 },
  { key: "evening",  labelKey: "timeline.period_evening",  min: 1020,max: 1259 },
  { key: "night",    labelKey: "timeline.period_night",    min: 1260,max: 1439 },
];

export class TimelineWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.timeline - CrossTrackerTimeline instance (gatherEvents)
   * @param {Object} [deps.i18n] - i18n adapter with t() method
   */
  constructor({ timeline, i18n }) {
    /** @private */
    this._timeline = timeline;
    /** @private */
    this._i18n = i18n || { t: (k) => k };
  }

  /**
   * Translate a key — convenience wrapper.
   * @param {string} key
   * @param {Object} [params]
   * @returns {string}
   * @private
   */
  _t(key, params) {
    return this._i18n.t(key, params || {});
  }

  /**
   * Render a visual vertical timeline into a container.
   *
   * @param {Object} dv — Dataview API (passed through to CrossTrackerTimeline)
   * @param {HTMLElement} container
   * @param {string} dateISO — YYYY-MM-DD
   * @param {Array<Object>} configs — CrossTrackerTimeline configs array
   *   Each config: { tag, kind, label, icon, [timeFields], [summaryFn] }
   */
  render(dv, container, dateISO, configs) {
    /** @type {import('../components/CrossTrackerTimeline.js').CrossTrackerTimeline} */
    const tl = this._timeline;

    const events = tl.gatherEvents(dv, dateISO, configs);

    // Split events into timed (have a sortKey) and untimed (daily)
    const timed = events.filter((e) => Number.isFinite(e.sortKey));
    const untimed = events.filter((e) => !Number.isFinite(e.sortKey));

    const root = document.createElement("div");
    root.className = "timeline-widget-root";
    root.style.cssText = "position: relative; margin: 4px 0;";

    if (!events.length) {
      const empty = document.createElement("div");
      empty.textContent = this._t("timeline.no_entries");
      empty.style.cssText = "opacity: 0.7; font-style: italic; margin: 4px 0;";
      root.appendChild(empty);
      container.appendChild(root);
      return;
    }

    // ── Build the vertical timeline track ──
    const track = document.createElement("div");
    track.className = "timeline-track";
    track.style.cssText = `
      position: relative;
      padding: 0 0 0 28px;
    `;

    // The vertical line (pseudo-element equivalent via a child div)
    const vertLine = document.createElement("div");
    vertLine.className = "timeline-vert-line";
    vertLine.style.cssText = `
      position: absolute;
      left: 12px;
      top: 8px;
      bottom: 8px;
      width: 2px;
      background: var(--background-modifier-border);
      pointer-events: none;
    `;
    track.appendChild(vertLine);

    // ── Render timed entries grouped by period ──
    let currentPeriodIdx = -1;
    for (const e of timed) {
      const periodIdx = PERIODS.findIndex(
        (p) => e.sortKey >= p.min && e.sortKey <= p.max
      );

      if (periodIdx !== currentPeriodIdx) {
        // Draw period header
        currentPeriodIdx = periodIdx;
        const period = PERIODS[periodIdx];
        const periodDiv = document.createElement("div");
        periodDiv.className = "timeline-period-header";
        periodDiv.textContent = this._t(period.labelKey);
        periodDiv.style.cssText = `
          font-weight: 600;
          font-size: 0.8em;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          opacity: 0.7;
          margin: 14px 0 6px -14px;
          padding: 2px 0;
          border-bottom: 1px solid var(--background-modifier-border);
        `;
        track.appendChild(periodDiv);
      }

      // Render each entry as a timeline node
      track.appendChild(this._renderEntry(e));
    }

    // ── Render untimed (daily) entries ──
    if (untimed.length) {
      // Spacer before daily section
      const spacer = document.createElement("div");
      spacer.style.cssText = "height: 8px;";
      track.appendChild(spacer);

      const dailyHeader = document.createElement("div");
      dailyHeader.className = "timeline-period-header";
      dailyHeader.textContent = this._t("timeline.daily");
      dailyHeader.style.cssText = `
        font-weight: 600;
        font-size: 0.8em;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        opacity: 0.7;
        margin: 14px 0 6px -14px;
        padding: 2px 0;
        border-bottom: 1px solid var(--background-modifier-border);
      `;
      track.appendChild(dailyHeader);

      // Daily entries are rendered without dots — just as indented rows
      for (const e of untimed) {
        track.appendChild(this._renderDailyEntry(e));
      }
    }

    root.appendChild(track);
    container.appendChild(root);
  }

  /**
   * Render a single timed timeline entry with a dot node.
   * @param {Object} e — event from CrossTrackerTimeline
   * @returns {HTMLElement}
   * @private
   */
  _renderEntry(e) {
    const row = document.createElement("div");
    row.className = "timeline-entry";
    row.style.cssText = `
      display: flex;
      align-items: baseline;
      gap: 8px;
      padding: 4px 0 4px 0;
      position: relative;
    `;

    // Dot marker
    const dot = document.createElement("div");
    dot.className = "timeline-dot";
    dot.style.cssText = `
      position: absolute;
      left: -16px;
      top: 50%;
      transform: translateY(-50%);
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--interactive-accent);
      border: 2px solid var(--background-primary);
      flex-shrink: 0;
    `;
    row.appendChild(dot);

    // Time
    const timeEl = document.createElement("span");
    timeEl.className = "timeline-time";
    timeEl.textContent = e.time || "—";
    timeEl.style.cssText = `
      font-family: var(--font-monospace);
      font-size: 0.85em;
      opacity: 0.8;
      min-width: 3.5em;
      flex-shrink: 0;
    `;
    row.appendChild(timeEl);

    // Content (icon + summary)
    const content = document.createElement("span");
    content.className = "timeline-content";
    content.textContent = `${e.icon || ""} ${e.summary || ""}`.trim();
    content.style.cssText = "flex: 1; word-break: break-word;";
    row.appendChild(content);

    // Open link
    const path = (e.page && e.page.file && e.page.file.path)
      ? String(e.page.file.path)
      : null;
    if (path) {
      const link = document.createElement("a");
      link.className = "timeline-open";
      link.textContent = this._t("timeline.open");
      link.href = "#";
      link.title = this._t("timeline.open_title");
      link.style.cssText = `
        text-decoration: underline;
        cursor: pointer;
        opacity: 0.6;
        font-size: 0.8em;
        flex-shrink: 0;
        margin-left: auto;
      `;
      const app = /** @type {any} */ (globalThis).app;
      link.onclick = async (ev) => {
        ev.preventDefault();
        if (app && app.workspace) {
          await app.workspace.openLinkText(path, "", false);
        }
      };
      row.appendChild(link);
    }

    return row;
  }

  /**
   * Render a single untimed (daily) entry without a dot.
   * @param {Object} e — event from CrossTrackerTimeline
   * @returns {HTMLElement}
   * @private
   */
  _renderDailyEntry(e) {
    const row = document.createElement("div");
    row.className = "timeline-entry-daily";
    row.style.cssText = `
      display: flex;
      align-items: baseline;
      gap: 8px;
      padding: 4px 0 4px 4px;
      position: relative;
    `;

    // Content (icon + summary), no dot
    const content = document.createElement("span");
    content.className = "timeline-content";
    content.textContent = `${e.icon || ""} ${e.summary || ""}`.trim();
    content.style.cssText = "flex: 1; word-break: break-word;";

    if (!content.textContent) {
      content.textContent = `${e.icon || ""} ${e.label || "logged"}`.trim();
    }
    row.appendChild(content);

    // Open link
    const path = (e.page && e.page.file && e.page.file.path)
      ? String(e.page.file.path)
      : null;
    if (path) {
      const link = document.createElement("a");
      link.className = "timeline-open";
      link.textContent = this._t("timeline.open");
      link.href = "#";
      link.title = this._t("timeline.open_title");
      link.style.cssText = `
        text-decoration: underline;
        cursor: pointer;
        opacity: 0.6;
        font-size: 0.8em;
        flex-shrink: 0;
        margin-left: auto;
      `;
      const app = /** @type {any} */ (globalThis).app;
      link.onclick = async (ev) => {
        ev.preventDefault();
        if (app && app.workspace) {
          await app.workspace.openLinkText(path, "", false);
        }
      };
      row.appendChild(link);
    }

    return row;
  }
}
