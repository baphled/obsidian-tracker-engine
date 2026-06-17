// @ts-check
/**
 * ObservationButtonWidget — "➕ Add observation" affordance for any tracker entry.
 *
 * Extracted from TrackerWidgets.renderAddObservationButton().
 * Creates a 📓 Observation Log entry pre-linked to the current note.
 *
 * Usage:
 *   import { ObservationButtonWidget } from '../widgets/ObservationButtonWidget.js';
 *   const widget = new ObservationButtonWidget({ obsAdapter, dvAdapter });
 *   widget.render(container, { currentNote: dv.current() });
 *
 * @module
 */

export class ObservationButtonWidget {
  /**
   * @param {Object} opts
   * @param {Object} opts.obsAdapter — ObsidianAdapter instance
   * @param {Object} [opts.dvAdapter] — optional DataviewAdapter (for dv.current())
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object} */
    this._obs = opts.obsAdapter;
    /** @type {Object|null} */
    this._dv = opts.dvAdapter || null;
  }

  /**
   * Render the observation button.
   * @param {HTMLElement} container — DOM element
   * @param {Object} [opts]
   * @param {Object} [opts.currentNote] — current Dataview page (for pre-linking)
   * @param {string} [opts.templatePath] — template path override
   * @param {string} [opts.label] — button label override
   * @param {string} [opts.icon] — button icon override
   * @param {string} [opts.color] — CSS colour override
   */
  render(container, opts) {
    opts = opts || {};
    const TEMPLATE = opts.templatePath || "templates/📓 Observation Log.md";

    const btn = document.createElement("button");
    btn.textContent = `${opts.icon || "📓"} ${opts.label || "Add observation"}`;
    btn.style.cssText = `
      padding: 8px 16px;
      font-size: 0.95em;
      font-weight: 500;
      background: ${opts.color || "var(--background-modifier-border)"};
      color: var(--text-normal);
      border: none;
      border-radius: 6px;
      cursor: pointer;
      margin: 10px 0;
      transition: opacity 0.2s ease;
    `;
    btn.addEventListener("mouseenter", () => { btn.style.opacity = "0.85"; });
    btn.addEventListener("mouseleave", () => { btn.style.opacity = "1"; });

    btn.addEventListener("click", async () => {
      try {
        const vault = this._obs.vault;
        if (!vault) {
          this._obs.notify("Vault API not available");
          return;
        }

        const templateFile = vault.getAbstractFileByPath(TEMPLATE);
        if (!templateFile) {
          this._obs.notify(`Template not found: ${TEMPLATE}`);
          return;
        }

        // Stash the originating note's wikilink for the template to pick up.
        try {
          const current = opts.currentNote || (this._dv ? this._dv.current() : null);
          const name = current && current.file ? current.file.name : null;
          window._observationSource = name ? `[[${name}]]` : null;
        } catch (e) {
          window._observationSource = null;
        }

        const templater = this._obs.templater;
        if (templater && typeof templater.create_new_note_from_template === "function") {
          await templater.create_new_note_from_template(templateFile, null, undefined, true);
          this._obs.notify("Observation created — linked to this entry");
        } else {
          const cmds = this._obs.commands;
          if (cmds) {
            cmds.executeCommandById("templater-obsidian:insert-templater-command");
            this._obs.notify("Templater modal opened — select 📓 Observation Log");
          } else {
            this._obs.notify("Templater plugin not available");
          }
        }
      } catch (err) {
        try { window._observationSource = null; } catch (e) { /* ignore */ }
        this._obs.notify(`Failed to create observation: ${err && err.message ? err.message : String(err)}`);
      }
    });

    container.appendChild(btn);
  }
}
