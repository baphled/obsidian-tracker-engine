// @ts-check
/**
 * Tiny reactive store — minimal pub/sub for vanilla-DOM form state.
 *
 * Provides get/set/subscribe/snapshot over a plain object. Subscribers fire
 * only on referential-value changes. Designed for the entry-capture modal
 * where field factories subscribe to their key and re-render on update.
 *
 * British English throughout.
 *
 * @module plugin/capture/reactive
 */

/**
 * Create a reactive store wrapping an initial state object.
 *
 * @param {Object<string, any>} [initial] — initial key/value pairs (copied, not mutated)
 * @returns {{
 *   get: (key: string) => any,
 *   set: (key: string, value: any) => void,
 *   subscribe: (key: string, fn: (value: any, key: string) => void) => () => void,
 *   snapshot: () => Object<string, any>,
 * }}
 */
export function createStore(initial = {}) {
  let state = { ...initial };
  const subs = new Map();

  return {
    get(k) {
      return state[k];
    },

    set(k, v) {
      if (state[k] === v) return;
      state[k] = v;
      const set = subs.get(k);
      if (set) {
        for (const fn of set) fn(v, k);
      }
    },

    subscribe(k, fn) {
      if (!subs.has(k)) subs.set(k, new Set());
      subs.get(k).add(fn);
      return () => subs.get(k).delete(fn);
    },

    snapshot() {
      return { ...state };
    },
  };
}
