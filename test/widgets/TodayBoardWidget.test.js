// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TodayBoardWidget } from '../../src/widgets/TodayBoardWidget.js';
import { TAGS } from '../../src/constants/tags.js';
import { createTestI18n } from '../helpers/i18n.js';
import { TRACKER_CONFIG_FIXTURE } from '../fixtures/tracker-config-fixture.js';

function createMockQueries() {
  return {
    safePagesByTag: vi.fn(() => []),
    safePagesByFolder: vi.fn(() => []),
    pagesForLast: vi.fn((pages) => pages),
    dayISOSet: vi.fn(() => new Set()),
    countInWeek: vi.fn(() => 0),
    countInMonth: vi.fn(() => 0),
    lastEntryLabel: vi.fn(() => "never"),
  };
}

function createMockDates() {
  const now = new Date("2026-06-10T10:00:00");
  return {
    todayISO: vi.fn(() => "2026-06-10"),
    daysAgoISO: vi.fn((n) => {
      const d = new Date("2026-06-10");
      d.setDate(d.getDate() - n);
      return d.toISOString().slice(0, 10);
    }),
    allowancePeriod: vi.fn(() => ({ start: "2026-05-24", end: "2026-06-23", label: "24 May → 23 Jun" })),
    weekStartISO: vi.fn(() => "2026-06-08"),
    pageDateISO: vi.fn((p) => p.created || "2026-06-10"),
    streakEndingToday: vi.fn(() => 0),
    last7Strip: vi.fn(() => "○○○○○○○"),
    timeToMinutes: vi.fn((t) => 0),
  };
}

function createMockDerive() {
  return {
    ACTION_LOG_SPECS: [],
    dateMapNumber: vi.fn(() => ({})),
    windowMeanFromMap: vi.fn(() => ({ n: 0, avg: null })),
    cannabisCapContribution: vi.fn(() => 0),
    projectMonthEnd: vi.fn(() => null),
    weeklyEnergyTrend: vi.fn(() => ({
      thisAvg: null, arrow: "—", comparison: "no data", daysThisWeek: 0,
    })),
  };
}

function createMockCannabisCap() {
  return {
    CANNABIS_MONTHLY_CAP_FLOWER_G: 60,
    doseLogReader: {
      pages: vi.fn(() => []),
      allowancePages: vi.fn((pages) => pages),
      totals: vi.fn(() => ({ oilMl: 0, flowerG: 0 })),
      lastDoseLabel: vi.fn(() => 'never'),
    },
    render: vi.fn(async () => {}),
  };
}

function makePage(path, name, size, created, extra) {
  return { file: { path, name, size: size || 100 }, created: created || "2026-06-10", ...extra };
}

