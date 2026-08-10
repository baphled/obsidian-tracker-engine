// @ts-check
/**
 * TrackerTypePicker — vanilla-DOM picker for selecting a tracker type.
 *
 * Renders a list of tracker buttons (icon + label) from trackerConfigs,
 * organised into intuitive categories with visual grouping.
 * When the user clicks one, calls onSelect with the tracker tag.
 *
 * British English throughout.
 *
 * @module plugin/capture/TrackerTypePicker
 */

import { ConfigDefaults } from '../../atoms/ConfigDefaults.js';
import { DEFAULT_SETTINGS } from '../settings.js';
import { PERSONAL_TRACKER_DEFINITIONS } from './personal-tracker-definitions.js';

/**
 * Casing overrides for segments that are acronyms or have irregular casing.
 * Title-casing alone would produce "Audhd" — the vault expects "AuDHD".
 * @type {Object<string, string>}
 */
const CASING_OVERRIDES = {
  audhd: 'AuDHD',
};

/**
 * Explicit FileClass name overrides for trackers where the tag-derived name
 * doesn't match the actual vault FileClass filename (minus emoji prefix).
 *
 * Kept as a regression safety-net for callers that pass no trackerConfigs.
 * The declarative `fileClassName` field on trackerConfigs entries is the
 * primary source of truth; this map only fills gaps for tags whose configs
 * are unavailable at lookup time.
 * @type {Object<string, string>}
 */
const FILECLASS_NAME_OVERRIDES = {
  'type/cannabis-dose-log': 'Cannabis Dose Log',
  'type/prescription-order': 'Prescription Order Log',
  'type/state-check-log': 'State Check',
  'type/sleep': 'Daily Sleep Tracker',
  'type/night-routine': 'Wind-Down Routine',
  'type/self-care': 'Self-Care Tracker',
  'type/self-care-tracker': 'Self-Care Tracker',
  'type/calorie-tracker': 'Daily Burn Tracker',
  'type/quick-log': 'Quick Regulation Log',
  'self-care/panic': 'Panic Debrief',
  'type/financial-action': 'Financial Action Log',
  'type/revenue-pipeline': 'Revenue Pipeline Log',
  'type/financial-review': 'Financial Review Log',
  'type/alcohol-log': 'Alcohol Log',
  'type/nicotine-log': 'Nicotine Log',
};

/**
 * Default category definitions for intuitive grouping of tracker types.
 * Used when trackerGroups is not provided.
 * @type {Object<string, {label: string, order: number}>}
 */
const DEFAULT_CATEGORIES = {
  'substances': { label: 'Substances', order: 1 },
  'health-vitals': { label: 'Health & Vitals', order: 2 },
  'neurodivergent': { label: 'Neurodivergent', order: 3 },
  'observations': { label: 'Observations', order: 4 },
  'routines': { label: 'Routines & Self-Care', order: 5 },
  'regulation': { label: 'Quick Regulation', order: 6 },
  'financial': { label: 'Financial', order: 7 },
  'other': { label: 'Other', order: 99 },
};

/**
 * Derive category from tracker folder path.
 * Maps folder path keywords to categories.
 *
 * @param {string} folder - Tracker folder path
 * @returns {string} Category key
 */
function deriveCategoryFromFolder(folder) {
  if (!folder) return 'other';
  const f = folder.toLowerCase();
  if (f.includes('cannabis') || f.includes('nicotine') || f.includes('caffeine') || f.includes('supplement') || f.includes('alcohol') || f.includes('prescription')) {
    return 'substances';
  }
  if (f.includes('sleep') || f.includes('hydration') || f.includes('exercise') || f.includes('food') || f.includes('state check') || f.includes('state_check') || f.includes('vitals') || f.includes('health')) {
    return 'health-vitals';
  }
  if (f.includes('audhd') || f.includes('neuro')) {
    return 'neurodivergent';
  }
  if (f.includes('observation')) {
    return 'observations';
  }
  if (f.includes('routine') || f.includes('self care') || f.includes('self-care') || f.includes('mental floss') || f.includes('calorie') || f.includes('energy')) {
    return 'routines';
  }
  if (f.includes('quick') || f.includes('regulation') || f.includes('panic')) {
    return 'regulation';
  }
  if (f.includes('financial') || f.includes('revenue') || f.includes('finance')) {
    return 'financial';
  }
  return 'other';
}

/**
 * Build TAG_TO_CATEGORY mapping from trackerConfigs.
 * Uses the explicit `group` field from tracker configs, falls back to folder-based derivation.
 *
 * @param {Object<string, {folder:string, group?:string}>} trackerConfigs
 * @returns {Object<string, string>}
 */
function buildTagToCategory(trackerConfigs) {
  const mapping = {};
  const allConfigs = { ...ConfigDefaults, ...trackerConfigs };
  for (const [tag, config] of Object.entries(allConfigs)) {
    if (config && config.group) {
      // Use explicit group field from tracker config
      mapping[tag] = config.group;
    } else if (config && config.folder) {
      // Fallback: derive from folder path
      mapping[tag] = deriveCategoryFromFolder(config.folder);
    }
  }
  return mapping;
}

