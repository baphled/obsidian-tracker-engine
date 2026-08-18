// @ts-check
/**
 * SpoonsOMeterWidget — renders the spoon-theory read for a day: three bars
 * (BELIEVED / MODELLED / SPENT) against the 0–12 budget, plus the divergence
 * flag when the believed estimate and the model disagree by ≥ 2 spoons.
 *
 * Constructor injection for all dependencies — no cJS() calls. Mirrors
 * CapacityReadWidget's rendering approach (DOM card, no framework deps).
 *
 * British English throughout.
 * @module
 */

export class SpoonsOMeterWidget {
  /**
    * @param {Object} deps
    * @param {Object} deps.meter - SpoonsMeter-like (has read)
    * @param {Object} [deps.dates] - TrackerDates-like (has todayISO)
   */
  constructor(deps) {
    /** @private */ this._meter = deps.meter;
    /** @private */ this._dates = deps.dates || null;
  }

  async render(dv, container, opts = {}) {
    let read;
    try {
      read = this._meter.read(dv, opts.dateISO);
    } catch (e) {
      console.warn("[spoons-o-meter] failed:", e);
      return;
    }
    if (!read) return;

    const max = 12;
    const flagged = read.divergence && read.divergence.flag;
    const accent = flagged
      ? (read.divergence.kind === "overspend-risk" ? "#c2410c" : "#1d4ed8")
      : "#15803d";
    const label = flagged
      ? (read.divergence.kind === "overspend-risk"
        ? "⚠️ Overspend risk — believed exceeds modelled"
        : "💡 Under-confidence — modelled exceeds believed")
      : "🥄 Believed and modelled agree";

    const card = document.createElement("div");
    card.style.cssText = "margin: 8px 0; padding: 10px 14px; border-radius: 6px; background: var(--background-secondary); border-left: 4px solid " + accent + ";";

    const head = document.createElement("div");
    head.style.cssText = "font-weight: 700; margin-bottom: 6px;";
    head.textContent = label;
    card.appendChild(head);

    const rows = [
      { name: "Believed", value: read.believed, colour: "#1d4ed8" },
      { name: "Modelled", value: read.modelled, colour: "#7c3aed" },
      { name: "Spent", value: read.spent, colour: "#c2410c" },
    ];
    for (const row of rows) {
      card.appendChild(this._bar(row, max));
    }

    const credit = read.restorationCredit;
    if (typeof credit === "number" && credit > 0) {
      card.appendChild(this._bar({ name: "🌱 Restored", value: credit, colour: "#16a34a" }, max));
    }

    let whyText = null;
    const delta = read.divergence.delta;
    if (flagged && delta !== null) {
      whyText = "Δ believed − modelled = " + delta + " spoons (threshold ±2)";
      if (typeof credit === "number" && credit > 0) {
        whyText += ", includes 🌱 +" + credit + " restoration credit";
      }
    }

    const debt = read.debt;
    if (debt && typeof debt.total === "number" && debt.total >= 0.5) {
      const explanation = this._explain(read);
      const debtEl = document.createElement("div");
      debtEl.style.cssText = "font-size: 0.85em; color: #b45309; margin-top: 6px;";
      debtEl.textContent = "📉 Carry-over debt: −" + debt.total + " from yesterday/weekend"
        + (explanation ? " — " + explanation : "");
      card.appendChild(debtEl);
      if (delta !== null) {
        whyText = "Δ believed − modelled = " + delta + " spoons, of which −" + debt.total + " is carry-over debt";
      }
    }

    if (whyText) {
      const why = document.createElement("div");
      why.style.cssText = "font-size: 0.85em; color: var(--text-muted); margin-top: 6px;";
      why.textContent = whyText;
      card.appendChild(why);
    }

    (container || dv.container).appendChild(card);
  }

  // One labelled horizontal bar; renders "—" (empty track) for null values
  // (believed before the day-start estimate, spent before the evening read).
  /** @private */
  _bar(row, max) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; align-items: center; gap: 8px; margin: 4px 0;";

    const name = document.createElement("span");
    name.style.cssText = "width: 72px; font-size: 0.85em; color: var(--text-muted);";
    name.textContent = row.name;
    wrap.appendChild(name);

    const track = document.createElement("div");
    track.style.cssText = "flex: 1; height: 10px; border-radius: 5px; background: var(--background-modifier-border); overflow: hidden;";
    const fill = document.createElement("div");
    const pct = row.value === null ? 0 : Math.max(0, Math.min(1, row.value / max));
    fill.style.cssText = "height: 100%; width: " + (pct * 100) + "%; background: " + row.colour + ";";
    track.appendChild(fill);
    wrap.appendChild(track);

    const val = document.createElement("span");
    val.style.cssText = "width: 36px; text-align: right; font-size: 0.85em;";
    val.textContent = row.value === null ? "—" : String(row.value);
    wrap.appendChild(val);

    return wrap;
  }

  // Debt explanation line from the meter's breakdown — names WHICH prior-day
  // load is billing today. Uses the meter's debtExplanation when available,
  // else renders the raw breakdown.
  /** @private */
  _explain(read) {
    if (this._meter && typeof this._meter.debtExplanation === "function") {
      return this._meter.debtExplanation(read.date);
    }
    const b = read.debt && read.debt.breakdown;
    if (!b) return null;
    return Object.entries(b)
      .filter(([, v]) => v >= 0.5)
      .map(([k, v]) => `${k} ${v}`)
      .join(", ") || null;
  }
}
