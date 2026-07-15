// @ts-check
/**
 * CapturedTableComponent — the editable captured table renderer.
 *
 * Extracted from TrackerWidgets.renderCapturedTable() (588-line god-class).
 * Accepts adapters via constructor injection instead of customJS globals.
 *
 * Spec format:
 *   { filePath, rows: [{ icon, label, display, displayEl?, edit?, section? }] }
 *
 * - section: renders as a small uppercase heading inside the table
 * - icon + label: shown in the label cell
 * - display: string shown in the value cell (overridden by displayEl)
 * - displayEl: pre-built DOM node (for file links, etc.)
 * - edit: async () => updateObject|null — returns null to cancel, or an object
 *         whose keys/values are written verbatim into frontmatter via FileSystemAdapter
 *
 * Usage:
 *   import { CapturedTableComponent } from './CapturedTableComponent.js';
 *   const table = new CapturedTableComponent({ fsAdapter, obsAdapter });
 *   table.render(container, { filePath: "path/to/note.md", rows: [...] });
 *
 * @module
 */

/** @typedef {import("../i18n/index.js").LocalisationAdapter} LocalisationAdapter */

export class CapturedTableComponent {
  /**
   * @param {Object} [opts]
   * @param {Object} [opts.fsAdapter] - FileSystemAdapter instance (for frontmatter writes)
   * @param {Object} [opts.obsAdapter] - ObsidianAdapter instance (for notifications)
   * @param {LocalisationAdapter} [opts.i18n] - LocalisationAdapter instance
   */
  constructor(/** @type {any} */ opts = {}) {
    opts = opts || {};
    if (!opts.i18n || typeof opts.i18n.t !== 'function') {
      throw new Error('CapturedTableComponent requires an i18n LocalisationAdapter instance');
    }
    /** @type {Object|null} */
    this._fs = opts.fsAdapter || null;
    /** @type {Object|null} */
    this._obs = opts.obsAdapter || null;
    /** @type {LocalisationAdapter} */
    this._i18n = opts.i18n;
  }

  /**
   * Render an editable captured table into a DOM container.
   * @param {HTMLElement} container — DOM element to render into
   * @param {Object} spec — { filePath: string, rows: Array<Object> }
   */
  render(container, spec) {
    const rows = Array.isArray(spec.rows) ? spec.rows : [];
    const filePath = spec.filePath;

    const table = document.createElement("table");
    table.style.cssText = "width: 100%; border-collapse: collapse;";
    const tbody = document.createElement("tbody");
    table.appendChild(tbody);

    for (const r of rows) {
      // Section separator row
      if (r.section) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 2;
        td.textContent = r.section;
        td.style.cssText = "padding: 10px 0 4px 0; font-size: 0.85em; opacity: 0.7; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid var(--background-modifier-border);";
        tr.appendChild(td);
        tbody.appendChild(tr);
        continue;
      }

      const tr = document.createElement("tr");
      tr.style.cssText = "border-bottom: 1px solid var(--background-modifier-border);";

      const tdLabel = document.createElement("td");
      const labelText = r.icon ? `${r.icon} ${r.label}` : r.label;
      tdLabel.textContent = labelText;
      tdLabel.style.cssText = "width: 1px; padding: 6px 10px 6px 0; white-space: nowrap; opacity: 0.85;";

      const tdValue = document.createElement("td");
      if (r.displayEl instanceof Node) {
        tdValue.appendChild(r.displayEl);
      } else {
        tdValue.textContent = r.display;
      }
      tdValue.style.cssText = "padding: 6px 0;";

      if (r.edit) {
        tr.style.cursor = "pointer";
        tr.title = this._i18n.t('captured_table.click_to_edit');
        tr.addEventListener("click", async () => {
          try {
            const update = await r.edit();
            if (!update) return;
            if (this._fs) {
              await this._fs.processFrontMatter({ path: filePath }, (fm) => {
                for (const [k, v] of Object.entries(update)) fm[k] = v;
              });
            }
            if (this._obs) {
              const fields = Object.keys(update).join(", ");
              this._obs.notify(this._i18n.t('captured_table.updated', { field: fields }));
            }
          } catch (err) {
            const msg = err && err.message ? err.message : String(err);
            if (this._obs) {
              this._obs.notify(this._i18n.t('captured_table.edit_failed', { err: msg }));
            }
            console.error("[CapturedTableComponent] edit failed:", err);
          }
        });
        tdValue.style.borderBottom = "1px dashed var(--background-modifier-border-hover)";
      } else {
        tdValue.style.opacity = "0.75";
        tr.title = this._i18n.t('captured_table.read_only');
      }

      tr.appendChild(tdLabel);
      tr.appendChild(tdValue);
      tbody.appendChild(tr);
    }

    container.appendChild(table);
  }
}