describe("TodayBoardWidget", () => {
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    container = document.createElement("div");
  });

  it("renders phase banner matching current time phase", async () => {
    const widget = new TodayBoardWidget({
      queries: createMockQueries(),
      dates: createMockDates(),
      derive: createMockDerive(),
      cannabisCapWidget: createMockCannabisCap(),
    });

    await widget.render({}, container);
    // Phase banner should contain one of the known phase prompts
    const text = container.textContent;
    const hasPhase = text.includes("Morning") || text.includes("Mid-day") || text.includes("Evening") || text.includes("Night");
    expect(hasPhase).toBe(true);
  });

  it("renders foundations section", async () => {
    const tq = createMockQueries();
    tq.safePagesByTag = vi.fn(() => []);
    tq.dayISOSet = vi.fn(() => new Set(["2026-06-10"]));
    tq.streakEndingToday = vi.fn(() => 3);

    const widget = new TodayBoardWidget({
      queries: tq,
      dates: createMockDates(),
      derive: createMockDerive(),
      cannabisCapWidget: createMockCannabisCap(),
    });

    await widget.render({}, container);
    expect(container.textContent).toContain("Sleep");
    expect(container.textContent).toContain("Morning");
    expect(container.textContent).toContain("Wind-Down");
  });

  describe("interactive day circles", () => {
    it("filled circles show hover info for logged days", async () => {
      const tq = createMockQueries();
      tq.safePagesByTag = vi.fn(() => []);
      tq.dayISOSet = vi.fn(() => new Set(["2026-06-10"]));

      const widget = new TodayBoardWidget({
        queries: tq,
        dates: createMockDates(),
        derive: createMockDerive(),
        cannabisCapWidget: createMockCannabisCap(),
        settings: { trackerConfigs: TRACKER_CONFIG_FIXTURE },
      });

      await widget.render({}, container);

      const allSpans = container.querySelectorAll("span");
      const filledCircle = /** @type {HTMLElement|undefined} */ (
        Array.from(allSpans).find(
          (el) => el.title && el.title.startsWith("2026-06-10")
        )
      );
      expect(filledCircle).toBeTruthy();
      expect(/** @type {HTMLElement} */ (filledCircle).title).toContain("logged");
    });

    it("empty circles are clickable (cursor pointer)", async () => {
      const tq = createMockQueries();
      tq.safePagesByTag = vi.fn(() => []);
      tq.dayISOSet = vi.fn(() => new Set(["2026-06-10"]));

      const widget = new TodayBoardWidget({
        queries: tq,
        dates: createMockDates(),
        derive: createMockDerive(),
        cannabisCapWidget: createMockCannabisCap(),
      });

      await widget.render({}, container);

      const allSpans = container.querySelectorAll("span");
      const dayCircleContainers = Array.from(allSpans).filter(
        (el) => el.style.display === "inline-flex"
          && el.style.fontFamily.includes("monospace")
      );
      expect(dayCircleContainers.length).toBe(5);

      for (const containerEl of dayCircleContainers) {
        const circles = /** @type {HTMLCollection} */ (containerEl.children);
        expect(circles.length).toBe(7);
        const lastCircle = /** @type {HTMLElement} */ (circles[6]);
        expect(lastCircle.textContent).toBe("\u25cf");
        expect(lastCircle.style.cursor).not.toBe("pointer");
        for (let i = 0; i < 6; i++) {
          const circle = /** @type {HTMLElement} */ (circles[i]);
          expect(circle.textContent).toBe("\u25cb");
          expect(circle.style.cursor).toBe("pointer");
        }
      }
    });

    it("empty circles pass correct fileClassName to openEntryModal", async () => {
      const openEntryModal = vi.fn();
      const win = /** @type {Window & { TrackerEngine?: { plugin: { openEntryModal: Function } } }} */ (window);
      const originalTrackerEngine = win.TrackerEngine;
      win.TrackerEngine = { plugin: { openEntryModal } };

      const tq = createMockQueries();
      tq.safePagesByTag = vi.fn(() => []);
      tq.dayISOSet = vi.fn(() => new Set(["2026-06-10"]));

      const widget = new TodayBoardWidget({
        queries: tq,
        dates: createMockDates(),
        derive: createMockDerive(),
        cannabisCapWidget: createMockCannabisCap(),
        settings: { trackerConfigs: TRACKER_CONFIG_FIXTURE },
      });

      await widget.render({}, container);

      const allSpans = container.querySelectorAll("span");
      const dayCircleContainer = /** @type {HTMLElement|undefined} */ (
        Array.from(allSpans).find(
          (el) => el.style.display === "inline-flex"
            && el.style.fontFamily.includes("monospace")
        )
      );
      expect(dayCircleContainer).toBeTruthy();

      const circles = /** @type {HTMLCollection} */ (/** @type {HTMLElement} */ (dayCircleContainer).children);
      expect(circles.length).toBe(7);

      /** @type {HTMLElement} */ (circles[0]).click();
      expect(openEntryModal).toHaveBeenCalledTimes(1);
      expect(openEntryModal).toHaveBeenCalledWith(
        expect.objectContaining({
          fileClassName: "Daily Sleep Tracker",
          initialValues: expect.objectContaining({ date: "2026-06-04" }),
        })
      );

      win.TrackerEngine = originalTrackerEngine;
    });

    it("empty circles call openEntryModal with the exact day's date", async () => {
      const openEntryModal = vi.fn();
      const win = /** @type {Window & { TrackerEngine?: { plugin: { openEntryModal: Function } } }} */ (window);
      const originalTrackerEngine = win.TrackerEngine;
      win.TrackerEngine = { plugin: { openEntryModal } };

      const tq = createMockQueries();
      tq.safePagesByTag = vi.fn(() => []);
      tq.dayISOSet = vi.fn(() => new Set(["2026-06-10"]));

      const widget = new TodayBoardWidget({
        queries: tq,
        dates: createMockDates(),
        derive: createMockDerive(),
        cannabisCapWidget: createMockCannabisCap(),
      });

      await widget.render({}, container);

      const allSpans = container.querySelectorAll("span");
      const dayCircleContainer = /** @type {HTMLElement|undefined} */ (
        Array.from(allSpans).find(
          (el) => el.style.display === "inline-flex"
            && el.style.fontFamily.includes("monospace")
        )
      );
      expect(dayCircleContainer).toBeTruthy();

      const circles = /** @type {HTMLCollection} */ (/** @type {HTMLElement} */ (dayCircleContainer).children);
      expect(circles.length).toBe(7);

      /** @type {HTMLElement} */ (circles[3]).click();
      expect(openEntryModal).toHaveBeenCalledTimes(1);
      expect(openEntryModal).toHaveBeenCalledWith(
        expect.objectContaining({
          initialValues: expect.objectContaining({ date: "2026-06-07" }),
        })
      );

      /** @type {HTMLElement} */ (circles[0]).click();
      expect(openEntryModal).toHaveBeenCalledTimes(2);
      const secondCall = openEntryModal.mock.calls[1][0];
      expect(secondCall.initialValues.date).toBe("2026-06-04");

      win.TrackerEngine = originalTrackerEngine;
    });

    it("filled circles open tracker file on click", async () => {
      const tq = createMockQueries();
      const sleepPage = makePage(
        "sleep/2026-06-10.md", "2026-06-10", 100, "2026-06-10",
        { hours_slept: 7.5, quality: "restful" }
      );
      tq.safePagesByTag = vi.fn((_dv, tag) => {
        if (tag === "#type/sleep") return [sleepPage];
        return [];
      });
      tq.dayISOSet = vi.fn(() => new Set(["2026-06-10"]));

      const openLinkText = vi.fn();
      const originalApp = globalThis.app;
      globalThis.app = /** @type {any} */ ({ workspace: { openLinkText } });

      const widget = new TodayBoardWidget({
        queries: tq,
        dates: createMockDates(),
        derive: createMockDerive(),
        cannabisCapWidget: createMockCannabisCap(),
      });

      await widget.render({}, container);

      const allSpans = container.querySelectorAll("span");
      const filledCircle = /** @type {HTMLElement|undefined} */ (
        Array.from(allSpans).find(
          (el) => el.title && el.title.includes("2026-06-10")
        )
      );
      expect(filledCircle).toBeTruthy();
      expect(/** @type {HTMLElement} */ (filledCircle).style.cursor).toBe("pointer");

      /** @type {HTMLElement} */ (filledCircle).click();
      expect(openLinkText).toHaveBeenCalledTimes(1);
      expect(openLinkText).toHaveBeenCalledWith("sleep/2026-06-10.md", "", false);

      globalThis.app = originalApp;
    });

    it("shows entry details in filled circle hover for sleep tracker", async () => {
      const tq = createMockQueries();
      const sleepPage = makePage(
        "sleep/2026-06-10.md", "2026-06-10", 100, "2026-06-10",
        { hours_slept: 7.5, quality: "restful" }
      );
      tq.safePagesByTag = vi.fn((_dv, tag) => {
        if (tag === "#type/sleep") return [sleepPage];
        return [];
      });
      tq.dayISOSet = vi.fn(() => new Set(["2026-06-10"]));

      const widget = new TodayBoardWidget({
        queries: tq,
        dates: createMockDates(),
        derive: createMockDerive(),
        cannabisCapWidget: createMockCannabisCap(),
      });

      await widget.render({}, container);

      const allSpans = container.querySelectorAll("span");
      const detailCircle = /** @type {HTMLElement|undefined} */ (
        Array.from(allSpans).find(
          (el) => el.title && el.title.includes("7.5h")
        )
      );
      expect(detailCircle).toBeTruthy();
      expect(/** @type {HTMLElement} */ (detailCircle).title).toContain("quality: restful");
    });
  });

  it("renders headline teasers when sleep data available", async () => {
    const tderive = createMockDerive();
    tderive.dateMapNumber = vi.fn(() => ({}));
    tderive.windowMeanFromMap = vi.fn(() => ({ n: 5, avg: 7.2 }));

    const widget = new TodayBoardWidget({
      queries: createMockQueries(),
      dates: createMockDates(),
      derive: tderive,
      cannabisCapWidget: createMockCannabisCap(),
    });

    await widget.render({}, container);
    expect(container.textContent).toContain("Sleep");
  });

  it("renders state sensors section", async () => {
    const tderive = createMockDerive();
    tderive.weeklyEnergyTrend = vi.fn(() => ({
      thisAvg: 6.5, arrow: "→", comparison: "similar", daysThisWeek: 4,
    }));

    const widget = new TodayBoardWidget({
      queries: createMockQueries(),
      dates: createMockDates(),
      derive: tderive,
      cannabisCapWidget: createMockCannabisCap(),
    });

    await widget.render({}, container);
    expect(container.textContent).toContain("Energy");
    expect(container.textContent).toContain("Self-Care");
    expect(container.textContent).toContain("Burn");
  });

  it("renders cannabis section via CannabisCapWidget", async () => {
    const ccWidget = createMockCannabisCap();

    const widget = new TodayBoardWidget({
      queries: createMockQueries(),
      dates: createMockDates(),
      derive: createMockDerive(),
      cannabisCapWidget: ccWidget,
    });

    await widget.render({}, container);
    expect(ccWidget.render).toHaveBeenCalled();
    expect(container.textContent).toContain("Cannabis");
  });

  it("passes preloaded cannabis pages into the compact cannabis widget", async () => {
    const dosePages = [makePage("cannabis/2026-06-10.md", "2026-06-10")];
    const tq = createMockQueries();
    tq.safePagesByTag = vi.fn((_dv, tag) => {
      if (tag === TAGS.CANNABIS) return dosePages;
      return [];
    });
    const ccWidget = createMockCannabisCap();
    ccWidget.doseLogReader.pages = vi.fn(() => dosePages);
    ccWidget.doseLogReader.allowancePages = vi.fn((pages) => pages);

    const render = vi.fn(async (_container, _mode, opts) => {
      expect(opts.pages).toBe(dosePages);
    });

    const widget = new TodayBoardWidget({
      queries: tq,
      dates: createMockDates(),
      derive: createMockDerive(),
      cannabisCapWidget: { ...ccWidget, render },
    });

    await widget.render({}, container);

    expect(render).toHaveBeenCalled();
  });

  it("falls back to never when the cannabis last-dose label is undefined", async () => {
    const tq = createMockQueries();
    tq.lastEntryLabel = vi.fn(() => undefined);

    const widget = new TodayBoardWidget({
      queries: tq,
      dates: createMockDates(),
      derive: createMockDerive(),
      cannabisCapWidget: createMockCannabisCap(),
    });

    await widget.render({}, container);

    const cannabisHeading = Array.from(container.querySelectorAll("h4")).find(
      (el) => el.textContent?.includes("Cannabis treatment")
    );
    expect(cannabisHeading).toBeTruthy();

    const cannabisCard = cannabisHeading.parentElement;
    expect(cannabisCard).toBeTruthy();
    expect(cannabisCard.textContent).toContain("Last dose: never");
    expect(cannabisCard.textContent).not.toContain("undefined");
  });

  it("renders events section", async () => {
    const tq = createMockQueries();
    tq.countInMonth = vi.fn(() => 5);

    const widget = new TodayBoardWidget({
      queries: tq,
      dates: createMockDates(),
      derive: createMockDerive(),
      cannabisCapWidget: createMockCannabisCap(),
    });

    await widget.render({}, container);
    expect(container.textContent).toContain("Events");
  });

  it("does not crash on dependency errors", async () => {
    const badTq = createMockQueries();
    badTq.safePagesByTag = vi.fn(() => { throw new Error("fail"); });

    const widget = new TodayBoardWidget({
      queries: badTq,
      dates: createMockDates(),
      derive: createMockDerive(),
      cannabisCapWidget: createMockCannabisCap(),
    });

    await expect(widget.render({}, container)).resolves.toBeUndefined();
    expect(container.children.length).toBeGreaterThanOrEqual(1);
  });

  it("uses phase-adaptive ordering (day phase)", async () => {
    // The mock date is 10:00AM → "morning" phase
    // Test is implicitly morning-phase because Date mock may not work in jsdom
    const widget = new TodayBoardWidget({
      queries: createMockQueries(),
      dates: createMockDates(),
      derive: createMockDerive(),
      cannabisCapWidget: createMockCannabisCap(),
    });

    await widget.render({}, container);
    // Phase banner rendered first
    const firstChild = container.children[0];
    expect(firstChild.textContent).toContain("Morning");
  });

  describe("PhaseChecklistWidget integration", () => {
    /** @type {ReturnType<typeof createTestI18n>} */
    let i18n;

    beforeEach(() => {
      i18n = createTestI18n();
    });

    it("renders phase checklist when i18n is provided (morning phase)", async () => {
      const widget = new TodayBoardWidget({
        queries: createMockQueries(),
        dates: createMockDates(),
        derive: createMockDerive(),
        cannabisCapWidget: createMockCannabisCap(),
        i18n,
      });
      // Mock to 10am so TodayBoard picks "morning" phase
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-10T10:00:00"));

      await widget.render({}, container);

      // PhaseChecklistWidget now always renders "Today's Routines" banner
      expect(container.textContent).toContain("Today's Routines");
      expect(container.textContent).toContain("Morning Routine");
      vi.useRealTimers();
    });

    it("renders all routine sections even during day phase", async () => {
      const widget = new TodayBoardWidget({
        queries: createMockQueries(),
        dates: createMockDates(),
        derive: createMockDerive(),
        cannabisCapWidget: createMockCannabisCap(),
        i18n,
      });
      // Mock to 14h (day phase)
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-10T14:00:00"));

      await widget.render({}, container);

      // All routine sections render regardless of time of day
      expect(container.textContent).toContain("Today's Routines");
      expect(container.textContent).toContain("Wind-Down");
      vi.useRealTimers();
    });

    it("renders wind-down checklist when phase is evening", async () => {
      const widget = new TodayBoardWidget({
        queries: createMockQueries(),
        dates: { ...createMockDates(), pageDateISO: vi.fn(() => "2026-06-10") },
        derive: createMockDerive(),
        cannabisCapWidget: createMockCannabisCap(),
        i18n,
      });
      // Mock to 20h (evening phase)
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-10T20:00:00"));

      await widget.render({}, container);

      // PhaseChecklistWidget always shows all sections including Wind-Down
      expect(container.textContent).toContain("Today's Routines");
      expect(container.textContent).toContain("Wind-Down");
      vi.useRealTimers();
    });

    it("does not crash when phase checklist throws", async () => {
      // Provide a broken i18n that throws on t()
      const brokenI18n = { t: vi.fn(() => { throw new Error("i18n crash"); }) };
      const widget = new TodayBoardWidget({
        queries: createMockQueries(),
        dates: createMockDates(),
        derive: createMockDerive(),
        cannabisCapWidget: createMockCannabisCap(),
        i18n: /** @type {any} */ (brokenI18n),
      });

      await expect(widget.render({}, container)).resolves.not.toThrow();
      // Should still render other sections (banner etc.)
      expect(container.textContent).toContain("Sleep");
    });
  });
});
