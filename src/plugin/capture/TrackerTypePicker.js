// @ts-check
/**
 * TrackerTypePicker — vanilla-DOM picker for selecting a tracker type.
 *
 * Renders a list of tracker buttons (icon + label) from ConfigDefaults.
 * When the user clicks one, calls onSelect with the tracker tag.
 *
 * British English throughout.
 *
 * @module plugin/capture/TrackerTypePicker
 */

import { ConfigDefaults } from '../../atoms/ConfigDefaults.js';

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
 * @type {Object<string, string>}
 */
const FILECLASS_NAME_OVERRIDES = {
  'type/prescription-order': 'Prescription Order Log',
  'type/state-check-log': 'State Check',
  'type/sleep': 'Daily Sleep Tracker',
  'type/night-routine': 'Wind-Down Routine',
  'type/self-care-tracker': 'Self-Care Tracker',
  'type/calorie-tracker': 'Daily Burn Tracker',
  'type/quick-log': 'Quick Regulation Log',
  'self-care/panic': 'Panic Debrief',
};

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
 * Derive the FileClass name from a tracker tag.
 *
 * Strips the "type/" prefix, splits by "-", title-cases each segment
 * (applying acronym overrides), and joins with spaces.
 *
 * Examples:
 *   "type/cannabis-dose-log" → "Cannabis Dose Log"
 *   "type/sleep"             → "Sleep"
 *   "type/audhd-log"         → "AuDHD Log"
 *
 * @param {string} tag — the full tracker tag (e.g. "type/cannabis-dose-log")
 * @returns {string} — the derived FileClass name
 */
export function fileClassNameForTag(tag) {
  const withoutPrefix = tag.startsWith('type/') ? tag.slice(5) : tag;
  // Check explicit overrides first (handles vault naming mismatches)
  if (FILECLASS_NAME_OVERRIDES[tag]) return FILECLASS_NAME_OVERRIDES[tag];
  return withoutPrefix
    .split('-')
    .map(titleCaseSegment)
    .join(' ');
}

/**
 * Reverse-lookup: find the tracker tag for a given FileClass name.
 *
 * @param {string} fileClassName — e.g. "Cannabis Dose Log"
 * @returns {string|null} — the matching tag, or null if not found
 */
export function tagForFileClassName(fileClassName) {
  for (const tag of Object.keys(ConfigDefaults)) {
    if (fileClassNameForTag(tag) === fileClassName) return tag;
  }
  return null;
}

/**
 * Build a sorted list of tracker type descriptors for the picker.
 *
 * Each descriptor contains everything the picker and EntryModal need:
 *   { tag, label, icon, folder, fileClassName }
 *
 * Sorted alphabetically by label for predictable navigation.
 *
 * @returns {Array<{tag: string, label: string, icon: string, folder: string, fileClassName: string}>}
 */
export function buildTrackerTypeList() {
  const entries = Object.entries(ConfigDefaults).map(([tag, config]) => ({
    tag,
    label: config.label,
    icon: config.icon,
    folder: config.folder,
    fileClassName: fileClassNameForTag(tag),
  }));

  return entries.sort((a, b) =>
    a.label.localeCompare(b.label, 'en', { sensitivity: 'base' }),
  );
}

/**
 * Create a tracker-type picker element.
 *
 * Renders a heading, a grid of tracker buttons (icon + label), and an
 * optional Cancel button. Each tracker button is a native `<button>` for
 * keyboard accessibility, with an aria-label containing icon + label.
 *
 * @param {Object} opts
 * @param {Function} opts.onSelect - callback(tag: string) called when user picks a type
 * @param {Function} [opts.onCancel] - callback() called when user hits cancel
 * @returns {{ el: HTMLElement, destroy: () => void }}
 */
export function createTrackerTypePicker({ onSelect, onCancel }) {
  const trackers = buildTrackerTypeList();
  /** @type {Array<() => void>} */
  const cleanups = [];

  const el = document.createElement('div');
  el.className = 'tracker-type-picker';

  const heading = document.createElement('h3');
  heading.textContent = 'Select tracker type';
  el.appendChild(heading);

  const grid = document.createElement('div');
  grid.className = 'tracker-type-grid';

  for (const tracker of trackers) {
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

  el.appendChild(grid);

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
