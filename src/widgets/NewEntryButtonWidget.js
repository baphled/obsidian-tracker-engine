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
 *   widget.render(container, { label: "Add Caffeine", templatePath: "templates/☕ Caffeine Log.md" });
 *
 * @module
 */

export class NewEntryButtonWidget {
  /**
   * @param {Object} opts
   * @param {Object} opts.obsAdapter — ObsidianAdapter instance
   */
  constructor(opts) {
    opts = opts || {};
    /** @type {Object} */
    this._obs = opts.obsAdapter;
  }

  /**
   * Render a new-entry button.
   * @param {HTMLElement} container — DOM element
   * @param {Object} opts
   * @param {string} opts.label — button label (e.g. "Add Caffeine")
   * @param {string} opts.templatePath — vault path to template
   * @param {string} [opts.icon] — emoji prefix (default "➕")
   * @param {string} [opts.color] — CSS colour override
   */
  render(container, opts) {
    const btn = document.createElement("button");
    btn.textContent = `${opts.icon || "➕"} ${opts.label}`;
    btn.style.cssText = `
      padding: 10px 20px;
      font-size: 1em;
      font-weight: 500;
      background: ${opts.color || "var(--interactive-accent)"};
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
      try {
        const templater = this._obs.templater;
        const vault = this._obs.vault;
        if (!vault) {
          this._obs.notify("Vault API not available");
          return;
        }

        const templateFile = vault.getAbstractFileByPath
          ? vault.getAbstractFileByPath(opts.templatePath)
          : null;
        if (!templateFile) {
          this._obs.notify(`Template not found: ${opts.templatePath}`);
          return;
        }

        if (templater && typeof templater.create_new_note_from_template === "function") {
          await templater.create_new_note_from_template(templateFile, null, undefined, true);
          this._obs.notify(`Created from template: ${opts.label}`);
        } else {
          // Fallback to command
          const cmds = this._obs.commands;
          if (cmds) {
            cmds.executeCommandById("templater-obsidian:insert-templater-command");
            this._obs.notify("Templater modal opened — select template and confirm");
          } else {
            this._obs.notify("Templater plugin not available");
          }
        }
      } catch (err) {
        this._obs.notify(`Failed to create entry: ${err && err.message ? err.message : String(err)}`);
      }
    });

    container.appendChild(btn);
  }
}
