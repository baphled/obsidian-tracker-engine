// @ts-check
/**
 * NewEntryButtonWidget — prominent button that creates a new tracker entry.
 *
 * Extracted from TrackerWidgets.renderNewEntryButton().
 * Accepts ObsidianAdapter for Templater integration and notifications.
 *
 * Usage:
 *   import { NewEntryButtonWidget } from '../widgets/NewEntryButtonWidget.js';
 *   const widget = new NewEntryButtonWidget({ obsAdapter });
 *   widget.render(container, { label: "Add Caffeine", fileClassName: "☕ Caffeine Log" });
 *
 * @module
 */

export class NewEntryButtonWidget {
  /**
   * @param {any} [opts]
   */
  constructor({ obsAdapter, i18n } = {}) {
    if (!i18n || typeof i18n.t !== 'function') {
      throw new Error('NewEntryButtonWidget requires an i18n LocalisationAdapter instance');
    }
    /** @type {Object} */
    this._obs = obsAdapter;
    /** @type {Object} */
    this._i18n = i18n;
  }

  /**
   * Render a new-entry button.
   * @param {HTMLElement} container - DOM element
   * @param {Object} [opts]
   * @param {string} opts.label - button label (e.g. "Add Caffeine")
 * @param {string} [opts.fileClassName] - FileClass to open in the modal
 * @param {string} [opts.templatePath] - legacy template path fallback
   * @param {string} [opts.icon] - emoji prefix (default "➕")
   * @param {string} [opts.color] - CSS colour override
   * @param {Object} [opts.i18n] - LocalisationAdapter instance for translated notifications
   */
  render(container, opts) {
    const o = /** @type {any} */ (opts || {});
    const btn = document.createElement("button");
    btn.textContent = `${o.icon || "➕"} ${o.label}`;
    btn.style.cssText = `
      padding: 10px 20px;
      font-size: 1em;
      font-weight: 500;
      background: ${o.color || "var(--interactive-accent)"};
      color: var(--text-on-accent);
      border: none;
      border-radius: 6px;
      cursor: pointer;
      margin: 10px 0;
      transition: opacity 0.2s ease;
    `;

    btn.addEventListener("mouseenter", () => { btn.style.opacity = "0.85"; });
    btn.addEventListener("mouseleave", () => { btn.style.opacity = "1"; });

    btn.addEventListener("click", async () => {
      const t = this._i18n.t.bind(this._i18n);
      try {
        const plugin = /** @type {any} */ (window).TrackerEngine?.plugin;
        const fileClassName = o.fileClassName || (typeof o.templatePath === 'string'
          ? o.templatePath.replace(/^.*\//, '').replace(/\.md$/, '')
          : null);
        if (plugin && typeof plugin.openEntryModal === 'function' && fileClassName) {
          plugin.openEntryModal({ fileClassName });
          this._obs.notify(t('widget.new_entry.templater_modal_opened'));
          return;
        }

        const templater = this._obs.templater;
        const vault = this._obs.vault;
        if (!vault) {
          this._obs.notify(t('widget.new_entry.vault_unavailable'));
          return;
        }

        const templateFile = vault.getAbstractFileByPath
          ? vault.getAbstractFileByPath(o.templatePath)
          : null;
        if (!templateFile) {
          this._obs.notify(t('widget.new_entry.template_not_found', { path: o.templatePath }));
          return;
        }

        if (templater && typeof templater.create_new_note_from_template === "function") {
          await templater.create_new_note_from_template(templateFile, null, undefined, true);
          this._obs.notify(t('widget.new_entry.created_from_template', { label: o.label }));
        } else {
          const cmds = this._obs.commands;
          if (cmds) {
            cmds.executeCommandById("templater-obsidian:insert-templater-command");
            this._obs.notify(t('widget.new_entry.templater_modal_opened'));
          } else {
            this._obs.notify(t('widget.new_entry.templater_unavailable'));
          }
        }
      } catch (err) {
        this._obs.notify(t('widget.new_entry.create_failed', { error: err && err.message ? err.message : String(err) }));
      }
    });

    container.appendChild(btn);
  }
}
