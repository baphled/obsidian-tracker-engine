// @ts-check
import { UI } from "../constants/ui.js";

/**
 * TrackerViz — the shared VISUAL KIT for the tracker dashboards.
 *
 * Pure-DOM render primitives, colour helpers and Chart-plugin wrappers — the
 * one visual vocabulary every dashboard draws in, so a bar, a badge, a meter,
 * a heatmap or a chart looks the SAME wherever it appears.
 *
 * DESIGN CONTRACT
 *   • Pure DOM. Every method returns (or fills) a DOM element; none scans the
 *     vault, derives figures, or reads "today" — the caller owns all data.
 *   • Theme-driven. Colours use mid-opacity rgba chosen to read in BOTH light
 *     and dark; no opaque hard-coded backgrounds that fight a theme.
 *   • No toISOString / no Date math — date keys/labels are supplied by caller.
 *   • Mobile-safe baseline: DOM primitives are cheap; chart wrappers degrade
 *     gracefully.
 *
 * British English throughout.
 *
 * @module
 */

class TrackerViz {
  // ════════════════════════════════════════════════════════════════════════════
  //  INFERRED — the one actual-vs-inferred visual language
  // ════════════════════════════════════════════════════════════════════════════

  get INFERRED_MARK() { return "~"; }

  isInferred(d) {
    if (!d || typeof d !== "object") return false;
    if (d.predicted === true || d.inferred === true) return true;
    return d.kind === "predicted" || d.kind === "inferred";
  }

  inferredFill(colour) {
    const c = colour || "var(--text-accent)";
    const stripeW = UI.GRADIENT_PATTERN_WIDTH_PX - UI.GRADIENT_PATTERN_GAP_PX;
    return `repeating-linear-gradient(45deg, ${c} 0, ${c} ${stripeW}px, transparent ${stripeW}px, transparent ${UI.GRADIENT_PATTERN_WIDTH_PX}px)`;
  }

  applyInferred(el, colour) {
    if (!el) return el;
    const c = colour || "var(--text-accent)";
    el.style.background = this.inferredFill(c);
    el.style.border = `1px dashed ${c}`;
    el.style.opacity = "0.9";
    el.dataset.inferred = "1";
    return el;
  }

  // ── FORECAST — the future/projected treatment ────────────────────────────

  get FORECAST_MARK() { return "›"; }

  isForecast(d) {
    if (!d || typeof d !== "object") return false;
    if (d.forecast === true) return true;
    return d.source === "forecast" || d.kind === "forecast";
  }

  forecastFill(colour) {
    const c = colour || "var(--text-accent)";
    return `linear-gradient(${c}, ${c})`;
  }

  applyForecast(el, colour) {
    if (!el) return el;
    const c = colour || "var(--text-accent)";
    el.style.background = this.forecastFill(c);
    el.style.border = `1px dotted ${c}`;
    el.style.opacity = "0.62";
    el.dataset.forecast = "1";
    return el;
  }

