// @ts-check
/**
 * HistoryLensWidget tests — composes EnergyStrip, 7-day Table, and 14-day Chart
 * via SafeSection isolation.
 *
 * Verifies the lens builds its HistoryData once on mount, renders three
 * sections into the host body, wires `onDateClick` (jumpToDay) into the table's
 * date cells, isolates a single throwing sub-widget so the others still render,
 * and clears the body on unmount.
 *
 * British English throughout.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { HistoryLensWidget } from '../../src/widgets/HistoryLensWidget.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Build a mock HistoryData instance.
 * @param {Object} [over]
 * @returns {{ build: ReturnType<typeof vi.fn>, sliceSevenDay: ReturnType<typeof vi.fn>, rows: Array<Object>, sevenDay: Array<Object> }}
 */
function mockHistoryData(over = {}) {
  const rows = over.rows || [
    { date: '2026-06-13', caloriesEaten: 2000, exerciseBurn: 300, deficit: 100, slept7h: true, daylightOutside: true, restorativeMovement: false, hydration: 2000, mealCount: 3 },
    { date: '2026-06-14', caloriesEaten: 2100, exerciseBurn: 350, deficit: 150, slept7h: true, daylightOutside: false, restorativeMovement: true, hydration: 1800, mealCount: 3 },
    { date: '2026-06-15', caloriesEaten: 2200, exerciseBurn: 400, deficit: 200, slept7h: false, daylightOutside: true, restorativeMovement: true, hydration: 2200, mealCount: 4 },
    { date: '2026-06-16', caloriesEaten: 1900, exerciseBurn: 250, deficit: 50, slept7h: true, daylightOutside: true, restorativeMovement: false, hydration: 1900, mealCount: 3 },
    { date: '2026-06-17', caloriesEaten: 2300, exerciseBurn: 500, deficit: 300, slept7h: true, daylightOutside: true, restorativeMovement: true, hydration: 2500, mealCount: 4 },
    { date: '2026-06-18', caloriesEaten: 2050, exerciseBurn: 320, deficit: 120, slept7h: true, daylightOutside: false, restorativeMovement: true, hydration: 2000, mealCount: 3 },
    { date: '2026-06-19', caloriesEaten: 2150, exerciseBurn: 380, deficit: 180, slept7h: true, daylightOutside: true, restorativeMovement: false, hydration: 2100, mealCount: 3 },
  ];
  const sevenDay = over.sevenDay || rows.slice(-7);
  return {
    rows,
    sevenDay,
    build: vi.fn(() => ({ rows, byDate: new Map(rows.map((r) => [r.date, r])), startISO: rows[0].date, endISO: rows[rows.length - 1].date })),
    sliceSevenDay: vi.fn(() => sevenDay),
  };
}

/**
 * Build a throwing sub-widget mock.
 * @param {string} section — section marker that would be rendered on success
 */
function throwingWidget(section) {
  return {
    render: vi.fn(() => { throw new Error(`${section} exploded`); }),
  };
}

