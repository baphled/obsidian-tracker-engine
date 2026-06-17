// @ts-check
/**
 * QuickCaptureWidget — event-cadence one-tap log row for the Home check-in.
 *
 * Extracted from Home.md section 4 (L393–422). Renders a single card with a
 * label and a row of capture-link spans: each tap fires Templater's
 * create_new_note_from_template (mobile-safe — no window.prompt). The whole
 * row is presentational; all Templater plumbing lives in TemplaterCapture.
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 * @module
 */

export class QuickCaptureWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.capture — TemplaterCapture-like (has captureLink)
   */
  constructor(deps) {
    if (!deps || !deps.capture) {
      throw new Error("QuickCaptureWidget requires { capture }");
    }
    /** @private */ this._capture = deps.capture;
  }

  /**
   * Default quick-capture items (matches Home.md's row): dose, supplement,
   * state, AuDHD moment. Callers override via opts.items to add/remove.
   *
   * @returns {Array<{ label: string, template: string }>}
   * @private
   */
  _defaultItems() {
    return [
      { label: "🌿 Cannabis dose", template: "🌿 Cannabis Dose Log" },
      { label: "💊 Supplement", template: "💊 Supplement Log" },
      { label: "📊 State", template: "📊 State Check" },
      { label: "🧩 AuDHD moment", template: "🧩 AuDHD Log" },
    ];
  }

  /**
   * Render the quick-capture card into the container.
   *
   * @param {Object} dv — Dataview API (unused but kept for signature parity
   *   with the other home widgets + WidgetLoader.load().render(dv, container)).
   * @param {HTMLElement} container
   * @param {Object} [opts]
   * @param {Array<{ label: string, template: string }>} [opts.items]
   *   override the default quick-capture row.
   */
  async render(dv, container, opts) {
    try {
      const items = (opts && Array.isArray(opts.items) && opts.items.length)
        ? opts.items
        : this._defaultItems();

      const card = document.createElement("div");
      card.style.cssText = "margin: 8px 0; padding: 10px 14px; border-radius: 6px; background: var(--background-secondary); border-left: 3px solid #5a8a3e; display: flex; gap: 16px; align-items: center; flex-wrap: wrap;";

      const lbl = document.createElement("span");
      lbl.style.cssText = "font-weight: 600;";
      lbl.textContent = "⚡ Quick capture:";
      card.appendChild(lbl);

      for (const q of items) {
        const cell = document.createElement("div");
        cell.style.cssText = "display: flex; align-items: center; gap: 4px;";
        const t = document.createElement("span");
        t.textContent = q.label;
        cell.appendChild(t);
        // captureLink(logged=false): the quick row always offers a fresh
        // capture (there is no "done" state for an event-cadence log).
        cell.appendChild(this._capture.captureLink(q.label, q.template, false));
        card.appendChild(cell);
      }

      (container || (dv && dv.container)).appendChild(card);
    } catch (err) {
      console.error("[quick-capture] render failed:", err);
    }
  }
}
