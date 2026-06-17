// @ts-check
/**
 * DashboardSection — shared DOM helpers for dashboard section rendering.
 *
 * Extracted from duplicated inline implementations across the Power Dashboard
 * Explore spoke and multiple lazy widgets (today-board, weekly-board, etc.).
 *
 * Two static helpers:
 *   - sectionHeader(el, text) — styled h2 heading
 *   - sectionCard(el, title, fn) — heading + guarded content area
 *
 * No constructor injection needed — methods only create DOM elements.
 *
 * British English throughout.
 * @module
 */

export class DashboardSection {
  /**
   * Creates a styled h2 heading for a dashboard section.
   *
   * @param {Object} el — parent element with createEl(tag) method
   * @param {string} text — heading text
   * @returns {Object} the created h2 element
   */
  static sectionHeader(el, text) {
    const h = el.createEl('h2');
    h.textContent = text;
    h.style.cssText = 'margin: 14px 0 6px 0;';
    return h;
  }

  /**
   * Renders a section card with heading and guarded content area.
   *
   * Creates a heading via sectionHeader, then a content div, and calls the
   * provided renderer function. Errors are caught and displayed inline.
   *
   * @param {Object} el — parent element with createEl(tag) method
   * @param {string} title — section heading text
   * @param {function(Object): Promise<void>} fn — async renderer receiving the content div
   * @returns {Promise<void>}
   */
  static async sectionCard(el, title, fn) {
    DashboardSection.sectionHeader(el, title);
    const content = el.createEl('div');
    try {
      await fn(content);
    } catch (err) {
      console.error(`[DashboardSection] ${title} failed:`, err);
      const errorEl = content.createEl('div');
      errorEl.style.cssText =
        'color: var(--text-error); font-size: 0.9em; margin: 6px 0;';
      errorEl.textContent = `⚠ ${title} failed: ${err.message || err}`;
    }
  }
}
