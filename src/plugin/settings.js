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
 * Personal tracker definitions are seeded into user settings on first load
 * (when no saved data exists) via {@link seedPersonalConfigs}.  After seeding,
 * the personal configs are persisted user data — they survive upgrades and
 * are editable via Settings → Tracker Configs.  The engine never imports
 * personal-tracker-definitions.js at runtime; it is a seed source only.
 *
 * @module
 */

import { TAGS } from "../constants/tags.js";
import { THRESHOLDS } from "../constants/thresholds.js";
import { PERSONAL_TRACKER_DEFINITIONS } from "./capture/personal-tracker-definitions.js";
import { seedPersonalSettings } from "../personal/settings.js";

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
  entryMode: 'modal',

  // Personal settings keys (cannabisCapGrams, capacity_*, snapshot_*,
  // weeklyReview_*, cannabis_flower_cap_g, cannabis_oil_cap_ml,
  // capacity_heavyCannabisDayG, defaultWeightKg) live in
  // personal/settings.js as PERSONAL_SETTINGS_SEED. On load they are merged
  // UNDER persisted data.json values — user edits always win; the seed only
  // fills gaps for fresh installs.

  // ─── Tracker Configs ──────────────────────────────────────────────────────
  // Intentionally EMPTY: the only config source is plugin settings (data.json)
  // seeded from personal-tracker-definitions.js via seedPersonalConfigs() on
  // first load. Generic example trackers were removed; any lingering example
  // IDs in an existing data.json are pruned during load (see
  // EXAMPLE_TRACKER_IDS in pruneExampleTrackers).
  trackerConfigs: {},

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

  // ─── Thresholds — personal ───────────────────────────────────────────────
  // Capacity/snapshot/weekly-review thresholds are personal (see
  // PERSONAL_SETTINGS_SEED in personal/settings.js). ThresholdStore falls
  // back to generic THRESHOLDS constants when a personal seed value is
  // absent.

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
    const seedConfig = PERSONAL_TRACKER_DEFINITIONS['type/self-care'] || {};
    normalised['type/self-care'] = {
      ...seedConfig,
      ...legacySelfCare,
      fileClassName: '🌱 Self-Care Tracker',
    };
  }
  delete normalised['type/self-care-tracker'];

  if (normalised['self-care/panic']) {
    const seedConfig = PERSONAL_TRACKER_DEFINITIONS['self-care/panic'] || {};
    normalised['self-care/panic'] = {
      ...seedConfig,
      ...normalised['self-care/panic'],
      icon: '🧠',
      fileClassName: '🧠 Panic Debrief',
    };
  }

  return { ...settings, trackerConfigs: normalised };
}

/**
 * Example tracker IDs previously shipped in DEFAULT_SETTINGS.trackerConfigs.
 * Pruned from saved data.json on load so existing installs migrate cleanly
 * to personal-only tracker configs.
 *
 * @type {ReadonlyArray<string>}
 */
export const EXAMPLE_TRACKER_IDS = Object.freeze([
  'type/example-substance',
  'type/example-health-vital',
  'type/example-routine',
  'type/example-observation',
]);

/**
 * Prune removed example tracker IDs from a trackerConfigs map (migration).
 *
 * @param {Object<string, any>} trackerConfigs
 * @returns {Object<string, any>} a new map without example entries
 */
export function pruneExampleTrackers(trackerConfigs) {
  if (!trackerConfigs || typeof trackerConfigs !== 'object' || Array.isArray(trackerConfigs)) {
    return trackerConfigs;
  }
  const pruned = {};
  for (const [tag, cfg] of Object.entries(trackerConfigs)) {
    if (EXAMPLE_TRACKER_IDS.includes(tag)) continue;
    pruned[tag] = cfg;
  }
  return pruned;
}

/**
 * Seed personal tracker definitions into the settings blob.
 *
 * On first load (when no saved data exists) the personal tracker definitions
 * are injected into the trackerConfigs so that they become persisted user
 * data.  After this initial seeding, the personal configs are user-owned —
 * they survive plugin upgrades and are editable via Settings → Tracker Configs.
 *
 * The seeding is idempotent: it only injects a personal config when the tag
 * key is not already present in the settings.  Existing user edits are never
 * overwritten.  Removed example tracker IDs are pruned, and any personal
 * config missing its seed-declared `group` (or pointing at a removed example
 * group) has the seed group restored so personal trackers land in their
 * correct picker groups.
 *
 * @param {Object<string, any>} settings — the settings object to seed into
 * @returns {Object<string, any>} a new settings object with personal configs seeded
 */
export function seedPersonalConfigs(settings) {
  const existingConfigs = settings?.trackerConfigs;
  if (!existingConfigs || typeof existingConfigs !== 'object' || Array.isArray(existingConfigs)) {
    return settings;
  }

  const seeded = pruneExampleTrackers(existingConfigs);

  for (const [tag, config] of Object.entries(PERSONAL_TRACKER_DEFINITIONS)) {
    if (!(tag in seeded)) {
      seeded[tag] = { ...config };
    } else {
      // Seed definition fills gaps in a persisted entry (label, icon, group,
      // core fields) without overwriting any user-set key — so behaviour is
      // identical whether configs were seeded earlier or only partially
      // persisted in data.json.
      seeded[tag] = deepMergeTrackerConfig(config, seeded[tag]);
    }
  }

  return { ...settings, trackerConfigs: seeded };
}

/**
 * Combined tracker configs: generic shipping defaults plus seeded personal
 * definitions.  This is the runtime source of truth for all tracker identity
 * — consumers (NoteTemplates, TrackerTypePicker, SettingsTab) read from here
 * rather than importing personal-tracker-definitions.js directly.
 *
 * Personal configs flow through this object because seedPersonalConfigs
 * injects them into DEFAULT_SETTINGS at module load time.  At runtime,
 * loadSettings() seeds them into user-saved settings; mergeSettings then
 * preserves user edits over these seeds.
 */
export const ALL_TRACKER_CONFIGS = {
  ...DEFAULT_SETTINGS.trackerConfigs,
  ...PERSONAL_TRACKER_DEFINITIONS,
};

/**
 * Load settings from plugin persistence, merging over DEFAULT_SETTINGS.
 *
 * On first load (no saved data), personal tracker definitions are seeded
 * into the returned settings so they become persisted user data on the next
 * saveSettings call.  For subsequent loads, saved data is merged over
 * defaults — user edits to personal configs survive upgrades.
 *
 * Returns DEFAULT_SETTINGS (with personal configs seeded) when loadData
 * returns null, undefined, or a non-plain-object value.  For plain objects,
 * missing keys use defaults and object-typed settings are deep-merged.
 *
 * @param {{ loadData: () => Promise<any> }} plugin — any object with async loadData()
 * @returns {Promise<Object<string, any>>} merged settings
 */
export async function loadSettings(plugin) {
  const raw = await plugin.loadData();

  if (raw === null || raw === undefined) {
    return seedPersonalConfigs(seedPersonalSettings(DEFAULT_SETTINGS));
  }

  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return seedPersonalConfigs(seedPersonalSettings(DEFAULT_SETTINGS));
  }

  // Personal scalar settings seed: persisted data.json values win, the seed
  // fills gaps (same user-owns-data contract as seedPersonalConfigs).
  return seedPersonalConfigs(
    seedPersonalSettings(
      mergeSettings(DEFAULT_SETTINGS, normaliseTrackerConfigs(raw)),
      raw
    )
  );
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
