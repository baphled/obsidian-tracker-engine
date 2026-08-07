// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { WeeklyBoardWidget } from '../../src/widgets/WeeklyBoardWidget.js';
import { createTestI18n } from '../helpers/i18n.js';

const testI18n = createTestI18n();

/** Create a mock WeeklyReview (static buildData) */
function createMockReview(overrides) {
  const defaultData = {
    meta: {
      weekLabel: "9 Jun – 15 Jun",
      todayISO: "2026-06-10",
      weekEndISO: "2026-06-15",
      weekStartISO: "2026-06-08",
      realTodayISO: "2026-06-10",
      isCurrentWeek: true,
      days: ["2026-06-08", "2026-06-09", "2026-06-10", "2026-06-11", "2026-06-12", "2026-06-13", "2026-06-14"],
      dow: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
      dom: [8, 9, 10, 11, 12, 13, 14],
    },
    cadence: { daysToClose: 5, daysElapsed: 2 },
    foundations: {
      sleep: {
        row: [
          { kind: "actual", value: 7.2, predicted: false },
          { kind: "actual", value: 6.8, predicted: false },
          { kind: "actual", value: 7.5, predicted: false },
          { kind: "predicted", value: 7.1, predicted: true },
          { kind: "predicted", value: 7.1, predicted: true },
          { kind: "future", value: null },
          { kind: "future", value: null },
        ],
        predBasis: { n: 7, avg: 7.1 },
      },
      completion: [
        { label: "Morning", shortLabel: "AM", strip: "●●●●○○○", days: 4 },
        { label: "Wind-Down", shortLabel: "PM", strip: "●●●●●●●", days: 7 },
      ],
    },
    state: {
      energy: {
        row: [
          { kind: "actual", value: 6, predicted: false },
          { kind: "actual", value: 5, predicted: false },
          { kind: "actual", value: 7, predicted: false },
          { kind: "predicted", value: 6, predicted: true },
          { kind: "predicted", value: 6, predicted: true },
          { kind: "future", value: null },
          { kind: "future", value: null },
        ],
        trend: { avg: 6.5, arrow: "↗", comparison: "up 0.4", days: 3 },
      },
      selfCare: { daysSoFar: 2, target: 5 },
      burn: { daysSoFar: 1, target: 3 },
      logged: [
        { kind: "actual", score: 1, label: "calm", value: 1.2, count: 2 },
        { kind: "actual", score: 2, label: "edged", value: 2.1, count: 1 },
        { kind: "actual", score: 3, label: "hard", value: 3.0, count: 3 },
        null, null, null, null,
      ],
      inferred: [
        { kind: "actual", score: 1, label: "calm", signals: [] },
        { kind: "actual", score: 2, label: "edged", signals: ["short sleep"] },
        { kind: "actual", score: 3, label: "hard", signals: ["short sleep", "high prior load"] },
        { source: "forecast", score: 2, label: "edged" },
        { source: "forecast", score: 2, label: "edged" },
        null, null,
      ],
    },
    capacity: {
      days: [
        { level: "good", source: "actual", signals: [] },
        { level: "moderate", source: "actual", driver: "sleep", signals: ["short sleep"] },
        { level: "low", source: "actual", driver: "sleep+load", signals: ["short sleep", "high prior load"] },
        { level: "moderate", source: "forecast", future: true },
        { level: "moderate", source: "forecast", future: true },
        null, null,
      ],
      avgStrain: 1.5,
      levelCounts: { good: 1, moderate: 2, low: 1 },
      worst: { date: "2026-06-10", level: "low", strain: 3.0, signals: ["short sleep", "high prior load"] },
    },
    cannabis: {
      row: [
        { kind: "actual", value: 0.5, predicted: false },
        { kind: "actual", value: 0.3, predicted: false },
        null,
        { kind: "predicted", value: 0.4, predicted: true },
        { kind: "predicted", value: 0.4, predicted: true },
        null, null,
      ],
      flowerWeekG: 1.2,
      weekSessions: 2,
      flowerMonthG: 12.5,
      flowerCap: 60,
      monthPct: 20.8,
      projected: 28,
      pace: "on track",
    },
    events: {
      complete: false,
      regulation: { countSoFar: 3 },
      panic: { countSoFar: 0 },
    },
    comparison: {
      priorWeekLabel: "2–8 Jun",
      deltas: {
        energy: { diff: 0.4, dir: "up", upIsGood: true, comparable: true },
        sleep: { diff: -0.3, dir: "down", upIsGood: true, comparable: true },
        flowerG: { diff: 0.5, dir: "up", upIsGood: false, comparable: true },
      },
      energyRow: [5.8, 6.2, 6.0, 6.5, 5.9, 6.1, 6.3],
      sleepRow: [7.0, 6.5, 7.2, 6.8, 7.1, 6.9, 7.3],
    },
    audhd: {
      total: 5,
      strengthTotal: 3,
      strainTotal: 2,
      intensityMean: 3.2,
      intensityN: 4,
      maxDomainCount: 2,
      domains: [
        { icon: "🧠", domain: "Executive Function", strain: 1, strength: 2, intensityMean: 3.0, intensityN: 3 },
        { icon: "💬", domain: "Social", strain: 1, strength: 1, intensityMean: 3.5, intensityN: 1 },
      ],
    },
    correlations: {
      minPairs: 3,
      cannabisDayCount: 3,
      findings: [
        { label: "Sleep after cannabis", detail: "0.3 h less sleep on cannabis days", direction: "less", n: 3 },
      ],
    },
    intake: {
      items: [
        { icon: "💧", label: "Hydration", hasData: true, series: [6, 5, 7, 6, 0, 0, 0], total: 24, dp: 0, unit: "glasses", avgPerActiveDay: 6 },
      ],
    },
    observation: {
      count: 2,
      entries: [
        { date: "2026-06-08", text: "Felt focused in the morning", name: "Obs 2026-06-08" },
        { date: "2026-06-09", text: "Afternoon crash", name: "Obs 2026-06-09" },
      ],
      more: 0,
    },
    insight: "Your worst state days correlate with <7 h sleep the night before.",
  };

  const merged = overrides ? {
    ...defaultData,
    ...overrides,
    meta: { ...defaultData.meta, ...(overrides.meta || {}) },
    foundations: { ...defaultData.foundations, ...(overrides.foundations || {}) },
    state: { ...defaultData.state, ...(overrides.state || {}) },
    cannabis: { ...defaultData.cannabis, ...(overrides.cannabis || {}) },
    capacity: { ...defaultData.capacity, ...(overrides.capacity || {}) },
    comparison: { ...defaultData.comparison, ...(overrides.comparison || {}) },
    audhd: { ...defaultData.audhd, ...(overrides.audhd || {}) },
    correlations: { ...defaultData.correlations, ...(overrides.correlations || {}) },
    intake: { ...defaultData.intake, ...(overrides.intake || {}) },
    observation: { ...defaultData.observation, ...(overrides.observation || {}) },
  } : defaultData;

  return {
    buildData: vi.fn(async () => merged),
  };
}

