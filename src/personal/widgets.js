// @ts-check
/**
 * Personal widgets — single registration module for personal (cannabis/sleep/AuDHD)
 * widget factories, per Phase 2 of docs/widget-registry-design.md.
 *
 * This module is the personal seam: core (`WidgetRegistry.registerBuiltinWidgets`)
 * stays generic; main.js imports this module and registers it alongside the
 * built-ins. Absence of this module degrades gracefully — dashboards simply
 * lose the personal widget names.
 *
 * British English throughout.
 *
 * @module personal/widgets
 */

import { WidgetRegistry } from '../components/WidgetRegistry.js';

export { WidgetRegistry };

/**
 * Register the personal (cannabis/sleep/AuDHD) widget factories on a registry.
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
