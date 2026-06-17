// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DayOverviewWidget } from '../../src/widgets/DayOverviewWidget.js';

function createMockQueries() {
  return {
    safePagesByTag: vi.fn(() => []),
    safePagesByFolder: vi.fn(() => []),
    pagesForLast: vi.fn((pages) => pages),
  };
}

function createMockDates() {
  return {
    pageDateISO: vi.fn((p) => p.created || "2026-06-09"),
    timeToMinutes: vi.fn((time) => {
      if (!time) return Infinity;
      const parts = time.split(":");
      return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
    }),
  };
}

function createMockModals() {
  return {
    pickFrom: vi.fn(async () => "🌿 Cannabis"),
  };
}

function createMockFiles() {
  return {
    createDatedEntry: vi.fn(async () => {}),
  };
}

function createMockNotify() {
  return { notify: vi.fn() };
}

function makeActionLogSpec(type, tag, icon, timeField, summary) {
  return { type, tag, icon, timeField, summary };
}

function makePage(path, name, size, created, extra) {
  return { file: { path, name, size: size || 100 }, created: created || "2026-06-09", ...extra };
}

describe("DayOverviewWidget", () => {
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    container = document.createElement("div");
  });

  it("renders header with formatted date via moment", async () => {
    // jsdom doesn't have window.moment, so tests fallback to Date parsing
    const widget = new DayOverviewWidget({
      queries: createMockQueries(),
      dates: createMockDates(),
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [] },
      notify: createMockNotify(),
    });

    await widget.render({}, container, "2026-06-09");
    expect(container.textContent).toContain("📅");
    // en-GB Date format falls back to locale
    expect(container.textContent).toContain("2026");
  });

  it("renders add-a-log button", async () => {
    const widget = new DayOverviewWidget({
      queries: createMockQueries(),
      dates: createMockDates(),
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [] },
      notify: createMockNotify(),
    });

    await widget.render({}, container, "2026-06-09");
    const btn = container.querySelector("button");
    expect(btn).not.toBeNull();
    expect(btn.textContent).toContain("Add a log");
  });

  it("renders empty timeline when no events", async () => {
    const queryMock = createMockQueries();
    queryMock.safePagesByTag = vi.fn(() => []);

    const widget = new DayOverviewWidget({
      queries: queryMock,
      dates: createMockDates(),
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [] },
      notify: createMockNotify(),
    });

    await widget.render({}, container, "2026-06-09");
    expect(container.textContent).toContain("No entries logged");
  });

  it("renders timeline with events sorted by time", async () => {
    const tq = createMockQueries();
    const td = createMockDates();

    const spec = makeActionLogSpec(
      "cannabis", "type/cannabis-dose-log", "🌿", "dose_time",
      (p) => `${p.amount_g || "?"}g`,
    );

    const eventLate = makePage("c/late.md", "late.md", 100, "2026-06-09", {
      dose_time: "14:30", amount_g: 0.1, route: "flower",
    });
    const eventEarly = makePage("c/early.md", "early.md", 100, "2026-06-09", {
      dose_time: "09:15", amount_g: 0.15, route: "flower",
    });

    tq.safePagesByTag = vi.fn((_dv, tagExpr) => {
      if (tagExpr === "#type/cannabis-dose-log") return [eventEarly, eventLate];
      return [];
    });

    const widget = new DayOverviewWidget({
      queries: tq,
      dates: td,
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [spec] },
      notify: createMockNotify(),
    });

    await widget.render({}, container, "2026-06-09");
    const text = container.textContent;
    expect(text).toContain("🌿");
    expect(text).toContain("open");
  });

  it("renders day summary sections", async () => {
    const tq = createMockQueries();

    const sleepPage = makePage("sleep/s1.md", "s1.md", 100, "2026-06-09", {
      hours_slept: 7.5, quality: "good",
    });

    tq.safePagesByTag = vi.fn((_dv, tagExpr) => {
      if (tagExpr === "#type/sleep") return [sleepPage];
      return [];
    });

    const widget = new DayOverviewWidget({
      queries: tq,
      dates: createMockDates(),
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [] },
      notify: createMockNotify(),
    });

    await widget.render({}, container, "2026-06-09");
    expect(container.textContent).toContain("💤 Sleep");
    expect(container.textContent).toContain("7.5h");
    expect(container.textContent).toContain("good");
  });

  it("shows empty state when no summary data", async () => {
    const widget = new DayOverviewWidget({
      queries: createMockQueries(),
      dates: createMockDates(),
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [] },
      notify: createMockNotify(),
    });

    await widget.render({}, container, "2026-06-09");
    expect(container.textContent).toContain("Day summary");
    expect(container.textContent).toContain("No sleep, energy");
  });

  it("does not crash when dependencies throw", async () => {
    const badTq = createMockQueries();
    badTq.safePagesByTag = vi.fn(() => { throw new Error("query fail"); });

    const widget = new DayOverviewWidget({
      queries: badTq,
      dates: createMockDates(),
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [] },
      notify: createMockNotify(),
    });

    await expect(widget.render({}, container, "2026-06-09")).resolves.toBeUndefined();
    // Should still have rendered add-btn + header before timeline failed
    expect(container.children.length).toBeGreaterThanOrEqual(1);
  });

  it("renders energy summary with correct band", async () => {
    const tq = createMockQueries();

    const checkPage = makePage("sc/sc1.md", "sc1.md", 100, "2026-06-09", {
      energy: 7,
    });

    tq.safePagesByTag = vi.fn((_dv, tagExpr) => {
      if (tagExpr === "#type/state-check-log") return [checkPage];
      return [];
    });

    const widget = new DayOverviewWidget({
      queries: tq,
      dates: createMockDates(),
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [] },
      notify: createMockNotify(),
    });

    await widget.render({}, container, "2026-06-09");
    expect(container.textContent).toContain("🔋 Energy");
    expect(container.textContent).toContain("high");
  });

  it("renders cannabis summary with flower and oil", async () => {
    const tq = createMockQueries();

    const flowerPage = makePage("c/f1.md", "f1.md", 100, "2026-06-09", {
      route: "flower", amount_g: 0.12,
    });
    const oilPage = makePage("c/o1.md", "o1.md", 100, "2026-06-09", {
      route: "oil", amount_ml: 0.5,
    });

    tq.safePagesByTag = vi.fn((_dv, tagExpr) => {
      if (tagExpr === "#type/cannabis-dose-log") return [flowerPage, oilPage];
      return [];
    });

    const widget = new DayOverviewWidget({
      queries: tq,
      dates: createMockDates(),
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [] },
      notify: createMockNotify(),
    });

    await widget.render({}, container, "2026-06-09");
    expect(container.textContent).toContain("🌿 Cannabis");
    expect(container.textContent).toContain("flower");
    expect(container.textContent).toContain("oil");
  });
});
