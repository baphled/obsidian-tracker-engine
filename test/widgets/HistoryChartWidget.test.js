// @ts-check
/**
 * HistoryChartWidget tests — 14-day history bar chart with mobile fallback.
 *
 * Verifies the widget extracts date labels and calories/exercise datasets
 * from HistoryData rows, delegates rendering to
 * `ChartHelper.renderBarChartOrTable` with a plain-table builder callback,
 * and asserts the correct branch (table / chart / table-fallback) is taken
 * depending on the injected mobileDetection. Empty history renders an
 * empty-state. All user-facing strings flow through the injected i18n.
 *
 * British English throughout.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { HistoryChartWidget } from '../../src/widgets/HistoryChartWidget.js';
import { createTestI18n } from '../helpers/i18n.js';
import { ChartHelper } from '../../src/components/ChartHelper.js';

/**
 * Build a daily-row object with optional overrides.
 * @param {Object} [over]
 * @returns {Object}
 */
function row(over = {}) {
  return {
    date: '2026-06-01',
    caloriesEaten: 2200,
    exerciseBurn: 400,
    deficit: 250,
    slept7h: true,
    daylightOutside: true,
    restorativeMovement: true,
    hydration: 2000,
    mealCount: 3,
    ...over,
  };
}

describe('HistoryChartWidget', () => {
  /** @type {HistoryChartWidget} */
  let widget;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;
  /** @type {{ isMobile: () => boolean }} */
  let mobileDetection;
  /** @type {ReturnType<typeof vi.spyOn>} */
  let renderSpy;

  beforeEach(() => {
    i18n = createTestI18n();
    mobileDetection = { isMobile: vi.fn(() => false) };
    widget = new HistoryChartWidget({ i18n, mobileDetection });
    container = document.createElement('div');
    renderSpy = vi
      .spyOn(ChartHelper, 'renderBarChartOrTable')
      .mockImplementation(() => 'chart');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ── Constructor ────────────────────────────────────────────────────────

  it('throws when i18n is not provided', () => {
    expect(() =>
      new HistoryChartWidget({ mobileDetection })
    ).toThrow(/i18n/i);
  });

  it('throws when mobileDetection is not provided', () => {
    expect(() => new HistoryChartWidget({ i18n })).toThrow(/mobile/i);
  });

  // ── Empty data ─────────────────────────────────────────────────────────

  it('renders an empty-state message and does NOT call renderBarChartOrTable when historyData is empty', () => {
    widget.render(container, { historyData: { rows: [] } });
    expect(container.textContent).toContain('No history data');
    expect(renderSpy).not.toHaveBeenCalled();
  });

  it('renders an empty-state message when historyData is undefined', () => {
    widget.render(container, {});
    expect(container.textContent).toContain('No history data');
    expect(renderSpy).not.toHaveBeenCalled();
  });

  // ── Delegation ─────────────────────────────────────────────────────────

  it('delegates to ChartHelper.renderBarChartOrTable with labels and datasets', () => {
    const rows = [
      row({ date: '2026-06-01', caloriesEaten: 2000, exerciseBurn: 300 }),
      row({ date: '2026-06-02', caloriesEaten: 2100, exerciseBurn: 350 }),
    ];
    widget.render(container, { historyData: { rows } });

    expect(renderSpy).toHaveBeenCalledTimes(1);
    const call = renderSpy.mock.calls[0];
    expect(call[0]).toBeInstanceOf(window.HTMLElement);
    const opts = call[1];
    expect(opts.labels).toEqual(['2026-06-01', '2026-06-02']);
    const dsLabels = opts.datasets.map((d) => d.label);
    expect(dsLabels).toContain('Calories eaten');
    expect(dsLabels).toContain('Exercise burn');
  });

  it('passes the injected mobileDetection and i18n through to renderBarChartOrTable', () => {
    widget.render(container, { historyData: { rows: [row()] } });
    const opts = renderSpy.mock.calls[0][1];
    expect(opts.mobileDetection).toBe(mobileDetection);
    expect(opts.i18n).toBe(i18n);
  });

  it('provides a tableBuilder callback that renders a table into the container', () => {
    const real = vi
      .spyOn(ChartHelper, 'renderBarChartOrTable')
      .mockImplementation((containerEl, opts) => {
        opts.tableBuilder(containerEl, { labels: opts.labels, datasets: opts.datasets });
        return 'table';
      });
    try {
      widget.render(container, {
        historyData: {
          rows: [
            row({ date: '2026-06-01', caloriesEaten: 2000 }),
            row({ date: '2026-06-02', caloriesEaten: 2100 }),
          ],
        },
      });
      expect(container.querySelector('table')).not.toBeNull();
      expect(container.textContent).toContain('2026-06-01');
      expect(container.textContent).toContain('2000');
    } finally {
      real.mockRestore();
    }
  });

  // ── Branch assertions ──────────────────────────────────────────────────

  it('takes the mobile-table branch when mobileDetection.isMobile() is true', () => {
    mobileDetection = { isMobile: vi.fn(() => true) };
    widget = new HistoryChartWidget({ i18n, mobileDetection });
    const real = vi
      .spyOn(ChartHelper, 'renderBarChartOrTable')
      .mockImplementation((_, o) => (o.mobileDetection.isMobile() ? 'table' : 'chart'));
    try {
      const result = widget.render(container, { historyData: { rows: [row()] } });
      expect(result).toBe('table');
    } finally {
      real.mockRestore();
    }
  });

  it('takes the chart branch when mobileDetection.isMobile() is false', () => {
    mobileDetection = { isMobile: vi.fn(() => false) };
    widget = new HistoryChartWidget({ i18n, mobileDetection });
    const real = vi
      .spyOn(ChartHelper, 'renderBarChartOrTable')
      .mockImplementation((_, o) => (o.mobileDetection.isMobile() ? 'table' : 'chart'));
    try {
      const result = widget.render(container, { historyData: { rows: [row()] } });
      expect(result).toBe('chart');
    } finally {
      real.mockRestore();
    }
  });

  // ── Title ──────────────────────────────────────────────────────────────

  it('renders a title via i18n', () => {
    widget.render(container, { historyData: { rows: [row()] } });
    expect(container.textContent).toContain('Energy');
  });

  // ── Return value ───────────────────────────────────────────────────────

  it('returns the render result from renderBarChartOrTable', () => {
    const real = vi
      .spyOn(ChartHelper, 'renderBarChartOrTable')
      .mockImplementation(() => 'table-fallback');
    try {
      const result = widget.render(container, { historyData: { rows: [row()] } });
      expect(result).toBe('table-fallback');
    } finally {
      real.mockRestore();
    }
  });

  it('returns undefined on empty history (early return)', () => {
    const result = widget.render(container, { historyData: { rows: [] } });
    expect(result).toBeUndefined();
  });
});
