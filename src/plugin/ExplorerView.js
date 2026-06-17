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
      const { ExplorerLensAdapter } = await import('./ExplorerLensAdapter.js');
      this._adapter = new ExplorerLensAdapter({
        rootEl: this.containerEl,
        lensBuilders: this._lensBuilders,
      });
    }

    await this._adapter.mount();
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
