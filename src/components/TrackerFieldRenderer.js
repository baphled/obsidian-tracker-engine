// @ts-check
/**
 * TrackerFieldRenderer — field-type → captured-table row dispatch.
 *
 * Ported from `_wip-manifest-trackers/tracker-base/field-renderer.js` in the vault.
 * Accepts FileClassReader via constructor injection instead of relying on
 * customJS globals.
 *
 * Maps a Metadata-Menu field type (Input / Select / Number / Multi / Boolean / File)
 * to a captured-table row `{ icon, label, display, edit? }`.
 *
 * British English throughout.
 *
 * Usage:
 *   import { FileClassReader } from './FileClassReader.js';
 *   const reader = new FileClassReader({ fsAdapter });
 *   const fr = new TrackerFieldRenderer({ fileClassReader: reader });
 *   const row = fr.rowFor(field, pageData, modals, "🚬 Nicotine Log");
 *
 * @module
 */

export class TrackerFieldRenderer {
  /**
   * @param {Object} opts
   * @param {Object} opts.fileClassReader — FileClassReader instance
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object} */
    this._reader = opts.fileClassReader;

    /**
     * Lucide icon name → emoji mapping.
     * Matching the old vault's TrackerRows.LUCIDE_EMOJI map exactly.
     * @type {Object<string, string>}
     */
    this.LUCIDE_EMOJI = {
      clock: "⏰", cigarette: "🚬", hash: "🔢", tag: "🎯",
      coffee: "☕", scale: "⚖️", wine: "🍷", utensils: "🍽",
      droplet: "💧", zap: "⚡", activity: "🏃", "trending-up": "📈",
      flame: "🔥", link: "🔗", "link-2": "🔗", ruler: "📏",
      pill: "💊", "git-branch": "🔀", split: "➗", gauge: "📊",
      sparkles: "✨", wrench: "🔧", brain: "🧠", cross: "❌",
      check: "✅", globe: "🌍", moon: "🌙", thermometer: "🌡️",
      leaf: "🌿", "wand-sparkles": "🪄", scissors: "✂️",
      package: "📦", percent: "💯", target: "🎯", timer: "⏱️",
      pencil: "✏️", layers: "📚", "git-compare": "🔄",
      palette: "🎨", "file-text": "📄",
    };
  }

  /**
   * Field definition → captured-table row object.
   *
   * @param {Object} field — Metadata-Menu field def: { name, type, icon?, tooltip? }
   * @param {Object} pageData — flat key/value map (e.g. from dv.current())
   * @param {Object} modals — TrackerModals instance (for edit closures)
   * @param {string} fileClassName — FileClass name for options/range lookups
   * @returns {{ icon: string, label: string, display: string, edit?: Function }}
   */
  rowFor(field, pageData, modals, fileClassName) {
    const name = field && field.name;
    const label = this._labelFor(field);
    const value = name ? pageData[name] : undefined;

    switch (field && field.type) {
      case "Select":  return this._selectRow(field, name, label, value, modals, fileClassName);
      case "Number":  return this._numberRow(field, name, label, value, modals, fileClassName);
      case "Multi":   return this._multiRow(field, name, label, value, modals, fileClassName);
      case "Boolean": return this._booleanRow(field, name, label, value, modals);
      case "File":    return this._fileRow(field, name, label, value);
      case "Input":   return this._inputRow(field, name, label, value);
      default:        return this._inputRow(field, name, label, value);
    }
  }

  // ─── Type handlers ─────────────────────────────────────────────────────

  /**
   * @param {Object} field
   * @param {string} name
   * @param {string} label
   * @param {*} value
   * @returns {{ icon: string, label: string, display: string }}
   */
  _inputRow(field, name, label, value) {
    return { icon: this._iconFor(field), label, display: this._fmtText(value) };
  }

  /**
   * @param {Object} field
   * @param {string} name
   * @param {string} label
   * @param {*} value
   * @returns {{ icon: string, label: string, display: string }}
   */
  _fileRow(field, name, label, value) {
    return { icon: this._iconFor(field), label, display: this._fmtFile(value) };
  }

  /**
   * @param {Object} field
   * @param {string} name
   * @param {string} label
   * @param {*} value
   * @param {Object} modals
   * @param {string} fileClassName
   * @returns {{ icon: string, label: string, display: string, edit?: Function }}
   */
  _selectRow(field, name, label, value, modals, fileClassName) {
    const options = this._optionsFor(fileClassName, name);
    if (!options.length) return { icon: this._iconFor(field), label, display: this._fmtText(value) };
    return {
      icon: this._iconFor(field),
      label,
      display: this._fmtText(value),
      edit: async () => {
        const v = await modals.pickFrom(options, `${label}?`);
        return v ? { [name]: v } : null;
      },
    };
  }

  /**
   * @param {Object} field
   * @param {string} name
   * @param {string} label
   * @param {*} value
   * @param {Object} modals
   * @param {string} fileClassName
   * @returns {{ icon: string, label: string, display: string, edit?: Function }}
   */
  _multiRow(field, name, label, value, modals, fileClassName) {
    const options = this._optionsFor(fileClassName, name);
    if (!options.length) return { icon: this._iconFor(field), label, display: this._fmtMulti(value) };
    return {
      icon: this._iconFor(field),
      label,
      display: this._fmtMulti(value),
      edit: async () => {
        const v = await modals.askMulti(options, `${label}?`, {
          initialSelected: this._asArray(value),
        });
        return v === null ? null : { [name]: v };
      },
    };
  }

  /**
   * @param {Object} field
   * @param {string} name
   * @param {string} label
   * @param {*} value
   * @param {Object} modals
   * @param {string} fileClassName
   * @returns {{ icon: string, label: string, display: string, edit?: Function }}
   */
  _numberRow(field, name, label, value, modals, fileClassName) {
    const range = this._rangeFor(fileClassName, name);
    return {
      icon: this._iconFor(field),
      label,
      display: this._fmtNum(value),
      edit: async () => {
        const v = await modals.askNumber(`${label}?`, range);
        return v === null ? null : { [name]: v };
      },
    };
  }

  /**
   * @param {Object} field
   * @param {string} name
   * @param {string} label
   * @param {*} value
   * @param {Object} modals
   * @returns {{ icon: string, label: string, display: string, edit?: Function }}
   */
  _booleanRow(field, name, label, value, modals) {
    return {
      icon: this._iconFor(field),
      label,
      display: this._fmtBool(value),
      edit: async () => {
        const v = await modals.pickYesNo(`${label}?`);
        return v === null ? null : { [name]: v };
      },
    };
  }

  // ─── Label / icon ──────────────────────────────────────────────────────

  /**
   * Resolve Lucide icon name → emoji.
   * @param {Object} field
   * @returns {string}
   */
  _iconFor(field) {
    return (field && field.icon && this.LUCIDE_EMOJI[field.icon]) || "";
  }

  /**
   * @param {Object} field
   * @returns {string}
   */
  _labelFor(field) {
    if (field && field.tooltip && String(field.tooltip).trim()) {
      return String(field.tooltip).split(/[—(]/)[0].trim();
    }
    return this._humanise(field && field.name);
  }

  /**
   * @param {string} [name]
   * @returns {string}
   */
  _humanise(name) {
    if (!name) return "";
    return String(name)
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  // ─── Options / range (FileClass-sourced, cache-miss-safe) ──────────────

  /**
   * @param {string} fileClassName
   * @param {string} fieldName
   * @returns {string[]}
   */
  _optionsFor(fileClassName, fieldName) {
    try {
      if (!this._reader) return [];
      const v = this._reader.options(fileClassName, fieldName);
      return Array.isArray(v) ? v : [];
    } catch (err) {
      console.warn("[TrackerFieldRenderer] options lookup failed for", fileClassName, fieldName, err);
      return [];
    }
  }

  /**
   * @param {string} fileClassName
   * @param {string} fieldName
   * @returns {Object}
   */
  _rangeFor(fileClassName, fieldName) {
    try {
      if (!this._reader) return {};
      const r = this._reader.range(fileClassName, fieldName);
      return r || {};
    } catch (err) {
      console.warn("[TrackerFieldRenderer] range lookup failed for", fileClassName, fieldName, err);
      return {};
    }
  }

  // ─── Centralised formatters ────────────────────────────────────────────

  /**
   * @param {*} v
   * @returns {boolean}
   */
  _isAnswered(v) {
    if (v === null || v === undefined) return false;
    if (typeof v === "string" && v.trim() === "") return false;
    return true;
  }

  /** @param {*} v @returns {string} */
  _fmtText(v) { return this._isAnswered(v) ? String(v) : "\u2014"; }

  /** @param {*} v @returns {string} */
  _fmtNum(v) {
    if (typeof v === "number" && !Number.isNaN(v)) return String(v);
    if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return v.trim();
    return "\u2014";
  }

  /** @param {*} v @returns {string} */
  _fmtBool(v) {
    if (v === true) return "yes";
    if (v === false) return "no";
    return "\u2014";
  }

  /**
   * @param {*} v
   * @returns {string[]}
   */
  _asArray(v) {
    if (Array.isArray(v)) return v.map((x) => String(x)).filter((x) => x.trim() !== "");
    if (v === null || v === undefined) return [];
    const s = String(v).trim();
    return s === "" ? [] : [s];
  }

  /** @param {*} v @returns {string} */
  _fmtMulti(v) {
    const a = this._asArray(v);
    return a.length ? a.join(", ") : "\u2014";
  }

  /** @param {*} v @returns {string} */
  _fmtFile(v) {
    if (!this._isAnswered(v)) return "\u2014";
    if (v && typeof v === "object" && v.path) {
      return String(v.path).split("/").pop().replace(/\.md$/, "");
    }
    return String(v).replace(/^\[\[|\]\]$/g, "");
  }
}
