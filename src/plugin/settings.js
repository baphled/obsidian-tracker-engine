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
 * @module
 */

import { TAGS } from "../constants/tags.js";
import { THRESHOLDS } from "../constants/thresholds.js";

/** @type {{ debugLogging: boolean, themeMode: string, engineLogLevel: string, trackerBasePath: string, fileClassPath: string, recentDaysCount: number, cannabisCapGrams: number, entryMode: string, defaultLens: string, showCompletionBadge: boolean, insightsLookbackDays: number, mobileCompactMode: boolean, configPath: string, settingsPath: string, widgetConfigs: Object<string, any>, enableAutoRefresh: boolean, autoRefreshInterval: number, capacity_shortSleepH: number, capacity_heavyCannabis: number, capacity_heavyNicotine: number, capacity_energyDip: number, capacity_historyDays: number, snapshot_tdee: number, snapshot_sleepThreshold: number, snapshot_hydrationMl: number, weeklyReview_predWindowDays: number, weeklyReview_predMinN: number, weeklyReview_minEnergyDays: number, weeklyReview_minSleepNights: number, trackerConfigs: Object<string, { label: string, icon: string, folder: string, required: string[], active: boolean, template: string, group: string, fileClassName: string }>, trackerGroups: Object[] }} */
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
  // Per-tracker UI configuration (label, icon, folder, required fields, active state, template, group).
  // Users define their trackers via Settings → Tracker Configs.
  // New trackers added by users are stored here and survive vault migration.
  // ─── Tracker Configs ──────────────────────────────────────────────────────
  // Per-tracker UI configuration (label, icon, folder, required fields, active state, template, group, fileClassName).
  // Users define their trackers via Settings → Tracker Configs.
  // New trackers added by users are stored here and survive vault migration.
  trackerConfigs: {
    "type/cannabis-dose-log": {
      label: "Cannabis",
      icon: "🌿",
      folder: "1. Projects/Personal Development/Trackers/Health/Cannabis Dose",
      required: [],
      active: true,
      template: "",
      group: "substances",
      fileClassName: "🌿 Cannabis Dose Log"
    },
    "type/nicotine-log": {
      label: "Nicotine",
      icon: "🚬",
      folder: "1. Projects/Personal Development/Trackers/Health/Nicotine",
      required: ["amount"],
      active: true,
      template: "",
      group: "substances",
      fileClassName: "🚬 Nicotine Log"
    },
    "type/caffeine-log": {
      label: "Caffeine",
      icon: "☕",
      folder: "1. Projects/Personal Development/Trackers/Health/Caffeine",
      required: ["mg_estimated"],
      active: true,
      template: "",
      group: "substances",
      fileClassName: "☕ Caffeine Log"
    },
    "type/supplement-log": {
      label: "Supplement",
      icon: "💊",
      folder: "1. Projects/Personal Development/Trackers/Health/Supplements",
      required: ["supplement", "amount"],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "💊 Supplement Log"
    },
    "type/prescription-order": {
      label: "Prescription Order",
      icon: "📦",
      folder: "1. Projects/Personal Development/Trackers/Health/Prescriptions",
      required: ["product", "amount", "unit", "order_date", "status"],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "📦 Prescription Order Log"
    },
    "type/observation-log": {
      label: "Observation",
      icon: "📓",
      folder: "1. Projects/Personal Development/Trackers/Health/Observations",
      required: ["observation"],
      active: true,
      template: "",
      group: "observations",
      fileClassName: "📓 Observation Log"
    },
    "type/food-log": {
      label: "Food",
      icon: "🍞",
      folder: "1. Projects/Personal Development/Trackers/Health/Food",
      required: ["calories_estimated"],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "🍞 Food Log"
    },
    "type/alcohol-log": {
      label: "Alcohol",
      icon: "🍷",
      folder: "1. Projects/Personal Development/Trackers/Health/Alcohol",
      required: ["units"],
      active: true,
      template: "",
      group: "substances",
      fileClassName: "🍷 Alcohol Log"
    },
    "type/sleep": {
      label: "Sleep",
      icon: "💤",
      folder: "1. Projects/Personal Development/Trackers/Health/Sleep",
      required: ["restedness"],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "💤 Daily Sleep Tracker"
    },
    "type/hydration-log": {
      label: "Hydration",
      icon: "💧",
      folder: "1. Projects/Personal Development/Trackers/Health/Hydration",
      required: [],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "💧 Hydration Log"
    },
    "type/exercise-log": {
      label: "Exercise",
      icon: "💪",
      folder: "1. Projects/Personal Development/Trackers/Health/Exercise",
      required: ["calories_burned"],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "💪 Exercise Log"
    },
    "type/audhd-log": {
      label: "AuDHD",
      icon: "🧩",
      folder: "1. Projects/Personal Development/Trackers/Health/AuDHD",
      required: ["domain", "valence"],
      active: true,
      template: "",
      group: "neurodivergent",
      fileClassName: "🧩 AuDHD Log"
    },
    "type/state-check-log": {
      label: "State Check",
      icon: "📊",
      folder: "1. Projects/Personal Development/Trackers/Health/State Checks",
      required: [],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "📊 State Check"
    },
    "type/morning-routine": {
      label: "Morning Routine",
      icon: "🌞",
      folder: "1. Projects/Personal Development/Trackers/Self Care/Morning Routine",
      required: [],
      active: true,
      template: "",
      group: "routines",
      fileClassName: "🌞 Morning Routine"
    },
    "type/energy-restoration": {
      label: "Energy Restoration",
      icon: "🔋",
      folder: "1. Projects/Personal Development/Trackers/Energy/Restoration",
      required: [],
      active: true,
      template: "",
      group: "routines",
      fileClassName: "🔋 Energy Restoration"
    },
    "type/night-routine": {
      label: "Wind-Down",
      icon: "🌙",
      folder: "1. Projects/Personal Development/Trackers/Self Care/Evening",
      required: [],
      active: true,
      template: "",
      group: "routines",
      fileClassName: "🌙 Wind-Down Routine"
    },
    "type/mental-floss": {
      label: "Mental Floss",
      icon: "🧹",
      folder: "1. Projects/Personal Development/Trackers/Self Care/Mental Floss",
      required: [],
      active: true,
      template: "",
      group: "routines",
      fileClassName: "🧹 Mental Floss"
    },
    "type/self-care": {
      label: "Self-Care",
      icon: "🌱",
      folder: "1. Projects/Personal Development/Trackers/Health/Calories",
      required: [],
      active: true,
      template: "",
      group: "routines",
      fileClassName: "🌱 Self-Care Tracker"
    },
    "type/calorie-tracker": {
      label: "Daily Burn",
      icon: "🔥",
      folder: "1. Projects/Personal Development/Trackers/Health/Calories",
      required: [],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "🔥 Daily Burn Tracker"
    },
    "type/quick-log": {
      label: "Regulation",
      icon: "🧠",
      folder: "1. Projects/Personal Development/Trackers/Quick Regulation",
      required: ["intensity_before", "intensity_after", "intervention"],
      active: true,
      template: "",
      group: "regulation",
      fileClassName: "🧠 Quick Regulation Log"
    },
    "self-care/panic": {
      label: "Panic Debrief",
      icon: "🧠",
      folder: "1. Projects/Personal Development/Trackers/Experiments",
      required: ["peak_intensity", "recovery_state"],
      active: true,
      template: "",
      group: "regulation",
      fileClassName: "🧠 Panic Debrief"
    },
    "type/financial-action": {
      label: "Financial Action",
      icon: "💼",
      folder: "1. Projects/Financial Stability Strategy/Trackers",
      required: ["action_id", "stream", "phase", "status"],
      active: true,
      template: "",
      group: "financial",
      fileClassName: "💼 Financial Action"
    },
    "type/revenue-pipeline": {
      label: "Revenue Pipeline",
      icon: "📈",
      folder: "1. Projects/Financial Stability Strategy/Trackers",
      required: ["engagement_name", "stream", "stage"],
      active: true,
      template: "",
      group: "financial",
      fileClassName: "📈 Revenue Pipeline"
    },
    "type/financial-review": {
      label: "Weekly Review",
      icon: "📋",
      folder: "1. Projects/Financial Stability Strategy/Trackers",
      required: ["week_of", "review_complete"],
      active: true,
      template: "",
      group: "financial",
      fileClassName: "📋 Weekly Review"
    }
  },

  // ─── Tracker Groups ───────────────────────────────────────────────────────
  // Groups for organizing trackers in the picker UI.
  // Users can add/remove groups via Settings → Tracker Groups.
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
  // configPath removed — tracker configs now live in plugin settings (trackerConfigs)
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
      ...DEFAULT_SETTINGS.trackerConfigs['type/self-care'],
      ...legacySelfCare,
      fileClassName: '🌱 Self-Care Tracker',
    };
  }
  delete normalised['type/self-care-tracker'];

  if (normalised['self-care/panic']) {
    normalised['self-care/panic'] = {
      ...DEFAULT_SETTINGS.trackerConfigs['self-care/panic'],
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
