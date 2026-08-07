// @ts-check
/**
 * CannabisCaptureAdapter — tracker-specific capture seam for the Cannabis
 * Dose Log.
 *
 * Owns the Cannabis modal-time cascade attachment so generic modal plumbing
 * does not need to import Cannabis-specific identity or cascade modules.
 *
 * British English throughout.
 *
 * @module plugin/capture/CannabisCaptureAdapter
 */

import { attachCannabisDefaults } from './CascadeDefaults.js';
import { CannabisCascade } from '../../templater/wizards/cannabis/cascade-logic.js';
import { isCannabisDoseLogFileClassName } from '../../compat/TrackerDefinitions.js';

/**
 * Create the Cannabis-specific capture adapter.
 *
 * @param {Object} [deps]
 * @param {Object} [deps.fileClassReader] - FileClassReader instance
 * @returns {{ kind: string, matches: (fileClassName: string) => boolean, attach: (store: Object, context?: Object) => () => void }}
 */
export function createCannabisCaptureAdapter({ fileClassReader } = {}) {
  const cascade = new CannabisCascade({ fileClassReader });

  return {
    kind: 'cannabis',
    matches(fileClassName) {
      return isCannabisDoseLogFileClassName(fileClassName);
    },
    attach(store, context = {}) {
      const defaults = recentDoseDefaults(context.recentDoses);
      for (const [field, value] of Object.entries(defaults)) {
        if (store.get(field) === undefined || store.get(field) === '') {
          store.set(field, value);
        }
      }

      return attachCannabisDefaults(store, cascade);
    },
  };
}

function recentDoseDefaults(recentDoses) {
  if (!Array.isArray(recentDoses) || recentDoses.length === 0) return {};

  const last = recentDoses[0];
  const out = {};
  if (last?.product) out.product = last.product;
  if (last?.device) out.device = last.device;
  return out;
}
