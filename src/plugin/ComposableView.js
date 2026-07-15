// @ts-check
/**
 * ComposableView — auto-resolving renderer that reads FileClass config
 * and delegates to TrackerView with appropriate overrides.
 *
 * Usage (from DataviewJS block or plugin command):
 *   const view = new ComposableView({ fileClassReader, patternResolver, trackerViewFactory });
 *   await view.renderView(dv, containerEl);
 *
 * @module
 */

export class ComposableView {
  /**
   * @param {Object} deps
   * @param {Object} deps.fileClassReader — FileClassReader instance (or mock)
   * @param {Object} deps.patternResolver — OverridePatternResolver instance (or mock)
   * @param {Function} deps.trackerViewFactory — () => TrackerView instance (injectable factory)
   */
  constructor({ fileClassReader, patternResolver, trackerViewFactory }) {
    /** @private */
    this._reader = fileClassReader;
    /** @private */
    this._resolver = patternResolver;
    /** @private */
    this._viewFactory = trackerViewFactory;
  }

  /**
   * Render the tracker for the current page, auto-resolving overrides
   * from the page's FileClass configuration.
   *
   * @param {Object} dv — Dataview API object (must provide current())
   * @param {HTMLElement} containerEl — DOM element to render into
   */
  async renderView(dv, containerEl) {
    const page = dv.current();
    const fileClassName = page ? page.fileClass : undefined;

    if (page && fileClassName === undefined) return;

    const overrides = await this._resolveOverrides(fileClassName);
    const trackerView = this._viewFactory();

    trackerView.render(containerEl, {
      fileClass: fileClassName,
      page,
      overrides,
    });
  }

  /**
   * Resolve override functions from the FileClass tracker config.
   *
   * @param {string|undefined|null} fileClassName
   * @returns {Promise<Object>} — { fieldName: overrideFunction, ... } or {}
   * @private
   */
  async _resolveOverrides(fileClassName) {
    if (!fileClassName) return {};

    const trackerConfig = this._reader.tracker(fileClassName);

    if (!trackerConfig) return {};

    const overridesConfig = trackerConfig.overrides;
    if (overridesConfig === undefined) return {};

    if (typeof overridesConfig !== 'object' || overridesConfig === null) {
      console.warn('[ComposableView] Invalid overrides config — expected object, got:', typeof overridesConfig);
      return {};
    }

    return this._resolver.resolve(overridesConfig);
  }
}
