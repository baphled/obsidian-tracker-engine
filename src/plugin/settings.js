// @ts-check
/**
 * Settings model for the Tracker Engine plugin.
 *
 * Provides DEFAULT_SETTINGS, loadSettings, and saveSettings for plugin
 * persistence via Obsidian's `plugin.loadData()` / `plugin.saveData()`.
 *
 * Sections:
 *   General         — debug, theme, logging
 *   Trackers        — path configuration and limits
 *   Tracker Configs — per-tracker UI config (label, icon, folder, required, active, template)
 *   Dashboard       — display preferences
 *   Advanced        — file paths, widget configs, auto-refresh
 *
 * The repository ships only generic example tracker configs.  All personal
 * tracker configuration lives in the user's persisted plugin settings
 * (the plugin `data.json` in the vault, managed via Settings → Tracker
 * Configs) — the standard Obsidian plugin settings structure.  No personal
 * tracker data is bundled with, or seeded from, the codebase.
 *
 * @module
 */

import { TAGS } from "../constants/tags.js";
import { THRESHOLDS } from "../constants/thresholds.js";

/**
 * Per-tracker configuration entry.
 *
 * Core fields (required on every entry):
 * @property {string} label — human-readable label shown in the picker UI
 * @property {string} icon — emoji prefix for the tracker
 * @property {string} folder — vault folder path where notes are created
 * @property {string[]} required — frontmatter fields that must be present
 * @property {boolean} active — whether the tracker appears in the picker
 * @property {string} template — reserved for future template-path override
 * @property {string} group — category id used for picker grouping
 * @property {string} fileClassName — vault FileClass display name (with emoji prefix)
 *
 * Extended optional fields (consumed by buildTemplates / SmartDefaultsRegistry):
 * @property {string} [topicTag] — secondary tag such as "topic/cannabis"
 * @property {string|null} [timeField] — frontmatter time field name, null for no time field
 * @property {string} [bodySnippet] — named snippet key in BodySnippets registry
 * @property {'timestamp'|'date'} [filenameMode] — title/alias date granularity
 * @property {Object<string, *>} [formDefaults] — static default values for the capture form
 * @property {Function|string} [formSmartDefaults] — function or named key in SmartDefaultsRegistry for dynamic defaults
 * @property {Object<string, { when: string, equals: * }>} [formVisibility] — field visibility rules
 * @property {Array<{name: string, label: string, type: string, options?: string[], range?: Object}>} [fallbackFields] — inline field definitions when no FileClass exists
 * @property {string} [bodyExtras] — extra markdown appended after the standard body snippet
 *
 * @typedef {Object} TrackerConfig
 */

/**
 * @type {{ debugLogging: boolean, themeMode: string, engineLogLevel: string, trackerBasePath: string, fileClassPath: string, recentDaysCount: number, cannabisCapGrams: number, entryMode: string, defaultLens: string, showCompletionBadge: boolean, insightsLookbackDays: number, mobileCompactMode: boolean, configPath: string, settingsPath: string, widgetConfigs: Object<string, any>, enableAutoRefresh: boolean, autoRefreshInterval: number, capacity_shortSleepH: number, capacity_heavyCannabis: number, capacity_heavyNicotine: number, capacity_energyDip: number, capacity_historyDays: number, snapshot_tdee: number, snapshot_sleepThreshold: number, snapshot_hydrationMl: number, weeklyReview_predWindowDays: number, weeklyReview_predMinN: number, weeklyReview_minEnergyDays: number, weeklyReview_minSleepNights: number, trackerConfigs: Object<string, TrackerConfig>, trackerGroups: Object[] }}
 */
