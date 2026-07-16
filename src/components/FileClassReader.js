// @ts-check
import { ConfigDefaults } from '../atoms/ConfigDefaults.js';

/**
 * FileClassReader — single source of truth for field options and ranges.
 *
 * Extracted from `scripts/tracker-base/fileclass.js` in the vault.
 * Accepts FileSystemAdapter via constructor injection instead of relying
 * on app.vault / app.metadataCache globals.
 *
 * Reads a FileClass's typed field schema straight from its frontmatter via
 * metadataCache (mobile-safe — no fs/path). Results are cached per FileClass
 * for the session. Call .clear(name) to re-read after editing a FileClass.
 *
 * British English throughout.
 *
 * Usage:
 *   import { FileClassReader } from '../components/FileClassReader.js';
 *   const reader = new FileClassReader({ fsAdapter, trackerConfigs });
 *   const opts = reader.options("Cannabis Dose Log", "product");
 *
 * @module
 */

/** @type {Object<string, string>|null} */
let _emojiByBaseName = null;

/** @type {Object<string, string>|null} */
let _customEmojiMap = null;

/**
 * Build (or return cached) emoji prefix map from trackerConfigs or ConfigDefaults.
 * @returns {Object<string, string>}
 */
function emojiByBaseName(trackerConfigs = {}) {
  if (_customEmojiMap) return _customEmojiMap;
  if (_emojiByBaseName) return _emojiByBaseName;
  
  _emojiByBaseName = {};
  // Must mirror FILECLASS_NAME_OVERRIDES in TrackerTypePicker.js
  const nameOverrides = {
    'type/prescription-order': 'Prescription Order Log',
    'type/state-check-log': 'State Check',
    'type/sleep': 'Daily Sleep Tracker',
    'type/night-routine': 'Wind-Down Routine',
    'type/self-care': 'Self-Care Tracker',
    'type/calorie-tracker': 'Daily Burn Tracker',
    'type/quick-log': 'Quick Regulation Log',
    'self-care/panic': 'Panic Debrief',
  };
  
  // Build from ConfigDefaults first
  const configs = { ...ConfigDefaults };
  for (const [tag, config] of Object.entries(configs)) {
    if (!config.icon) continue;
    const base = nameOverrides[tag] || tag.replace(/^(type\/)|(self-care\/)/, '').split('-').map((segment) => {
      if (segment.toLowerCase() === 'audhd') return 'AuDHD';
      return segment.charAt(0).toUpperCase() + segment.slice(1);
    }).join(' ');
    _emojiByBaseName[base] = config.icon;
  }
  
  // Also add from trackerConfigs (user-defined) - override any defaults
  for (const [tag, config] of Object.entries(trackerConfigs)) {
    if (!config.icon) continue;
    const base = nameOverrides[tag] || tag.replace(/^(type\/)|(self-care\/)/, '').split('-').map((segment) => {
      if (segment.toLowerCase() === 'audhd') return 'AuDHD';
      return segment.charAt(0).toUpperCase() + segment.slice(1);
    }).join(' ');
    _emojiByBaseName[base] = config.icon;
  }
  
  return _emojiByBaseName;
}

/**
 * Set a custom emoji map (for testing or when trackerConfigs not available).
 * @param {Object<string, string>} emojiMap
 */
export function setCustomEmojiMap(emojiMap) {
  _customEmojiMap = emojiMap;
  _emojiByBaseName = null;
}

/**
 * Clear the emoji map cache.
 */
export function clearEmojiCache() {
  _emojiByBaseName = null;
}

/** @type {Object<string, string>} */
const nameOverrides = {
  'type/prescription-order': 'Prescription Order Log',
  'type/state-check-log': 'State Check',
  'type/sleep': 'Daily Sleep Tracker',
  'type/night-routine': 'Wind-Down Routine',
  'type/self-care': 'Self-Care Tracker',
  'type/calorie-tracker': 'Daily Burn Tracker',
  'type/quick-log': 'Quick Regulation Log',
  'self-care/panic': 'Panic Debrief',
};

export class FileClassReader {
  /**
   * @param {{ fsAdapter?: Object, trackerConfigs?: Object }} [opts]
   */
  constructor(opts = {}) {
    opts = opts || {};
    /** @type {Object} */
    this._fs = opts.fsAdapter;
    /** @type {Object} */
    this._trackerConfigs = opts.trackerConfigs || {};
    /** @type {Object<string, Object>} */
    this._cache = {};
    /** @type {Object<string, Object|null>} */
    this._fileCache = {};
  }