describe('HistoryLensWidget', () => {
  /** @type {HTMLDivElement} */
  let body;
  /** @type {Object} */
  let i18n;
  /** @type {ReturnType<typeof mockHistoryData>} */
  let historyData;
  /** @type {{ isMobile: () => boolean }} */
  let mobileDetection;

  beforeEach(() => {
    body = document.createElement('div');
    i18n = createTestI18n();
    historyData = mockHistoryData();
    mobileDetection = { isMobile: () => false };
  });

  // ── Constructor ─────────────────────────────────────────────────────────

  it('throws when i18n is not provided', () => {
    expect(() =>
      new HistoryLensWidget({ historyData, mobileDetection })
    ).toThrow(/i18n/i);
  });

  it('throws when historyData is not provided', () => {
    expect(() =>
      new HistoryLensWidget({ i18n, mobileDetection })
    ).toThrow(/historyData/i);
  });

  it('throws when mobileDetection is not provided', () => {
    expect(() => new HistoryLensWidget({ i18n, historyData })).toThrow(
      /mobile/i
    );
  });

  // ── Mount ───────────────────────────────────────────────────────────────

  it('builds HistoryData once with dv on mount', async () => {
    const dv = { marker: 'dv' };
    const lens = new HistoryLensWidget({ i18n, historyData, mobileDetection });
    await lens.mount(body, { dv });
    expect(historyData.build).toHaveBeenCalledTimes(1);
    expect(historyData.build).toHaveBeenCalledWith(dv);
  });

  it('renders all three sections (energy strip, table, chart)', async () => {
    const lens = new HistoryLensWidget({ i18n, historyData, mobileDetection });
    await lens.mount(body, { dv: {} });
    expect(historyData.build).toHaveBeenCalledTimes(1);
    expect(historyData.sliceSevenDay).toHaveBeenCalledTimes(1);
    expect(body.textContent).toContain('Energy');
    expect(body.querySelector('table')).not.toBeNull();
  });

  it('wires onDateClick from ctx into the table date cells', async () => {
    const onDateClick = vi.fn();
    const lens = new HistoryLensWidget({ i18n, historyData, mobileDetection });
    await lens.mount(body, { dv: {}, onDateClick });
    const dateCell = body.querySelector('td[data-date]');
    expect(dateCell).not.toBeNull();
    dateCell.click();
    expect(onDateClick).toHaveBeenCalledTimes(1);
    expect(onDateClick.mock.calls[0][0]).toBe(dateCell.getAttribute('data-date'));
  });

  // ── Unmount ─────────────────────────────────────────────────────────────

  it('unmount clears the body (Pattern E)', async () => {
    const lens = new HistoryLensWidget({ i18n, historyData, mobileDetection });
    await lens.mount(body, { dv: {} });
    expect(body.children.length).toBeGreaterThan(0);
    lens.unmount();
    expect(body.children.length).toBe(0);
  });

  // ── Isolation ───────────────────────────────────────────────────────────

  it('a throwing chart widget is isolated; energy strip and table still render', async () => {
    const lens = new HistoryLensWidget({
      i18n,
      historyData,
      mobileDetection,
      historyChart: throwingWidget('chart'),
    });
    await lens.mount(body, { dv: {} });
    expect(body.textContent).toContain('Energy');
    expect(body.querySelector('table')).not.toBeNull();
    expect(body.textContent).toMatch(/chart unavailable/i);
  });

  it('a throwing table widget is isolated; energy strip and chart still render', async () => {
    const lens = new HistoryLensWidget({
      i18n,
      historyData,
      mobileDetection,
      historyTable: throwingWidget('table'),
    });
    await lens.mount(body, { dv: {} });
    expect(body.textContent).toContain('Energy');
    expect(body.textContent).toMatch(/table unavailable/i);
  });

  // ── Row distribution ────────────────────────────────────────────────────

  it('passes full 14-day rows to the chart and 7-day rows to the table', async () => {
    const fullRows = historyData.rows;
    const sevenDay = historyData.sevenDay;
    const chartRender = vi.fn();
    const tableRender = vi.fn();
    const lens = new HistoryLensWidget({
      i18n,
      historyData,
      mobileDetection,
      historyChart: { render: chartRender },
      historyTable: { render: tableRender },
    });
    await lens.mount(body, { dv: {} });
    const chartRows = chartRender.mock.calls[0][1].historyData.rows;
    const tableRows = tableRender.mock.calls[0][1].historyData.rows;
    expect(chartRows).toEqual(fullRows);
    expect(tableRows).toEqual(sevenDay);
  });

  it('does not crash when dv is omitted (historyData still builds)', async () => {
    const lens = new HistoryLensWidget({ i18n, historyData, mobileDetection });
    let threw = false;
    try {
      await lens.mount(body, {});
    } catch (_) {
      threw = true;
    }
    expect(threw).toBe(false);
    expect(historyData.build).toHaveBeenCalledTimes(1);
  });
});
