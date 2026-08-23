// @ts-check
/**
 * ChartHelper — static utility for Obsidian Charts plugin integration.
 *
 * Detects the Charts plugin, creates chart containers, and renders Chart.js
 * configurations with graceful fallback when the plugin is unavailable.
 *
 * No constructor injection needed — methods only touch `window` and the
 * Dataview `dv.container` element.
 *
 * British English throughout.
 * @module
 */

/** Default fallback message when the Charts plugin is absent. */
const DEFAULT_FALLBACK =
  '_Obsidian Charts plugin not detected — install it to see this chart._';

export class ChartHelper {
  /**
   * Render a bar chart with a mobile-first three-branch fallback.
   *
   * Decision tree:
   *   1. `mobileDetection.isMobile()` → delegate to `tableBuilder`, return 'table'
   *   2. desktop + Charts plugin present → render a bar chart via
   *      {@link ChartHelper.renderChartInto}, return 'chart'
   *   3. desktop + no Charts plugin → fall back to `tableBuilder`, return
   *      'table-fallback' (an i18n notice is emitted via `i18n.t()`)
   *
   * No real Chart.js rendering happens inside this method; the chart branch
   * is delegated to `renderChartInto`, which tests may spy on.
   *
   * @param {{ createEl?: function } | object} container — target container
   *   (Dataview-like). Passed through to `tableBuilder` and `renderChartInto`.
   * @param {Object} opts
   * @param {Array<string>} opts.labels — bar category labels
   * @param {Array<Object>} opts.datasets — Chart.js dataset objects
   * @param {{ isMobile: function(): boolean }} opts.mobileDetection — mobile gate
   * @param {{ t: function(string, Object?): string }} opts.i18n — LocalisationAdapter
   * @param {function(object, { labels: Array<string>, datasets: Array<Object> }): void} opts.tableBuilder
   *   Callback that renders a plain table into the container.
   * @returns {'table' | 'chart' | 'table-fallback'} which branch was taken
   */
  static renderBarChartOrTable(container, {
    labels,
    datasets,
    mobileDetection,
    i18n,
    tableBuilder,
  }) {
    if (mobileDetection && typeof mobileDetection.isMobile === 'function' && mobileDetection.isMobile()) {
      tableBuilder(container, { labels, datasets });
      return 'table';
    }

    if (ChartHelper.hasChartsPlugin()) {
      ChartHelper.renderChartInto(container, {
        type: 'bar',
        data: { labels, datasets },
      });
      return 'chart';
    }

    i18n.t('widget.historyChart.no_plugin_notice');
    tableBuilder(container, { labels, datasets });
    return 'table-fallback';
  }

  /**
   * Detect whether the Obsidian Charts plugin is available.
   *
   * Checks for `window.renderChart` being a callable function.
   *
   * @returns {boolean} `true` when the Charts plugin is present and usable
   */
  static hasChartsPlugin() {
    return (
      typeof window !== 'undefined' &&
      typeof window.renderChart === 'function'
    );
  }

  /**
   * Render a Chart.js configuration into the Dataview container.
   *
   * When the Charts plugin is absent, writes a fallback message via
   * `dv.paragraph`. When available, creates a styled `<div>` container
   * and delegates rendering to `window.renderChart`. Errors during
   * rendering are caught and surfaced as a paragraph message.
   *
   * @param {Object} dv — Dataview API instance
   * @param {function(string): void} dv.paragraph — writes a Markdown paragraph
   * @param {{ createEl: function(string, Object=): HTMLElement }} dv.container — DOM container
   * @param {Object} chartConfig — Chart.js configuration object
   * @param {string} [fallbackMsg] — custom fallback message (Markdown supported)
   * @returns {void}
   */
  static renderChartInto(dv, chartConfig, fallbackMsg) {
    if (!ChartHelper.hasChartsPlugin()) {
      dv.paragraph(fallbackMsg || DEFAULT_FALLBACK);
      return;
    }

    try {
      const container = dv.container.createEl('div', {
        cls: 'chart-helper-container',
      });
      container.style.maxWidth = '100%';
      container.style.minHeight = '200px';

      window.renderChart(chartConfig, container);
    } catch (err) {
      console.error('[ChartHelper] chart render failed:', err);
      dv.paragraph(
        `_Chart rendering failed: ${err instanceof Error ? err.message : String(err)}_`
      );
    }
  }
}
