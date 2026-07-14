// @ts-check
/**
 * ConfigDefaults — default configuration values for the tracker engine.
 *
 * Extracted from TrackerSchema.config() hardcoded values into a standalone
 * defaults object. This is the fallback when no config notes exist; users
 * override via their config notes (the central point of truth).
 *
 * Loaded by the package. Invoke via:
 *   import { ConfigDefaults } from './ConfigDefaults.js';
 *
 * The model (per tracker):
 *   - Essential fields are captured by the creation wizard (Templater preamble).
 *   - Required-for-complete fields are deferred — left blank at creation, then
 *     filled later via the in-entry "Complete this entry" button / Captured table.
 *     An entry counts as INCOMPLETE while any required field is unanswered.
 *   - Everything else is optional and never blocks "complete".
 *
 * British English throughout.
 *
 * @module
 */

/** @type {Object<string, {folder:string, label:string, icon:string, required:string[]}>} */
export const ConfigDefaults = {
  "type/cannabis-dose-log": {
    folder: "1. Projects/Personal Development/Trackers/Health/Cannabis",
    label: "Cannabis",
    icon: "🌿",
    // State decoupled (2.4): state_after removed from required — state lives
    // solely in the 📊 State Check. onset_outcome is the action's own outcome.
    required: ["onset_outcome"],
  },
  "type/nicotine-log": {
    folder: "1. Projects/Personal Development/Trackers/Health/Nicotine",
    label: "Nicotine",
    icon: "🚬",
    // State decoupled (2.4): state_after removed — action records amount only.
    required: ["amount"],
  },
  "type/caffeine-log": {
    folder: "1. Projects/Personal Development/Trackers/Health/Caffeine",
    label: "Caffeine",
    icon: "☕",
    // State decoupled (2.4): state_after removed — action records mg only.
    required: ["mg_estimated"],
  },
  "type/supplement-log": {
    folder: "1. Projects/Personal Development/Trackers/Health/Supplements",
    label: "Supplement",
    icon: "💊",
    // Intake-only (decoupled): records the action — supplement + amount.
    // Effects/energy live solely in the 📊 State Check, linked via timeline.
    required: ["supplement", "amount"],
  },
  "type/prescription-order": {
    folder: "1. Projects/Personal Development/Trackers/Health/Prescriptions",
    label: "Prescription Order",
    icon: "📦",
    // Supply-side log: one order of one product. The wizard captures all
    // four required fields up front, so an order is "complete" on creation.
    required: ["product", "amount", "unit", "order_date"],
  },
  "type/observation-log": {
    folder: "1. Projects/Personal Development/Trackers/Health/Observations",
    label: "Observation",
    icon: "📓",
    // Queryable home for free-form observations (formerly scattered across
    // ~21 tracker "📝 Notes" blocks). The observation gist is the action;
    // linked_entry/context are optional. State stays in the 📊 State Check.
    required: ["observation"],
  },
  "type/food-log": {
    folder: "1. Projects/Personal Development/Trackers/Health/Food",
    label: "Food",
    icon: "🍞",
    required: ["calories_estimated"],
  },
  "type/alcohol-log": {
    folder: "1. Projects/Personal Development/Trackers/Health/Alcohol",
    label: "Alcohol",
    icon: "🍷",
    required: ["units"],
  },
  "type/sleep": {
    folder: "1. Projects/Personal Development/Trackers/Health/Sleep",
    label: "Sleep",
    icon: "💤",
    required: ["restedness"],
  },
  // type/daily-energy RETIRED (May 2026): its unique mood/focus fields moved
  // to the 📊 State Check; energy + basics were already covered there. The
  // ~14 historical entry notes are preserved (tags/fields intact) but the
  // tracker no longer participates in the unified-log completion model.
  "type/hydration-log": {
    folder: "1. Projects/Personal Development/Trackers/Health/Hydration",
    label: "Hydration",
    icon: "💧",
    required: [],
  },
  "type/exercise-log": {
    folder: "1. Projects/Personal Development/Trackers/Health/Exercise",
    label: "Exercise",
    icon: "💪",
    required: ["calories_burned"],
  },
  "type/audhd-log": {
    folder: "1. Projects/Personal Development/Trackers/Health/AuDHD",
    label: "AuDHD",
    icon: "🧩",
    // Frictionless capture of discrete AuDHD trait MOMENTS (flow, sensory
    // overload, task-initiation, masking-drain) that leave no trace in any
    // other log. The spine — domain + valence (strength/strain) — is the
    // required-for-complete pair; everything else is optional.
    required: ["domain", "valence"],
  },
  "type/state-check-log": {
    folder: "1. Projects/Personal Development/Trackers/Health/State Checks",
    label: "State Check",
    icon: "📊",
    required: [],
  },
  "type/morning-routine": {
    folder: "1. Projects/Personal Development/Trackers/Self Care/Morning Routine",
    label: "Morning Routine",
    icon: "🌞",
    required: [],
  },
  "type/energy-restoration": {
    folder: "1. Projects/Personal Development/Trackers/Energy/Restoration",
    label: "Energy Restoration",
    icon: "🔋",
    required: [],
  },
  "type/night-routine": {
    folder: "1. Projects/Personal Development/Trackers/Self Care/Evening",
    label: "Wind-Down",
    icon: "🌙",
    required: [],
  },
  "type/mental-floss": {
    folder: "1. Projects/Personal Development/Trackers/Self Care/Mental Floss",
    label: "Mental Floss",
    icon: "🧹",
    required: [],
  },
  "type/self-care": {
    folder: "1. Projects/Personal Development/Trackers/Health/Calories",
    label: "Self-Care",
    icon: "🌱",
    required: [],
  },
  "type/calorie-tracker": {
    folder: "1. Projects/Personal Development/Trackers/Health/Calories",
    label: "Daily Burn",
    icon: "🔥",
    required: [],
  },
  "type/quick-log": {
    folder: "1. Projects/Personal Development/Trackers/Quick Regulation",
    label: "Regulation",
    icon: "🧠",
    required: ["intensity_before", "intensity_after", "intervention"],
  },
  "self-care/panic": {
    folder: "1. Projects/Personal Development/Trackers/Experiments",
    label: "Panic Debrief",
    icon: "🚨",
    required: ["peak_intensity", "recovery_state"],
  },
  "type/financial-action": {
    folder: "1. Projects/Financial Stability Strategy/Trackers",
    label: "Financial Action",
    icon: "💼",
    required: ["action_id", "stream", "phase", "status"],
  },
  "type/revenue-pipeline": {
    folder: "1. Projects/Financial Stability Strategy/Trackers",
    label: "Revenue Pipeline",
    icon: "📈",
    required: ["engagement_name", "stream", "stage"],
  },
  "type/financial-review": {
    folder: "1. Projects/Financial Stability Strategy/Trackers",
    label: "Weekly Review",
    icon: "📋",
    required: ["week_of", "review_complete"],
  },
};

/**
 * The base vault path for all tracker folders.
 * @type {string}
 */
export const TRACKER_BASE_PATH = "1. Projects/Personal Development/Trackers";