  /**
   * Resolve a fileClassName to a TFile, trying exact path first then
   * emoji-prefixed path (e.g., "Class/Alcohol Log.md").
   *
   * Caches the resolved file per fileClassName so subsequent lookups are fast.
   * @param {string} fileClassName — e.g. "Alcohol Log" (no emoji prefix)
   * @returns {Object|null} — TFile-like object or null if not found
   * @private
   */
  _resolveFile(fileClassName) {
    if (Object.prototype.hasOwnProperty.call(this._fileCache, fileClassName)) {
      return this._fileCache[fileClassName];
    }

    // Try exact path first (works for Cannabis Dose Log and any non-emoji FileClass)
    let f = this._fs ? this._fs.getAbstractFileByPath(`Class/${fileClassName}.md`) : null;
    if (f) {
      this._fileCache[fileClassName] = f;
      return f;
    }

    // Strip leading emoji characters to get the base name.
    // This normalises names like "🌿 Cannabis Dose Log" → "Cannabis Dose Log"
    // so the emojiByBaseName() lookup (which maps base names → emoji) works.
    const baseName = fileClassName.replace(/^[\u{1F300}-\u{1FAFF}\u{1F600}-\u{1F9FF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B50}\u{FE00}-\u{FE0F}]\s*/u, '').trim();

    // Try emoji-prefixed path using base name (e.g., "Class/Alcohol Log.md")
    const emoji = emojiByBaseName(this._trackerConfigs)[baseName];
    if (emoji) {
      f = this._fs ? this._fs.getAbstractFileByPath(`Class/${emoji} ${baseName}.md`) : null;
      if (f) {
        this._fileCache[fileClassName] = f;
        return f;
      }
    }

    // Try the base name directly as a third fallback if it differs from
    // the original fileClassName (handles files without emoji prefix)
    if (baseName !== fileClassName) {
      f = this._fs ? this._fs.getAbstractFileByPath(`Class/${baseName}.md`) : null;
      if (f) {
        this._fileCache[fileClassName] = f;
        return f;
      }
    }

    this._fileCache[fileClassName] = null;
    return null;
  }

  /**
   * Read a FileClass's fields from its frontmatter via metadataCache.
   * @param {string} fileClassName — e.g. "Cannabis Dose Log"
   * @returns {Object<string, Object>} — field name → field definition map
   */
  fields(fileClassName) {
    if (this._cache[fileClassName]) return this._cache[fileClassName];
    const f = this._resolveFile(fileClassName);
    if (!f) return {};
    const fm = this._fs.getFileCache(f);
    const fieldsArr = (fm && fm.frontmatter && Array.isArray(fm.frontmatter.fields)) ? fm.frontmatter.fields : [];
    const map = {};
    for (const fld of fieldsArr) {
      if (fld && fld.name) map[fld.name] = fld;
    }
    this._cache[fileClassName] = map;
    return map;
  }

  /**
   * Select options as an ordered array of strings.
   * @param {string} fileClassName
   * @param {string} fieldName
   * @returns {string[]}
   */
  options(fileClassName, fieldName) {
    const fld = this.fields(fileClassName)[fieldName];
    const vl = fld && fld.options && fld.options.valuesList;
    if (!vl) return [];
    return Object.keys(vl).sort((a, b) => Number(a) - Number(b)).map((k) => vl[k]);
  }

  /**
   * Number range { min, max, step }.
   * @param {string} fileClassName
   * @param {string} fieldName
   * @returns {{ min: number|undefined, max: number|undefined, step: number|undefined }}
   */
  range(fileClassName, fieldName) {
    const fld = this.fields(fileClassName)[fieldName];
    const o = (fld && fld.options) || {};
    const num = (/** @type {string|number|null|undefined} */ v) => (v === undefined || v === null || v === "") ? undefined : Number(v);
    return { min: num(o.min), max: num(o.max), step: num(o.step) };
  }

  /**
   * Field type (Select / Number / Boolean / Input / Multi / File…) or null.
   * @param {string} fileClassName
   * @param {string} fieldName
   * @returns {string|null}
   */
  type(fileClassName, fieldName) {
    const fld = this.fields(fileClassName)[fieldName];
    return fld ? fld.type : null;
  }

  /**
   * The top-level `tracker:` manifest block from the FileClass frontmatter.
   * @param {string} fileClassName
   * @returns {Object}
   */
  tracker(fileClassName) {
    const fm = this._frontmatter(fileClassName);
    return (fm && fm.tracker && typeof fm.tracker === "object") ? fm.tracker : {};
  }

  /**
   * The canonical tag for a tracker (first entry in tagNames).
   * @param {string} fileClassName
   * @returns {string|null}
   */
  tagFor(fileClassName) {
    const fm = this._frontmatter(fileClassName);
    const tags = (fm && Array.isArray(fm.tagNames)) ? fm.tagNames : [];
    return tags.length ? tags[0] : null;
  }

  /**
   * The fieldsOrder array from the FileClass (table render order).
   * @param {string} fileClassName
   * @returns {string[]}
   */
  fieldsOrder(fileClassName) {
    const fm = this._frontmatter(fileClassName);
    if (!fm || !Array.isArray(fm.fieldsOrder)) return [];
    // Metadata Menu stores fieldsOrder REVERSED relative to the intended
    // top-to-bottom display order. Reverse it here so every consumer
    // (TrackerView, TrackerRows, etc.) gets the correct order naturally.
    return [...fm.fieldsOrder].reverse();
  }

  /**
   * Read the raw FileClass frontmatter via metadataCache (not cached).
   * @param {string} fileClassName
   * @returns {Object|null}
   */
  _frontmatter(fileClassName) {
    const f = this._resolveFile(fileClassName);
    if (!f) return null;
    const fm = this._fs.getFileCache(f);
    return (fm && fm.frontmatter) || null;
  }

  /**
   * Manual cache-bust (call after editing a FileClass without a reload).
   * @param {string} [fileClassName] - omit to clear entire cache
   */
  clear(fileClassName) {
    if (fileClassName) {
      delete this._cache[fileClassName];
      delete this._fileCache[fileClassName];
    } else {
      this._cache = {};
      this._fileCache = {};
    }
  }
}
