// @ts-check
/**
 * TrackerView — the manifest-driven rendering engine for a single-entry captured table.
 *
 * Ported from `_wip-manifest-trackers/tracker-base/view-base.js` in the vault.
 * Accepts all dependencies via constructor injection instead of customJS globals.
 *
 * A tracker's `view.js` becomes a one-liner: declare the FileClass (the
 * manifest) and, for complex trackers, hand over a small spec of injected
 * values. The engine reads the manifest, builds the captured-table `rows`
 * through TrackerFieldRenderer, and renders via CapturedTableComponent.
 *
 * British English throughout.
 *
 * Usage:
 *   const view = new TrackerView({
 *     fileClassReader,
 *     fieldRenderer,
 *     modals,
 *     schema: TrackerSchema,
 *     capturedTable: new CapturedTableComponent({ fsAdapter, obsAdapter })
 *   });
 *   view.render(container, { fileClass: "🚬 Nicotine Log", page: dv.current() });
 *
 * @module
 */

export class TrackerView {
  /**
   * @param {Object} opts
   * @param {Object} opts.fileClassReader — FileClassReader instance
   * @param {Object} opts.fieldRenderer — TrackerFieldRenderer instance
   * @param {Object} opts.modals — TrackerModals instance
   * @param {Object} opts.schema — TrackerSchema instance or static methods
   * @param {Object} opts.capturedTable — CapturedTableComponent instance
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object} */
    this._reader = opts.fileClassReader;
    /** @type {Object} */
    this._fieldRenderer = opts.fieldRenderer;
    /** @type {Object} */
    this._modals = opts.modals;
    /** @type {Object} */
    this._schema = opts.schema;
    /** @type {Object} */
    this._capturedTable = opts.capturedTable;
  }

  /**
   * Render a single-entry captured table into a container.
   *
   * @param {HTMLElement} container — DOM element to render into
   * @param {Object} spec — render specification
   * @param {string} spec.fileClass — FileClass name (e.g. "🚬 Nicotine Log")
   * @param {Object} spec.page — page data (flat field values, e.g. from dv.current())
   * @param {string} [spec.filePath] — vault path for frontmatter writes
   * @param {string[]} [spec.hide] — field names to skip entirely
   * @param {Object} [spec.overrides] — { fieldName: (page, modals, fileClass, defaultRow) => row }
   * @param {Array} [spec.sections] — [{ section: "Title", fields: ["a","b"] }, ...]
   * @param {Function[]} [spec.customSections] — [(page, modals) => row[]] verbatim injection
   */
  render(container, spec) {
    spec = spec || {};
    const fc = spec.fileClass;
    if (!fc) {
      this._renderIncomplete(container, "TrackerView: no fileClass supplied.");
      return;
    }

    const page = spec.page || {};
    const filePath = spec.filePath || (page && page.file && page.file.path) || "";

    // Manifest: ordered field defs straight from the FileClass schema.
    const fields = this._orderedFields(fc);
    if (!fields.length) {
      this._renderIncomplete(container, `TrackerView: FileClass "${fc}" has no readable fields (incomplete schema).`);
      return;
    }

    const rows = this._buildRows(spec, fields, page);

    this._capturedTable.render(container, { filePath, rows });
    this._renderCompletion(container, fc, page);
  }

  // ─── Row assembly ──────────────────────────────────────────────────────

  /**
   * Build rows from field definitions, applying hide/overrides/sections/custom.
   * @param {Object} spec
   * @param {Array} fields
   * @param {Object} page
   * @returns {Array}
   */
  _buildRows(spec, fields, page) {
    const hide = new Set(Array.isArray(spec.hide) ? spec.hide : []);
    const overrides = spec.overrides || {};
    const m = this._modals;

    /** @param {Object} field @returns {Object} */
    const defaultRowFor = (field) => {
      const base = this._fieldRenderer.rowFor(field, page, m, spec.fileClass);
      const ov = overrides[field.name];
      if (typeof ov === "function") {
        const replaced = ov(page, m, spec.fileClass, base);
        return replaced || base;
      }
      return base;
    };

    let rows = [];

    if (Array.isArray(spec.sections) && spec.sections.length) {
      const byName = {};
      for (const f of fields) byName[f.name] = f;
      for (const sec of spec.sections) {
        const fieldNames = (sec.fields || []).filter((n) => !hide.has(n) && byName[n]);
        if (!fieldNames.length) continue;
        if (sec.section) rows.push({ section: sec.section });
        for (const n of fieldNames) rows.push(defaultRowFor(byName[n]));
      }
    } else {
      for (const field of fields) {
        if (hide.has(field.name)) continue;
        rows.push(defaultRowFor(field));
      }
    }

    if (Array.isArray(spec.customSections)) {
      for (const fn of spec.customSections) {
        if (typeof fn !== "function") continue;
        try {
          const extra = fn(page, m);
          if (Array.isArray(extra)) rows = rows.concat(extra);
        } catch (err) {
          console.error("[TrackerView] customSection failed", err);
        }
      }
    }

    return rows;
  }

  // ─── Field ordering (id → def resolution) ─────────────────────────────

  /**
   * Return field defs in fieldsOrder order.
   * @param {string} fileClassName
   * @returns {Array<Object>}
   */
  _orderedFields(fileClassName) {
    const map = this._reader ? this._reader.fields(fileClassName) : {};
    const defs = Object.values(map);
    if (!defs.length) return [];

    const order = this._reader ? this._reader.fieldsOrder(fileClassName) : [];
    if (!order.length) return defs;

    const byId = {};
    for (const d of defs) if (d.id) byId[d.id] = d;

    const seen = new Set();
    const ordered = [];
    for (const id of order) {
      const d = byId[id];
      if (d) { ordered.push(d); seen.add(d.name); }
    }
    for (const d of defs) if (!seen.has(d.name)) ordered.push(d);
    return ordered;
  }

  // ─── Completion affordance ─────────────────────────────────────────────

  /**
   * Render the "complete this entry" status bar.
   * @param {HTMLElement} root
   * @param {string} fileClassName
   * @param {Object} page
   */
  _renderCompletion(root, fileClassName, page) {
    if (!this._reader || !this._schema) return;
    const tag = this._reader.tagFor(fileClassName);
    if (!tag) return;
    const required = this._schema.requiredFor(`type/${tag.replace(/^type\//, "")}`);
    if (!required || !required.length) return;

    const missing = required.filter((k) => !this._schema.isAnswered(page[k]));
    const bar = document.createElement("div");
    bar.style.cssText = "margin-top: 10px; font-size: 0.85em; opacity: 0.8;";
    bar.textContent = missing.length
      ? `Complete this entry \u2014 still needed: ${missing.join(", ")}`
      : "Entry complete \u2713";
    root.appendChild(bar);
  }

  // ─── Honest-fail notice ────────────────────────────────────────────────

  /**
   * @param {HTMLElement} container
   * @param {string} message
   */
  _renderIncomplete(container, message) {
    const el = document.createElement("div");
    el.style.cssText = "padding: 8px; border-left: 3px solid var(--text-error); opacity: 0.85;";
    el.textContent = message;
    container.appendChild(el);
    console.warn("[TrackerView]", message);
  }
}
