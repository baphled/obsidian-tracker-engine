// @ts-check
/**
 * CannabisCapWidget — monthly cannabis consumption vs cap widget.
 *
 * Extracted from TrackerWidgets.renderCannabisCapWidget().
 * Accepts adapter(s) plus atom instances for testability.
 * Renders compact (pre-formatted text bars) or detailed (paragraph) view.
 *
 * Usage:
 *   import { CannabisCapWidget } from '../widgets/CannabisCapWidget.js';
 *   const widget = new CannabisCapWidget({ dvAdapter, dates });
 *   await widget.render(container, "compact");
 *
 * @module
 */

export class CannabisCapWidget {
  /**
   * @param {Object} opts
   * @param {Object} opts.dvAdapter — DataviewAdapter instance
   * @param {Object} opts.dates — TrackerDates instance (or mock with todayISO/pageDateISO)
   * @param {Object} [opts.derive] — optional TrackerDerive instance (for projectMonthEnd)
   * @param {Object} [opts.settings] — optional SettingsStore (for cap overrides)
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object} */
    this._dv = opts.dvAdapter;
    /** @type {Object} */
    this._dates = opts.dates;
    /** @type {Object|null} */
    this._derive = opts.derive || null;
    /** @type {Object|null} */
    this._settings = opts.settings || null;

