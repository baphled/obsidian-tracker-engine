// @ts-check
/**
 * WidgetRegistry — declarative widget name → widget factory lookup.
 *
 * Ported from `_wip-manifest-trackers/tracker-base/widget-registry.js` in the vault.
 * Holds a map of declarative widget names to factory functions with the
 * signature `(deps, plugin) => widget`. The dashboard never constructs widget
 * classes directly — it asks the registry — so widgets stay independently
 * discoverable and replaceable (inject, don't branch).
 *
 * British English throughout.
 *
 * Usage:
 *   import { WidgetRegistry } from './WidgetRegistry.js';
 *   const registry = new WidgetRegistry();
 *   registry.register("today", (deps, plugin) => new TodayWidget(deps));
 *   const factory = registry.get("today");
 *   if (factory) await factory(deps, plugin).render(dv, container, ctx);
 *
 * @module
 */

import { TAGS } from '../constants/tags.js';

export class WidgetRegistry {
  constructor() {
    /** @type {Map<string, Function>} */
    this._registry = new Map();
  }

  /**
   * Register a widget factory under one or more names.
   * @param {string|string[]} name — declarative name(s)
   * @param {Function} factory — `(deps, plugin) => widget` factory function
   */
  register(name, factory) {
    const names = Array.isArray(name) ? name : [name];
    for (const n of names) {
      if (typeof n === "string" && n.trim()) {
        this._registry.set(n.trim(), factory);
      }
    }
  }

  /**
   * Resolve a declarative widget name to its registered factory, or null.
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

/**
 * Register the generic (core) dashboard widget factories on a registry.
 * Each factory receives `(deps, plugin)` where `deps` is the plugin's shared
 * dashboard dependency bundle and `plugin` is the TrackerEnginePlugin.
 *
 * @param {WidgetRegistry} registry
 * @param {Object} engine — engine barrel exports (Engine)
 * @returns {WidgetRegistry}
 */
export function registerBuiltinWidgets(registry, engine) {
  registry.register('today-board', (d, plugin) => {
    const CannabisDoseLogReader = engine.CannabisDoseLogReader;
    const CannabisCapWidget = engine.CannabisCapWidget;
    const doseLogReader = new CannabisDoseLogReader({
      dates: d.dates,
      queryPages: (dv) => d.queries.safePagesByTag(dv, TAGS.CANNABIS),
    });
    return new engine.TodayBoardWidget({
      queries: d.queries,
      dates: d.dates,
      derive: d.derive,
      doseLogReader,
      cannabisCapWidget: new CannabisCapWidget({ dvAdapter: d.dvAdapter, dates: d.dates, derive: d.derive, i18n: d.i18n, settings: plugin._settingsStore, doseLogReader }),
      settings: plugin._settingsStore,
      modals: d.modals,
      obsAdapter: d.obsAdapter,
      fsAdapter: d.fsAdapter,
      fileClassReader: d.fileClassReader,
      i18n: d.i18n,
    });
  });
  registry.register('inventory', (d, plugin) =>
    new engine.InventoryWidget({ derive: d.derive, dates: d.dates, i18n: d.i18n, settings: plugin._settingsStore }));
  registry.register('to-log-complete', (d, plugin) =>
    new engine.ToLogCompleteWidget({
      queries: d.queries,
      dates: d.dates,
      widgetLoader: { load: (n) => plugin.getDashboardWidget(n) },
      app: plugin.app,
      i18n: d.i18n,
    }));
  registry.register('forecast', (d) =>
    new engine.ForecastWidget({ derive: d.derive, queries: d.queries, dates: d.dates, i18n: d.i18n }));
  registry.register('state-comparison', (d) =>
    new engine.StateComparisonWidget({ derive: d.derive, queries: d.queries, dates: d.dates }));
  registry.register('day-overview', (d) => {
    const dayDoseLogReader = new engine.CannabisDoseLogReader({
      dates: d.dates,
      queryPages: (dv) => d.queries.safePagesByTag(dv, TAGS.CANNABIS),
    });
    return new engine.DayOverviewWidget({
      queries: d.queries,
      dates: d.dates,
      modals: d.modals,
      files: d.files,
      derive: d.derive,
      doseLogReader: dayDoseLogReader,
      i18n: d.i18n,
      notify: {
        notify: (msg) => {
          try { new (require('obsidian').Notice)(msg); } catch (_) { }
        },
      },
    });
  });
  registry.register('weekly-board', (d) =>
    new engine.WeeklyBoardWidget({ weeklyReview: d.weeklyReview, viz: d.viz, i18n: d.i18n }));
  registry.register('monthly-board', (d) =>
    new engine.MonthlyBoardWidget({ monthlyReview: d.monthlyReview, viz: d.viz, i18n: d.i18n }));
  registry.register('yearly-board', (d) =>
    new engine.YearlyBoardWidget({ yearlyReview: d.yearlyReview, viz: d.viz, i18n: d.i18n }));
  registry.register('incomplete-logs', (d) =>
    new engine.IncompleteLogsWidget({ schema: d.schema, queries: d.queries, dates: d.dates }));
  registry.register('quick-capture', (d) =>
    new engine.QuickCaptureWidget({
      capture: new engine.TemplaterCapture({ obsAdapter: d.obsAdapter, i18n: d.i18n }),
    }));
  registry.register('tracker-dashboard', (d, plugin) => {
    const configStore = new engine.ConfigStore({
      trackerConfigs: plugin._settings?.trackerConfigs || d.defaultTrackerConfigs,
    });
    // ConfigStore.init() is purely synchronous — merges settings + defaults, no I/O
    configStore.init();
    const widget = new engine.TrackerDashboardWidget();
    const ctx = {
      configStore,
      dvAdapter: d.dvAdapter,
      trackerDates: d.dates,
      i18n: d.i18n,
      openEntry: async (path) => {
        try { await plugin.app.workspace.openLinkText(path, '', false); } catch (_) {}
      },
    };
    return {
      render: (dv, container, opts) => widget.render(container, ctx),
    };
  });
  return registry;
}

/**
 * Register the personal (cannabis/sleep/AuDHD) widget factories on a registry.
 * Kept separate from the generic set so Phase 3 can relocate them wholesale.
 *
 * @param {WidgetRegistry} registry
 * @param {Object} engine — engine barrel exports (Engine)
 * @returns {WidgetRegistry}
 */
export function registerPersonalWidgets(registry, engine) {
  registry.register('sleep-cannabis-correlation', (d) =>
    new engine.SleepCannabisCorrelationWidget({ correlations: d.correlations, dates: d.dates, i18n: d.i18n }));
  registry.register('audhd-leverage', (d) =>
    new engine.AuDHDLeverageWidget({ queries: d.queries, format: d.format }));
  registry.register('capacity-dashboard', (d) =>
    new engine.CapacityDashboardWidget({ capacity: d.capacity, dates: d.dates, i18n: d.i18n }));
  return registry;
}
