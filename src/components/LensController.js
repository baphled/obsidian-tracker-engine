// @ts-check
/**
 * LensController — Pattern E tab-bar controller for segmented dashboards.
 *
 * Manages a chip bar of tabs ("lenses") and a body container where exactly ONE
 * lens is mounted at a time. Switching chips unmounts the previous lens (freeing
 * its DOM + Chart.js canvases for GC) and mounts the new one.
 *
 * Two registration styles are supported:
 *   - Legacy: `register(key, label, buildFn)` — async build function receiving
 *     a body element. Stored as `{ label, build }`.
 *   - Factory: `registerLens(name, { mount, unmount })` — a lens factory whose
 *     `mount(host, opts)` receives a switch-context (e.g. `{ dateISO }`) and
 *     whose `unmount()` is called before the body is cleared. Chip labels are
 *     resolved via the injected i18n (`widget.lensController.chip_<name>`).
 *
 * Robustness:
 *   - Per-lens `mount` runs inside try/catch. A throwing lens renders a
 *     one-line i18n error message and does NOT crash the controller; other
 *     chips remain clickable.
 *   - `jumpToDay(dateISO)` switches to the Day lens (cross-lens navigation),
 *     forwarding the date to the lens `mount` context.
 *
 * Deep-linking: a global variable (`window.__powerExploreLens` by default) can
 * be set before the controller mounts to pre-select a lens (string name). After
 * mount, the controller publishes itself via `deepLinkHook` (default writes
 * `window.__powerExploreLens = <controller>`) so external code can drive
 * `switchTo` / `jumpToDay`.
 *
 * Constructor injection: accepts `opts.rootEl`, `opts.i18n`, `opts.deepLinkKey`,
 * and `opts.deepLinkHook`. i18n is optional (legacy callers omit it); when
 * absent, labels fall back to the explicit label / capitalised name.
 *
 * British English throughout.
 * @module
 */

export class LensController {
  /**
   * @param {Object} [opts]
   * @param {HTMLElement} [opts.rootEl] — parent element to attach into
   * @param {Object} [opts.i18n] — LocalisationAdapter-like (`t(key, params?)`)
   * @param {string} [opts.deepLinkKey] — global variable name for deep-linking
   * @param {function(LensController): void} [opts.deepLinkHook] — publish hook
   *   invoked after mount; defaults to writing `window[__deepLinkKey] = this`
   * @param {string} [opts.dayLensName] — lens name used by `jumpToDay`
   */
  constructor(opts = {}) {
    /** @type {HTMLElement|Object|null} */
    this._root = opts.rootEl || null;
    /** @type {Object|null} */
    this._i18n = opts.i18n || null;
    /** @type {string} */
    this._deepLinkKey = opts.deepLinkKey || '__powerExploreLens';
    /** @type {function(LensController): void|null} */
    this._deepLinkHook =
      typeof opts.deepLinkHook === 'function' ? opts.deepLinkHook : null;
    /** @type {string} */
    this._dayLensName = opts.dayLensName || 'day';
    /** @type {Map<string, Object>} */
    this._lenses = new Map();
    /** @type {string[]} */
    this._order = [];
    /** @type {string|null} */
    this._activeKey = null;
    /** @type {Map<string, Object>} */
    this._chips = new Map();
    /** @type {Object|null} */
    this._bodyEl = null;
    /** @type {Object|null} */
    this._chipBarEl = null;
  }

  /**
   * Register a lens (legacy style) with a unique key, display label, and an
   * async build function.
   *
   * @param {string} key — unique lens identifier
   * @param {string} label — display text for the chip button
   * @param {function(Object): (void|Promise<void>)} buildFn — renderer
   *   receiving a body element
   * @returns {void}
   */
  register(key, label, buildFn) {
    this._lenses.set(key, { label, build: buildFn });
    this._order.push(key);
  }

  /**
   * Register a lens factory (enhanced style). The chip label is resolved via
   * the injected i18n (`widget.lensController.chip_<name>`), falling back to a
   * capitalised name when i18n is absent.
   *
   * @param {string} name — unique lens identifier
   * @param {Object} factory
   * @param {function(Object, Object=): (void|Promise<void>)} factory.mount —
   *   renderer receiving `(host, ctx)` where ctx may carry `{ dateISO }`
   * @param {function(): void} [factory.unmount] — optional cleanup callback
   * @returns {void}
   */
  registerLens(name, { mount, unmount } = {}) {
    if (typeof mount !== 'function') {
      throw new Error(`registerLens requires a mount function for "${name}"`);
    }
    const label = this._resolveChipLabel(name);
    if (!this._lenses.has(name)) {
      this._order.push(name);
    }
    this._lenses.set(name, { label, mount, unmount });
  }

