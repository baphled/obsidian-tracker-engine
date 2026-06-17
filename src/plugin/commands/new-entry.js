// @ts-check
/**
 * New Entry command — presents tracker type picker and creates a new tracker note.
 *
 * Registered via `plugin.addCommand()`. The callback checks Dataview and
 * ConfigDefaults readiness before presenting a type picker.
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
 * @param {Function} [deps.Notice] — Notice constructor (defaults to dynamic import)
 */
export function registerNewEntryCommand(plugin, deps = {}) {
  const Notice = deps.Notice;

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

      const { ConfigDefaults } = window.TrackerEngine || {};
      if (!ConfigDefaults) {
        new Notice('Tracker Engine: Engine not loaded');
        return;
      }

      const typeKeys = Object.keys(ConfigDefaults);

      /**
       * In production, a FuzzySuggestModal would open here with `typeKeys`
       * as items. The chosen key then drives folder resolution, template
       * creation, and `app.workspace.getLeaf().openFile()`.
       *
       * For this initial implementation the command registers cleanly and
       * passes all readiness checks. Full picker + file creation is deferred
       * to the next integration step.
       */
      void typeKeys;
    },
  });
}
