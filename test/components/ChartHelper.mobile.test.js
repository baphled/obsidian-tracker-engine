// @ts-check
/**
 * ChartHelper mobile-fallback tests — renderBarChartOrTable decision logic.
 *
 * Verifies the three-branch fallback: mobile → table, desktop+plugin → chart,
 * desktop+no-plugin → table-fallback. Decision logic only; real Chart.js
 * rendering is mocked via spying on ChartHelper.renderChartInto.
 *
 * British English throughout.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ChartHelper } from '../../src/components/ChartHelper.js';
import { createTestI18n } from '../helpers/i18n.js';

// ── Mock factories ─────────────────────────────────────────────────────────

/** A mock container element with a createEl stub (matches dv.container shape). */
function mockContainer() {
  return {
    createEl: vi.fn(() => ({ style: {}, cls: '' })),
  };
}

/** A mock MobileDetection-like object with a controllable isMobile(). */
function mockMobile(isMobile) {
  return { isMobile: vi.fn(() => isMobile) };
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('ChartHelper.renderBarChartOrTable', () => {
  /** @type {ReturnType<typeof mockContainer>} */
  let container;
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;
  /** @type {ReturnType<typeof vi.fn>} */
  let tableBuilder;
  /** @type {ReturnType<typeof vi.fn>} */
  let renderChartIntoSpy;
  /** @type {ReturnType<typeof vi.fn> | undefined} */
  let originalRenderChart;

  const labels = ['Mon', 'Tue', 'Wed'];
  const datasets = [{ label: 'Energy', data: [5, 6, 4] }];

  beforeEach(() => {
    container = mockContainer();
    i18n = createTestI18n();
    tableBuilder = vi.fn();
    renderChartIntoSpy = vi
      .spyOn(ChartHelper, 'renderChartInto')
      .mockImplementation(() => {});
    originalRenderChart = window.renderChart;
  });

  afterEach(() => {
    renderChartIntoSpy.mockRestore();
    if (originalRenderChart !== undefined) {
      window.renderChart = originalRenderChart;
    } else {
      delete window.renderChart;
    }
    vi.restoreAllMocks();
  });

  // ── Mobile branch ──────────────────────────────────────────────────────

  describe('mobile detected (isMobile true)', () => {
    it('calls tableBuilder with container, labels and datasets, returns "table"', () => {
      const result = ChartHelper.renderBarChartOrTable(container, {
        labels,
        datasets,
        mobileDetection: mockMobile(true),
        i18n,
        tableBuilder,
      });

      expect(tableBuilder).toHaveBeenCalledTimes(1);
      expect(tableBuilder).toHaveBeenCalledWith(container, { labels, datasets });
      expect(result).toBe('table');
    });

    it('does NOT call renderChartInto on mobile', () => {
      ChartHelper.renderBarChartOrTable(container, {
        labels,
        datasets,
        mobileDetection: mockMobile(true),
        i18n,
        tableBuilder,
      });

      expect(renderChartIntoSpy).not.toHaveBeenCalled();
    });
  });

  // ── Desktop + plugin branch ────────────────────────────────────────────

  describe('desktop with Charts plugin present', () => {
    beforeEach(() => {
      window.renderChart = vi.fn();
    });

    it('calls renderChartInto and returns "chart"', () => {
      const result = ChartHelper.renderBarChartOrTable(container, {
        labels,
        datasets,
        mobileDetection: mockMobile(false),
        i18n,
        tableBuilder,
      });

      expect(renderChartIntoSpy).toHaveBeenCalledTimes(1);
      expect(result).toBe('chart');
    });

    it('builds a bar chart config from labels and datasets', () => {
      ChartHelper.renderBarChartOrTable(container, {
        labels,
        datasets,
        mobileDetection: mockMobile(false),
        i18n,
        tableBuilder,
      });

      expect(renderChartIntoSpy).toHaveBeenCalledTimes(1);
      const config = renderChartIntoSpy.mock.calls[0][1];
      expect(config.type).toBe('bar');
      expect(config.data.labels).toEqual(labels);
      expect(config.data.datasets).toEqual(datasets);
    });

    it('does NOT call tableBuilder when the plugin is present', () => {
      ChartHelper.renderBarChartOrTable(container, {
        labels,
        datasets,
        mobileDetection: mockMobile(false),
        i18n,
        tableBuilder,
      });

      expect(tableBuilder).not.toHaveBeenCalled();
    });
  });

  // ── Desktop + no plugin branch ─────────────────────────────────────────

  describe('desktop without Charts plugin', () => {
    beforeEach(() => {
      delete window.renderChart;
    });

    it('falls back to tableBuilder and returns "table-fallback"', () => {
      const result = ChartHelper.renderBarChartOrTable(container, {
        labels,
        datasets,
        mobileDetection: mockMobile(false),
        i18n,
        tableBuilder,
      });

      expect(tableBuilder).toHaveBeenCalledTimes(1);
      expect(tableBuilder).toHaveBeenCalledWith(container, { labels, datasets });
      expect(result).toBe('table-fallback');
    });

    it('does NOT call renderChartInto when the plugin is absent', () => {
      ChartHelper.renderBarChartOrTable(container, {
        labels,
        datasets,
        mobileDetection: mockMobile(false),
        i18n,
        tableBuilder,
      });

      expect(renderChartIntoSpy).not.toHaveBeenCalled();
    });
  });

  // ── Return-value summary ───────────────────────────────────────────────

  describe('return values across branches', () => {
    it('returns "table" / "chart" / "table-fallback" for the three branches', () => {
      window.renderChart = vi.fn();

      const mobileResult = ChartHelper.renderBarChartOrTable(container, {
        labels,
        datasets,
        mobileDetection: mockMobile(true),
        i18n,
        tableBuilder,
      });
      expect(mobileResult).toBe('table');

      const chartResult = ChartHelper.renderBarChartOrTable(container, {
        labels,
        datasets,
        mobileDetection: mockMobile(false),
        i18n,
        tableBuilder,
      });
      expect(chartResult).toBe('chart');

      delete window.renderChart;
      const fallbackResult = ChartHelper.renderBarChartOrTable(container, {
        labels,
        datasets,
        mobileDetection: mockMobile(false),
        i18n,
        tableBuilder,
      });
      expect(fallbackResult).toBe('table-fallback');
    });
  });

  // ── i18n usage ─────────────────────────────────────────────────────────

  describe('i18n integration', () => {
    it('uses i18n key for the no-plugin fallback notice', () => {
      delete window.renderChart;
      const tSpy = vi.spyOn(i18n, 't');

      ChartHelper.renderBarChartOrTable(container, {
        labels,
        datasets,
        mobileDetection: mockMobile(false),
        i18n,
        tableBuilder,
      });

      expect(tSpy).toHaveBeenCalled();
    });
  });
});
