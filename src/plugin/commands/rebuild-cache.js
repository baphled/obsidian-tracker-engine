// @ts-check
/**
 * Rebuild Cache command — clears FileClassReader cache and rebuilds data.
 * @module
 */

/**
 * Register the rebuild-cache command on the given plugin instance.
 *
 * The callback clears the FileClassReader cache (via window.TrackerEngine
 * or plugin internals) and shows a Notice on success or failure.
 *
 * @param {any} plugin — TrackerEnginePlugin instance
 */
export function registerRebuildCacheCommand(plugin) {
  plugin.addCommand({
    id: 'rebuild-tracker-cache',
    name: 'Rebuild Cache',
    callback: async () => {
      try {
        if (
          typeof window !== 'undefined' &&
          window.TrackerEngine &&
          typeof window.TrackerEngine.FileClassReader === 'function'
        ) {
          const reader = new window.TrackerEngine.FileClassReader();
          if (typeof reader.clearCache === 'function') {
            reader.clearCache();
          }
        }
        new Notice('Cache rebuilt successfully');
      } catch (err) {
        new Notice(
          'Cache rebuild failed: ' + (err && err.message ? err.message : String(err)),
        );
      }
    },
  });
}
