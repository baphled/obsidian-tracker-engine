// @ts-check
/**
 * WidgetRegistry — declarative widget name → widget class lookup.
 *
 * Ported from `_wip-manifest-trackers/tracker-base/widget-registry.js` in the vault.
 * Holds a map of declarative widget names to class references. The dashboard
 * never imports widget classes directly — it asks the registry — so widgets
 * stay independently discoverable and replaceable (inject, don't branch).
 *
 * British English throughout.
 *
 * Usage:
 *   import { WidgetRegistry } from './WidgetRegistry.js';
 *   const registry = new WidgetRegistry();
 *   registry.register("today", TodayWidget);
 *   const Widget = registry.get("today");
 *   if (Widget) await new Widget().render(dv, container, ctx);
 *
 * @module
 */

export class WidgetRegistry {
  constructor() {
    /** @type {Map<string, Function>} */
    this._registry = new Map();
  }

  /**
   * Register a widget class under one or more names.
   * @param {string|string[]} name — declarative name(s)
   * @param {Function} widgetClass — the widget constructor
   */
  register(name, widgetClass) {
    const names = Array.isArray(name) ? name : [name];
    for (const n of names) {
      if (typeof n === "string" && n.trim()) {
        this._registry.set(n.trim(), widgetClass);
      }
    }
  }

  /**
   * Resolve a declarative widget name to its registered class, or null.
   * Supports parameterised names like "by:form" (resolved by base key "by").
   * @param {string} name — e.g. "today" or "by:form"
   * @returns {Function|null}
   */
  get(name) {
    if (!name || typeof name !== "string") return null;
    const base = name.includes(":") ? name.slice(0, name.indexOf(":")) : name;
    return this._registry.get(base) || null;
  }

  /**
   * Parse the parameter from a "base:param" name (e.g. "by:form" → "form"),
   * or null when the name carries no parameter.
   * @param {string} name
   * @returns {string|null}
   */
  paramOf(name) {
    if (!name || typeof name !== "string" || !name.includes(":")) return null;
    return name.slice(name.indexOf(":") + 1) || null;
  }

  /**
   * All registered declarative names (for diagnostics / tests).
   * @returns {string[]}
   */
  names() {
    return Array.from(this._registry.keys());
  }

  /**
   * Remove a registration.
   * @param {string} name
   */
  unregister(name) {
    this._registry.delete(name);
  }

  /**
   * Remove all registrations.
   */
  clear() {
    this._registry.clear();
  }
}