  legend(opts) {
    opts = opts || {};
    const colour = opts.colour || "var(--text-accent)";
    const actualLabel = opts.actualLabel || "logged";
    const inferredLabel = opts.inferredLabel || "inferred";
    const forecastLabel = opts.forecastLabel || "forecast";
    const row = document.createElement("div");
    row.style.cssText = "display: flex; align-items: center; gap: 10px; flex-wrap: wrap;"
      + ` font-size: ${UI.MINI_FONT_SIZE_EM}em; color: var(--text-muted); margin: 6px 0 ${UI.COMPACT_MARGIN_PX}px 0;`;

    const item = (markEl, text) => {
      const w = document.createElement("span");
      w.style.cssText = "display: inline-flex; align-items: center; gap: 5px;";
      w.appendChild(markEl);
      const t = document.createElement("span");
      t.textContent = text;
      w.appendChild(t);
      return w;
    };
    const swatch = () => {
      const s = document.createElement("span");
      s.style.cssText = "display: inline-block; width: 12px; height: 12px; border-radius: 3px;";
      return s;
    };
    const sep = () => {
      const s = document.createElement("span");
      s.textContent = "·";
      s.style.opacity = "0.6";
      return s;
    };

    const a = swatch();
    a.style.background = colour;
    row.appendChild(item(a, actualLabel));

    row.appendChild(sep());

    const inf = swatch();
    this.applyInferred(inf, colour);
    row.appendChild(item(inf, `${this.INFERRED_MARK} ${inferredLabel}`));

    if (opts.forecast) {
      row.appendChild(sep());
      const fc = swatch();
      this.applyForecast(fc, colour);
      row.appendChild(item(fc, `${this.FORECAST_MARK} ${forecastLabel}`));
    }

    return row;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  BARS — the one coloured CSS mini-bar vocabulary
  // ════════════════════════════════════════════════════════════════════════════

  miniBar(v, opts) {
    opts = opts || {};
    const max = (typeof opts.max === "number" && opts.max > 0) ? opts.max : 0.001;
    const maxH = (typeof opts.maxHeight === "number") ? opts.maxHeight : 42;
    const width = opts.width || "70%";
    const color = opts.color || "var(--text-accent)";
    const bar = document.createElement("div");
    const has = (typeof v === "number" && v > 0);
    const h = has ? Math.max(4, Math.round((v / max) * maxH)) : 0;
    bar.style.cssText = `width: ${width}; height: ${h}px; border-radius: 3px 3px 0 0; `
      + (has ? `background: ${color};`
             : "background: transparent; border-bottom: 1px solid var(--background-modifier-border);");
    if (has && opts.inferred) this.applyInferred(bar, color);
    return bar;
  }

  miniBars(series, opts) {
    opts = opts || {};
    const vals = Array.isArray(series) ? series : [];
    const max = (typeof opts.max === "number" && opts.max > 0)
      ? opts.max
      : Math.max(0.001, ...vals.filter((v) => typeof v === "number"));
    const row = document.createElement("div");
    row.style.cssText = "display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px;"
      + " align-items: end; height: 18px; width: 100%;";
    const DOW = Array.isArray(opts.dayLabels) && opts.dayLabels.length === 7
      ? opts.dayLabels
      : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const infArr = Array.isArray(opts.inferred) ? opts.inferred : null;
    const dayInferred = (i) => {
      if (!infArr) return false;
      const d = infArr[i];
      return (d && typeof d === "object") ? this.isInferred(d) : !!d;
    };
    for (let i = 0; i < 7; i++) {
      const v = (typeof vals[i] === "number") ? vals[i] : null;
      const inferred = dayInferred(i);
      const bar = this.miniBar(v, { color: opts.color, max, maxHeight: 16, width: "60%", inferred });
      const cell = document.createElement("div");
      cell.style.cssText = "display: flex; justify-content: center; align-items: flex-end; height: 100%;";
      const valTxt = v === null ? "—" : this._round(v, 2);
      bar.title = `${DOW[i]}: ${inferred && v !== null ? this.INFERRED_MARK + valTxt + " (inferred)" : valTxt}`;
      cell.appendChild(bar);
      row.appendChild(cell);
    }
    return row;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  CHIPS — badge + meter
  // ════════════════════════════════════════════════════════════════════════════

  badge(text, variant) {
    const palette = {
      neutral: { bg: "var(--background-modifier-border)", fg: "var(--text-muted)" },
      green:   { bg: "rgba(74,138,58,0.18)", fg: "var(--color-green, #4a8a3a)" },
      amber:   { bg: "rgba(214,178,58,0.20)", fg: "var(--color-orange, #c8763a)" },
      red:     { bg: "rgba(200,74,74,0.20)", fg: "var(--color-red, #c84a4a)" },
    };
    const p = palette[variant] || palette.neutral;
    const chip = document.createElement("span");
    chip.textContent = text;
    chip.style.cssText = `display: inline-block; padding: 4px 10px; border-radius: 12px; font-size: ${UI.MICRO_FONT_SIZE_EM}em; font-weight: ${UI.HEADING_FONT_WEIGHT}; background: ${p.bg}; color: ${p.fg};`;
    return chip;
  }

  meter(label, value, target, opts) {
    opts = opts || {};
    const colour = opts.color || "var(--text-accent)";
    const unit = (typeof opts.unit === "string") ? opts.unit : "days";
    const wrap = document.createElement("div");
    const v = Math.max(0, Number(value) || 0);
    const t = Math.max(1, Number(target) || 1);
    const pct = Math.max(0, Math.min(100, (v / t) * 100));

    const top = document.createElement("div");
    top.style.cssText = "display: flex; justify-content: space-between; font-size: 0.85em; margin-bottom: 3px;";
    const l = document.createElement("span"); l.textContent = label;
    const rgt = document.createElement("span"); rgt.style.color = "var(--text-muted)";
    rgt.textContent = unit ? `${v}/${t} ${unit}` : `${v}/${t}`;
    top.appendChild(l); top.appendChild(rgt);
    wrap.appendChild(top);

    const track = document.createElement("div");
    track.style.cssText = "height: 12px; border-radius: 6px; background: var(--background-modifier-border); overflow: hidden;";
    const fill = document.createElement("div");
    fill.style.cssText = `height: 100%; width: ${pct}%; background: ${colour}; border-radius: 6px;`;
    track.appendChild(fill);
    wrap.appendChild(track);
    return wrap;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  HEATMAP — inferred-state score grid
  // ════════════════════════════════════════════════════════════════════════════

  stateHeatmap(labels, rows, opts) {
    opts = opts || {};
    const dow = (labels && Array.isArray(labels.dow)) ? labels.dow : [];
    const dom = (labels && Array.isArray(labels.dom)) ? labels.dom : [];
    const scoreColour = (typeof opts.scoreColour === "function")
      ? opts.scoreColour
      : (sc) => this.scoreColour(sc);
    const todayIdx = (typeof opts.todayIdx === "number") ? opts.todayIdx : -1;
    const markInferred = opts.inferred !== false;

    const block = document.createElement("div");
    block.style.cssText = "margin: 6px 0 2px 0; padding: 8px 10px; border-radius: 8px;"
      + " border-left: 3px dashed var(--text-muted); background: var(--background-secondary);";

    const heading = (typeof opts.title === "string") ? opts.title : "Inferred state";
    if (heading) {
      const h = document.createElement("div");
      h.style.cssText = `display: flex; align-items: center; gap: 6px; font-size: ${UI.MINI_FONT_SIZE_EM}em;`
        + " font-weight: 600; color: var(--text-muted); margin-bottom: 6px;";
      h.textContent = `${this.INFERRED_MARK} ${heading}`;
      const sub = document.createElement("span");
      sub.textContent = "— derived from each day's logs, not measured";
      sub.style.cssText = "font-weight: 400; font-style: italic; opacity: 0.85;";
      h.appendChild(sub);
      block.appendChild(h);
    }

    const wrap = document.createElement("div");
    wrap.style.cssText = "display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px;";

    for (let i = 0; i < 7; i++) {
      const r = rows[i] || {};
      const cell = document.createElement("div");
      const hasScore = r.kind === "actual" && typeof r.score === "number";
      const tod = i === todayIdx;
      const colour = hasScore ? scoreColour(r.score) : "var(--background-secondary)";
      const fg = hasScore && r.score >= 3 ? "#fff" : "var(--text-normal)";
      const signals = Array.isArray(r.signals) ? r.signals : [];
      const why = signals.length ? signals.join(" · ")
        : (hasScore ? "no adverse signals" : (r.kind === "future" ? "still ahead" : "unlogged"));

      cell.title = `${dow[i]} ${dom[i]}${tod ? " (today)" : ""}`
        + (hasScore ? ` — ${this.INFERRED_MARK}${r.label} (inferred ${r.score}/5)` : "")
        + `\n${why}`;
      cell.style.cssText = `border-radius: 6px; padding: 6px 4px; min-height: ${UI.CARD_MIN_HEIGHT_PX}px;`
        + " display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;"
        + (tod ? " outline: 2px solid var(--text-accent); outline-offset: -1px;" : "")
        + (hasScore ? "" : " opacity: 0.6;");

      if (hasScore) {
        cell.style.color = fg;
        if (markInferred) {
          this.applyInferred(cell, colour);
        } else {
          cell.style.background = colour;
          cell.style.border = "1px solid var(--background-modifier-border)";
        }
      } else {
        cell.style.background = colour;
        cell.style.border = "1px solid var(--background-modifier-border)";
      }

      const day = document.createElement("div");
      day.textContent = `${dow[i]} ${dom[i]}` + (tod ? " •" : "");
      day.style.cssText = "font-size: 0.72em; font-weight: 600; opacity: 0.9;";
      cell.appendChild(day);

      const score = document.createElement("div");
      score.textContent = hasScore ? `${r.score}` : (r.kind === "future" ? "·" : "○");
      score.style.cssText = "font-size: 1.2em; font-weight: 700; line-height: 1.1; margin: 2px 0 1px 0;";
      cell.appendChild(score);

      const lbl = document.createElement("div");
      lbl.style.cssText = "font-size: 0.66em; line-height: 1.15; opacity: 0.92;";
      lbl.textContent = hasScore ? (r.label || "calm")
        : (r.kind === "future" ? "ahead" : "unlogged");
      cell.appendChild(lbl);

      const iso = (typeof opts.dayISO === "function") ? opts.dayISO(i) : (r && r.date) || null;
      if (r.kind !== "future" && iso && typeof opts.onDayClick === "function") {
        opts.onDayClick(iso, cell);
      }

      wrap.appendChild(cell);
    }
    block.appendChild(wrap);
    return block;
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  CHARTS — window.renderChart wrappers with graceful fallback
  // ════════════════════════════════════════════════════════════════════════════

  hasCharts() {
    return typeof window !== "undefined" && typeof window.renderChart === "function";
  }

  lineChart(container, config, opts) {
    return this._chart(container, config, opts, "line");
  }

  barChart(container, config, opts) {
    return this._chart(container, config, opts, "bar");
  }

  _chart(container, config, opts, tag) {
    opts = opts || {};
    const fallback = (typeof opts.fallback === "function") ? opts.fallback : null;
    const ctx = opts.tag || tag;
    if (!this.hasCharts()) {
      if (fallback) fallback("no-charts");
      return false;
    }
    try {
      window.renderChart(config, container);
      return true;
    } catch (err) {
      console.error(`[tracker-viz:${ctx}]`, err);
      if (fallback) fallback("error", err);
      return false;
    }
  }

  // ════════════════════════════════════════════════════════════════════════════
  //  COLOUR — shared palettes / mappers
  // ════════════════════════════════════════════════════════════════════════════

  scoreColour(score) {
    if (score <= 1) return "rgba(74,138,58,0.85)";
    if (score <= 2) return "rgba(214,178,58,0.9)";
    if (score <= 3) return "rgba(214,132,58,0.92)";
    return "rgba(200,74,74,0.95)";
  }

  summaryColour() {
    return {
      energy:   "rgba(214, 178, 58, 0.85)",
      sleep:    "rgba(120, 100, 190, 0.85)",
      cannabis: "var(--color-green, #4a8a3a)",
    };
  }

  intakeColour(it) {
    const MAP = {
      alcohol:   "rgba(176, 58, 74, 0.85)",
      caffeine:  "rgba(150, 100, 60, 0.85)",
      coffee:    "rgba(150, 100, 60, 0.85)",
      nicotine:  "rgba(214, 132, 58, 0.85)",
      hydration: "rgba(70, 140, 210, 0.85)",
      water:     "rgba(70, 140, 210, 0.85)",
      exercise:  "rgba(74, 138, 58, 0.85)",
    };
    const norm = (s) => String(s == null ? "" : s).toLowerCase().replace(/[^a-z]/g, "");
    const byKey = it && it.key != null ? MAP[norm(it.key)] : undefined;
    if (byKey) return byKey;
    const byLabel = it && it.label != null ? MAP[norm(it.label)] : undefined;
    if (byLabel) return byLabel;
    return "var(--text-accent)";
  }

  _round(n, dp) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "—";
    const f = Math.pow(10, dp);
    return (Math.round(n * f) / f).toFixed(dp);
  }
}

export { TrackerViz };
