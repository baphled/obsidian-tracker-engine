// @ts-check
/**
 * Every helper returns a plain JS array so downstream .map / .filter / .reduce
 * works regardless of Dataview's underlying proxy.
 *
 * @module
 */

import { TIMEOUTS } from '../constants/timeouts.js';

export class TrackerQueries {
  /**
   * @param {Object} opts
   * @param {Object} opts.dvAdapter — DataviewAdapter instance
   * @param {Object} [opts.fsAdapter] — optional FileSystemAdapter for cache invalidation
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object} */
    this._dv = opts.dvAdapter;
    /** @type {Object|null} */
    this._fs = opts.fsAdapter || null;

    // Per-render query memoisation (performance). See original TrackerQueries
    // for full documentation of the design rationale.
    this._TTL_MS = TIMEOUTS.CACHE_TTL_MS;
    /** @type {Map<string, {value: Array, ts: number}>} */
    this._cache = new Map();
    /** @type {Array<{owner: Object, ref: Object}>} */
    this._eventRefs = [];
    this._registerInvalidationListeners();
  }

  /** Register listeners that clear the cache when data changes. */
  _registerInvalidationListeners() {
    try {
      // If we have a FileSystemAdapter, register vault/metadataCache listeners.
      if (this._fs) {
        const onChange = () => this.clearCache();
        const vaultRef = this._fs.on("modified", onChange);
        if (vaultRef) this._eventRefs.push({ owner: this._fs, ref: vaultRef });
        const deleteRef = this._fs.on("deleted", onChange);
        if (deleteRef) this._eventRefs.push({ owner: this._fs, ref: deleteRef });
        const renameRef = this._fs.on("rename", onChange);
        if (renameRef) this._eventRefs.push({ owner: this._fs, ref: renameRef });
        const mcRef = this._fs.onMetadataChange("changed", onChange);
        if (mcRef) this._eventRefs.push({ owner: this._fs, ref: mcRef });
      }
    } catch (err) {
      console.warn("[TrackerQueries] could not register listeners; relying on TTL floor", err);
    }
  }

  /** Detach event listeners (call before disposing). */
  deconstructor() {
    try {
      for (const { owner, ref } of this._eventRefs) {
        if (owner && typeof owner.offref === "function") {
          owner.offref(ref);
        }
      }
    } catch (err) {
      console.warn("[TrackerQueries] error detaching listeners", err);
    } finally {
      this._eventRefs = [];
    }
  }

  /** @returns {number} */
  _now() { return Date.now(); }

  /**
   * Return a cached materialised array for `key`, or run `producer()`.
   * @param {string} key
   * @param {() => Array} producer
   * @returns {Array}
   */
  _memo(key, producer) {
    try {
      const now = this._now();
      const hit = this._cache.get(key);
      if (hit && (now - hit.ts) < this._TTL_MS) return hit.value;
      const value = producer();
      this._cache.set(key, { value, ts: now });
      return value;
    } catch (err) {
      console.warn("[TrackerQueries] cache error for", key, err);
      try { return producer(); } catch (_) { return []; }
    }
  }

  /** Drop all cached results. */
  clearCache() { this._cache.clear(); }

  // ─── Query Methods ─────────────────────────────────────────────────────

  /**
   * Run dv.pages() against a folder path.
   *
   * Backwards-compat: some callers pass (dv, folder) — the leading dv arg is
   * accepted and discarded (this adapter already holds its own dv reference).
   * Correct invocation: safePagesByFolder(folder).
   *
   * @param {...*} args - (folder) or (dv, folder).
   * @returns {Array<Object>}
   */
  safePagesByFolder(...args) {
    // Discard a leading dv arg if the caller passed (dv, folder).
    const folder = (args.length > 1) ? args[1] : args[0];
    if (!folder) return [];
    return this._memo("folder::" + folder, () => {
      try {
        const r = this._dv.pages(folder);
        if (!r) return [];
        return Array.from(r);
      } catch (err) {
        console.warn("[TrackerQueries] safePagesByFolder failed for", folder, err);
        return [];
      }
    });
  }

  /**
   * Run dv.pages() against a tag.
   *
   * Backwards-compat: some callers pass (dv, tag) — the leading dv arg is
   * accepted and discarded (this adapter already holds its own dv reference).
   * Correct invocation: safePagesByTag(tag).
   *
   * @param {...*} args - (tag) or (dv, tag).
   * @returns {Array<Object>}
   */
  safePagesByTag(...args) {
    // Discard a leading dv arg if the caller passed (dv, tag).
    const tag = (args.length > 1) ? args[1] : args[0];
    if (!tag) return [];
    return this._memo("tag::" + tag, () => {
      try {
        const r = this._dv.pages(tag);
        if (!r) return [];
        return Array.from(r);
      } catch (err) {
        console.warn("[TrackerQueries] safePagesByTag failed for", tag, err);
        return [];
      }
    });
  }

  /**
   * Filter pages to those in [startISO, endISO].
   * @param {Array<Object>} pages
   * @param {string} startISO
   * @param {string} endISO
   * @param {Function} [dateFn]
   * @returns {Array<Object>}
   */
  pagesInDateRange(pages, startISO, endISO, dateFn) {
    if (!Array.isArray(pages)) pages = Array.from(pages || []);
    const startMs = Date.parse(startISO + "T00:00:00");
    const endMs = Date.parse(endISO + "T23:59:59");
    return pages.filter((p) => {
      const d = dateFn ? dateFn(p) : (p.file && p.file.day && p.file.day.toISODate ? p.file.day.toISODate() : null);
      if (!d) return false;
      const ms = Date.parse(d + "T00:00:00");
      return Number.isFinite(ms) && ms >= startMs && ms <= endMs;
    });
  }

  /** @param {Date} d @returns {string} YYYY-MM-DD (local) */
  _localISO(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  /**
   * Pages dated exactly today.
   * @param {Array<Object>} pages
   * @param {Function} [dateFn]
   * @returns {Array<Object>}
   */
  pagesForToday(pages, dateFn) {
    const today = this._localISO(new Date());
    return this.pagesInDateRange(pages, today, today, dateFn);
  }

  /**
   * Pages dated within the last `days` days.
   * @param {Array<Object>} pages
   * @param {number} days
   * @param {Function} [dateFn]
   * @returns {Array<Object>}
   */
  pagesForLast(pages, days, dateFn) {
    const nowMs = Date.now();
    const startISO = this._localISO(new Date(nowMs - (days - 1) * 86400000));
    const endISO = this._localISO(new Date(nowMs));
    return this.pagesInDateRange(pages, startISO, endISO, dateFn);
  }

  /**
   * Group pages by ISO date → Map<dateISO, page[]>.
   * @param {Array<Object>} pages
   * @param {Function} dateFn
   * @returns {Map<string, Array<Object>>}
   */
  groupByDate(pages, dateFn) {
    const out = new Map();
    if (!Array.isArray(pages)) pages = Array.from(pages || []);
    for (const p of pages) {
      const d = dateFn ? dateFn(p) : null;
      if (!d) continue;
      if (!out.has(d)) out.set(d, []);
      out.get(d).push(p);
    }
    return out;
  }

  /**
   * Average a numeric field, ignoring missing/non-finite values.
   * @param {Array<Object>} pages
   * @param {string} fieldName
   * @returns {number|null}
   */
  avgField(pages, fieldName) {
    if (!Array.isArray(pages)) pages = Array.from(pages || []);
    const xs = [];
    for (const p of pages) {
      const v = p[fieldName];
      if (typeof v === "number" && Number.isFinite(v)) xs.push(v);
    }
    if (!xs.length) return null;
    return xs.reduce((a, b) => a + b, 0) / xs.length;
  }

  /**
   * Sum a numeric field, ignoring missing/non-finite values.
   * @param {Array<Object>} pages
   * @param {string} fieldName
   * @returns {number}
   */
  sumField(pages, fieldName) {
    if (!Array.isArray(pages)) pages = Array.from(pages || []);
    let s = 0;
    for (const p of pages) {
      const v = p[fieldName];
      if (typeof v === "number" && Number.isFinite(v)) s += v;
    }
    return s;
  }

  /**
   * Set of distinct ISO dates present in a page set.
   * @param {Array<Object>} pages
   * @param {Function} dateFn
   * @returns {Set<string>}
   */
  dayISOSet(pages, dateFn) {
    const s = new Set();
    if (!Array.isArray(pages)) pages = Array.from(pages || []);
    for (const p of pages) {
      const iso = dateFn ? dateFn(p) : null;
      if (iso) s.add(iso);
    }
    return s;
  }

  /**
   * Count pages in [weekStartISO, todayISO].
   * @param {Array<Object>} pages
   * @param {string} weekStartISO
   * @param {string} todayISO
   * @param {Function} dateFn
   * @returns {number}
   */
  countInWeek(pages, weekStartISO, todayISO, dateFn) {
    if (!Array.isArray(pages)) pages = Array.from(pages || []);
    let n = 0;
    for (const p of pages) {
      const iso = dateFn ? dateFn(p) : null;
      if (iso && iso >= weekStartISO && iso <= todayISO) n++;
    }
    return n;
  }

  /**
   * Count pages whose ISO date starts with `monthPrefix` (YYYY-MM).
   * @param {Array<Object>} pages
   * @param {string} monthPrefix
   * @param {Function} dateFn
   * @returns {number}
   */
  countInMonth(pages, monthPrefix, dateFn) {
    if (!Array.isArray(pages)) pages = Array.from(pages || []);
    let n = 0;
    for (const p of pages) {
      const iso = dateFn ? dateFn(p) : null;
      if (iso && iso.startsWith(monthPrefix)) n++;
    }
    return n;
  }

  /**
   * Mean of a numeric field over pages in [startISO, endISO].
   * @param {Array<Object>} pages
   * @param {string} field
   * @param {string} startISO
   * @param {string} endISO
   * @param {Function} dateFn
   * @returns {number|null}
   */
  avgFieldInRange(pages, field, startISO, endISO, dateFn) {
    if (!Array.isArray(pages)) pages = Array.from(pages || []);
    const xs = [];
    for (const p of pages) {
      const iso = dateFn ? dateFn(p) : null;
      if (!iso || iso < startISO || iso > endISO) continue;
      let v = p[field];
      if (typeof v === "string") { const nn = parseFloat(v); v = Number.isNaN(nn) ? null : nn; }
      if (typeof v === "number" && Number.isFinite(v)) xs.push(v);
    }
    if (!xs.length) return null;
    return xs.reduce((a, b) => a + b, 0) / xs.length;
  }

  /**
   * Human-readable label for the most recent entry: "never", "today", "yesterday", or "Nd ago".
   * @param {Array<Object>} pages
   * @param {string} todayISO
   * @param {Function} dateFn
   * @returns {string}
   */
  lastEntryLabel(pages, todayISO, dateFn) {
    if (!Array.isArray(pages)) pages = Array.from(pages || []);
    let bestMs = null;
    for (const p of pages) {
      const iso = dateFn ? dateFn(p) : null;
      if (!iso) continue;
      const ms = Date.parse(iso + "T00:00:00");
      if (Number.isFinite(ms) && (bestMs === null || ms > bestMs)) bestMs = ms;
    }
    if (bestMs === null) return "never";
    const days = Math.round((Date.parse(todayISO + "T00:00:00") - bestMs) / 86400000);
    if (days <= 0) return "today";
    if (days === 1) return "yesterday";
    return `${days}d ago`;
  }
}
