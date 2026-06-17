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
