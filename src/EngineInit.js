// @ts-check
/**
 * EngineInit  --  factory that bootstraps the full tracker-engine with
 * all adapters, stores, schema, registry, and dashboard wired together.
 *
 * Call once at vault startup (inside a dataviewjs block or loader):
 *
 *   const engine = await EngineInit.init(dv, {
 *     settingsPath: "_config/tracker-settings.md",
 *     trackerConfigs: plugin.settings.trackerConfigs, // from plugin settings
 *   });
 *   const { todayISO } = engine.dates;
 *   await engine.dashboard.render(container, {
 *     fileClass: "🚬 Nicotine Log",
 *     widgets: ["today", "recent-days", "insights"],
 *   });
 *
 * Safe to call multiple times  --  each call re-initialises from scratch.
 * British English throughout.
 *
 * @module
 */

import { FileSystemAdapter } from './adapters/FileSystemAdapter.js';
import { DataviewAdapter } from './adapters/DataviewAdapter.js';
import { ObsidianAdapter } from './adapters/ObsidianAdapter.js';
import { SettingsStore } from './components/SettingsStore.js';
import { ConfigStore } from './components/ConfigStore.js';
import { TrackerSchema } from './atoms/TrackerSchema.js';
import { TrackerDates } from './atoms/TrackerDates.js';
import { WidgetPreset } from './widgets/WidgetPreset.js';
import { LocalisationAdapter } from './i18n/index.js';
import { FileClassReader } from './components/FileClassReader.js';
import { TrackerQueries } from './components/TrackerQueries.js';
import { TrackerModals } from './components/TrackerModals.js';
import { TrackerFieldRenderer } from './components/TrackerFieldRenderer.js';
import { CapturedTableComponent } from './components/CapturedTableComponent.js';
import { TrackerView } from './components/TrackerView.js';
import { TrackerDashboard } from './widgets/TrackerDashboard.js';

export const EngineInit = {
  /**
   * Initialise the engine with all wired-up components.
   * @param {Object} dv  --  Dataview API object (from dataviewjs context)
   * @param {Object} [opts]
   * @param {string} [opts.settingsPath]  --  vault path for settings note (default: "_config/tracker-settings.md")
   * @param {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} [opts.trackerConfigs]  --  per-tracker UI config from plugin settings
   * @param {string} [opts.locale]  --  locale code for i18n (default: "en")
   * @param {Object} [opts.overrides]  --  optional config overrides for TrackerSchema
   * @returns {Promise<{
   *   i18n: Object,
   *   dashboard: Object,
   *   configStore: Object,
   *   settingsStore: Object,
   *   schema: Object,
   *   registry: Object,
   *   dates: Object,
   *   adapters: { fs: Object, dv: Object, obs: Object },
   *   queries: Object,
   *   view: Object,
   *   fieldRenderer: Object,
   *   reader: Object,
   *   modals: Object,
   *   capturedTable: Object,
   * }>}
   */
  async init(dv, opts = {}) {
    // 1. Create adapters  --  each gracefully handles missing Obsidian globals.
    const fsAdapter = new FileSystemAdapter();
    const dvAdapter = new DataviewAdapter(dv);
    // i18n singleton — shared by all adapters that need localised messages.
    const locale = (opts && opts.locale) || 'en';
    const i18n = new LocalisationAdapter({ locale });
    await i18n.init();

    const obsAdapter = new ObsidianAdapter({ i18n });

    // 2. Initialise the settings store (reads the settings note frontmatter).
    const settingsStore = new SettingsStore({
      fsAdapter,
      settingsPath: opts.settingsPath || '_config/tracker-settings.md',
    });
    await settingsStore.init();

    // 3. Initialise the config store (reads trackerConfigs from plugin settings).
    const configStore = new ConfigStore({
      trackerConfigs: opts.trackerConfigs || {},
    });
    await configStore.init();

    // 4. Create the schema (delegates to ConfigStore when available).
    const schema = new TrackerSchema({
      configStore,
      overrides: opts.overrides,
    });

    // 5. Widget registry pre-loaded with all standard widgets.
    const registry = WidgetPreset.create();

    // 6. Date helpers (pure  --  no adapter dependencies).
    const dates = new TrackerDates();

    // 7. FileClass reader for Metadata-Menu field lookups.
    // trackerConfigs is required for emoji-prefix resolution of personal
    // FileClass names (e.g. "💤 Daily Sleep Tracker") — without it those files
    // are unresolvable and TrackerView reports "no readable fields
    // (incomplete schema)". The seeded personal configs are the fallback when
    // no explicit trackerConfigs were supplied so every construction path
    // receives the full seeded set.
    const { seedPersonalConfigs, DEFAULT_SETTINGS: PLUGIN_DEFAULTS } = await import('./plugin/settings.js');
    const readerTrackerConfigs = {};
    const sourceConfigs = (opts.trackerConfigs && Object.keys(opts.trackerConfigs).length > 0)
      ? opts.trackerConfigs
      : seedPersonalConfigs(PLUGIN_DEFAULTS).trackerConfigs;
    for (const [tag, cfg] of configStore.allConfigs()) readerTrackerConfigs[tag] = cfg;
    for (const [tag, cfg] of Object.entries(sourceConfigs)) {
      readerTrackerConfigs[tag] = readerTrackerConfigs[tag] || cfg;
    }
    const reader = new FileClassReader({ fsAdapter, trackerConfigs: readerTrackerConfigs });

    // 8. Dataview query boundary.
    const queries = new TrackerQueries({ dvAdapter, fsAdapter });

    // 9. Modals (adapter-backed, graceful fallback outside Obsidian).
    const modals = new TrackerModals({ obsAdapter });

    // 10. Field renderer (dispatches field types to captured-table rows).
    const fieldRenderer = new TrackerFieldRenderer({ fileClassReader: reader });

    // 11. Captured table component (frontmatter writes + notifications).
    const capturedTable = new CapturedTableComponent({ fsAdapter, obsAdapter, i18n });

    // 12. Tracker view (single-entry captured table rendering).
    const view = new TrackerView({
      fileClassReader: reader,
      fieldRenderer,
      modals,
      schema,
      capturedTable,
    });

    // 13. Dashboard (composition engine  --  dispatches to named widgets).
    const dashboard = new TrackerDashboard({
      widgetRegistry: registry,
      fileClassReader: reader,
      trackerSchema: schema,
      trackerQueries: queries,
      trackerDates: dates,
      configStore,
      settingsStore,
      fsAdapter,
      obsAdapter,
      dvAdapter,
      i18n,
    });

    return {
      i18n,
      dashboard,
      configStore,
      settingsStore,
      schema,
      registry,
      dates,
      adapters: { fs: fsAdapter, dv: dvAdapter, obs: obsAdapter },
      queries,
      view,
      fieldRenderer,
      reader,
      modals,
      capturedTable,
    };
  },
};
