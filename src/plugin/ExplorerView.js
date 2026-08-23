// @ts-check
/**
 * ExplorerView — workspace ItemView for the Power Dashboard.
 *
 * Provides 4 lenses (Reflect, History, Day, Week) managed by ExplorerLensAdapter.
 * Uses constructor injection for testability: the adapter factory and lens builders
 * are injectable via `opts`. In production, defaults to dynamic import of
 * ExplorerLensAdapter.
 *
 * Duck-typed to match the Obsidian ItemView interface (getViewType, getDisplayText,
 * getIcon, onOpen, onClose, containerEl) without extending any base class.
 *
 * @module
 */

/**
 * Unique view type identifier registered with Obsidian's workspace.
 * @type {string}
 */
export const VIEW_TYPE = 'tracker-engine-explorer';

export class ExplorerView {
  /**
   * @param {any} leaf — workspace leaf (provided by Obsidian)
   * @param {Object} [opts] — injectable dependencies for testability
   * @param {Function} [opts.adapterFactory] — factory (rootEl) => adapter with mount/unmount
   * @param {Object<string, function(HTMLElement): Promise<void>>} [opts.lensBuilders] — async build functions per lens key
   */
  constructor(leaf, opts = {}) {
    /** @type {any} */
    this.leaf = leaf;

    /** @type {HTMLElement} */
    this.containerEl = document.createElement('div');

    /** @private @type {Object<string, function(HTMLElement): Promise<void>>} */
    this._lensBuilders = opts.lensBuilders || {};

    /** @private @type {Function|null} */
    this._adapterFactory = opts.adapterFactory || null;

    /** @private @type {Object|null} */
    this._adapter = null;
  }

  /**
   * Returns the view type identifier for workspace registration.
   * @returns {string}
   */
  getViewType() {
    return VIEW_TYPE;
  }

  /**
   * Returns the human-readable display text for the view tab.
   * @returns {string}
   */
  getDisplayText() {
    return 'Tracker Engine Explorer';
  }

  /**
   * Returns the icon name used in the workspace tab.
   * @returns {string}
   */
  getIcon() {
    return 'tracker-engine';
  }

  /**
   * Open the view: create adapter (via factory or dynamic import) and mount it.
   * @returns {Promise<void>}
   */
  async onOpen() {
    if (this._adapterFactory) {
      this._adapter = this._adapterFactory(this.containerEl);
    } else {
      // Production path: construct engine dependencies and load lens builders.
      // Falls back gracefully when window.TrackerEngine is unavailable (tests).
      const engine = /** @type {any} */ (window).TrackerEngine;
      if (engine) {
        try {
          this._lensBuilders = await this._buildProductionLensBuilders(engine);
        } catch (err) {
          console.error('[ExplorerView] Failed to build production lens builders:', err);
        }
      }

      const { ExplorerLensAdapter } = await import('./ExplorerLensAdapter.js');
      this._adapter = new ExplorerLensAdapter({
        rootEl: this.containerEl,
        lensBuilders: this._lensBuilders,
      });
    }

    await this._adapter.mount();
  }

  /**
   * Construct shared engine dependencies and return curried lens builder
   * functions keyed by lens name. Each function receives only a containerEl
   * (the LensController contract) and forwards to the actual builder with
   * pre-constructed deps.
   *
   * @private
   * @param {any} engine — window.TrackerEngine namespace
   * @returns {Promise<Object<string, function(HTMLElement): Promise<void>>>}
   */
  async _buildProductionLensBuilders(engine) {
    const app = /** @type {any} */ (globalThis).app;
    const settingsStore = engine.plugin && engine.plugin._settingsStore ? engine.plugin._settingsStore : null;
    const dvApi = app && app.plugins && app.plugins.plugins && app.plugins.plugins.dataview
      ? app.plugins.plugins.dataview.api
      : null;

    // Core atoms — zero Obsidian dependencies
    const dvAdapter = dvApi ? new engine.DataviewAdapter(dvApi) : null;
    const fsAdapter = new engine.FileSystemAdapter();
    const fileClassReader = new engine.FileClassReader({
      fsAdapter,
      trackerConfigs: engine.plugin && engine.plugin._settings ? engine.plugin._settings.trackerConfigs : {},
    });
    const dates = new engine.TrackerDates();
    const derive = new engine.TrackerDerive({ fileClassReader, defaultWeightKg: engine.plugin && engine.plugin._settings ? engine.plugin._settings.defaultWeightKg : undefined });
    const correlations = new engine.TrackerCorrelations ? new engine.TrackerCorrelations() : null;
    const thresholdStore = new engine.ThresholdStore({
      settingsStore,
      pluginSettings: engine.plugin && engine.plugin._settings ? engine.plugin._settings : {},
    });

    // Adapter-backed components
    const tq = dvAdapter ? new engine.TrackerQueries({ dvAdapter }) : null;
    const dailySnapshot = new engine.DailySnapshot({ derive, dates, thresholdStore });
    const insightsWidget = new engine.InsightsWidget({
      dvAdapter,
      dates,
      derive,
      correlations,
      thresholdStore,
      settings: settingsStore,
      fileClassReader,
    });
    const weeklyReview = new engine.WeeklyReview({
      queries: tq,
      dates,
      derive,
      correlations,
      thresholdStore,
    });
    const monthlyReview = new engine.MonthlyReview({
      queries: tq,
      dates,
      derive,
      correlations,
      thresholdStore,
    });
    const yearlyReview = new engine.YearlyReview({
      queries: tq,
      dates,
      derive,
      thresholdStore,
    });

    // Obsidian-specific adapters (available in plugin context)
    let modals = null;
    let files = null;
    let notify = { notify: /** @param {string} _msg */ (_msg) => {} };
    try {
      const obsAdapter = new engine.ObsidianAdapter();
      const fsAdapter = new engine.FileSystemAdapter();
      modals = new engine.TrackerModals({ obsAdapter });
      files = new engine.TrackerFiles({ fsAdapter });
      notify = { notify: (/** @type {string} */ msg) => obsAdapter.notice(msg) };
    } catch (_) {
      // Adapters not available — Day lens will render without modals/files
    }

    const viz = engine.TrackerViz || {};

    // Shared deps object consumed by each lens builder
    const deps = {
      dvAdapter,
      dates,
      derive,
      correlations,
      thresholdStore,
      settingsStore,
      tq,
      dailySnapshot,
      insightsWidget,
      weeklyReview,
      monthlyReview,
      yearlyReview,
      dv: dvApi,
      app,
      viz,
      modals,
      files,
      notify,
    };

    const { buildReflect, buildHistory, buildDay, buildWeek, buildMonth, buildYear } = await import('./ExploreLensBuilders.js');

    return {
      reflect: (/** @type {HTMLElement} */ el) => buildReflect(el, deps),
      history: (/** @type {HTMLElement} */ el) => buildHistory(el, deps),
      day: (/** @type {HTMLElement} */ el) => buildDay(el, deps),
      week: (/** @type {HTMLElement} */ el) => buildWeek(el, deps),
      month: (/** @type {HTMLElement} */ el) => buildMonth(el, deps),
      year: (/** @type {HTMLElement} */ el) => buildYear(el, deps),
    };
  }

  /**
   * Close the view: unmount the adapter and clean up.
   */
  onClose() {
    if (this._adapter) {
      this._adapter.unmount();
      this._adapter = null;
    }
  }
}
