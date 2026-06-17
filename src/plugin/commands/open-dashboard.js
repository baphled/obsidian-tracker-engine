// @ts-check
/**
 * Open Dashboard command — opens ExplorerView in a workspace leaf.
 *
 * Uses `app.workspace.getRightLeaf(false)` to create a right-side leaf,
 * sets the view state to the ExplorerView type, and activates it.
 *
 * @module
 */

import { VIEW_TYPE } from '../ExplorerView.js';

/**
 * Register the open-dashboard command on the given plugin instance.
 *
 * @param {any} plugin — TrackerEnginePlugin instance (must have `app` and `addCommand`)
 * @param {Function} explorerViewCtor — ExplorerView constructor
 */
export function registerOpenDashboardCommand(plugin, explorerViewCtor) {
  plugin.addCommand({
    id: 'open-tracker-dashboard',
    name: 'Open Dashboard',
    callback: async () => {
      const { workspace } = plugin.app;

      if (!workspace) {
        return;
      }

      const leaf = workspace.getRightLeaf(false);

      await leaf.setViewState({
        type: VIEW_TYPE,
        active: true,
      });

      workspace.setActiveLeaf(leaf);
    },
  });
}
