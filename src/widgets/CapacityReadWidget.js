// @ts-check
/**
 * CapacityReadWidget — surfaces the derived daily capacity / early-warning read
 * (from TrackerCapacity) at the top of the Home check-in. The whole point: you
 * see "today looks low-capacity, go slower" BEFORE you have to read it off
 * yourself.
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 * @module
 */

import { TAGS } from "../constants/tags.js";

export class CapacityReadWidget {
  /**
    * @param {Object} deps
    * @param {Object} deps.capacity - TrackerCapacity-like (has read)
    * @param {Object} deps.queries  - TrackerQueries-like (has safePagesByTag, pagesInDateRange)
    * @param {Object} deps.dates    - TrackerDates-like (has todayISO, daysAgoISO, pageDateISO)
    * @param {Object} [deps.capture] - TemplaterCapture-like (has captureToday); when absent
   *   the tag-trait button degrades gracefully (logs a warning, no crash).
   */
  constructor(deps) {
    /** @private */ this._capacity = deps.capacity;
    /** @private */ this._queries = deps.queries;
    /** @private */ this._dates = deps.dates;
    /** @private */ this._capture = deps.capture || null;
  }

  async render(dv, container, opts = {}) {
    const cap = this._capacity;
    let read;
    try {
      read = cap.read(dv, opts.dateISO);
    } catch (e) {
      console.warn("[capacity-read] failed:", e);
      return;
    }
    if (!read) return;

    const palette = {
      low: { emoji: "🪫", bar: "#c2410c", bg: "rgba(194,65,12,0.10)", label: "Low-capacity day likely" },
      moderate: { emoji: "🟡", bar: "#a16207", bg: "rgba(161,98,7,0.10)", label: "Some strain showing" },
      good: { emoji: "🔋", bar: "#15803d", bg: "rgba(21,128,61,0.08)", label: "Capacity looks clear" },
    };
    const c = palette[read.level] || palette.good;

    const card = document.createElement("div");
    card.style.cssText = "margin: 8px 0; padding: 10px 14px; border-radius: 6px; background: " + c.bg + "; border-left: 4px solid " + c.bar + ";";

    const head = document.createElement("div");
    head.style.cssText = "font-weight: 700; margin-bottom: 4px;";
    head.textContent = c.emoji + " " + c.label;
    card.appendChild(head);

    const guidance = document.createElement("div");
    guidance.style.cssText = "margin-bottom: 6px;";
    guidance.textContent = read.guidance;
    card.appendChild(guidance);

    // Why — the signals that drove the read (transparency; only when present).
    // Soft signals (restorative frequency, weight 0.5) are prefixed with ⚠️ so
    // they read visually distinct from hard primary flags in the breakdown.
    if (read.signals && read.signals.length) {
      const why = document.createElement("div");
      why.style.cssText = "font-size: 0.85em; color: var(--text-muted); margin-bottom: 6px;";
      const rendered = read.signals.map((s) =>
        typeof s === "string" && s.includes("restorative") ? `\u26A0\uFE0F ${s}` : s
      );
      why.textContent = "Why: " + rendered.join(" · ");
      card.appendChild(why);
    }

    // Levers — what's helped (only on strained days)
    if (read.levers && read.levers.length) {
      const ul = document.createElement("ul");
      ul.style.cssText = "margin: 0; padding-left: 18px;";
      read.levers.forEach((l) => {
        const li = document.createElement("li");
        li.style.cssText = "font-size: 0.9em;";
        li.textContent = l;
        ul.appendChild(li);
      });
      card.appendChild(ul);
    }

    // One-tap trait-tag prompt — only on strained reads (low / moderate). A low/
    // moderate capacity read means a surfacing AuDHD trait moment is almost
    // certainly a STRAIN, and the drivers behind THIS read are its likely
    // triggers. So instead of making the user notice + classify, the card does
    // the noticing: one tap pre-fills valence=strain + pre-links today's drivers,
    // and the user only picks the domain in the wizard.
    if (read.level === "low" || read.level === "moderate") {
      this._renderTagButton(dv, card, read, opts);
    }

    (container || dv.container).appendChild(card);
  }

