// @ts-check
/**
 * TrackerCaptureAdapters — generic tracker capture seam.
 *
 * Resolves tracker-specific modal-time capture behaviour to a small adapter
 * object so EntryModal does not need to know which tracker owns which
 * cascade/default logic.
 *
 * British English throughout.
 *
 * @module plugin/capture/TrackerCaptureAdapters
 */

import { createCannabisCaptureAdapter } from './CannabisCaptureAdapter.js';
import { isCannabisDoseLogFileClassName } from '../../compat/TrackerDefinitions.js';

const NOOP_ADAPTER = Object.freeze({
  kind: 'noop',
  matches() {
    return false;
  },
  attach() {
    return null;
  },
});

/**
 * Resolve the capture adapter for a tracker.
 *
 * @param {string} fileClassName
 * @param {Object} [deps]
 * @param {Object} [deps.fileClassReader] - FileClassReader instance
 * @returns {{ kind: string, matches: (fileClassName: string) => boolean, attach: (store: Object, context?: Object) => () => void }}
 */
export function getTrackerCaptureAdapter(fileClassName, deps = {}) {
  if (isCannabisDoseLogFileClassName(fileClassName)) {
    return createCannabisCaptureAdapter({ fileClassReader: deps.fileClassReader });
  }

  return NOOP_ADAPTER;
}

/**
 * Attach tracker-specific capture behaviour to a reactive store.
 *
 * @param {Object} store
 * @param {Object} [deps]
 * @param {string} [deps.fileClassName]
 * @param {Object} [deps.fileClassReader]
 * @param {Object} [deps.captureAdapter]
 * @returns {() => void}
 */
export function attachTrackerCaptureReactivity(store, deps = {}) {
  const adapter = deps.captureAdapter || getTrackerCaptureAdapter(deps.fileClassName || '', {
    fileClassReader: deps.fileClassReader,
  });

  return adapter.attach(store, deps);
}
