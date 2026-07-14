// @ts-check
/**
 * New Entry command — opens the entry-capture modal or lens (deferred).
 *
 * Registered via `plugin.addCommand()`. The callback checks Dataview and
 * engine readiness, then dispatches based on `settings.entryMode`:
 *   - 'modal' (default): instantiate EntryModal and open it
 *   - 'lens': show Notice "Lens mode coming soon" (deferred milestone)
 *
 * @module
 */


/**
 * Safely retrieve the Dataview API from the app object.
 *
 * @param {any} app — Obsidian app instance
 * @returns {any|null} Dataview API or null if unavailable
 */
function getDataviewApi(app) {
  return app?.plugins?.plugins?.dataview?.api ?? null;
}

/**
 * Register the new-entry command on the given plugin instance.
 *
 * @param {any} plugin — TrackerEnginePlugin instance (or mock)
 * @param {Object} [deps] — injectable dependencies for testability
 * @param {Function} [deps.Notice] — Notice constructor
 * @param {Function} [deps.EntryModal] — EntryModal constructor override
 * @param {Object} [deps.fsAdapter] — pre-built FileSystemAdapter
 * @param {Object} [deps.fileClassReader] — pre-built FileClassReader
 */
export function registerNewEntryCommand(plugin, deps = {}) {
  const Notice = deps.Notice;
  const EntryModalCtor = deps.EntryModal;

  plugin.addCommand({
    id: 'new-tracker-entry',
    name: 'New Entry',
    callback: async () => {
      const app = plugin.app;

      const dvApi = getDataviewApi(app);
      if (!dvApi) {
        new Notice('Tracker Engine: Dataview plugin not found');
        return;
      }

      const engine = window.TrackerEngine || {};
      if (!engine.ConfigDefaults) {
        new Notice('Tracker Engine: Engine not loaded');
        return;
      }

      const settings = plugin.settings || {};
      const entryMode = settings.entryMode || 'modal';

      if (entryMode === 'lens') {
        new Notice('Tracker Engine: Lens mode coming soon');
        return;
      }

      const ModalClass = EntryModalCtor || engine.EntryModal;
      if (!ModalClass) {
        new Notice('Tracker Engine: Entry modal unavailable');
        return;
      }

      const fsAdapter = deps.fsAdapter || (engine.FileSystemAdapter ? new engine.FileSystemAdapter() : null);
      const fileClassReader = deps.fileClassReader || (engine.FileClassReader ? new engine.FileClassReader({ fsAdapter }) : null);

      // Populate recent cannabis doses for the load-origin / top-up pickers.
      // Uses RecentDosePicker to query Dataview for dose entries with their
      // session_role so the LoadOriginPickerField can filter to fresh doses.
      let recentDoses = null;
      if (engine.RecentDosePicker) {
        try {
          const picker = new engine.RecentDosePicker({ dataviewApi: dvApi, vault: app.vault });
          recentDoses = picker.recentDoses();
        } catch (_err) {
          recentDoses = null;
        }
      }

      // Build RecentEntriesQuery for smart defaults (Supplement, Food, etc.)
      let recentEntries = null;
      if (engine.RecentEntriesQuery) {
        try {
          recentEntries = new engine.RecentEntriesQuery({ dataviewApi: dvApi, vault: app.vault });
        } catch (_err) {
          recentEntries = null;
        }
      }

      const modal = new ModalClass(app, {
        fsAdapter,
        fileClassReader,
        recentDoses,
        recentEntries,
      });
      modal.open();
    },
  });
}
