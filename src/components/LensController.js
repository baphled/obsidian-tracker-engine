// @ts-check
/**
 * LensController — Pattern E tab-bar controller for segmented dashboards.
 *
 * Manages a chip bar of tabs ("lenses") and a body container where exactly ONE
 * lens is mounted at a time. Switching chips unmounts the previous lens (freeing
 * its DOM + Chart.js canvases for GC) and mounts the new one.
 *
 * Extracted from the inline controller in `⚡ Power Dashboard · Explore.md`
 * (lines 438-501, ~64 lines of inline chip/switchTo/deep-link logic).
 *
 * Supports deep-linking: a global variable (`window.__powerExploreLens` by default)
 * can be set before the controller mounts to pre-select a lens. The controller
 * reads it once on mount, then clears it.
 *
 * Constructor injection: accepts `opts.rootEl` (HTMLElement) to attach the chip
 * bar and body. If not provided, `this._root` is null until `mount()` is called
 * with one.
 *
 * British English throughout.
 * @module
 */

export class LensController {
  /**
   * @param {Object} [opts]
   * @param {HTMLElement} [opts.rootEl] — parent element to attach into
   * @param {string} [opts.deepLinkKey] — global variable name for deep-linking
   */
  constructor(opts = {}) {
    /** @type {HTMLElement|null} */
    this._root = opts.rootEl || null;
    /** @type {string} */
    this._deepLinkKey = opts.deepLinkKey || "__powerExploreLens";
    /** @type {Map<string, { label: string, build: function(any): Promise<void> }>} */
    this._lenses = new Map();
    /** @type {string[]} */
    this._order = [];
    /** @type {string|null} */
    this._activeKey = null;
    /** @type {Map<string, HTMLButtonElement>} */
    this._chips = new Map();
    /** @type {HTMLElement|null} */
    this._bodyEl = null;
    /** @type {HTMLElement|null} */
    this._chipBarEl = null;
  }

  /**
   * Register a lens with a unique key, display label, and async build function.
   *
   * @param {string} key — unique lens identifier
   * @param {string} label — display text for the chip button
   * @param {function(any): Promise<void>} buildFn — async renderer receiving a body element
   * @returns {void}
   */
  register(key, label, buildFn) {
    this._lenses.set(key, { label, build: buildFn });
    this._order.push(key);
  }

  /**
   * Mount the chip bar and body into the root element, then activate the
   * initial lens (deep-linked if available, otherwise the first registered).
   *
   * @param {HTMLElement} [rootEl] — optional root override
   * @returns {Promise<void>}
   */
  async mount(rootEl) {
    if (rootEl) {
      this._root = rootEl;
    }

    this._chipBarEl = this._root.createEl("div");
    this._chipBarEl.style.cssText =
      "display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap;";

    this._bodyEl = this._root.createEl("div");

    for (const key of this._order) {
      const lens = this._lenses.get(key);
      const btn = this._chipBarEl.createEl("button", { text: lens.label });
      this._chips.set(key, btn);
      this._styleChip(key, false);
      btn.onclick = () => this.switchTo(key);
    }

    let initialKey = this._order[0];
    const requested = window[this._deepLinkKey];
    if (typeof requested === "string" && this._lenses.has(requested)) {
      initialKey = requested;
    }
    window[this._deepLinkKey] = null;

    await this.switchTo(initialKey);
  }

  /**
   * Switch to a different lens by key. Unmounts the current lens content
   * and builds the new one.
   *
   * @param {string} key — lens key to activate
   * @returns {Promise<void>}
   */
  async switchTo(key) {
    if (!this._lenses.has(key)) {
      return;
    }

    this._activeKey = key;

    for (const k of this._order) {
      this._styleChip(k, k === key);
    }

    this._bodyEl.empty();
    const lensEl = this._bodyEl.createEl("div");
    await this._lenses.get(key).build(lensEl);
  }

  /**
   * Apply active or inactive chip styles.
   *
   * @param {string} key — lens key whose chip to style
   * @param {boolean} active — whether the chip is active
   * @returns {void}
   */
  _styleChip(key, active) {
    const btn = this._chips.get(key);
    if (!btn) return;

    const base =
      "cursor: pointer; padding: 4px 14px; border-radius: 14px; font-size: 0.95em; border: 1px solid var(--background-modifier-border); ";

    btn.style.cssText = active
      ? base +
        "background: var(--interactive-accent); color: var(--text-on-accent); font-weight: 600;"
      : base +
        "background: var(--background-secondary); color: var(--text-normal);";
  }
}
