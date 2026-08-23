// @ts-check
/**
 * SpoonsOMeterWidget — "Spoon Bank" at-a-glance redesign (Option A):
 *   • one row of 12 spoon glyphs — filled = spent (or planned/est before
 *     the evening read), a marker glyph at the modelled capacity boundary
 *   • status pill — green "on track", amber "at capacity (est)" while the
 *     spend is still a derived estimate, red "Over capacity by N" once the
 *     evening read overruns the modelled budget
 *   • subline — "N est / C capacity" (morning) or
 *     "N spent / C · +R restored · planned P" (evening), plus the amber
 *     carry-over debt line when present
 *   • 7-day sparkline from meter.history() when cheap, and the original
 *     four-bar detail collapsed into a <details> block
 *
 * All tunables live in constructor-injected options (SPOON_COUNT, colours,
 * thresholds) so the bank stays tweakable without code edits.
 * British English throughout.
 * @module
 */

const PILL_COLOURS = {
  green: "#15803d",
  amber: "#b45309",
  red: "#b91c1c",
};

export class SpoonsOMeterWidget {
  /**
    * @param {Object} deps
    * @param {Object} deps.meter - SpoonsMeter-like (has read, optional history)
    * @param {Object} [deps.dates] - TrackerDates-like (has todayISO)
    * @param {Object} [deps.tweaks] - overrides for SPOON_COUNT / SPARK_DAYS
   */
  constructor(deps) {
    /** @private */ this._meter = deps.meter;
    /** @private */ this._dates = deps.dates || null;
    /** @private */ this._tweaks = deps.tweaks || {};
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

    const card = document.createElement("div");
    card.className = "spoon-bank";
    card.style.cssText = "margin: 8px 0; padding: 10px 14px; border-radius: 6px; background: var(--background-secondary);";

    card.appendChild(this._headerRow(read));
    card.appendChild(this._spoonRow(read));
    card.appendChild(this._subline(read));

    const debtEl = this._debtLine(read);
    if (debtEl) card.appendChild(debtEl);

    const spark = this._sparkline(read);
    if (spark) card.appendChild(spark);

    const detail = this._detail(read);
    if (detail) card.appendChild(detail);

    (container || dv.container).appendChild(card);
  }

  // Tweakable settings with constructor overrides.
  /** @private */
  _setting(name, fallback) {
    const v = this._tweaks[name];
    return typeof v === "number" ? v : fallback;
  }

  // Headline row: title + status pill.
  /** @private */
  _headerRow(read) {
    const row = document.createElement("div");
    row.style.cssText = "display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;";

    const title = document.createElement("span");
    title.style.cssText = "font-weight: 700;";
    title.textContent = "🥄 Spoons";
    row.appendChild(title);

    row.appendChild(this._pill(read));
    return row;
  }

  // Status pill from the divergence flags + spent-vs-modelled ratio.
  /** @private */
  _pill(read) {
    const pill = document.createElement("span");
    pill.className = "spoon-bank-pill";

    const provisional = read.actualSpent === null && read.spent !== null;
    const cd = read.capacityDelta || {};
    const over = cd.kind === "over-capacity" && cd.flag;

    let tone = "green";
    let text = "on track";
    if (over) {
      tone = "red";
      text = "Over capacity by " + cd.delta;
    } else if (provisional) {
      tone = "amber";
      text = "at capacity / est";
    }

    pill.classList.add("pill-" + tone);
    pill.style.cssText = "font-size: 0.8em; font-weight: 600; padding: 2px 10px; border-radius: 999px;"
      + " color: " + PILL_COLOURS[tone] + "; background: color-mix(in srgb, " + PILL_COLOURS[tone] + " 12%, transparent);";
    pill.textContent = text;
    return pill;
  }

  // The bank: 12 spoon glyphs, filled up to spent, marker at capacity.
  /** @private */
  _spoonRow(read) {
    const count = this._setting("SPOON_COUNT", 12);
    const filledCount = read.spent === null ? 0 : Math.max(0, Math.min(count, Math.round(read.spent)));
    const capacity = read.modelled === null ? null : Math.max(0, Math.min(count, Math.round(read.modelled)));

    const row = document.createElement("div");
    row.className = "spoons-bank-row";
    row.style.cssText = "display: flex; gap: 3px; margin: 4px 0 6px; font-size: 1.15em; line-height: 1;";

    for (let i = 0; i < count; i++) {
      const spoon = document.createElement("span");
      spoon.className = "spoon";
      if (i < filledCount) spoon.classList.add("filled");
      if (capacity !== null && i === capacity - 1) spoon.classList.add("capacity-marker");
      if (i >= filledCount) spoon.style.opacity = "0.3";
      if (spoon.classList.contains("capacity-marker")) {
        spoon.style.opacity = "1";
        spoon.title = "modelled capacity: " + read.modelled;
      }
      spoon.textContent = "🥄";
      row.appendChild(spoon);
    }
    return row;
  }

