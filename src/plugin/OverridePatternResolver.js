// @ts-check
/**
 * OverridePatternResolver — translates FileClass tracker.overrides config
 * into the override functions that TrackerView.render() expects.
 *
 * Built-in patterns:
 * - derived-default: offers derived value as default choice
 * - re-derive: re-computes target field after editing sibling field
 * - cross-tracker-picker: multi-file picker from recent tracker entries
 * - external-picker: delegates to registered picker function
 *
 * British English throughout.
 *
 * @module
 */

/**
 * Check whether a field value counts as "already answered".
 * Mirrors TrackerFieldRenderer._isAnswered semantics.
 *
 * @param {*} v - Field value from page data.
 * @returns {boolean}
 */
function isAnswered(v) {
  if (v === null || v === undefined) return false;
  if (typeof v === "string" && v.trim() === "") return false;
  return true;
}

/**
 * Resolve page source fields for derived-default.
 * When source is a string, reads page[source].
 * When source is an array, builds an object from all named fields.
 *
 * @param {Object} page - Page data.
 * @param {string|string[]} source - Field name(s).
 * @returns {*}
 */
function resolveSource(page, source) {
  if (Array.isArray(source)) {
    const obj = {};
    for (const key of source) {
      obj[key] = page[key];
    }
    return obj;
  }
  return page[source];
}

export class OverridePatternResolver {
  /**
   * @param {Object} opts
   * @param {Object} opts.pickerRegistry — registry with get(id) for external-picker
   * @param {Object} [opts.deriveFns] — map of derive function names to functions
   */
  constructor({ pickerRegistry, deriveFns } = {}) {
    /** @private */
    this._pickerRegistry = pickerRegistry || {};
    /** @private */
    this._deriveFns = deriveFns || {};
  }

  /**
   * Resolve an overrides config into a map of override functions.
   *
   * @param {Object|null|undefined} overridesConfig — { fieldName: { pattern, ...patternConfig } }
   * @returns {Object<string, Function>} — { fieldName: (page, modals, fileClass, defaultRow) => row }
   */
  resolve(overridesConfig) {
    if (!overridesConfig || typeof overridesConfig !== "object") return {};

    const result = {};
    for (const [fieldName, config] of Object.entries(overridesConfig)) {
      if (!config || typeof config !== "object") continue;
      result[fieldName] = this._resolvePattern(fieldName, config);
    }
    return result;
  }

  /**
   * Dispatch a single field config to the matching pattern handler.
   *
   * @param {string} fieldName
   * @param {Object} config
   * @returns {Function}
   * @private
   */
  _resolvePattern(fieldName, config) {
    const handlers = {
      "derived-default": () => this._derivedDefault(fieldName, config),
      "re-derive": () => this._reDerive(config),
      "cross-tracker-picker": () => this._crossTrackerPicker(config),
      "external-picker": () => this._externalPicker(config),
    };

    const handler = handlers[config.pattern];
    if (!handler) {
      throw new Error(`Unknown override pattern: ${config.pattern}`);
    }
    return handler();
  }

  /**
   * derived-default: offers derived value as default choice.
   * Config: { derive: "fnName", source: "field" | ["f1","f2"] }
   *
   * @param {string} fieldName - the tracker field being overridden
   * @param {Object} config
   * @returns {Function}
   * @private
   */
  _derivedDefault(fieldName, config) {
    const deriveFn = this._deriveFns[config.derive];
    const source = config.source;

    return async (page, modals, fileClass, base) => {
      const fieldValue = page[fieldName];
      if (isAnswered(fieldValue)) return base;

      if (typeof deriveFn !== "function") return base;

      const sourceValue = resolveSource(page, source);
      const derived = deriveFn(sourceValue);

      const choice = await modals.pickFrom(
        [`Use ${derived}`, "Enter manually"],
        `${base.label}?`,
      );

      if (choice === `Use ${derived}`) {
        return { ...base, display: String(derived) };
      }
      return base;
    };
  }

  /**
   * re-derive: re-computes target field after editing sibling field.
   * Config: { compute: "fnName", siblings: ["f1","f2"], target: "targetField" }
   *
   * @param {Object} config
   * @returns {Function}
   * @private
   */
  _reDerive(config) {
    const computeFn = this._deriveFns[config.compute];
    const siblings = config.siblings;
    const target = config.target;

    return async (page, modals, fileClass, base) => {
      if (typeof base.edit !== "function") return base;

      const originalEdit = base.edit;
      return {
        ...base,
        edit: async () => {
          const editResult = await originalEdit();
          if (!editResult || typeof computeFn !== "function") return editResult;

          const merged = { ...page };
          for (const key of siblings) {
            if (editResult[key] !== undefined) {
              merged[key] = editResult[key];
            }
          }

          const siblingValues = {};
          for (const key of siblings) {
            siblingValues[key] = merged[key];
          }

          const derived = computeFn(siblingValues);
          return { ...editResult, [target]: derived };
        },
      };
    };
  }

  /**
   * cross-tracker-picker: queries recent entries from another tracker.
   * Config: { tag: "#type/tracker", days: 3 }
   *
   * @param {Object} config
   * @returns {Function}
   * @private
   */
  _crossTrackerPicker(config) {
    const tag = config.tag;
    const days = config.days || 3;

    return async (page, modals, fileClass, base) => {
      const dvPages = page._dvPages;
      if (typeof dvPages !== "function") return base;

      const entries = dvPages(tag);
      if (!entries || !entries.length) return base;

      const now = new Date();
      const cutoffMs = now.getTime() - days * 86400000;
      const cutoffStr = new Date(cutoffMs).toISOString().slice(0, 10);

      const recent = entries.filter((entry) => {
        const name = entry && entry.file && entry.file.name ? entry.file.name : "";
        const dateMatch = name.match(/(\d{4}-\d{2}-\d{2})/);
        if (!dateMatch) return false;
        return dateMatch[1] >= cutoffStr;
      });

      if (!recent.length) return base;

      const items = recent.map((entry) => entry.file.name);
      const chosen = await modals.askMulti(items, `${base.label}?`, {});

      if (!chosen || !chosen.length) return base;

      return { ...base, display: chosen.join(", ") };
    };
  }

  /**
   * external-picker: delegates to a registered picker function.
   * Config: { pickerId: "picker-name" }
   *
   * @param {Object} config
   * @returns {Function}
   * @private
   */
  _externalPicker(config) {
    const pickerId = config.pickerId;

    return async (page, modals, fileClass, base) => {
      const registry = this._pickerRegistry;
      if (!registry || typeof registry.get !== "function") return base;

      const picker = registry.get(pickerId);
      if (typeof picker !== "function") return base;

      return picker(page, modals, fileClass, base);
    };
  }
}
