// @ts-check
/**
 * OverrideBridge — generic bridge from FileClass tracker.overrides config
 * to the reactive store.
 *
 * Unlike CascadeDefaults (Cannabis-specific), this works for ANY tracker
 * by looking up derive/compute functions from a provided functions map.
 *
 * Supports:
 * - derived-default: when the target field is empty, compute from source
 *   field(s) and auto-fill. Re-computes when source changes.
 * - re-derive: when a sibling field changes, re-compute the target field.
 *
 * The cross-tracker-picker and external-picker patterns are deferred —
 * they need modal interaction beyond the reactive store.
 *
 * British English throughout.
 *
 * @module plugin/capture/OverrideBridge
 */

/**
 * Attach generic override patterns to the reactive store.
 *
 * @param {Object} store — reactive store (get/set/subscribe)
 * @param {Object|null|undefined} overridesConfig — { fieldName: { pattern, ...config } }
 * @param {Object<string, Function>} deriveFns — map of function names to functions
 * @returns {() => void} detach function (unsubscribes all listeners)
 */
export function attachOverrides(store, overridesConfig, deriveFns) {
  if (!overridesConfig || typeof overridesConfig !== 'object') return () => {};
  const fns = deriveFns || {};
  const unsubs = [];

  for (const [fieldName, config] of Object.entries(overridesConfig)) {
    if (!config || typeof config !== 'object') continue;

    if (config.pattern === 'derived-default') {
      unsubs.push(_attachDerivedDefault(store, fieldName, config, fns));
    } else if (config.pattern === 're-derive') {
      unsubs.push(_attachReDerive(store, config, fns));
    }
    // cross-tracker-picker and external-picker deferred — need modal interaction
  }

  return () => unsubs.forEach((fn) => fn());
}

/**
 * derived-default: subscribe to source field(s). When a source changes and
 * the target is empty (or was previously derived), compute and set.
 *
 * @param {Object} store — reactive store
 * @param {string} fieldName — target field name
 * @param {Object} config — { derive: string, source: string|string[] }
 * @param {Object<string, Function>} deriveFns
 * @returns {() => void} detach function
 * @private
 */
function _attachDerivedDefault(store, fieldName, config, deriveFns) {
  const fn = deriveFns[config.derive];
  if (typeof fn !== 'function') return () => {};

  const sources = Array.isArray(config.source) ? config.source : [config.source];
  const unsubs = [];

  for (const src of sources) {
    unsubs.push(store.subscribe(src, () => {
      const current = store.get(fieldName);
      if (current !== undefined && current !== '' && current !== null) return;

      const values = {};
      for (const s of sources) values[s] = store.get(s);

      // For multi-source, only compute when all sources are present
      if (Array.isArray(config.source)) {
        const allPresent = sources.every((s) => {
          const v = values[s];
          return v !== undefined && v !== '' && v !== null;
        });
        if (!allPresent) return;
      }

      const input = Array.isArray(config.source) ? values : values[config.source];
      const derived = fn(input);
      if (derived !== undefined && derived !== null) {
        store.set(fieldName, String(derived));
      }
    }));
  }

  return () => unsubs.forEach((fn) => fn());
}

/**
 * re-derive: subscribe to sibling fields. When any sibling changes,
 * recompute the target using the compute function.
 *
 * @param {Object} store — reactive store
 * @param {Object} config — { compute: string, siblings: string[], target: string }
 * @param {Object<string, Function>} deriveFns
 * @returns {() => void} detach function
 * @private
 */
function _attachReDerive(store, config, deriveFns) {
  const fn = deriveFns[config.compute];
  if (typeof fn !== 'function') return () => {};

  const siblings = config.siblings || [];
  const target = config.target;
  if (!target) return () => {};

  const unsubs = [];
  for (const sib of siblings) {
    unsubs.push(store.subscribe(sib, () => {
      const values = {};
      for (const s of siblings) values[s] = store.get(s);
      const derived = fn(values);
      if (derived !== undefined && derived !== null) {
        store.set(target, String(derived));
      }
    }));
  }

  return () => unsubs.forEach((fn) => fn());
}