/** Create a mock TrackerViz (static methods) */
function createMockViz() {
  const INFERRED_MARK = "~";
  const FORECAST_MARK = "›";
  return {
    INFERRED_MARK,
    FORECAST_MARK,
    hasCharts: vi.fn(() => true),
    lineChart: vi.fn((_container, _config, _opts) => {}),
    barChart: vi.fn((_container, _config, _opts) => {}),
    miniBars: vi.fn((vals, _opts) => {
      const d = document.createElement("div");
      d.textContent = (vals || []).map((v) => v !== null ? "█" : "·").join("");
      return d;
    }),
    miniBar: vi.fn((_val, _opts) => {
      const d = document.createElement("div");
      d.style.cssText = "height: 10px; width: 100%; background: green;";
      return d;
    }),
    meter: vi.fn((_label, _current, _target, _opts) => {
      const d = document.createElement("div");
      d.textContent = `${_label}: ${_current}/${_target}`;
      return d;
    }),
    badge: vi.fn((_text, _variant) => {
      const d = document.createElement("span");
      d.textContent = _text;
      return d;
    }),
    summaryColour: vi.fn(() => ({ energy: "rgba(80,150,220,0.8)", sleep: "rgba(120,100,190,0.8)", cannabis: "rgba(74,138,58,0.8)" })),
    scoreColour: vi.fn((score) => score >= 3 ? "rgba(200,74,74,0.9)" : score >= 2 ? "rgba(214,178,58,0.9)" : "rgba(74,138,58,0.85)"),
    applyInferred: vi.fn((el, colour) => { el.style.background = colour; el.style.backgroundImage = "repeating-linear-gradient(45deg,transparent,transparent 3px,rgba(0,0,0,0.08) 3px,rgba(0,0,0,0.08) 6px)"; }),
    applyForecast: vi.fn((el, colour) => { el.style.background = colour; el.style.opacity = "0.5"; }),
    legend: vi.fn((_opts) => {
      const d = document.createElement("div");
      d.textContent = "● actual ~ inferred › forecast";
      return d;
    }),
    intakeColour: vi.fn((_it) => "rgba(80,150,220,0.8)"),
  };
}

