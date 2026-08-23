// @ts-check
/**
 * InventoryWidget — prescription stock overview: ordered vs consumed →
 * remaining, daily burn rate, days of cover, re-order flags, and
 * allowance-month order tot
als.
 *
 * Uses `TrackerDerive.cannabisRemainingByProduct()` which sources from the
 * maintained prescription list, prescription order log, and cannabis dose log.
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * @module
 */

import { TAGS } from "../constants/tags.js";

export class InventoryWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.derive - TrackerDerive-like (has cannabisRemainingByProduct)
   * @param {Object} deps.dates - TrackerDates-like (has todayISO)
   * @param {Object} [deps.i18n] - Localisation adapter
   */
  constructor(deps) {
    if (!deps || !deps.derive) throw new Error('InventoryWidget requires derive');
    if (!deps || !deps.dates) throw new Error('InventoryWidget requires dates');
    /** @private */ this._derive = deps.derive;
    /** @private */ this._dates = deps.dates;
    /** @private */ this._i18n = deps.i18n || null;
  }

  /**
   * Calculate the current allowance period.
   *
   * The allowance month runs from the 24th of month N to the 23rd of month
   * N+1.  If today is the 24th or later, the current period started on the
   * 24th of this month.  If today is the 1st–23rd, the current period started
   * on the 24th of the previous month.
   *
   * @param {string} todayISO - "YYYY-MM-DD"
   * @returns {{ start: string, end: string, label: string }}
   */
  _allowancePeriod(todayISO) {
    const m = todayISO.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) {
      return { start: todayISO, end: todayISO, label: todayISO };
    }
    const year = parseInt(m[1], 10);
    const month = parseInt(m[2], 10);
    const day = parseInt(m[3], 10);

    let startYear, startMonth, endYear, endMonth;

    if (day >= 24) {
      startYear = year;
      startMonth = month;
      if (month === 12) {
        endYear = year + 1;
        endMonth = 1;
      } else {
        endYear = year;
        endMonth = month + 1;
      }
    } else {
      if (month === 1) {
        startYear = year - 1;
        startMonth = 12;
      } else {
        startYear = year;
        startMonth = month - 1;
      }
      endYear = year;
      endMonth = month;
    }

    const pad = (n) => String(n).padStart(2, "0");
    const start = `${startYear}-${pad(startMonth)}-24`;
    const end = `${endYear}-${pad(endMonth)}-23`;

    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    const label = `24 ${months[startMonth - 1]} → 23 ${months[endMonth - 1]}`;

    return { start, end, label };
  }

  /**
   * Render the inventory board.
   * @param {Object} dv - Dataview API (passed through to derive)
   * @param {HTMLElement} container - DOM element to render into
   * @param {Object} [opts] - Options
   * @param {Object} [opts.i18n] - i18n adapter (overrides constructor one)
   */
  async render(dv, container, opts) {
    const ctx = opts || {};
    const t = (ctx.i18n || this._i18n).t.bind(ctx.i18n || this._i18n);

    const td = this._dates;
    const derive = this._derive;

    /**
     * Format a number to given decimal places or return "—" for non-finite.
     * @param {number|null|undefined} n
     * @param {number} digits
     * @returns {string}
     */
    const fmtNum = (n, digits) => {
      if (n === null || n === undefined || !Number.isFinite(n)) return "—";
      return n.toFixed(digits);
    };

    /**
     * Build a small labelled chip span.
     * @param {string} label
     * @param {string} value
     * @param {string} [extraStyle]
     * @returns {HTMLElement}
     */
    const chip = (label, value, extraStyle) => {
      const c = document.createElement("span");
      c.style.cssText = `padding: 2px 6px; border-radius: 3px; background: var(--background-modifier-border);${extraStyle || ""}`;
      c.textContent = `${label}: ${value}`;
      return c;
    };

    let snapshot;
    try {
      snapshot = derive.cannabisRemainingByProduct(dv, td.todayISO());
    } catch (err) {
      console.error("[inventory] cannabisRemainingByProduct failed:", err);
      const div = document.createElement("div");
      div.style.cssText = "margin: 8px 0; padding: 8px 12px; border-radius: 6px; background: var(--background-secondary); border-left: 3px solid var(--text-muted); font-size: 0.9em; opacity: 0.7; font-style: italic;";
      div.textContent = t('inventory.unavailable');
      container.appendChild(div);
      return;
    }

    if (!snapshot || snapshot.size === 0) {
      const div = document.createElement("div");
      div.style.cssText = "margin: 8px 0; padding: 8px 12px; border-radius: 6px; background: var(--background-secondary); border-left: 3px solid var(--text-muted); font-size: 0.9em; opacity: 0.7; font-style: italic;";
      div.textContent = t('inventory.no_products');
      container.appendChild(div);
      return;
    }

    const root = document.createElement("div");
    root.style.cssText = "margin: 8px 0; padding: 8px 12px; border-radius: 6px; background: var(--background-secondary); border-left: 3px solid var(--color-orange);";

    const head = document.createElement("div");
    head.style.cssText = "font-weight: 600; margin-bottom: 8px; font-size: 0.9em;";
    head.textContent = t('inventory.heading');
    root.appendChild(head);

    for (const [product, info] of snapshot.entries()) {
      const card = document.createElement("div");
      card.style.cssText = "margin: 4px 0; padding: 6px 8px; border-radius: 4px; background: var(--background-primary); font-size: 0.85em;";

      const nameRow = document.createElement("div");
      nameRow.style.cssText = "display: flex; align-items: center; gap: 6px; margin-bottom: 4px;";
      const nameEl = document.createElement("span");
      nameEl.style.cssText = "font-weight: 500;";
      nameEl.textContent = product;
      nameRow.appendChild(nameEl);

      if (info.status === "deferred") {
        const badge = document.createElement("span");
        badge.style.cssText = "font-size: 0.75em; padding: 1px 5px; border-radius: 3px; background: var(--background-modifier-border); color: var(--text-muted);";
        badge.textContent = t('inventory.status_deferred');
        nameRow.appendChild(badge);
      }
      if (info.reorder) {
        const badge = document.createElement("span");
        badge.style.cssText = "font-size: 0.75em; padding: 1px 5px; border-radius: 3px; background: #e74c3c; color: #fff;";
        badge.textContent = t('inventory.reorder_badge');
        nameRow.appendChild(badge);
      }
      if (info.stockSource === 'manual') {
        const badge = document.createElement('span');
        badge.style.cssText = "font-size: 0.75em; padding: 1px 5px; border-radius: 3px; background: var(--background-modifier-border); color: var(--text-muted);";
        badge.textContent = 'manual';
        nameRow.appendChild(badge);
      }
      if (info.stockSource === 'override') {
        const badge = document.createElement('span');
        badge.style.cssText = "font-size: 0.75em; padding: 1px 5px; border-radius: 3px; background: var(--background-modifier-border); color: var(--color-green);";
        badge.textContent = 'stock count';
        nameRow.appendChild(badge);
      }
      card.appendChild(nameRow);

      // ── Product metadata row (strain, cannabinoids, producer) ──
      const hasMeta = info.productStrain || info.productThc != null || info.productCbd != null
        || info.productCbg != null || info.productProducer;
      if (hasMeta) {
        const metaRow = document.createElement("div");
        metaRow.style.cssText = "display: flex; flex-wrap: wrap; gap: 6px; font-size: 0.8em; margin-bottom: 4px; opacity: 0.85;";

        if (info.productStrain) {
          const s = document.createElement("span");
          s.style.cssText = "padding: 1px 5px; border-radius: 3px; background: var(--background-modifier-border);";
          s.textContent = info.productStrain;
          metaRow.appendChild(s);
        }

        const pct = [];
        if (info.productThc != null) pct.push(`THC ${info.productThc}%`);
        if (info.productCbd != null) pct.push(`CBD ${info.productCbd}%`);
        if (info.productCbg != null) pct.push(`CBG ${info.productCbg}%`);
        if (pct.length) {
          const c = document.createElement("span");
          c.style.cssText = "padding: 1px 5px; border-radius: 3px; background: var(--background-modifier-border);";
          c.textContent = pct.join(" · ");
          metaRow.appendChild(c);
        }

        if (info.productProducer) {
          const p = document.createElement("span");
          p.style.cssText = "padding: 1px 5px; border-radius: 3px; background: var(--background-modifier-border);";
          p.textContent = info.productProducer;
          metaRow.appendChild(p);
        }

        card.appendChild(metaRow);
      }

      const metrics = document.createElement("div");
      metrics.style.cssText = "display: flex; flex-wrap: wrap; gap: 8px; font-size: 0.9em;";

      const unit = info.unit;
      /** Flower gram amounts are 0.05–0.24g — 2dp needed; oil ml are 0.5+ — 1dp suffices. */
      const prec = unit === "g" ? 2 : 1;

      const orderedVal = unit === "ml" ? info.orderedMl : info.orderedG;
      const consumedVal = unit === "ml" ? info.consumedMl : info.consumedG;
      const remainingVal = info.remaining;
      const floor = info.floor;
      const remainingBelowFloor = remainingVal <= floor && info.status === "active" && info.ordered;

      metrics.appendChild(chip(t('inventory.ordered'), fmtNum(orderedVal, prec) + unit));

      const consumedEl = chip(t('inventory.consumed'), fmtNum(consumedVal, prec) + unit);
      metrics.appendChild(consumedEl);

      const remainingStyle = remainingBelowFloor
        ? " color: #e74c3c; font-weight: 600;"
        : "";
      metrics.appendChild(chip(t('inventory.remaining'), fmtNum(remainingVal, prec) + unit, remainingStyle));

      if (info.stockSource === 'manual') {
        metrics.appendChild(chip('source', 'manual'));
      }
      if (info.stockSource === 'override') {
        metrics.appendChild(chip('source', 'override'));
      }

      const burnStr = info.dailyBurn > 0
        ? fmtNum(info.dailyBurn, 2) + unit + "/d"
        : "—";
      metrics.appendChild(chip(t('inventory.burn_rate'), burnStr));

      const daysStr = Number.isFinite(info.daysCover) && info.daysCover < 1e9
        ? fmtNum(info.daysCover, 0) + t('inventory.days_unit')
        : "—";
      const daysStyle = info.daysCover < 7 && info.status === "active" && info.ordered
        ? " color: #e67e22; font-weight: 600;"
        : "";
      metrics.appendChild(chip(t('inventory.days_cover'), daysStr, daysStyle));

      card.appendChild(metrics);
      root.appendChild(card);
    }

    // ── Combined flower summary ──
    const flowerEntries = [...snapshot.entries()].filter(
      ([, info]) => info.type === "flower" && info.status === "active" && info.ordered
    );
    if (flowerEntries.length > 1) {
      let totalRemaining = 0;
      let totalBurn = 0;
      for (const [, info] of flowerEntries) {
        totalRemaining += info.remaining;
        if (info.dailyBurn > 0) totalBurn += info.dailyBurn;
      }

      const sep = document.createElement("hr");
      sep.style.cssText = "margin: 8px 0; border: none; border-top: 1px solid var(--background-modifier-border);";
      root.appendChild(sep);

      const summaryCard = document.createElement("div");
      summaryCard.style.cssText = "margin: 4px 0; padding: 6px 8px; border-radius: 4px; background: var(--background-primary); font-size: 0.85em; border-left: 3px solid var(--color-green);";

      const summaryTitle = document.createElement("div");
      summaryTitle.style.cssText = "font-weight: 600; margin-bottom: 4px; font-size: 0.9em;";
      summaryTitle.textContent = t('inventory.flower_summary');
      summaryCard.appendChild(summaryTitle);

      const summaryMetrics = document.createElement("div");
      summaryMetrics.style.cssText = "display: flex; flex-wrap: wrap; gap: 8px; font-size: 0.9em;";

      summaryMetrics.appendChild(chip(t('inventory.total_remaining'), fmtNum(totalRemaining, 2) + "g"));

      const burnStr = totalBurn > 0 ? fmtNum(totalBurn, 2) + "g/d" : "—";
      summaryMetrics.appendChild(chip(t('inventory.total_burn'), burnStr));

      const daysLeft = totalBurn > 0
        ? fmtNum(totalRemaining / totalBurn, 0) + t('inventory.days_unit')
        : "—";
      const daysStyle = daysLeft !== "—" && (totalRemaining / totalBurn) < 7
        ? " color: #e67e22; font-weight: 600;"
        : "";
      summaryMetrics.appendChild(chip(t('inventory.est_days_left'), daysLeft, daysStyle));

      summaryCard.appendChild(summaryMetrics);
      root.appendChild(summaryCard);
    }

    // ── Allowance-month orders ──
    // Show total oil / flower ordered in the current allowance period (24th →
    // 23rd cycle). This uses the raw dv to query prescription-order pages.
    const period = this._allowancePeriod(td.todayISO());
    const sep2 = document.createElement("hr");
    sep2.style.cssText = "margin: 8px 0; border: none; border-top: 1px solid var(--background-modifier-border);";
    root.appendChild(sep2);

    const allowanceCard = document.createElement("div");
    allowanceCard.style.cssText = "margin: 4px 0; padding: 6px 8px; border-radius: 4px; background: var(--background-primary); font-size: 0.85em; border-left: 3px solid var(--color-blue);";

    const allowanceTitle = document.createElement("div");
    allowanceTitle.style.cssText = "font-weight: 600; margin-bottom: 4px; font-size: 0.9em;";
    allowanceTitle.textContent = t('inventory.allowance_heading');
    allowanceCard.appendChild(allowanceTitle);

    const periodLabel = document.createElement("div");
    periodLabel.style.cssText = "font-size: 0.8em; color: var(--text-muted); margin-bottom: 6px;";
    periodLabel.textContent = period.label;
    allowanceCard.appendChild(periodLabel);

    try {
      const prescriptionPages = dv.pages(TAGS.PRESCRIPTION);
      let allowanceOilMl = 0;
      let allowanceFlowerG = 0;
      for (const p of prescriptionPages) {
        const orderDate = p.order_date;
        if (typeof orderDate !== "string") continue;
        if (orderDate < period.start || orderDate > period.end) continue;
        const amount = typeof p.amount === "number" ? p.amount : 0;
        const unit = (typeof p.unit === "string" ? p.unit.trim().toLowerCase() : "");
        if (unit === "ml") allowanceOilMl += amount;
        else if (unit === "g") allowanceFlowerG += amount;
      }

      const allowanceMetrics = document.createElement("div");
      allowanceMetrics.style.cssText = "display: flex; flex-wrap: wrap; gap: 8px; font-size: 0.9em;";
      allowanceMetrics.appendChild(chip(t('inventory.allowance_oil'), fmtNum(allowanceOilMl, 1) + "ml"));
      allowanceMetrics.appendChild(chip(t('inventory.allowance_flower'), fmtNum(allowanceFlowerG, 2) + "g"));
      allowanceCard.appendChild(allowanceMetrics);
    } catch (err) {
      console.error("[inventory] allowance orders query failed:", err);
    }

    root.appendChild(allowanceCard);

    container.appendChild(root);
  }
}
