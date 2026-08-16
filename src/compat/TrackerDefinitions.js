// @ts-check
/**
 * TrackerDefinitions — compatibility-layer helpers for legacy callers that
 * identify Cannabis dose-log entries by FileClass name or tag.
 *
 * The Cannabis tracker definition is user configuration held in the plugin's
 * persisted settings (trackerConfigs in data.json). Only the narrow identity
 * helpers remain here because they are still imported by CannabisCaptureAdapter
 * and TrackerCaptureAdapters.
 *
 * British English throughout.
 *
 * @module compat/TrackerDefinitions
 */

/** Canonical Cannabis dose-log FileClass name (without emoji prefix). */
const CANNABIS_TRACKER_FILE_CLASS = 'Cannabis Dose Log';

/** Canonical Cannabis dose-log tag. */
const CANNABIS_TRACKER_TAG = 'type/cannabis-dose-log';

/**
 * Determine whether a tag is the Cannabis dose-log tag.
 *
 * @param {string} tag
 * @returns {boolean}
 */
export function isCannabisDoseLogTag(tag) {
  return String(tag ?? '').replace(/^#/, '') === CANNABIS_TRACKER_TAG;
}

/**
 * Determine whether a FileClass name identifies the Cannabis dose-log tracker.
 *
 * Accepts both the plain name ("Cannabis Dose Log") and the display name
 * with an emoji prefix ("🌿 Cannabis Dose Log").
 *
 * @param {string} fileClassName
 * @returns {boolean}
 */
export function isCannabisDoseLogFileClassName(fileClassName) {
  return String(fileClassName ?? '').replace(/^[^\p{L}\p{N}]+\s*/u, '').trim() === CANNABIS_TRACKER_FILE_CLASS;
}