  /**
   * Mount the chip bar and body into the root element, then activate the
   * initial lens (deep-linked if available, otherwise the first registered),
   * and publish the deep-link hook.
   *
   * @param {HTMLElement|Object} [rootEl] — optional root override
   * @returns {Promise<void>}
   */
  async mount(rootEl) {
    if (rootEl) {
      this._root = rootEl;
    }

    this._chipBarEl = this._root.createEl('div');
    this._chipBarEl.style.cssText =
      'display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap;';

    this._bodyEl = this._root.createEl('div');

    for (const key of this._order) {
      const lens = this._lenses.get(key);
      const btn = this._chipBarEl.createEl('button', { text: lens.label });
      this._chips.set(key, btn);
      this._styleChip(key, false);
      btn.onclick = () => { void this.switchTo(key); };
    }

    let initialKey = this._order[0];
    const requested =
      typeof window !== 'undefined' ? window[this._deepLinkKey] : undefined;
    if (typeof requested === 'string' && this._lenses.has(requested)) {
      initialKey = requested;
    }
    if (typeof window !== 'undefined') {
      window[this._deepLinkKey] = null;
    }

    await this.switchTo(initialKey);

    this._runDeepLinkHook();
  }

  /**
   * Switch to a different lens by name. Unmounts the current lens (calling its
   * `unmount` then clearing the body for GC), styles exactly one chip active,
   * and mounts the new lens inside a per-lens try/catch.
   *
   * @param {string} name — lens name to activate
   * @param {Object} [opts]
   * @param {string} [opts.dateISO] — optional date forwarded to the lens mount
   * @returns {Promise<void>}
   */
  async switchTo(name, opts = {}) {
    if (!this._lenses.has(name)) {
      return;
    }

    const prev = this._activeKey;
    if (prev) {
      const prevEntry = this._lenses.get(prev);
      if (prevEntry && typeof prevEntry.unmount === 'function') {
        try {
          prevEntry.unmount();
        } catch (err) {
          console.error(`[LensController] unmount "${prev}" failed:`, err);
        }
      }
    }

    this._activeKey = name;

    for (const k of this._order) {
      this._styleChip(k, k === name);
    }

    this._bodyEl.empty();
    const host = this._bodyEl.createEl('div');

    const entry = this._lenses.get(name);
    try {
      await this._invokeMount(entry, host, opts);
    } catch (err) {
      console.error(`[LensController] lens "${name}" failed:`, err);
      const errEl = host.createEl('div');
      errEl.textContent = this._renderError(name, err);
      errEl.style.cssText =
        'opacity: 0.8; font-style: italic; color: var(--text-error);';
    }
  }

  /**
   * Cross-lens navigation: switch to the Day lens with the given date.
   *
   * @param {string} dateISO — LOCAL-frame YYYY-MM-DD forwarded to the lens mount
   * @returns {Promise<void>}
   */
  jumpToDay(dateISO) {
    return this.switchTo(this._dayLensName, { dateISO });
  }

  /**
   * Invoke a lens entry's renderer, supporting both legacy `build` and the
   * enhanced `mount` factory styles.
   *
   * @param {Object} entry — lens entry (`{ build }` or `{ mount }`)
   * @param {Object} host — body host element
   * @param {Object} opts — switch context (e.g. `{ dateISO }`)
   * @returns {void|Promise<void>}
   * @private
   */
  _invokeMount(entry, host, opts) {
    if (entry && typeof entry.build === 'function') {
      return entry.build(host);
    }
    if (entry && typeof entry.mount === 'function') {
      return entry.mount(host, opts);
    }
    return undefined;
  }

  /**
   * Publish the controller via the deep-link hook. When no hook is supplied,
   * writes `window[__publishKey] = this` (default `__powerExploreLens`) so
   * external code can drive `switchTo` / `jumpToDay`. The publish destination
   * is intentionally distinct from the request `deepLinkKey`.
   *
   * @private
   * @returns {void}
   */
  _runDeepLinkHook() {
    try {
      if (this._deepLinkHook) {
        this._deepLinkHook(this);
      } else if (typeof window !== 'undefined') {
        window.__powerExploreLens = this;
      }
    } catch (err) {
      console.error('[LensController] deep-link hook failed:', err);
    }
  }

  /**
   * Resolve a chip label for a lens name via i18n, falling back to a
   * capitalised name.
   *
   * @private
   * @param {string} name
   * @returns {string}
   */
  _resolveChipLabel(name) {
    const fallback =
      name.charAt(0).toUpperCase() + name.slice(1);
    if (this._i18n && typeof this._i18n.t === 'function') {
      try {
        const resolved = this._i18n.t(`widget.lensController.chip_${name}`);
        return resolved || fallback;
      } catch (_) {
        return fallback;
      }
    }
    return fallback;
  }

  /**
   * Render an error message for a failed lens mount via i18n.
   *
   * @private
   * @param {string} name
   * @param {unknown} err
   * @returns {string}
   */
  _renderError(name, err) {
    if (this._i18n && typeof this._i18n.t === 'function') {
      try {
        return this._i18n.t('widget.lensController.error_message', { name });
      } catch (_) {
        /* fall through */
      }
    }
    return `⚠ ${name} unavailable`;
  }

  /**
   * Apply active or inactive chip styles.
   *
   * @param {string} key — lens key whose chip to style
   * @param {boolean} active — whether the chip is active
   * @returns {void}
   * @private
   */
  _styleChip(key, active) {
    const btn = this._chips.get(key);
    if (!btn) return;

    const base =
      'cursor: pointer; padding: 4px 14px; border-radius: 14px; font-size: 0.95em; border: 1px solid var(--background-modifier-border); ';

    btn.style.cssText = active
      ? base +
        'background: var(--interactive-accent); color: var(--text-on-accent); font-weight: 600;'
      : base +
        'background: var(--background-secondary); color: var(--text-normal);';
  }
}
