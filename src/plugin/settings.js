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
      fileClassName: "🌿 Cannabis Dose Log",
      topicTag: "topic/cannabis",
      timeField: "dose_time",
      bodySnippet: "cannabis",
      formDefaults: { route: 'flower' },
      formSmartDefaults: (_recentDoses, recentEntries) => {
        const last = recentEntries?.mostRecent?.('type/cannabis-dose-log');
        if (!last) return {};
        const out = {};
        if (last.fields.product) out.product = last.fields.product;
        if (last.fields.device) out.device = last.fields.device;
        return out;
      },
      fallbackFields: [
        { name: 'product', label: 'Product', type: 'Select', options: [] },
        { name: 'device', label: 'Device', type: 'Select', options: [] },
        { name: 'route', label: 'Route', type: 'Select', options: ['flower', 'oil'] },
        { name: 'amount_g', label: 'Amount (g)', type: 'Number', range: { min: 0, max: 5, step: 0.01 } },
        { name: 'amount_ml', label: 'Amount (ml)', type: 'Number', range: { min: 0, max: 1000, step: 0.1 } },
        { name: 'temp', label: 'Temperature', type: 'Input' },
      ],
    },
    "type/nicotine-log": {
      label: "Nicotine",
      icon: "🚬",
      folder: "1. Projects/Personal Development/Trackers/Health/Nicotine",
      required: ["amount"],
      active: true,
      template: "",
      group: "substances",
      fileClassName: "🚬 Nicotine Log",
      topicTag: "topic/nicotine",
      timeField: "consumed_time",
      bodySnippet: "observations",
      formDefaults: { form: 'spray' },
    },
    "type/caffeine-log": {
      label: "Caffeine",
      icon: "☕",
      folder: "1. Projects/Personal Development/Trackers/Health/Caffeine",
      required: ["mg_estimated"],
      active: true,
      template: "",
      group: "substances",
      fileClassName: "☕ Caffeine Log",
      topicTag: "topic/caffeine",
      timeField: "consumed_time",
      bodySnippet: "observations",
      formDefaults: { source: 'coffee' },
    },
    "type/supplement-log": {
      label: "Supplement",
      icon: "💊",
      folder: "1. Projects/Personal Development/Trackers/Health/Supplements",
      required: ["supplement", "amount"],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "💊 Supplement Log",
      topicTag: "topic/supplements",
      timeField: "consumed_time",
      bodySnippet: "observations",
      formSmartDefaults: (_recentDoses, recentEntries) => {
        const last = recentEntries?.mostRecent?.('type/supplement-log');
        if (!last) return {};
        const out = {};
        if (last.fields.supplement) out.supplement = last.fields.supplement;
        if (last.fields.unit) out.unit = last.fields.unit;
        return out;
      },
    },
    "type/prescription-order": {
      label: "Prescription Order",
      icon: "📦",
      folder: "1. Projects/Personal Development/Trackers/Health/Prescriptions",
      required: ["product", "amount", "unit", "order_date", "status"],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "📦 Prescription Order Log",
      topicTag: "topic/cannabis",
      timeField: null,
      bodySnippet: "observations",
      placeholderFields: ['status', 'received_date', 'amount_left', 'cost_gbp'],
      formDefaults: { status: 'ordered' },
      fallbackFields: [
        { name: 'status', label: 'Order status', type: 'Select', options: ['ordered', 'delivered', 'depleted', 'cancelled'] },
        { name: 'received_date', label: 'Received date', type: 'Input' },
        { name: 'amount_left', label: 'Amount left', type: 'Number', range: { min: 0, max: 1000, step: 0.01 } },
        { name: 'cost_gbp', label: 'Cost (£)', type: 'Number', range: { min: 0, max: 10000, step: 0.01 } },
      ],
    },
    "type/observation-log": {
      label: "Observation",
      icon: "📓",
      folder: "1. Projects/Personal Development/Trackers/Health/Observations",
      required: ["observation"],
      active: true,
      template: "",
      group: "observations",
      fileClassName: "📓 Observation Log",
      topicTag: "topic/observations",
      timeField: "observed_time",
      bodySnippet: "detail",
      snippetOpts: {
        detailHeading: '📝 Detail',
        detailText: '_Free-write — the full observation. What you noticed, why it stood out, what (if anything) it links to._',
      },
    },
    "type/food-log": {
      label: "Food",
      icon: "🍞",
      folder: "1. Projects/Personal Development/Trackers/Health/Food",
      required: ["calories_estimated"],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "🍞 Food Log",
      topicTag: "topic/food",
      timeField: "consumed_time",
      bodySnippet: "observations",
      placeholderFields: ['portion', 'context', 'recipe_uri', 'recipe_name'],
      formSmartDefaults: (_recentDoses, recentEntries) => {
        const last = recentEntries?.mostRecent?.('type/food-log');
        if (!last) return {};
        const out = {};
        if (last.fields.item) out.item = last.fields.item;
        if (last.fields.recipe_uri) out.recipe_uri = last.fields.recipe_uri;
        if (last.fields.recipe_name) out.recipe_name = last.fields.recipe_name;
        return out;
      },
    },
    "type/alcohol-log": {
      label: "Alcohol",
      icon: "🍷",
      folder: "1. Projects/Personal Development/Trackers/Health/Alcohol",
      required: ["units"],
      active: true,
      template: "",
      group: "substances",
      fileClassName: "🍷 Alcohol Log",
      topicTag: "topic/alcohol",
      timeField: "consumed_time",
      bodySnippet: "observations",
      placeholderFields: ['context'],
    },
    "type/sleep": {
      label: "Sleep",
      icon: "💤",
      folder: "1. Projects/Personal Development/Trackers/Health/Sleep",
      required: ["restedness"],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "💤 Daily Sleep Tracker",
      bodySnippet: "sleep",
      timeField: null,
      placeholderFields: [
        'hours_slept', 'restedness', 'quality',
        'sleep_mood', 'bedtime', 'wake_time',
        'trouble_falling_asleep',
        'trouble_staying_asleep', 'vivid_dreams',
        'stress_before_bed', 'physical_discomfort',
        'noise_light_disturbance', 'screens_before_bed',
      ],
      fallbackFields: [
        { name: 'hours_slept', label: 'Hours slept', type: 'Number' },
        { name: 'restedness', label: 'Morning restedness (0-5)', type: 'Number' },
        { name: 'quality', label: 'Sleep quality', type: 'Select', options: ['restful', 'mixed', 'fragmented', 'poor'] },
        { name: 'sleep_mood', label: 'Sleep Mood', type: 'Select', options: ['positive', 'neutral', 'negative'] },
        { name: 'bedtime', label: 'Bedtime', type: 'Input' },
        { name: 'wake_time', label: 'Wake time', type: 'Input' },
        { name: 'trouble_falling_asleep', label: 'Trouble falling asleep', type: 'Boolean' },
        { name: 'trouble_staying_asleep', label: 'Trouble staying asleep', type: 'Boolean' },
        { name: 'vivid_dreams', label: 'Vivid dreams', type: 'Boolean' },
        { name: 'stress_before_bed', label: 'Stress before bed', type: 'Boolean' },
        { name: 'physical_discomfort', label: 'Physical discomfort', type: 'Boolean' },
        { name: 'noise_light_disturbance', label: 'Noise/light disturbance', type: 'Boolean' },
        { name: 'screens_before_bed', label: 'Screens before bed', type: 'Boolean' },
      ],
    },
    "type/hydration-log": {
      label: "Hydration",
      icon: "💧",
      folder: "1. Projects/Personal Development/Trackers/Health/Hydration",
      required: [],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "💧 Hydration Log",
      topicTag: "topic/hydration",
      timeField: "consumed_time",
      bodySnippet: "observations",
      placeholderFields: ['context'],
      formDefaults: { type: 'water' },
    },
    "type/exercise-log": {
      label: "Exercise",
      icon: "💪",
      folder: "1. Projects/Personal Development/Trackers/Health/Exercise",
      required: ["calories_burned"],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "💪 Exercise Log",
      topicTag: "topic/exercise",
      timeField: "exercise_time",
      bodySnippet: "observations",
    },
    "type/audhd-log": {
      label: "AuDHD",
      icon: "🧩",
      folder: "1. Projects/Personal Development/Trackers/Health/AuDHD",
      required: ["domain", "valence"],
      active: true,
      template: "",
      group: "neurodivergent",
      fileClassName: "🧩 AuDHD Log",
      topicTag: "topic/audhd",
      timeField: "check_time",
      bodySnippet: "observations",
      placeholderFields: ['trigger'],
    },
    "type/state-check-log": {
      label: "State Check",
      icon: "📊",
      folder: "1. Projects/Personal Development/Trackers/Health/State Checks",
      required: [],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "📊 State Check",
      topicTag: "topic/state-check",
      timeField: "check_time",
      bodySnippet: "observations",
      placeholderFields: ['mood', 'focus'],
      formDefaults: { mode: 'Quick state', energy_source: 'logged' },
      formVisibility: {
        sensations: { when: 'mode', equals: 'Effect check-in' },
        phase: { when: 'mode', equals: 'Effect check-in' },
        linked_dose: { when: 'mode', equals: 'Effect check-in' },
        somatic_location: { when: 'mode', equals: '__never__' },
        somatic_quality: { when: 'mode', equals: '__never__' },
        somatic_intensity: { when: 'mode', equals: '__never__' },
        mood: { when: 'mode', equals: '__never__' },
        focus: { when: 'mode', equals: '__never__' },
      },
    },
    "type/morning-routine": {
      label: "Morning Routine",
      icon: "🌞",
      folder: "1. Projects/Personal Development/Trackers/Self Care/Morning Routine",
      required: [],
      active: true,
      template: "",
      group: "routines",
      fileClassName: "🌞 Morning Routine",
      timeField: null,
      bodySnippet: "observations",
      fallbackFields: [
        { name: 'wake_no_phone', label: 'No phone first thing', type: 'Boolean' },
        { name: 'slow_breaths', label: 'Slow breaths', type: 'Boolean' },
        { name: 'water', label: 'Water', type: 'Boolean' },
        { name: 'brush_teeth', label: 'Brush teeth', type: 'Boolean' },
        { name: 'light_move', label: 'Light movement', type: 'Boolean' },
        { name: 'stillness', label: 'Stillness', type: 'Boolean' },
        { name: 'daylight', label: 'Daylight exposure', type: 'Boolean' },
        { name: 'shower', label: 'Shower', type: 'Boolean' },
        { name: 'review_priorities', label: 'Review priorities', type: 'Boolean' },
        { name: 'scan_calendar', label: 'Scan calendar', type: 'Boolean' },
        { name: 'set_intention', label: 'Set intention', type: 'Boolean' },
        { name: 'music', label: 'Music', type: 'Boolean' },
        { name: 'connect', label: 'Connect with someone', type: 'Boolean' },
      ],
    },
    "type/energy-restoration": {
      label: "Energy Restoration",
      icon: "🔋",
      folder: "1. Projects/Personal Development/Trackers/Energy/Restoration",
      required: [],
      active: true,
      template: "",
      group: "routines",
      fileClassName: "🔋 Energy Restoration Tracker",
      timeField: null,
      bodySnippet: "observations",
      placeholderFields: ['notes'],
      formDefaults: { recovery_pocket_protected: false },
      fallbackFields: [
        { name: 'sleep', label: 'Sleep hours', type: 'Number' },
        { name: 'wake_capacity', label: 'Wake capacity (0-10)', type: 'Number' },
        { name: 'internal_state_wide', label: 'Internal state: wide', type: 'Boolean' },
        { name: 'internal_state_narrow', label: 'Internal state: narrow', type: 'Boolean' },
        { name: 'internal_state_flickering', label: 'Internal state: flickering', type: 'Boolean' },
        { name: 'internal_state_opaque', label: 'Internal state: opaque', type: 'Boolean' },
        { name: 'first_stabiliser_water', label: 'Stabiliser: water', type: 'Boolean' },
        { name: 'first_stabiliser_walk', label: 'Stabiliser: walk', type: 'Boolean' },
        { name: 'first_stabiliser_stretch', label: 'Stabiliser: stretch', type: 'Boolean' },
        { name: 'first_stabiliser_silence', label: 'Stabiliser: silence', type: 'Boolean' },
        { name: 'first_stabiliser_other', label: 'Stabiliser: other', type: 'Boolean' },
        { name: 'recovery_pocket_protected', label: 'Recovery pocket protected', type: 'Boolean' },
        { name: 'final_capacity', label: 'Final capacity (0-10)', type: 'Number' },
      ],
    },
    "type/night-routine": {
      label: "Wind-Down",
      icon: "🌙",
      folder: "1. Projects/Personal Development/Trackers/Self Care/Evening",
      required: [],
      active: true,
      template: "",
      group: "routines",
      fileClassName: "🌙 Wind-Down Routine",
      timeField: null,
      bodySnippet: "observations",
      filenameMode: "date",
      fallbackFields: [
        { name: 'light_tidy', label: 'Light tidy', type: 'Boolean' },
        { name: 'prep_tomorrow', label: 'Prep tomorrow', type: 'Boolean' },
        { name: 'regulating_drink', label: 'Regulating drink', type: 'Boolean' },
        { name: 'warm_light', label: 'Warm light', type: 'Boolean' },
        { name: 'stop_scroll', label: 'Stop scroll', type: 'Boolean' },
        { name: 'calming_input', label: 'Calming input', type: 'Boolean' },
        { name: 'gentle_move', label: 'Gentle movement', type: 'Boolean' },
        { name: 'breathing', label: 'Breathing', type: 'Boolean' },
        { name: 'offload_jot', label: 'Offload jot', type: 'Boolean' },
        { name: 'brush_teeth_wind', label: 'Brush teeth', type: 'Boolean' },
        { name: 'phone_away', label: 'Phone away', type: 'Boolean' },
        { name: 'lights_dimmed', label: 'Lights dimmed', type: 'Boolean' },
        { name: 'comfort_check', label: 'Comfort check', type: 'Boolean' },
        { name: 'goodnight_cue', label: 'Goodnight cue', type: 'Boolean' },
      ],
    },
    "type/mental-floss": {
      label: "Mental Floss",
      icon: "🧹",
      folder: "1. Projects/Personal Development/Trackers/Self Care/Mental Floss",
      required: [],
      active: true,
      template: "",
      group: "routines",
      fileClassName: "🧹 Mental Floss",
      timeField: null,
      bodySnippet: "observations",
    },
    "type/self-care": {
      label: "Self-Care",
      icon: "🌱",
      folder: "1. Projects/Personal Development/Trackers/Health/Calories",
      required: [],
      active: true,
      template: "",
      group: "routines",
      fileClassName: "🌱 Self-Care Tracker",
      timeField: null,
      bodySnippet: "observations",
    },
    "type/calorie-tracker": {
      label: "Daily Burn",
      icon: "🔥",
      folder: "1. Projects/Personal Development/Trackers/Health/Calories",
      required: [],
      active: true,
      template: "",
      group: "health-vitals",
      fileClassName: "🔥 Daily Burn Tracker",
      timeField: null,
      bodySnippet: "observations",
      formDefaults: { caffeine_limited_after_2pm: true },
    },
    "type/quick-log": {
      label: "Regulation",
      icon: "🧠",
      folder: "1. Projects/Personal Development/Trackers/Quick Regulation",
      required: ["intensity_before", "intensity_after", "intervention"],
      active: true,
      template: "",
      group: "regulation",
      fileClassName: "🧠 Quick Regulation Log",
      timeField: "check_time",
      bodySnippet: "observations",
      formDefaults: { outcome: '' },
    },
    "self-care/panic": {
      label: "Panic Debrief",
      icon: "🧠",
      folder: "1. Projects/Personal Development/Trackers/Experiments",
      required: ["peak_intensity", "recovery_state"],
      active: true,
      template: "",
      group: "regulation",
      fileClassName: "🧠 Panic Debrief",
      timeField: "check_time",
      bodySnippet: "observations"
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
