// @ts-check
/**
 * ObservationButtonWidget — "➕ Add observation" affordance for any tracker entry.
 *
 * Extracted from TrackerWidgets.renderAddObservationButton().
 * Opens a 📓 Observation Log entry modal pre-linked to the current note.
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
   * @param {any} [opts]
   */
  constructor({ obsAdapter, dvAdapter, i18n } = {}) {
    if (!i18n || typeof i18n.t !== 'function') {
      throw new Error('ObservationButtonWidget requires an i18n LocalisationAdapter instance');
    }
    /** @type {Object} */
    this._obs = obsAdapter;
    /** @type {Object|null} */
    this._dv = dvAdapter || null;
    /** @type {Object} */
    this._i18n = i18n;
  }

  /**
   * Render the observation button.
   * @param {HTMLElement} container - DOM element
   * @param {Object} [opts]
   * @param {Object} [opts.currentNote] - current Dataview page (for pre-linking)
 * @param {string} [opts.templatePath] - legacy template path override
   * @param {string} [opts.label] - button label override
   * @param {string} [opts.icon] - button icon override
   * @param {string} [opts.color] - CSS colour override
   * @param {Object} [opts.i18n] - LocalisationAdapter instance for translated notifications
   */
  render(container, opts) {
    const o = /** @type {any} */ (opts || {});
    const t = this._i18n.t.bind(this._i18n);
    const TEMPLATE = o.templatePath || "templates/📓 Observation Log.md";

    const btn = document.createElement("button");
    btn.textContent = `${o.icon || "📓"} ${o.label || "Add observation"}`;
    btn.style.cssText = `
      padding: 8px 16px;
      font-size: 0.95em;
      font-weight: 500;
      background: ${o.color || "var(--background-modifier-border)"};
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
        const plugin = /** @type {any} */ (window).TrackerEngine?.plugin;
        const current = o.currentNote || (this._dv ? this._dv.current() : null);
        const name = current && current.file ? current.file.name : null;
        const linkedEntry = name ? `[[${name}]]` : '';
        if (plugin && typeof plugin.openEntryModal === 'function') {
          plugin.openEntryModal({
            fileClassName: 'Observation Log',
            initialValues: { linked_entry: linkedEntry },
          });
          this._obs.notify(t('widget.observation.templater_modal_opened'));
          return;
        }

        const vault = this._obs.vault;
        if (!vault) {
          this._obs.notify(t('widget.observation.vault_unavailable'));
          return;
        }

        const templateFile = vault.getAbstractFileByPath(TEMPLATE);
        if (!templateFile) {
          this._obs.notify(t('widget.observation.template_not_found', { path: TEMPLATE }));
          return;
        }

        // Stash the originating note's wikilink for the template to pick up.
        try {
          const win = /** @type {any} */ (window);
          win._observationSource = linkedEntry || null;
        } catch (e) {
          const win = /** @type {any} */ (window);
          win._observationSource = null;
        }

        const templater = this._obs.templater;
        if (templater && typeof templater.create_new_note_from_template === "function") {
          await templater.create_new_note_from_template(templateFile, null, undefined, true);
          this._obs.notify(t('widget.observation.created'));
        } else {
          const cmds = this._obs.commands;
          if (cmds) {
            cmds.executeCommandById("templater-obsidian:insert-templater-command");
            this._obs.notify(t('widget.observation.templater_modal_opened'));
          } else {
            this._obs.notify(t('widget.observation.templater_unavailable'));
          }
        }
      } catch (err) {
        try { const win = /** @type {any} */ (window); win._observationSource = null; } catch (e) { /* ignore */ }
        this._obs.notify(t('widget.observation.create_failed', { error: err && err.message ? err.message : String(err) }));
      }
    });

    container.appendChild(btn);
  }
}
