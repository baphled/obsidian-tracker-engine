// @ts-check
/**
 * PickerRegistry — a simple Map<string, Function> wrapper for registering,
 * retrieving, and listing picker functions used by OverridePatternResolver.
 *
 * @module
 */

export class PickerRegistry {
  constructor() {
    /** @private @type {Map<string, Function>} */
    this._pickers = new Map();
  }

  /**
   * Register a picker function under the given id.
   *
   * @param {string} id — unique identifier for the picker (non-empty string)
   * @param {Function} fn — the picker function
   * @throws {Error} if id is not a non-empty string, fn is not a function, or id is already registered
   */
  register(id, fn) {
    if (typeof id !== 'string' || id.length === 0) {
      throw new Error(
        `PickerRegistry.register: id must be a non-empty string, got ${typeof id === 'string' ? '""' : String(id)}`,
      );
    }
    if (typeof fn !== 'function') {
      throw new Error(
        `PickerRegistry.register: fn must be a function, got ${typeof fn}`,
      );
    }
    if (this._pickers.has(id)) {
      throw new Error(
        `PickerRegistry.register: "${id}" is already registered`,
      );
    }
    this._pickers.set(id, fn);
  }

  /**
   * Retrieve a registered picker by id.
   *
   * @param {string} id
   * @returns {Function | undefined}
   */
  get(id) {
    return this._pickers.get(id);
  }

  /**
   * Check whether a picker is registered under the given id.
   *
   * @param {string} id
   * @returns {boolean}
   */
  has(id) {
    return this._pickers.has(id);
  }

  /**
   * Remove a registered picker. No-op if the id is not registered.
   *
   * @param {string} id
   */
  unregister(id) {
    this._pickers.delete(id);
  }

  /**
   * Return all registered picker IDs.
   *
   * @returns {string[]}
   */
  list() {
    return [...this._pickers.keys()];
  }
}