    // Caps — from SettingsStore if available, else hardcoded defaults.
    this.CANNABIS_MONTHLY_CAP_OIL_ML = 30;
    this.CANNABIS_MONTHLY_CAP_FLOWER_G = 60;
    this.CANNABIS_OIL_PRICE_PER_ML = 3.99;
    this.CANNABIS_FLOWER_PRICE_PER_G = 7.99;
  }

  /** Apply settings overrides if SettingsStore is available and initialised. */
  _applySettings() {
    if (this._settings && this._settings.initialized) {
      const oilCap = this._settings.get("cannabis_oil_cap_ml");
      if (oilCap !== null) this.CANNABIS_MONTHLY_CAP_OIL_ML = oilCap;
      const flowerCap = this._settings.get("cannabis_flower_cap_g");
      if (flowerCap !== null) this.CANNABIS_MONTHLY_CAP_FLOWER_G = flowerCap;
      const oilPrice = this._settings.get("cannabis_oil_price_per_ml");
      if (oilPrice !== null) this.CANNABIS_OIL_PRICE_PER_ML = oilPrice;
      const flowerPrice = this._settings.get("cannabis_flower_price_per_g");
      if (flowerPrice !== null) this.CANNABIS_FLOWER_PRICE_PER_G = flowerPrice;
    }
  }

  /**
   * Render the cap widget.
   * @param {HTMLElement} container — DOM element to render into
   * @param {"compact"|"detailed"|"home-line"} [mode] display mode.
   *   "home-line" renders the single-line summary used by the Home check-in
   *   (Home.md section 3): "🌿 Cannabis: X/cap ml · Y/cap g · last dose: …".
   */
  async render(container, mode) {
    mode = mode || "compact";
    this._hydrateFromRenderContext(mode);
    this._applySettings();

    if (!this._canQueryPages()) {
      this._renderUnavailable(container);
      return;
    }

    const today = this._dates.todayISO();
    const monthPrefix = today.slice(0, 7);

    // Query cannabis dose log entries for this month.
    const allPages = this._dv.pages("#type/cannabis-dose-log");
    const pages = allPages.filter((p) => {
      const d = this._dates.pageDateISO(p);
      return d && d.startsWith(monthPrefix);
    });

    let oilMl = 0;
    let flowerG = 0;
    for (const p of pages) {
      if (p.route === "oil" && typeof p.amount_ml === "number") oilMl += p.amount_ml;
      // Use TrackerDerive.cannabisCapContribution if available
      flowerG += this._derive && typeof this._derive.cannabisCapContribution === "function"
        ? this._derive.cannabisCapContribution(p)
        : (p.route !== "oil" && typeof p.amount_g === "number" ? p.amount_g : 0);
    }

    const oilCap = this.CANNABIS_MONTHLY_CAP_OIL_ML;
    const flowerCap = this.CANNABIS_MONTHLY_CAP_FLOWER_G;
    const oilPct = oilCap > 0 ? (oilMl / oilCap) * 100 : 0;
    const flowerPct = flowerCap > 0 ? (flowerG / flowerCap) * 100 : 0;

    if (mode === "home-line") {
      // Home.md section 3 one-liner: month-to-date sums vs caps + last dose.
      // lastDose is derived from ALL dose pages (not just this month's), so a
      // dose earlier in the month still reads as "today"/"yesterday"/"Nd ago".
      const lastDoseInfo = this._dates.lastDayInfo
        ? this._dates.lastDayInfo(allPages) : { days: null };
      const lastLabel = this._dates.lastLabel
        ? this._dates.lastLabel(lastDoseInfo) : "—";
      const card = document.createElement("div");
      card.style.cssText = "margin: 8px 0; padding: 10px 14px; border-radius: 6px; background: var(--background-secondary); border-left: 3px solid #5a8a3e;";
      card.textContent = `🌿 Cannabis: ${oilMl.toFixed(1)}/${oilCap}ml · ${flowerG.toFixed(1)}/${flowerCap}g · last dose: ${lastLabel}`;
      container.appendChild(card);
      return;
    }

    if (mode === "compact") {
      const oilCost = oilMl * this.CANNABIS_OIL_PRICE_PER_ML;
      const flowerCost = flowerG * this.CANNABIS_FLOWER_PRICE_PER_G;
      const oilCapCost = oilCap * this.CANNABIS_OIL_PRICE_PER_ML;
      const flowerCapCost = flowerCap * this.CANNABIS_FLOWER_PRICE_PER_G;
      const pre = document.createElement("pre");
      pre.style.cssText = "margin: 0 0 8px 0; padding: 8px 10px; background: var(--background-primary); border-radius: 4px; font-family: var(--font-monospace, monospace); font-size: 0.9em; white-space: pre; overflow-x: auto;";
      pre.textContent =
        `📅 Oil:      ${this._progressBar(oilMl, oilCap)}  ${oilMl.toFixed(1)}/${oilCap} ml · £${oilCost.toFixed(2)}/£${oilCapCost.toFixed(2)} this month\n`
        + `📅 Flower:   ${this._progressBar(flowerG, flowerCap)}  ${flowerG.toFixed(1)}/${flowerCap} g · £${flowerCost.toFixed(2)}/£${flowerCapCost.toFixed(2)} this month`;
      container.appendChild(pre);
      return;
    }

    // "detailed" mode
    const flowerRed = flowerPct > 90;
    const oilRed = oilPct > 90;
    const flowerLine = `**Flower this month**: ${flowerG.toFixed(2)} g / ${flowerCap} g (${flowerPct.toFixed(0)}%)`;
    const oilLine = `**Oil this month**: ${oilMl.toFixed(1)} ml / ${oilCap} ml (${oilPct.toFixed(0)}%)`;
    const projLine = (used, cap, unit) => {
      const proj = this._derive && typeof this._derive.projectMonthEnd === "function"
        ? this._derive.projectMonthEnd(used, today)
        : null;
      if (!proj) return null;
      const overFlag = proj.projected > cap ? " 🔴" : "";
      return `_↗ At this pace ~${proj.projected.toFixed(proj.projected < 10 ? 2 : 1)} ${unit} by month-end (cap ${cap})._${overFlag}`;
    };
    const flowerProj = projLine(flowerG, flowerCap, "g");
    const oilProj = projLine(oilMl, oilCap, "ml");

    // Render as plain DOM paragraphs.
    const strip = (s) => s.replace(/[*_]/g, "");
    const addPara = (text, red) => {
      const p = document.createElement("p");
      p.textContent = (red ? "🔴 " : "") + strip(text);
      container.appendChild(p);
    };
    addPara(flowerLine, flowerRed);
    if (flowerProj) { const p = document.createElement("p"); p.textContent = strip(flowerProj); container.appendChild(p); }
    addPara(oilLine, oilRed);
    if (oilProj) { const p = document.createElement("p"); p.textContent = strip(oilProj); container.appendChild(p); }
  }

  /**
   * 10-cell text progress bar.
   * @param {number} value
   * @param {number} cap
   * @returns {string}
   */
  _progressBar(value, cap) {
    const cells = 10;
    const filled = cap > 0 ? Math.min(cells, Math.round((value / cap) * cells)) : 0;
    return "█".repeat(filled) + "░".repeat(cells - filled);
  }

  /**
   * Support TrackerDashboard/WidgetPreset construction, where widgets are
   * instantiated without constructor arguments and receive shared dependencies
   * through render context instead.
   * @param {*} mode
   */
  _hydrateFromRenderContext(mode) {
    if (!mode || typeof mode !== "object") return;
    if (!this._dv && mode.dvAdapter) this._dv = mode.dvAdapter;
    if (!this._dates && mode.trackerDates) this._dates = mode.trackerDates;
    if (!this._settings && mode.settingsStore) this._settings = mode.settingsStore;
  }

  /** @returns {boolean} */
  _canQueryPages() {
    return Boolean(
      this._dv && typeof this._dv.pages === "function"
      && this._dates && typeof this._dates.todayISO === "function"
      && typeof this._dates.pageDateISO === "function",
    );
  }

  /** @param {HTMLElement} container */
  _renderUnavailable(container) {
    console.warn('[CannabisCapWidget] Dataview adapter unavailable; rendering empty cannabis cap state.');
    const el = document.createElement("div");
    el.style.cssText = "margin: 6px 0; opacity: 0.65; font-size: 0.85em; font-style: italic;";
    el.textContent = "⚠ Cannabis unavailable: Dataview adapter unavailable";
    container.appendChild(el);
  }
}