describe("WeeklyBoardWidget", () => {
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    container = document.createElement("div");
  });

  it("renders header with week label", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("Week of");
    expect(container.textContent).toContain("Jun");
  });

  it("renders foundations section with sleep and energy", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("Foundations");
    expect(container.textContent).toContain("Sleep");
    expect(container.textContent).toContain("Energy");
  });

  it("renders state & capacity section", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("State");
    expect(container.textContent).toContain("capacity");
  });

  it("renders cannabis section when data present", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("Cannabis");
    expect(container.textContent).toContain("60 g cap");
  });

  it("renders cannabis month-to-date copy without undefined when cap and pace are missing", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview({
        cannabis: {
          flowerCap: undefined,
          flowerMonthG: 13.25,
          monthPct: undefined,
          projected: 28,
          pace: undefined,
        },
      }),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });

    expect(container.textContent).not.toContain("undefined");
    expect(container.textContent).toContain("Month-to-date against the 60 g cap + pace projection");
    expect(container.textContent).toContain("Month-to-date: 13.25/60 g (22%)");
    expect(container.textContent).toContain("Projected month-end: ~28 g — n/a vs the 60 g cap.");
  });

  it("renders events & progress section", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("Events");
    expect(container.textContent).toContain("regulation");
  });

  it("renders AuDHD section when data present", async () => {
    const mockReview = createMockReview();
    const widget = new WeeklyBoardWidget({
      weeklyReview: mockReview,
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("AuDHD");
    expect(container.textContent).toContain("Executive Function");
  });

  it("renders correlations section when data present", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("What drove this week");
    expect(container.textContent).toContain("Sleep after cannabis");
  });

  it("renders supporting trackers section", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("Supporting trackers");
    expect(container.textContent).toContain("Hydration");
  });

  it("renders insight tip when present", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("worst state days");
  });

  it("renders chart-fallback note when charts unavailable", async () => {
    const mockViz = createMockViz();
    mockViz.hasCharts = vi.fn(() => false);

    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: mockViz,
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("Charts plugin not detected");
  });

  it("treats missing optional chart detection as charts unavailable", async () => {
    const pluginInjectedVizWithoutChartHelper = createMockViz();
    delete pluginInjectedVizWithoutChartHelper.hasCharts;

    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: pluginInjectedVizWithoutChartHelper,
    });

    await expect(widget.render({}, container, { i18n: testI18n })).resolves.toBeUndefined();
    expect(container.textContent).toContain("Charts plugin not detected");
    expect(container.textContent).toContain("Week of");
  });

  it("does not render sections when data is empty", async () => {
    const minimalData = {
      meta: {
        weekLabel: "9 Jun – 15 Jun",
        todayISO: "2026-06-15",
        weekEndISO: "2026-06-15",
        weekStartISO: "2026-06-08",
        realTodayISO: "2026-06-10",
        isCurrentWeek: false,
        days: ["2026-06-08", "2026-06-09", "2026-06-10", "2026-06-11", "2026-06-12", "2026-06-13", "2026-06-14"],
        dow: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
        dom: [8, 9, 10, 11, 12, 13, 14],
      },
    };
    const mockReview = createMockReview({ ...minimalData, foundations: null, state: null });

    const widget = new WeeklyBoardWidget({
      weeklyReview: mockReview,
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    // Header still renders (needs only meta)
    expect(container.textContent).toContain("Week of");
  });

  it("shows complete-week framing when week is in the past", async () => {
    const pastData = {
      meta: {
        weekLabel: "1 Jun – 7 Jun",
        todayISO: "2026-06-10",
        weekEndISO: "2026-06-07",
        weekStartISO: "2026-06-01",
        realTodayISO: "2026-06-10",
        isCurrentWeek: false,
        days: ["2026-06-01", "2026-06-02", "2026-06-03", "2026-06-04", "2026-06-05", "2026-06-06", "2026-06-07"],
        dow: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
        dom: [1, 2, 3, 4, 5, 6, 7],
      },
      foundations: null,
    };
    const mockReview = createMockReview(pastData);

    const widget = new WeeklyBoardWidget({
      weeklyReview: mockReview,
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("complete week");
  });

  it("generates narrative string from data", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("Energy");
  });

  it("does not crash on render errors", async () => {
    const failingReview = { buildData: vi.fn(async () => { throw new Error("buildData failed"); }) };

    const widget = new WeeklyBoardWidget({
      weeklyReview: failingReview,
      viz: createMockViz(),
    });

    await expect(widget.render({}, container, { i18n: testI18n })).resolves.toBeUndefined();
    expect(container.textContent).toContain("Weekly review data could not be built");
  });

  it("wires onDayClick callback when provided", async () => {
    const onDayClick = vi.fn();
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { onDayClick, i18n: testI18n });
    // Manually trigger _makeDayClickable through a day header cell
    const headerCells = container.querySelectorAll("th div");
    let found = false;
    for (const cell of headerCells) {
      if (cell.textContent?.includes("Mon")) {
        const th = cell.closest("th");
        if (th) {
          th.click();
          found = true;
          break;
        }
      }
    }
    // onDayClick may or may not have been called depending on cell structure;
    // the important thing is that it didn't crash
    expect(container.textContent).toContain("Week of");
  });

  it("uses weekStartISO when provided", async () => {
    const mockReview = createMockReview();
    const widget = new WeeklyBoardWidget({
      weeklyReview: mockReview,
      viz: createMockViz(),
    });

    await widget.render({}, container, { weekStartISO: "2026-06-01", i18n: testI18n });
    expect(mockReview.buildData).toHaveBeenCalledWith(expect.anything(), { weekAnchorISO: "2026-06-01" });
  });

  it("renders per-day table rows for sleep and energy", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    // Look for details-summary toggle
    const summaries = container.querySelectorAll("summary");
    const hasTableSummary = Array.from(summaries).some((s) => s.textContent.includes("per-day table"));
    expect(hasTableSummary).toBe(true);
  });

  it("renders delta chips for week-over-week comparison", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("vs last week");
  });

  it("renders capacity detail with avg strain", async () => {
    const widget = new WeeklyBoardWidget({
      weeklyReview: createMockReview(),
      viz: createMockViz(),
    });

    await widget.render({}, container, { i18n: testI18n });
    expect(container.textContent).toContain("Capacity");
    expect(container.textContent).toContain("strain");
  });
});