  // "6 est / 9 capacity" (morning) or "7 spent / 9 · +1 restored · planned 7".
  /** @private */
  _subline(read) {
    const el = document.createElement("div");
    el.className = "spoon-bank-subline";
    el.style.cssText = "font-size: 0.85em; color: var(--text-muted);";

    const capacity = read.modelled === null ? "—" : String(read.modelled);
    if (read.actualSpent === null) {
      const est = read.spent === null ? "—" : String(read.spent);
      el.textContent = est + " est / " + capacity + " capacity";
      if (read.planned !== null) {
        el.textContent += " · planned " + read.planned;
      }
      return el;
    }

    let text = read.actualSpent + " spent / " + capacity;
    const credit = read.restorationCredit;
    if (typeof credit === "number" && credit > 0) {
      text += " · +" + credit + " restored";
    }
    if (read.planned !== null) {
      text += " · planned " + read.planned;
    }
    el.textContent = text;
    return el;
  }

  // Amber carry-over debt line, preserved from the previous design.
  /** @private */
  _debtLine(read) {
    const debt = read.debt;
    if (!debt || typeof debt.total !== "number" || debt.total < 0.5) return null;

    const el = document.createElement("div");
    el.className = "spoon-bank-debt";
    el.style.cssText = "font-size: 0.85em; color: #b45309; margin-top: 4px;";

    const explanation = this._explain(read);
    el.textContent = "📉 Carry-over debt: −" + debt.total + " from yesterday/weekend"
      + (explanation ? " — " + explanation : "");
    return el;
  }

  // 7-day mini sparkline from meter history (skipped when unavailable).
  /** @private */
  _sparkline(read) {
    if (!this._meter || typeof this._meter.history !== "function") return null;
    let days;
    try {
      days = this._meter.history(null, this._setting("SPARK_DAYS", 7));
    } catch (e) {
      return null;
    }
    if (!Array.isArray(days) || days.length < 2) return null;

    const count = this._setting("SPOON_COUNT", 12);
    const el = document.createElement("div");
    el.className = "spoon-bank-sparkline";
    el.style.cssText = "display: flex; align-items: flex-end; gap: 2px; height: 18px; margin-top: 6px;";

    const oldest = [...days].reverse().filter((d) => d.date !== read.date);
    for (const d of oldest) {
      const seg = document.createElement("span");
      seg.className = "spark-seg";
      const v = d.spent === null ? 0 : Math.max(0, Math.min(count, d.spent));
      seg.style.cssText = "width: 6px; border-radius: 2px; background: var(--background-modifier-border-hover);"
        + " height: " + Math.max(2, Math.round((v / count) * 18)) + "px;";
      seg.title = d.date + ": " + (d.spent === null ? "—" : d.spent) + " spoons";
      el.appendChild(seg);
    }
    return el;
  }

  // Original four-bar detail, collapsed behind a <details> toggle.
  /** @private */
  _detail(read) {
    const max = this._setting("SPOON_COUNT", 12);
    const detail = document.createElement("details");
    detail.className = "spoon-bank-detail";
    detail.style.marginTop = "6px";

    const summary = document.createElement("summary");
    summary.style.cssText = "font-size: 0.85em; color: var(--text-muted); cursor: pointer;";
    summary.textContent = "Detail: planned vs modelled vs spent";
    detail.appendChild(summary);

    const rows = [
      { name: "Planned", value: read.planned, colour: "#1d4ed8" },
      { name: "Modelled", value: read.modelled, colour: "#7c3aed" },
      { name: "Spent", value: read.spent, colour: "#c2410c" },
    ];
    for (const row of rows) {
      detail.appendChild(this._bar(row, max));
    }

    const credit = read.restorationCredit;
    if (typeof credit === "number" && credit > 0) {
      detail.appendChild(this._bar({ name: "🌱 Restored", value: credit, colour: "#16a34a" }, max));
    }
    return detail;
  }

  // One labelled horizontal bar; "—" track for null values.
  /** @private */
  _bar(row, max) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display: flex; align-items: center; gap: 8px; margin: 4px 0;";

    const name = document.createElement("span");
    name.style.cssText = "width: 140px; font-size: 0.85em; color: var(--text-muted);";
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

  // Debt explanation from the meter's own breakdown naming.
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