export const DEFAULT_SETTINGS = Object.freeze({
  // ─── General ──────────────────────────────────────────────────────────────
  debugLogging: false,
  themeMode: 'auto',
  engineLogLevel: 'warn',
  locale: 'en',

  // ─── Trackers ─────────────────────────────────────────────────────────────
  trackerBasePath: 'Tracker',
  fileClassPath: 'Class',
  recentDaysCount: 7,
  cannabisCapGrams: 28,
  entryMode: 'modal',

  // ─── Tracker Configs ──────────────────────────────────────────────────────
  // Generic example trackers only — these are the shipping defaults that
  // ship with the npm package.  Users add, edit, and remove their own
  // tracker configs via Settings → Tracker Configs; those live in the
  // plugin's persisted data.json in the vault and never in this repo.
  trackerConfigs: {
    "type/example-substance": {
      label: "Example Substance Tracker",
      icon: "☕",
      folder: "Trackers/Substances",
      required: ["amount"],
      active: true,
      template: "",
      group: "substances",
      fileClassName: "☕ Example Substance Tracker",
      topicTag: "topic/example-substance",
      timeField: "consumed_time",
      bodySnippet: "observations",
    },
    "type/example-health-vital": {
      label: "Example Health Tracker",
      icon: "📊",
      folder: "Trackers/Health",
      required: [],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "📊 Example Health Tracker",
      topicTag: "topic/example-health",
      timeField: "check_time",
      bodySnippet: "observations",
    },
    "type/example-routine": {
      label: "Example Routine Tracker",
      icon: "🌞",
      folder: "Trackers/Routines",
      required: [],
      active: true,
      template: "",
      group: "routines",
      fileClassName: "🌞 Example Routine Tracker",
      timeField: null,
      bodySnippet: "observations",
    },
    "type/example-observation": {
      label: "Example Observation Tracker",
      icon: "📓",
      folder: "Trackers/Observations",
      required: ["observation"],
      active: true,
      template: "",
      group: "observations",
      fileClassName: "📓 Example Observation Tracker",
      topicTag: "topic/example-observation",
      timeField: "observed_time",
      bodySnippet: "observations",
    },
  },

  // ─── Tracker Groups ───────────────────────────────────────────────────────
  trackerGroups: [
    { id: 'substances', label: 'Substances', order: 1 },
    { id: 'health-vitals', label: 'Health & Vitals', order: 2 },
    { id: 'neurodivergent', label: 'Neurodivergent', order: 3 },
    { id: 'observations', label: 'Observations', order: 4 },
    { id: 'routines', label: 'Routines & Self-Care', order: 5 },
    { id: 'regulation', label: 'Quick Regulation', order: 6 },
    { id: 'financial', label: 'Financial', order: 6 },
    { id: 'other', label: 'Other', order: 99 }
  ],

  // ─── Dashboard ────────────────────────────────────────────────────────────
  defaultLens: 'reflect',
  showCompletionBadge: true,
  insightsLookbackDays: THRESHOLDS.INSIGHTS_LOOKBACK_DAYS,
  mobileCompactMode: false,

  // ─── Thresholds — TrackerCapacity ─────────────────────────────────────────
  capacity_shortSleepH: 6.5,
  capacity_heavyCannabis: 18,
  capacity_heavyNicotine: 12,
  capacity_energyDip: 2,
  capacity_historyDays: 28,

  // ─── Thresholds — DailySnapshot ───────────────────────────────────────────
  snapshot_tdee: THRESHOLDS.DEFAULT_TDEE_KCAL,
  snapshot_sleepThreshold: 7,
  snapshot_hydrationMl: THRESHOLDS.HYDRATION_TARGET_ML,

  // ─── Thresholds — WeeklyReview ────────────────────────────────────────────
  weeklyReview_predWindowDays: 7,
  weeklyReview_predMinN: 2,
  weeklyReview_minEnergyDays: 1,
  weeklyReview_minSleepNights: 1,

  // ─── Advanced ─────────────────────────────────────────────────────────────
  settingsPath: 'Settings/Tracker Settings',
  widgetConfigs: {},
  enableAutoRefresh: true,
  autoRefreshInterval: 300,
});

/**
 * Object fields on a tracker config that should be deep-merged (user keys
 * win, but untouched nested keys survive from the default).
 *
 * @type {ReadonlyArray<string>}
 */
const DEEP_MERGE_TRACKER_FIELDS = Object.freeze([
  'formDefaults',
  'formVisibility',
  'snippetOpts',
]);

