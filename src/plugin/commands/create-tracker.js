// @ts-check
/**
 * Create Tracker Type command — interactive wizard for creating new tracker types.
 *
 * Registers the "Create Tracker Type" command on a TrackerEnginePlugin instance.
 * The full wizard flow (FuzzySuggestModal / Modal interaction) is deferred;
 * this module provides the command skeleton with graceful dependency handling.
 *
 * @module
 */

/**
 * Register the create-tracker-type command on the given plugin instance.
 *
 * @param {{ addCommand: (cmd: { id: string, name: string, callback: () => Promise<void> }) => void, app?: any }} plugin — TrackerEnginePlugin instance
 */
export function registerCreateTrackerCommand(plugin) {
  plugin.addCommand({
    id: 'create-tracker-type',
    name: 'Create Tracker Type',
    callback: async () => {
      try {
        await _runCreateTrackerWizard(plugin);
      } catch (/** @type {any} */ err) {
        console.warn('[CreateTrackerCommand] wizard failed:', err);
      }
    },
  });
}

/**
 * Interactive wizard: name, emoji prefix, folder path, required fields.
 *
 * Uses Obsidian FuzzySuggestModal or Modal for multi-step input.
 * Creates FileClass .md file in Class/ directory with correct frontmatter,
 * generates field definitions from user input, and registers the new
 * tracker type in settings via saveSettings.
 *
 * Currently a placeholder — full wizard UI is deferred pending Modal
 * testing infrastructure in jsdom.
 *
 * @param {{ app?: any }} plugin — TrackerEnginePlugin instance
 * @returns {Promise<void>}
 * @private
 */
async function _runCreateTrackerWizard(plugin) {
  if (!plugin.app) {
    return;
  }

  const { vault } = plugin.app;
  if (!vault) {
    return;
  }

  // Future: launch interactive wizard modal
  // 1. Prompt tracker name
  // 2. Prompt emoji prefix
  // 3. Prompt folder path
  // 4. Prompt required fields
  // 5. Create FileClass .md file in Class/ directory
  // 6. Generate field definitions from user input
  // 7. Register new tracker type in settings via saveSettings
}