/**
 * Title-case a single kebab segment, applying known acronym overrides.
 *
 * @param {string} segment — e.g. "cannabis", "dose", "audhd"
 * @returns {string} — e.g. "Cannabis", "Dose", "AuDHD"
 */
function titleCaseSegment(segment) {
  const override = CASING_OVERRIDES[segment.toLowerCase()];
  if (override) return override;
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

/**
 * Resolve a tracker tag to its FileClass name via trackerConfigs.
 *
 * Looks up the `fileClassName` field on the config entry first (the single
 * declarative source of truth), then falls back to the tag-derived title-cased
 * name.  Returns null when no config is found.
 *
 * @param {string} tag — full tracker tag (e.g. "type/cannabis-dose-log")
 * @param {Object<string, {fileClassName?: string}>} [trackerConfigs] — optional tracker configs
 * @returns {string|null}
 */
function fileClassNameFromConfigs(tag, trackerConfigs) {
  const cfg = trackerConfigs?.[tag];
  if (cfg?.fileClassName) {
    return String(cfg.fileClassName).replace(/^[^\p{L}\p{N}]+/u, '').trim();
  }
  return null;
}

/**
 * Combined tracker configs used for fallback resolution when callers do not
 * supply explicit configs.  Mirrors NoteTemplates.ALL_TRACKER_CONFIGS.
 */
const ALL_TRACKER_CONFIGS = {
  ...DEFAULT_SETTINGS.trackerConfigs,
  ...PERSONAL_TRACKER_DEFINITIONS,
};

/**
 * Derive the FileClass name from a tracker tag.
 *
 * Strips the "type/" prefix, splits by "-", title-cases each segment
 * (applying acronym overrides), and joins with spaces.  When trackerConfigs
 * are available (either passed explicitly or via the combined defaults), the
 * declarative `fileClassName` field on the config entry takes precedence over
 * the tag-derived fallback.
 *
 * Examples:
 *   "type/cannabis-dose-log" → "Cannabis Dose Log"
 *   "type/sleep"             → "Sleep"
 *   "type/audhd-log"         → "AuDHD Log"
 *
 * @param {string} tag — the full tracker tag (e.g. "type/cannabis-dose-log")
 * @param {Object<string, {fileClassName?: string}>} [trackerConfigs] — optional tracker configs from plugin settings
 * @returns {string} — the derived FileClass name
 */
export function fileClassNameForTag(tag, trackerConfigs) {
  const cleanTag = tag.startsWith('#') ? tag.slice(1) : tag;
  const fromConfig = fileClassNameFromConfigs(cleanTag, trackerConfigs)
    || fileClassNameFromConfigs(cleanTag, ALL_TRACKER_CONFIGS);
  if (fromConfig) return fromConfig;
  const withoutPrefix = cleanTag.startsWith('type/') ? cleanTag.slice(5) : cleanTag;
  return withoutPrefix
    .split('-')
    .map(titleCaseSegment)
    .join(' ');
}

/**
 * Normalise a FileClass name for reverse lookup.
 *
 * Supports vault names with a leading emoji/icon prefix so callers can pass
 * either the canonical FileClass name (`Wind-Down Routine`) or the actual
 * vault-facing display name (`🌙 Wind-Down Routine`).
 *
 * @param {string} fileClassName
 * @returns {string}
 */
function normaliseFileClassName(fileClassName) {
  return String(fileClassName || '').replace(/^[^\p{L}\p{N}]+\s*/u, '').trim();
}

/**
 * Reverse-lookup: find the tracker tag for a given FileClass name.
 *
 * @param {string} fileClassName — e.g. "Cannabis Dose Log"
 * @param {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} [trackerConfigs] — optional tracker configs from plugin settings
 * @returns {string|null} — the matching tag, or null if not found
 */
export function tagForFileClassName(fileClassName, trackerConfigs) {
  const normalised = normaliseFileClassName(fileClassName);
  const configs = trackerConfigs || ConfigDefaults;
  for (const tag of Object.keys(configs)) {
    if (fileClassNameForTag(tag) === fileClassName) return tag;
    if (fileClassNameForTag(tag) === normalised) return tag;
  }
  return null;
}

/**
 * Build a sorted list of tracker type descriptors for the picker.
 *
 * Each descriptor contains everything the picker and EntryModal need:
 *   { tag, label, icon, folder, fileClassName, category }
 *
 * Sorted alphabetically by label within each category, categories ordered by CATEGORIES order.
 *
 * @param {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} [trackerConfigs] — optional tracker configs from plugin settings
 * @returns {Array<{tag: string, label: string, icon: string, folder: string, fileClassName: string, category: string}>}
 */
export function buildTrackerTypeList(trackerConfigs) {
  const configs = trackerConfigs || ConfigDefaults;
  const tagToCategory = buildTagToCategory(configs);
  const entries = Object.entries(configs).map(([tag, config]) => ({
    tag,
    label: config.label,
    icon: config.icon,
    folder: config.folder,
    fileClassName: fileClassNameForTag(tag),
    category: tagToCategory[tag] || 'other',
  }));

  // Sort by category order, then by label within category
  return entries.sort((a, b) => {
    const catOrderA = DEFAULT_CATEGORIES[a.category]?.order ?? 99;
    const catOrderB = DEFAULT_CATEGORIES[b.category]?.order ?? 99;
    if (catOrderA !== catOrderB) return catOrderA - catOrderB;
    return a.label.localeCompare(b.label, 'en', { sensitivity: 'base' });
  });
}

/**
 * Build tracker types grouped by category for the picker UI.
 *
 * Returns an array of category groups, each containing:
 *   { category: string, label: string, trackers: Array<trackerDescriptor> }
 *
 * Only categories with at least one tracker are included.
 * If trackerGroups is provided from settings, it takes precedence over default categories.
 *
 * @param {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} [trackerConfigs] — optional tracker configs from plugin settings
 * @param {Array<{id:string, label:string, order:number}>} [trackerGroups] — optional tracker groups from plugin settings
 * @returns {Array<{category: string, label: string, trackers: Array<{tag: string, label: string, icon: string, folder: string, fileClassName: string, category: string}>}>}
 */
export function buildTrackerTypeGroups(trackerConfigs, trackerGroups) {
  const trackers = buildTrackerTypeList(trackerConfigs);
  const groups = new Map();

  // Build categories map: use trackerGroups from settings if provided, else use defaults
  const categories = trackerGroups && trackerGroups.length > 0
    ? Object.fromEntries(trackerGroups.map(g => [g.id, { label: g.label, order: g.order }]))
    : DEFAULT_CATEGORIES;

  for (const tracker of trackers) {
    const cat = tracker.category;
    if (!groups.has(cat)) {
      groups.set(cat, {
        category: cat,
        label: categories[cat]?.label || cat,
        trackers: [],
      });
    }
    groups.get(cat).trackers.push(tracker);
  }

  // Convert to array and sort by category order
  return Array.from(groups.values()).sort((a, b) => {
    const orderA = categories[a.category]?.order ?? 99;
    const orderB = categories[b.category]?.order ?? 99;
    return orderA - orderB;
  });
}

/**
 * Create a tracker-type picker element.
 *
 * Renders a heading, grouped sections of tracker buttons (icon + label),
 * and an optional Cancel button. Each tracker button is a native `<button>`
 * for keyboard accessibility, with an aria-label containing icon + label.
 *
 * @param {Object} opts
 * @param {Function} opts.onSelect - callback(tag: string) called when user picks a type
 * @param {Function} [opts.onCancel] - callback() called when user hits cancel
 * @param {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} [opts.trackerConfigs] — optional tracker configs from plugin settings
 * @param {Array<{id:string, label:string, order:number}>} [opts.trackerGroups] — optional tracker groups from plugin settings
 * @returns {{ el: HTMLElement, destroy: () => void }}
 */
export function createTrackerTypePicker({ onSelect, onCancel, trackerConfigs, trackerGroups }) {
  const groups = buildTrackerTypeGroups(trackerConfigs, trackerGroups);
  /** @type {Array<() => void>} */
  const cleanups = [];

  const el = document.createElement('div');
  el.className = 'tracker-type-picker';

  const heading = document.createElement('h3');
  heading.textContent = 'Select tracker type';
  el.appendChild(heading);

  for (const group of groups) {
    // Category section header
    const sectionHeader = document.createElement('div');
    sectionHeader.className = 'tracker-type-section';
    sectionHeader.setAttribute('data-category', group.category);

    const sectionLabel = document.createElement('h4');
    sectionLabel.className = 'tracker-type-section-label';
    sectionLabel.textContent = group.label;
    sectionHeader.appendChild(sectionLabel);

    // Tracker grid for this category
    const grid = document.createElement('div');
    grid.className = 'tracker-type-grid';

    for (const tracker of group.trackers) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.trackerTag = tracker.tag;
      btn.setAttribute('aria-label', `${tracker.icon} ${tracker.label}`);

      const iconSpan = document.createElement('span');
      iconSpan.className = 'tracker-type-icon';
      iconSpan.textContent = tracker.icon;

      const labelSpan = document.createElement('span');
      labelSpan.className = 'tracker-type-label';
      labelSpan.textContent = tracker.label;

      btn.appendChild(iconSpan);
      btn.appendChild(labelSpan);

      const handler = () => onSelect(tracker.tag);
      btn.addEventListener('click', handler);
      cleanups.push(() => btn.removeEventListener('click', handler));

      grid.appendChild(btn);
    }

    sectionHeader.appendChild(grid);
    el.appendChild(sectionHeader);
  }

  if (typeof onCancel === 'function') {
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'tracker-picker-cancel';
    cancelBtn.textContent = 'Cancel';

    const cancelHandler = () => onCancel();
    cancelBtn.addEventListener('click', cancelHandler);
    cleanups.push(() => cancelBtn.removeEventListener('click', cancelHandler));

    el.appendChild(cancelBtn);
  }

  return {
    el,
    destroy() {
      for (const cleanup of cleanups) cleanup();
    },
  };
}