/**
 * Deep-merge a user/saved tracker config over a default tracker config.
 *
 * Known object fields (`formDefaults`, `formVisibility`, `snippetOpts`) are
 * merged one level deep: the default provides the base object and each user
 * key overrides the corresponding default key, while keys present only in the
 * default survive.  All other fields use a shallow override — the user value
 * wins when present, otherwise the default is kept.
 *
 * Neither input is mutated; a new object is returned.
 *
 * @param {Object<string, any>} defaultConfig — the default tracker config
 * @param {Object<string, any>} userConfig — the user/saved tracker config (partial)
 * @returns {Object<string, any>} a new merged tracker config
 */
export function deepMergeTrackerConfig(defaultConfig, userConfig) {
  const result = { ...defaultConfig };

  for (const key of Object.keys(userConfig)) {
    const defaultVal = defaultConfig[key];
    const userVal = userConfig[key];

    if (
      DEEP_MERGE_TRACKER_FIELDS.includes(key) &&
      defaultVal &&
      typeof defaultVal === 'object' &&
      !Array.isArray(defaultVal) &&
      userVal &&
      typeof userVal === 'object' &&
      !Array.isArray(userVal)
    ) {
      result[key] = { ...defaultVal, ...userVal };
    } else if (userVal !== undefined) {
      result[key] = userVal;
    }
  }

  return result;
}

/**
 * Deep-merge a saved partial object over defaults for object-typed settings.
 * Primitive values use the saved value; object values are merged recursively.
 *
 * `trackerConfigs` entries are merged using `deepMergeTrackerConfig` so that
 * known nested object fields (`formDefaults`, `formVisibility`, `snippetOpts`)
 * are deep-merged rather than replaced wholesale.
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
      key === 'trackerConfigs' &&
      defaultVal &&
      typeof defaultVal === 'object' &&
      defaultVal !== null &&
      !Array.isArray(defaultVal) &&
      savedVal &&
      typeof savedVal === 'object' &&
      savedVal !== null &&
      !Array.isArray(savedVal)
    ) {
      const mergedConfigs = { ...defaultVal };
      for (const trackerKey of Object.keys(savedVal)) {
        const defaultEntry = defaultVal[trackerKey];
        const savedEntry = savedVal[trackerKey];
        if (
          defaultEntry &&
          typeof defaultEntry === 'object' &&
          !Array.isArray(defaultEntry) &&
          savedEntry &&
          typeof savedEntry === 'object' &&
          !Array.isArray(savedEntry)
        ) {
          mergedConfigs[trackerKey] = deepMergeTrackerConfig(defaultEntry, savedEntry);
        } else {
          mergedConfigs[trackerKey] = savedEntry;
        }
      }
      result[key] = mergedConfigs;
    } else if (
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
 * Normalise legacy tracker config keys and vault-facing FileClass metadata.
 *
 * Keeps the fix tightly scoped to the two affected trackers:
 * - migrate old `type/self-care-tracker` settings onto `type/self-care`
 * - correct Panic Debrief icon/FileClass name to the actual vault class file
 *
 * @param {Object<string, any>} settings
 * @returns {Object<string, any>}
 */
function normaliseTrackerConfigs(settings) {
  const trackerConfigs = settings?.trackerConfigs;
  if (!trackerConfigs || typeof trackerConfigs !== 'object' || Array.isArray(trackerConfigs)) {
    return settings;
  }

  const normalised = { ...trackerConfigs };
  const legacySelfCare = normalised['type/self-care-tracker'];
  if (legacySelfCare && !normalised['type/self-care']) {
    normalised['type/self-care'] = {
      ...legacySelfCare,
      fileClassName: '🌱 Self-Care Tracker',
    };
  }
  delete normalised['type/self-care-tracker'];

  if (normalised['self-care/panic']) {
    normalised['self-care/panic'] = {
      ...normalised['self-care/panic'],
      icon: '🧠',
      fileClassName: '🧠 Panic Debrief',
    };
  }

  return { ...settings, trackerConfigs: normalised };
}

/**
 * Load settings from plugin persistence, merging over DEFAULT_SETTINGS.
 *
 * Returns DEFAULT_SETTINGS when loadData returns null, undefined, or a
 * non-plain-object value.  For plain objects, missing keys use defaults and
 * object-typed settings are deep-merged — user edits (including personal
 * tracker configs stored in the plugin's data.json) survive upgrades.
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

  return mergeSettings(DEFAULT_SETTINGS, normaliseTrackerConfigs(raw));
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