  // Append the "🧩 Tag what's loud" button. On click (mobile-safe — no
  // window.prompt; the wizard it launches uses tp.system.suggester only):
  //   1. Stash window._audhdPrefill = { valence:"strain", triggers:[basenames] }.
  //      Triggers gathered cheaply: today's FIRST State Check, plus — when the
  //      prior-day load signal fired — that day's heaviest cannabis dose.
  //   2. Launch the 🧩 AuDHD Log template via TemplaterCapture.captureToday
  //      (the shared, tested mobile-safe Templater path). The template reads +
  //      deletes the prefill at the top of its wizard.
  _renderTagButton(dv, card, read, opts = {}) {
    if (!this._capture) {
      // No capture plumbing wired in — degrade silently rather than crash.
      console.warn("[capacity-read] TemplaterCapture not provided; tag button disabled");
      return;
    }
    const btn = document.createElement("button");
    btn.textContent = "🧩 Tag what's loud";
    btn.style.cssText = "\n      margin-top: 8px;\n      padding: 6px 12px;\n      font-size: 0.9em;\n      font-weight: 500;\n      background: var(--background-modifier-border);\n      color: var(--text-normal);\n      border: none;\n      border-radius: 6px;\n      cursor: pointer;\n    ";
    btn.addEventListener("click", async () => {
      let triggers = [];
      try {
        triggers = this._gatherTriggers(dv, read, opts);
      } catch (e) {
        console.warn("[capacity-read] trigger gather failed:", e);
        triggers = [];
      }

      try {
        window["_audhdPrefill"] = { valence: "strain", triggers };
      } catch (e) {
        /* window unavailable — template just runs the normal wizard */
      }

      // captureToday owns templater-availability, template lookup, creation,
      // and all failure notifications. (The prefill is read by the template's
      // wizard only on a successful create, so we leave it set; captureToday
      // notifies on every failure path so the user is never left guessing.)
      await this._capture.captureToday("🧩 AuDHD Log");
    });
    card.appendChild(btn);
  }

  // Cheap gather of the basenames to pre-link as triggers for THIS strained
  // read. Returns [] when nothing relevant is found.
  //   - today's FIRST State Check (the morning read that drove the capacity call)
  //   - prior-day heaviest cannabis dose, but ONLY when the load signal fired
  //     (detected off read.signals — no index re-derive)
  _gatherTriggers(dv, read, opts = {}) {
    const out = [];
    const tq = this._queries;
    const td = this._dates;
    if (!tq || !td) return out;

    const dateISO = opts.dateISO || td.todayISO();

    // Today's FIRST State Check (earliest by date key, then filename — which is
    // time-stamped, so lexical order is chronological within a day).
    const states = tq.pagesInDateRange(
      tq.safePagesByTag(dv, TAGS.STATE_CHECK),
      dateISO, dateISO
    );
    if (states.length) {
      const first = states.slice().sort((a, b) => {
        const an = a.file ? a.file.name : "";
        const bn = b.file ? b.file.name : "";
        return an < bn ? -1 : an > bn ? 1 : 0;
      })[0];
      if (first && first.file && first.file.name) out.push(first.file.name);
    }

    // Prior-day heaviest cannabis dose — only when the load signal fired. The
    // load detail string ("Heavy day yesterday …") is surfaced into read.signals
    // by the capacity read, so we can detect the fire without rebuilding the
    // index.
    const loadFired = Array.isArray(read.signals)
      && read.signals.some(s => typeof s === "string" && s.indexOf("Heavy day yesterday") !== -1);
    if (loadFired) {
      const ydayISO = td.daysAgoISO ? td.daysAgoISO(1) : null;
      if (ydayISO) {
        const doses = tq.pagesInDateRange(
          tq.safePagesByTag(dv, TAGS.CANNABIS),
          ydayISO, ydayISO
        );
        if (doses.length) {
          // "Heaviest": max numeric amount_g (flower weight). Falls back to the
          // last dose of the day (lexically-latest time-stamped name) when no
          // amount_g is recorded.
          const withG = doses.filter(p => typeof p.amount_g === "number" && p.amount_g > 0);
          let pick = null;
          if (withG.length) {
            pick = withG.reduce((a, b) => (b.amount_g > a.amount_g ? b : a));
          } else {
            pick = doses.slice().sort((a, b) => {
              const an = a.file ? a.file.name : "";
              const bn = b.file ? b.file.name : "";
              return an < bn ? 1 : an > bn ? -1 : 0;
            })[0];
          }
          if (pick && pick.file && pick.file.name) out.push(pick.file.name);
        }
      }
    }

    return out;
  }
}
