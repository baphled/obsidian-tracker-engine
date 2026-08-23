// @ts-check
/**
 * SmartDefaultsRegistry — named registry of smart-defaults functions for tracker capture forms.
 *
 * Each entry is a function `(recentDoses, recentEntries) => Object` that returns
 * default field values derived from the user's most recent entries. Functions are
 * registered by name so that trackerConfigs can reference them declaratively via
 * the `formSmartDefaults` string field, keeping configuration serialisable.
 *
 * Pre-registered defaults:
 *   - cannabisLastDose — product and device from the last cannabis-dose-log entry
 *   - supplementLast   — supplement and unit from the last supplement-log entry
 *   - foodLast         — item and recipe fields from the last food-log entry
 *
 * The {@link resolve} helper accepts either a registered name (string) or an
 * inline function (legacy) so that callers can migrate incrementally.
 *
 * British English throughout.
 *
 * @module plugin/capture/SmartDefaultsRegistry
 */

/**
 * @typedef {(recentDoses: Array|null, recentEntries: Object|null) => Object<string, *>} SmartDefaultsFn
 */

/** @type {Map<string, SmartDefaultsFn>} */
const _defaults = new Map();

/**
 * Register a smart-defaults function by name.
 *
 * @param {string} name — registry key (e.g. "cannabisLastDose")
 * @param {SmartDefaultsFn} fn — defaults producer
 * @returns {void}
 * @throws {Error} when name is not a non-empty string or fn is not a function
 */
export function register(name, fn) {
  if (typeof name !== 'string' || name.length === 0) {
    throw new Error('SmartDefaultsRegistry.register: name must be a non-empty string');
  }
  if (typeof fn !== 'function') {
    throw new Error(`SmartDefaultsRegistry.register: fn must be a function for "${name}"`);
  }
  _defaults.set(name, fn);
}

/**
 * Retrieve a registered smart-defaults function by name.
 *
 * @param {string} name — registry key
 * @returns {SmartDefaultsFn}
 * @throws {Error} when the name is not registered
 */
export function get(name) {
  const fn = _defaults.get(name);
  if (!fn) {
    throw new Error(`SmartDefaultsRegistry: unknown default "${name}". Registered: ${list().join(', ')}`);
  }
  return fn;
}

/**
 * Check whether a smart-defaults function is registered under the given name.
 *
 * @param {string} name
 * @returns {boolean}
 */
export function has(name) {
  return _defaults.has(name);
}

/**
 * Return all registered smart-defaults names, sorted alphabetically.
 *
 * @returns {string[]}
 */
export function list() {
  return Array.from(_defaults.keys()).sort();
}

/**
 * Resolve a formSmartDefaults value to a callable function.
 *
 * Accepts a registered name (string) or an inline function (legacy). Returns
 * `undefined` for falsy values so callers can short-circuit on the result.
 *
 * @param {SmartDefaultsFn|string|undefined} value
 * @returns {SmartDefaultsFn|undefined}
 */
export function resolve(value) {
  if (!value) return undefined;
  if (typeof value === 'function') return value;
  if (typeof value === 'string') return get(value);
  return undefined;
}

// ─── Pre-registered smart-defaults ─────────────────────────────────────────

/**
 * Cannabis last-dose smart defaults.
 *
 * Returns the product and device from the most recent cannabis-dose-log entry
 * so the user does not have to re-select them on every capture.
 *
 * @type {SmartDefaultsFn}
 */
function cannabisLastDose(_recentDoses, recentEntries) {
  const last = recentEntries?.mostRecent?.('type/cannabis-dose-log');
  if (!last) return {};
  const out = {};
  if (last.fields.product) out.product = last.fields.product;
  if (last.fields.device) out.device = last.fields.device;
  return out;
}

/**
 * Supplement last-entry smart defaults.
 *
 * Returns the supplement name and unit from the most recent supplement-log entry.
 *
 * @type {SmartDefaultsFn}
 */
function supplementLast(_recentDoses, recentEntries) {
  const last = recentEntries?.mostRecent?.('type/supplement-log');
  if (!last) return {};
  const out = {};
  if (last.fields.supplement) out.supplement = last.fields.supplement;
  if (last.fields.unit) out.unit = last.fields.unit;
  return out;
}

/**
 * Food last-entry smart defaults.
 *
 * Returns the item and recipe fields from the most recent food-log entry.
 *
 * @type {SmartDefaultsFn}
 */
function foodLast(_recentDoses, recentEntries) {
  const last = recentEntries?.mostRecent?.('type/food-log');
  if (!last) return {};
  const out = {};
  if (last.fields.item) out.item = last.fields.item;
  if (last.fields.recipe_uri) out.recipe_uri = last.fields.recipe_uri;
  if (last.fields.recipe_name) out.recipe_name = last.fields.recipe_name;
  return out;
}

register('cannabisLastDose', cannabisLastDose);
register('supplementLast', supplementLast);
register('foodLast', foodLast);
