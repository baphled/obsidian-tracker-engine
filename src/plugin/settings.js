// @ts-check
/**
 * Settings model for the Tracker Engine plugin.
 *
 * Provides DEFAULT_SETTINGS, loadSettings, and saveSettings for plugin
 * persistence via Obsidian's `plugin.loadData()` / `plugin.saveData()`.
 *
 * Sections:
 *   General  — debug, theme, logging
 *   Trackers — path configuration and limits
 *   Dashboard — display preferences
 *   Advanced — file paths, widget configs, auto-refresh
 *
 * @module
 */

/** @type {{ debugLogging: boolean, themeMode: string, engineLogLevel: string, trackerBasePath: string, fileClassPath: string, recentDaysCount: number, cannabisCapGrams: number, defaultLens: string, showCompletionBadge: boolean, insightsLookbackDays: number, mobileCompactMode: boolean, configPath: string, settingsPath: string, widgetConfigs: Object<string, any>, enableAutoRefresh: boolean, autoRefreshInterval: number }} */
export const DEFAULT_SETTINGS = Object.freeze({
  // ─── General ──────────────────────────────────────────────────────────────
  debugLogging: false,
  themeMode: 'auto',
  engineLogLevel: 'warn',

  // ─── Trackers ─────────────────────────────────────────────────────────────
  trackerBasePath: 'Tracker',
  fileClassPath: 'Class',
  recentDaysCount: 7,
  cannabisCapGrams: 28,

  // ─── Dashboard ────────────────────────────────────────────────────────────
  defaultLens: 'reflect',
  showCompletionBadge: true,
  insightsLookbackDays: 30,
  mobileCompactMode: false,

  // ─── Advanced ─────────────────────────────────────────────────────────────
  configPath: '#type/tracker-config',
  settingsPath: 'Settings/Tracker Settings',
  widgetConfigs: {},
  enableAutoRefresh: true,
  autoRefreshInterval: 300,
});

/**
 * Deep-merge a saved partial object over defaults for object-typed settings.
 * Primitive values use the saved value; object values are merged recursively.
 *
 * @param {Object<string, any>} defaults
 * @param {Object<string, any>} saved
 * @returns {Object<string, any>}
 */
function mergeSettings(defaults, saved) {
  const result = { ...defaults };

  for (const key of Object.keys(saved)) {
    if (!(key in defaults)) {
      continue;
    }

    const defaultVal = defaults[key];
    const savedVal = saved[key];

    if (
      typeof defaultVal === 'object' &&
      defaultVal !== null &&
      !Array.isArray(defaultVal) &&
      typeof savedVal === 'object' &&
      savedVal !== null &&
      !Array.isArray(savedVal)
    ) {
      result[key] = { ...defaultVal, ...savedVal };
    } else {
      result[key] = savedVal;
    }
  }

  return result;
}

/**
 * Load settings from plugin persistence, merging over DEFAULT_SETTINGS.
 *
 * Returns DEFAULT_SETTINGS when loadData returns null, undefined, or
 * a non-plain-object value.  For plain objects, missing keys use defaults
 * and object-typed settings (like `widgetConfigs`) are deep-merged.
 *
 * @param {{ loadData: () => Promise<any> }} plugin — any object with async loadData()
 * @returns {Promise<Object<string, any>>} merged settings
 */
export async function loadSettings(plugin) {
  const raw = await plugin.loadData();

  if (raw === null || raw === undefined) {
    return { ...DEFAULT_SETTINGS };
  }

  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_SETTINGS };
  }

  return mergeSettings(DEFAULT_SETTINGS, raw);
}

/**
 * Persist settings via plugin.saveData.
 *
 * @param {{ saveData: (data: any) => Promise<void> }} plugin — any object with async saveData()
 * @param {Object<string, any>} settings — the settings object to persist
 * @returns {Promise<void>}
 */
export async function saveSettings(plugin, settings) {
  await plugin.saveData(settings);
}
