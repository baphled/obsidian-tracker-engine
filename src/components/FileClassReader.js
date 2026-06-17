// @ts-check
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
 *   const reader = new FileClassReader({ fsAdapter });
 *   const opts = reader.options("Cannabis Dose Log", "product");
 *
 * @module
 */

export class FileClassReader {
  /**
   * @param {Object} opts
   * @param {Object} opts.fsAdapter — FileSystemAdapter instance
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object} */
    this._fs = opts.fsAdapter;
    /** @type {Object<string, Object>} */
    this._cache = {};
  }

  /**
   * Read a FileClass's fields from its frontmatter via metadataCache.
   * @param {string} fileClassName — e.g. "Cannabis Dose Log"
   * @returns {Object<string, Object>} — field name → field definition map
   */
  fields(fileClassName) {
    if (this._cache[fileClassName]) return this._cache[fileClassName];
    const path = `Class/${fileClassName}.md`;
    const f = this._fs ? this._fs.getAbstractFileByPath(path) : null;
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
    const num = (v) => (v === undefined || v === null || v === "") ? undefined : Number(v);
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
    return (fm && Array.isArray(fm.fieldsOrder)) ? fm.fieldsOrder : [];
  }

  /**
   * Read the raw FileClass frontmatter via metadataCache (not cached).
   * @param {string} fileClassName
   * @returns {Object|null}
   */
  _frontmatter(fileClassName) {
    const f = this._fs ? this._fs.getAbstractFileByPath(`Class/${fileClassName}.md`) : null;
    if (!f) return null;
    const fm = this._fs.getFileCache(f);
    return (fm && fm.frontmatter) || null;
  }

  /**
   * Manual cache-bust (call after editing a FileClass without a reload).
   * @param {string} [fileClassName] — omit to clear entire cache
   */
  clear(fileClassName) {
    if (fileClassName) delete this._cache[fileClassName];
    else this._cache = {};
  }
}
