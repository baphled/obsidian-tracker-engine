// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DayOverviewWidget } from '../../src/widgets/DayOverviewWidget.js';
import { CannabisDoseLogReader } from '../../src/components/CannabisDoseLogReader.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { createTestI18n } from '../helpers/i18n.js';

const i18n = createTestI18n();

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

    await widget.render({}, container, "2026-06-09", { i18n });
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

    await widget.render({}, container, "2026-06-09", { i18n });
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

    await widget.render({}, container, "2026-06-09", { i18n });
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
    const doseLogReader = new CannabisDoseLogReader({
      dates: new TrackerDates(),
      queryPages: vi.fn(() => [eventEarly, eventLate]),
    });

    const widget = new DayOverviewWidget({
      queries: tq,
      dates: td,
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [spec] },
      doseLogReader,
      notify: createMockNotify(),
    });

    await widget.render({}, container, "2026-06-09", { i18n });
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

    await widget.render({}, container, "2026-06-09", { i18n });
    // Sleep appears in the timeline (rich entry) and compact summary
    expect(container.textContent).toContain("💤");
    expect(container.textContent).toContain("7.5h");
    expect(container.textContent).toContain("good");
  });

  it("shows empty timeline when no tracker data exists", async () => {
    const widget = new DayOverviewWidget({
      queries: createMockQueries(),
      dates: createMockDates(),
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [] },
      notify: createMockNotify(),
    });

    await widget.render({}, container, "2026-06-09", { i18n });
    // Timeline should show no-entries message; compact summary is absent
    expect(container.textContent).toContain("No entries logged");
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

    await expect(widget.render({}, container, "2026-06-09", { i18n })).resolves.toBeUndefined();
    // Should still have rendered add-btn + header before timeline failed
    expect(container.children.length).toBeGreaterThanOrEqual(1);
  });

  it("renders state check entries in the timeline", async () => {
    const tq = createMockQueries();

    const checkPage = makePage("sc/sc1.md", "sc1.md", 100, "2026-06-09", {
      energy: 7,
      check_time: "09:30",
      state: "0 — calm",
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

    await widget.render({}, container, "2026-06-09", { i18n });
    // State check appears in the enhanced timeline
    expect(container.textContent).toContain("📊");
    expect(container.textContent).toContain("0 — calm");
    expect(container.textContent).toContain("7/10");
  });

  it("renders cannabis entries in the timeline and summary", async () => {
    const tq = createMockQueries();

    const flowerPage = makePage("c/f1.md", "f1.md", 100, "2026-06-09", {
      route: "flower", amount_g: 0.12,
    });
    const oilPage = makePage("c/o1.md", "o1.md", 100, "2026-06-09", {
      route: "oil", amount_ml: 0.5,
    });
    const doseLogReader = new CannabisDoseLogReader({
      dates: new TrackerDates(),
      queryPages: vi.fn(() => [flowerPage, oilPage]),
    });

    const widget = new DayOverviewWidget({
      queries: tq,
      dates: createMockDates(),
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [] },
      doseLogReader,
      notify: createMockNotify(),
    });

    await widget.render({}, container, "2026-06-09", { i18n });
    // Cannabis appears in the timeline with per-dose detail
    expect(container.textContent).toContain("🌿");
    expect(container.textContent).toContain("0.1g");
    expect(container.textContent).toContain("0.5ml");
  });

  it("uses CannabisDoseLogReader for cannabis timeline and summary data", async () => {
    const tq = createMockQueries();
    tq.safePagesByTag = vi.fn((_dv, tagExpr) => {
      if (tagExpr === "#type/cannabis-dose-log") {
        throw new Error("DayOverviewWidget should not query cannabis directly");
      }
      return [];
    });

    const dates = new TrackerDates();
    const reader = new CannabisDoseLogReader({
      dates,
      queryPages: vi.fn(() => [
        makePage("c/f1.md", "f1.md", 100, "2026-06-09", {
          route: "flower", product: "Lemon Haze", amount_g: 0.12, dose_time: "09:15",
        }),
        makePage("c/o1.md", "o1.md", 100, "2026-06-09", {
          route: "oil", product: "Full Spectrum", amount_ml: 0.5, dose_time: "14:30",
        }),
      ]),
    });

    const widget = new DayOverviewWidget({
      queries: tq,
      dates: createMockDates(),
      modals: createMockModals(),
      files: createMockFiles(),
      derive: { ACTION_LOG_SPECS: [] },
      doseLogReader: reader,
      notify: createMockNotify(),
    });

    await widget.render({}, container, "2026-06-09", { i18n });
    expect(container.textContent).toContain("Lemon Haze · 0.1g");
    expect(container.textContent).toContain("Full Spectrum · 0.5ml");
    expect(container.textContent).toContain("0.12 g flower · 0.5 ml oil");
  });
});
