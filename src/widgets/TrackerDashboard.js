// @ts-check
/**
 * TrackerDashboard — composition engine that builds shared context and
 * dispatches to named widgets for a tracker.
 *
 * Ported from `_wip-manifest-trackers/tracker-base/dashboard-base.js` in the vault.
 * Accepts all dependencies via constructor injection instead of customJS globals.
 *
 * The dashboard owns NO render logic of its own — it is a declared composition.
 * It builds the shared `ctx` ONCE (one cached vault scan for the tag, shared by
 * every widget), then renders each widget entry. Each widget call is wrapped in
 * try/catch so one failing widget cannot blank the whole dashboard.
 *
 * British English throughout.
 *
 * Usage:
 *   const dashboard = new TrackerDashboard({
 *     widgetRegistry,
 *     fileClassReader,
 *     trackerSchema,
 *     trackerQueries,
 *     trackerDates,
 *     configStore,    // optional — for ConfigEditorWidget
 *     settingsStore,  // optional — for SettingsEditorWidget
 *     fsAdapter,      // optional — for widget file writes
 *     obsAdapter,     // optional — for widget notifications
 *   });
 *   dashboard.render(container, {
 *     fileClass: "🚬 Nicotine Log",
 *     widgets: ["today", { widget: "recent", days: 14 }]
 *   });
 *
 * @module
 */

export class TrackerDashboard {
  /**
   * @param {Object} opts
   * @param {Object} opts.widgetRegistry — WidgetRegistry instance
   * @param {Object} opts.fileClassReader — FileClassReader instance
   * @param {Object} opts.trackerSchema — TrackerSchema instance
   * @param {Object} opts.trackerQueries — TrackerQueries instance (for safePagesByTag)
   * @param {Object} opts.trackerDates — TrackerDates instance
   * @param {Object} [opts.configStore] — ConfigStore instance (optional)
   * @param {Object} [opts.settingsStore] — SettingsStore instance (optional)
   * @param {Object} [opts.fsAdapter] — FileSystemAdapter instance (optional)
   * @param {Object} [opts.obsAdapter] — ObsidianAdapter instance (optional)
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object} */
    this._registry = opts.widgetRegistry;
    /** @type {Object} */
    this._reader = opts.fileClassReader;
    /** @type {Object} */
    this._schema = opts.trackerSchema;
    /** @type {Object} */
    this._queries = opts.trackerQueries;
    /** @type {Object} */
    this._td = opts.trackerDates;
    /** @type {Object|undefined} */
    this._cfgStore = opts.configStore;
    /** @type {Object|undefined} */
    this._setStore = opts.settingsStore;
    /** @type {Object|undefined} */
    this._fs = opts.fsAdapter;
    /** @type {Object|undefined} */
    this._obs = opts.obsAdapter;
  }

  /**
   * Render the full dashboard into a container.
   *
   * @param {HTMLElement} container
   * @param {Object} spec
   * @param {string} spec.fileClass — FileClass name
   * @param {Array} [spec.widgets] — ordered widget entries
   */
  async render(container, spec) {
    spec = spec || {};
    const fc = spec.fileClass;
    const widgets = Array.isArray(spec.widgets) ? spec.widgets : [];
    if (!fc) {
      this._renderError(container, "TrackerDashboard: no fileClass supplied.");
      return;
    }

    const ctx = this._buildContext(fc);

    for (const entry of widgets) {
      await this._renderWidget(container, entry, ctx);
    }
  }

  // ─── Shared context (built once) ───────────────────────────────────────

  /**
   * Resolve the tracker's tag, fetch pages, and assemble the read-only ctx.
   * @param {string} fileClassName
   * @returns {Object}
   */
  _buildContext(fileClassName) {
    const tag = this._reader ? this._reader.tagFor(fileClassName) : null;
    const tagWithHash = tag ? `#${tag}` : "";
    const pages = tag && this._queries ? this._queries.safePagesByTag(tagWithHash) : [];

    const cfg = (this._schema && this._schema.config && this._schema.config()[tag]) || {};

    return {
      fileClass: fileClassName,
      tag,
      pages,
      todayISO: this._localISO(Date.now()),
      manifest: this._reader ? this._reader.tracker(fileClassName) : {},
      label: cfg.label || tag || fileClassName,
      trackerDates: this._td || null,
      icon: cfg.icon || "",
      // Pass stores and adapters through for widgets that need them
      configStore: this._cfgStore || null,
      settingsStore: this._setStore || null,
      fsAdapter: this._fs || null,
      obsAdapter: this._obs || null,
    };
  }

  // ─── Per-widget dispatch ───────────────────────────────────────────────

  /**
   * Render a single widget entry, wrapped in try/catch.
   * @param {HTMLElement} root
   * @param {*} entry
   * @param {Object} ctx
   */
  async _renderWidget(root, entry, ctx) {
    try {
      if (typeof entry === "function") {
        await entry(root, ctx);
        return;
      }

      if (typeof entry === "string") {
        await this._renderNamed(root, entry, ctx, {});
        return;
      }

      if (entry && typeof entry === "object" && entry.widget) {
        const { widget, ...params } = entry;
        await this._renderNamed(root, widget, ctx, params);
        return;
      }

      console.warn("[TrackerDashboard] unrecognised widget entry:", entry);
    } catch (err) {
      console.error("[TrackerDashboard] widget failed:", entry, err);
      this._renderWidgetError(root, entry, err);
    }
  }

  /**
   * Resolve a named widget via the registry and render it.
   * @param {HTMLElement} root
   * @param {string} name
   * @param {Object} ctx
   * @param {Object} params
   */
  async _renderNamed(root, name, ctx, params) {
    const widget = this._registry ? this._registry.get(name) : null;
    if (!widget) {
      this._renderWidgetSkipped(root, name);
      return;
    }
    const nameParam = this._registry ? this._registry.paramOf(name) : null;
    const callCtx = nameParam
      ? Object.assign({}, ctx, params, { param: nameParam })
      : Object.assign({}, ctx, params);
    const instance = new widget();
    if (typeof instance.render === "function") {
      await instance.render(root, callCtx);
    }
  }

  /**
   * @param {number} ms
   * @returns {string}
   */
  _localISO(ms) {
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  // ─── Error / skip surfaces ─────────────────────────────────────────────

  /**
   * @param {HTMLElement} container
   * @param {string} message
   */
  _renderError(container, message) {
    const el = document.createElement("div");
    el.style.cssText = "padding: 8px; border-left: 3px solid var(--text-error); opacity: 0.85;";
    el.textContent = message;
    container.appendChild(el);
    console.warn("[TrackerDashboard]", message);
  }

  /**
   * @param {HTMLElement} root
   * @param {*} entry
   * @param {Error} err
   */
  _renderWidgetError(root, entry, err) {
    const el = document.createElement("div");
    el.style.cssText = "margin: 6px 0; padding: 6px 8px; border-left: 3px solid var(--text-error); font-size: 0.85em; opacity: 0.8;";
    const label = (entry && entry.widget) || (typeof entry === "string" ? entry : "widget");
    el.textContent = `\u26A0 ${label} failed: ${err && err.message ? err.message : err}`;
    root.appendChild(el);
  }

  /**
   * @param {HTMLElement} root
   * @param {string} name
   */
  _renderWidgetSkipped(root, name) {
    const el = document.createElement("div");
    el.style.cssText = "margin: 6px 0; font-size: 0.85em; opacity: 0.5;";
    el.textContent = `(widget "${name}" not available yet)`;
    root.appendChild(el);
  }
}
