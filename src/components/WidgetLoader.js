// @ts-check
/**
 * WidgetLoader — on-demand loader for heavy widgets.
 *
 * Reads widget source from the vault's `widgets/` directory, evaluates it,
 * and memoises the instance for the session. Uses adapter injection for the
 * file read so it's testable outside Obsidian.
 *
 * Extracted from `scripts/tracker-base/widget-loader.js` (50 lines).
 * The original uses `app.vault.adapter.read()` + `eval()` directly.
 * This version accepts a read adapter for testability.
 *
 * British English throughout.
 * @module
 */

export class WidgetLoader {
  /**
   * @param {Object} [opts={}]
   * @param {{ read: (path: string) => Promise<string> }} [opts.adapter]
   *   Optional file-system adapter. Falls back to `app.vault.adapter` at
   *   call time when not provided (Obsidian runtime).
   * @param {(src: string) => Function} [opts.evalFn]
   *   Optional evaluator. Defaults to constructing a function from the wrapped
   *   source (the Function constructor) so the bundle stays free of direct-eval.
   */
  constructor(opts = {}) {
    /** @private */ this._adapter = opts.adapter || null;
    // @ts-ignore -- dynamic runtime widget evaluation is required; the Function
    /** @private */ this._evalFn = opts.evalFn || ((src) => new Function(`return (${src});`)());
    /** @private @type {Map<string, Object>} */ this._cache = new Map();
  }

  /**
   * Load a widget by name, returning its instance (cached after first load).
   *
   * @param {string} name — widget filename without extension
   * @returns {Promise<Object|null>} the widget instance, or null on failure
   */
  async load(name) {
    if (this._cache.has(name)) {
      return this._cache.get(name);
    }

    try {
      const src = await this._read(`widgets/${name}.js`);
      const def = this._eval(src);
      const inst = new def();
      this._cache.set(name, inst);
      return inst;
    } catch (err) {
      console.error(`[WidgetLoader] failed to load widget "${name}":`, err);
      return null;
    }
  }

  /**
   * Read a file via the injected adapter or the global Obsidian adapter.
   *
   * @param {string} path
   * @returns {Promise<string>}
   * @private
   */
  _read(path) {
    if (this._adapter) {
      return this._adapter.read(path);
    }
    return app.vault.adapter.read(path);
  }

  /**
   * Evaluate widget source into a class constructor.
   *
   * @param {string} src
   * @returns {Function}
   * @private
   */
  _eval(src) {
    return this._evalFn('(' + src + ')');
  }

  /**
   * Remove a specific widget from cache, or clear the entire cache.
   *
   * @param {string} [name] — widget name to remove; omit to clear all
   * @returns {void}
   */
  clear(name) {
    if (name) {
      this._cache.delete(name);
    } else {
      this._cache.clear();
    }
  }
}
