// @ts-check
/**
 * ChartHelper tests — Obsidian Charts plugin integration utility.
 *
 * Verifies plugin detection, chart rendering, fallback behaviour,
 * and error handling for the static ChartHelper class.
 *
 * British English throughout.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ChartHelper } from '../../src/components/ChartHelper.js';

// ─── Mock factories ───────────────────────────────────────────────────────

/**
 * Create a mock Dataview API instance.
 * @returns {{ paragraph: ReturnType<typeof vi.fn>, container: { createEl: ReturnType<typeof vi.fn> }}}
 */
function mockDv() {
  return {
    paragraph: vi.fn(),
    container: {
      createEl: vi.fn(() => ({ style: {}, cls: '' })),
    },
  };
}

// ─── Tests ─────────────────────────────────────────────────────────────────

describe('ChartHelper', () => {
  /** @type {ReturnType<typeof mockDv>} */
  let dv;
  /** @type {ReturnType<typeof vi.fn> | undefined} */
  let originalRenderChart;

  beforeEach(() => {
    dv = mockDv();
    // Store original in case other tests set it
    originalRenderChart = window.renderChart;
  });

  afterEach(() => {
    // Clean up window.renderChart to prevent cross-test contamination
    if (originalRenderChart !== undefined) {
      window.renderChart = originalRenderChart;
    } else {
      delete window.renderChart;
    }
    vi.restoreAllMocks();
  });

  // ── hasChartsPlugin ────────────────────────────────────────────────────

  describe('hasChartsPlugin', () => {
    it('returns true when window.renderChart is a function', () => {
      window.renderChart = vi.fn();
      expect(ChartHelper.hasChartsPlugin()).toBe(true);
    });

    it('returns false when window.renderChart is undefined', () => {
      delete window.renderChart;
      expect(ChartHelper.hasChartsPlugin()).toBe(false);
    });

    it('returns false when window.renderChart is not a function', () => {
      // @ts-expect-error — intentionally wrong type for testing
      window.renderChart = 'not-a-function';
      expect(ChartHelper.hasChartsPlugin()).toBe(false);
    });

    it('returns false when window.renderChart is null', () => {
      // @ts-expect-error — intentionally wrong type for testing
      window.renderChart = null;
      expect(ChartHelper.hasChartsPlugin()).toBe(false);
    });
  });

  // ── renderChartInto — plugin absent ────────────────────────────────────

  describe('renderChartInto — plugin absent', () => {
    beforeEach(() => {
      delete window.renderChart;
    });

    it('calls dv.paragraph with default fallback message when no plugin', () => {
      ChartHelper.renderChartInto(dv, { type: 'bar' });

      expect(dv.paragraph).toHaveBeenCalledTimes(1);
      expect(dv.paragraph).toHaveBeenCalledWith(
        '_Obsidian Charts plugin not detected — install it to see this chart._'
      );
    });

    it('calls dv.paragraph with custom fallback message when provided', () => {
      ChartHelper.renderChartInto(dv, { type: 'bar' }, '_Custom fallback message_');

      expect(dv.paragraph).toHaveBeenCalledTimes(1);
      expect(dv.paragraph).toHaveBeenCalledWith('_Custom fallback message_');
    });

    it('does NOT call window.renderChart when plugin absent', () => {
      ChartHelper.renderChartInto(dv, { type: 'bar' });

      // window.renderChart should not exist, confirming it was never called
      expect(window.renderChart).toBeUndefined();
      // And no container was created
      expect(dv.container.createEl).not.toHaveBeenCalled();
    });
  });

  // ── renderChartInto — plugin present ───────────────────────────────────

  describe('renderChartInto — plugin present', () => {
    /** @type {ReturnType<typeof vi.fn>} */
    let renderChartMock;

    beforeEach(() => {
      renderChartMock = vi.fn();
      window.renderChart = renderChartMock;
    });

    it('creates a container div with correct CSS classes', () => {
      ChartHelper.renderChartInto(dv, { type: 'bar' });

      expect(dv.container.createEl).toHaveBeenCalledTimes(1);
      expect(dv.container.createEl).toHaveBeenCalledWith('div', {
        cls: 'chart-helper-container',
      });
    });

    it('sets maxWidth and minHeight styles on container', () => {
      const mockContainer = { style: {}, cls: '' };
      dv.container.createEl = vi.fn(() => mockContainer);

      ChartHelper.renderChartInto(dv, { type: 'bar' });

      expect(mockContainer.style.maxWidth).toBe('100%');
      expect(mockContainer.style.minHeight).toBe('200px');
    });

    it('calls window.renderChart with chartConfig and container', () => {
      const mockContainer = { style: {}, cls: '' };
      dv.container.createEl = vi.fn(() => mockContainer);
      const chartConfig = { type: 'line', data: { labels: ['a', 'b'] } };

      ChartHelper.renderChartInto(dv, chartConfig);

      expect(renderChartMock).toHaveBeenCalledTimes(1);
      expect(renderChartMock).toHaveBeenCalledWith(chartConfig, mockContainer);
    });
  });

  // ── renderChartInto — error handling ───────────────────────────────────

  describe('renderChartInto — error handling', () => {
    /** @type {ReturnType<typeof vi.fn>} */
    let renderChartMock;

    beforeEach(() => {
      renderChartMock = vi.fn();
      window.renderChart = renderChartMock;
    });

    it('catches render errors and shows error in dv.paragraph', () => {
      renderChartMock.mockImplementation(() => {
        throw new Error('Chart.js explosion');
      });

      ChartHelper.renderChartInto(dv, { type: 'bar' });

      expect(dv.paragraph).toHaveBeenCalledTimes(1);
      expect(dv.paragraph).toHaveBeenCalledWith(
        '_Chart rendering failed: Chart.js explosion_'
      );
    });

    it('logs error to console.error', () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      renderChartMock.mockImplementation(() => {
        throw new Error('Chart.js explosion');
      });

      ChartHelper.renderChartInto(dv, { type: 'bar' });

      expect(consoleSpy).toHaveBeenCalledTimes(1);
      expect(consoleSpy).toHaveBeenCalledWith(
        '[ChartHelper] chart render failed:',
        expect.any(Error)
      );

      consoleSpy.mockRestore();
    });
  });
});
