// @ts-check
/**
 * British English throughout.
 * @module
 */

import { TIMEOUTS } from '../constants/timeouts.js';

/** @typedef {import("../i18n/index.js").LocalisationAdapter} LocalisationAdapter */

export class TemplaterCapture {
  /**
   * @param {Object} deps
   * @param {Object} deps.obsAdapter - ObsidianAdapter (or mock). Must expose
   *   `.templater`, `.vault`, `.workspace`, `.fileManager`, `.notify()`.
   * @param {LocalisationAdapter} deps.i18n - LocalisationAdapter instance
   */
  constructor(deps) {
    if (!deps || !deps.obsAdapter) {
      throw new Error("TemplaterCapture requires { obsAdapter }");
    }
    if (!deps.i18n || typeof deps.i18n.t !== 'function') {
      throw new Error('TemplaterCapture requires an i18n LocalisationAdapter instance');
    }
    /** @private */ this._obs = deps.obsAdapter;
    /** @type {LocalisationAdapter} */ this._i18n = deps.i18n;
  }

  /**
   * Extract the leading emoji from a label string. Falls back to "•" when the
   * label is blank/null/undefined or has no leading token. Matches Home.md's
   * `extractEmoji`, which accepted any falsy input.
   *
   * @param {*} label
   * @returns {string}
   */
  extractEmoji(label) {
    return (label || "").split(/\s+/)[0] || "•";
  }

  /**
   * Create a new note for TODAY from `templateName` via Templater
   * (mobile-safe — no window.prompt). Looks up the template under `templates/`
   * by basename, then delegates to Templater's create_new_note_from_template.
   * Notifies on every failure path (no Templater, template missing, thrown
   * error) instead of throwing, matching the original Home.md behaviour.
   *
   * @param {string} templateName - Template basename (without ".md").
   * @returns {Promise<void>}
   */
  async captureToday(templateName) {
    const openEntryModal = typeof window !== "undefined"
      ? window["TrackerEngine"]?.plugin?.openEntryModal
      : null;
    if (typeof openEntryModal === 'function') {
      await openEntryModal({ fileClassName: templateName });
      return;
    }

    const templater = this._obs.templater;
    if (!templater) {
      this._obs.notify(this._i18n.t('templater_capture.templater_unavailable'));
      return;
    }
    const templateFile = this._findTemplate(templateName);
    if (!templateFile) {
      this._obs.notify(this._i18n.t('templater_capture.template_not_found', { name: templateName }));
      return;
    }
    try {
      await templater.create_new_note_from_template(templateFile, undefined, undefined, true);
    } catch (err) {
      const errMsg = err && err.message ? err.message : err;
      this._obs.notify(this._i18n.t('templater_capture.create_failed', { name: templateName, error: errMsg }));
      console.error(err);
    }
  }

  /**
   * Backfill a past date: prompt for a YYYY-MM-DD date (desktop window.prompt),
   * validate, then create a note and rename it to "{templateName} - {date}".
   * Preserves every guard from Home.md's `captureBackfill`:
   *   - invalid date format → notify + return
   *   - future date → notify + return
   *   - existing file for that date → open it + notify + return
   *   - today's entry already exists → notify (cannot backfill) + return
   *   - create fails → notify + return
   *   - rename fails → notify + return (note created but not renamed)
   *   - success → processFrontMatter rewrites created/aliases + notify
   *
   * @param {string} label - Human label for notifications.
   * @param {string} templateName - Template basename.
   * @returns {Promise<void>}
   */
  async captureBackfill(label, templateName) {
    const templater = this._obs.templater;
    if (!templater) {
      this._obs.notify(this._i18n ? this._i18n.t('templater_capture.templater_unavailable') : "Templater plugin not available");
      return;
    }

    // Today + yesterday in LOCAL frame (window.moment when available, else JS).
    const todayStr = this._todayStr();
    const yesterday = this._shiftDayStr(todayStr, -1);

    const promptFn = this._windowPrompt();
    const promptText = this._i18n.t('templater_capture.backfill_prompt', { label });
    const dateStr = promptFn ? promptFn(promptText, yesterday) : null;
    if (!dateStr) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      this._obs.notify(this._i18n.t('templater_capture.invalid_date_format'));
      return;
    }
    if (dateStr > todayStr) {
      this._obs.notify(this._i18n.t('templater_capture.future_date'));
      return;
    }

    const templateFile = this._findTemplate(templateName);
    if (!templateFile) {
      this._obs.notify(this._i18n.t('templater_capture.template_not_found', { name: templateName }));
      return;
    }

    const targetBasename = `${templateName} - ${dateStr}`;

    // Existing entry for that date → open it instead of duplicating.
    const existing = this._findFileByBasename(targetBasename);
    if (existing) {
      const workspace = this._obs.workspace;
      if (workspace && workspace.openLinkText) {
        await workspace.openLinkText(existing.path, "", false);
      }
      this._obs.notify(this._i18n.t('templater_capture.opened_existing', { name: targetBasename }));
      return;
    }

    // Today's entry already exists → cannot backfill (would collide).
    const todayBasename = `${templateName} - ${todayStr}`;
    if (this._hasFileByBasename(todayBasename)) {
      this._obs.notify(this._i18n.t('templater_capture.cannot_backfill', { name: templateName }));
      return;
    }

    try {
      await templater.create_new_note_from_template(templateFile, undefined, undefined, true);
    } catch (err) {
      const errMsg = err && err.message ? err.message : err;
      this._obs.notify(this._i18n.t('templater_capture.create_failed', { name: templateName, error: errMsg }));
      console.error(err);
      return;
    }

    // Templater opens the new note asynchronously; wait briefly for it to land.
    await new Promise((r) => setTimeout(r, TIMEOUTS.TEMPLATER_CAPTURE_DELAY_MS));

    const workspace = this._obs.workspace;
    const activeFile = workspace && workspace.getActiveFile ? workspace.getActiveFile() : null;
    if (!activeFile) {
      this._obs.notify(this._i18n.t('templater_capture.no_active_file_after_create'));
      return;
    }

    const newPath = (activeFile.parent ? activeFile.parent.path + "/" : "") + targetBasename + ".md";
    const fileManager = this._obs.fileManager;
    try {
      if (fileManager && fileManager.renameFile) {
        await fileManager.renameFile(activeFile, newPath);
      }
    } catch (err) {
      const errMsg = err && err.message ? err.message : err;
      this._obs.notify(this._i18n.t('templater_capture.rename_failed', { error: errMsg }));
      return;
    }

    // Rewrite the frontmatter so created/aliases reflect the backfill date.
    if (fileManager && fileManager.processFrontMatter) {
      await fileManager.processFrontMatter(activeFile, (fm) => {
        fm.created = `${dateStr}T00:00`;
        if (fm.title) fm.title = targetBasename;
        if (Array.isArray(fm.aliases)) {
          fm.aliases = fm.aliases.map((a) =>
            typeof a === "string" && a.includes(todayStr) ? a.replace(todayStr, dateStr) : a
          );
        } else if (typeof fm.aliases === "string" && fm.aliases.includes(todayStr)) {
          fm.aliases = fm.aliases.replace(todayStr, dateStr);
        }
      });
    }

    this._obs.notify(this._i18n.t('templater_capture.backfill_success', { label, date: dateStr }));
  }

  /**
   * Build a compact tap-to-log + backfill link span. When `logged` is true the
   * "today" side renders a ✅ (no link); otherwise it renders the label's emoji
   * as a captureToday link. The ↶ backfill link is always present.
   * Reproduces Home.md's `captureLink` inline styles faithfully.
   *
   * @param {string} label - Human label (leading emoji extracted for the link).
   * @param {string} templateName - Template basename (empty → em-dash span).
   * @param {boolean} logged - Has today's entry already been logged?
   * @returns {HTMLElement} A <span> ready to append.
   */
  captureLink(label, templateName, logged) {
    const span = document.createElement("span");
    span.style.cssText = "white-space: nowrap;";

    if (!templateName) {
      span.textContent = "—";
      return span;
    }

    if (logged) {
      const tick = document.createElement("span");
      tick.textContent = "✅";
      tick.style.marginRight = "6px";
      span.appendChild(tick);
    } else {
      const emoji = this.extractEmoji(label);
      const todayLink = document.createElement("a");
      todayLink.textContent = emoji;
      todayLink.href = "#";
      todayLink.title = this._i18n.t('templater_capture.link_title_log', { label });
      todayLink.style.cssText = `
        display: inline-block;
        padding: 4px 10px;
        background: #e5e5fa;
        border-radius: 4px;
        text-decoration: none;
        color: #10103a;
        font-size: 1.1em;
        font-weight: 500;
        line-height: 1;
        margin-right: 4px;
      `;
      todayLink.onclick = async (e) => {
        e.preventDefault();
        await this.captureToday(templateName);
      };
      span.appendChild(todayLink);
    }

    const backfillLink = document.createElement("a");
    backfillLink.textContent = "↶";
    backfillLink.href = "#";
    backfillLink.title = this._i18n.t('templater_capture.link_title_backfill', { label });
    backfillLink.style.cssText = `
      display: inline-block;
      padding: 4px 8px;
      background: #f0e5d5;
      border-radius: 4px;
      text-decoration: none;
      color: #553e00;
      font-size: 1em;
      line-height: 1;
    `;
    backfillLink.onclick = async (e) => {
      e.preventDefault();
      await this.captureBackfill(label, templateName);
    };
    span.appendChild(backfillLink);

    return span;
  }

  // ── Private helpers ─────────────────────────────────────────────────────

  /**
   * Find a template file under `templates/` by basename.
   * @param {string} templateName
   * @returns {Object|null}
   * @private
   */
  _findTemplate(templateName) {
    const vault = this._obs.vault;
    if (!vault || !vault.getFiles) return null;
    try {
      return vault.getFiles().find((f) =>
        f.path && f.path.startsWith("templates/") && f.basename === templateName
      ) || null;
    } catch (_) { return null; }
  }

  /**
   * Find any file by exact basename.
   * @param {string} basename
   * @returns {Object|null}
   * @private
   */
  _findFileByBasename(basename) {
    const vault = this._obs.vault;
    if (!vault || !vault.getFiles) return null;
    try {
      return vault.getFiles().find((f) => f.basename === basename) || null;
    } catch (_) { return null; }
  }

  /**
   * Does any file exist with this basename?
   * @param {string} basename
   * @returns {boolean}
   * @private
   */
  _hasFileByBasename(basename) {
    return this._findFileByBasename(basename) !== null;
  }

  /**
   * Today's date as a YYYY-MM-DD string in the LOCAL frame. Prefers
   * window.moment (Obsidian's global) to match Home.md exactly; falls back to
   * local calendar fields.
   * @returns {string}
   * @private
   */
  _todayStr() {
    const m = this._moment();
    return m ? m().format("YYYY-MM-DD") : this._localISO(new Date());
  }

  /**
   * Shift a YYYY-MM-DD string by `deltaDays` (LOCAL frame). Prefers
   * window.moment when available.
   * @param {string} iso
   * @param {number} deltaDays
   * @returns {string}
   * @private
   */
  _shiftDayStr(iso, deltaDays) {
    const m = this._moment();
    if (m) return m(iso).add(deltaDays, "day").format("YYYY-MM-DD");
    const ms = Date.parse(iso + "T00:00:00");
    return this._localISO(new Date(ms + deltaDays * 86400000));
  }

  /**
   * Access the Obsidian-injected `window.moment` global (or null when absent).
   * Bracket access keeps this `@ts-check`-clean (moment is a runtime global,
   * not in TS's lib). Pure accessor — no side effects.
   * @returns {Function|null}
   * @private
   */
  _moment() {
    return (typeof window !== "undefined" && window["moment"]) ? window["moment"] : null;
  }

  /**
   * Access `window.prompt` when available (null otherwise). Bracket-style to
   * keep this `@ts-check`-clean and to make the mobile-safety guard explicit:
   * callers MUST check for null before prompting.
   * @returns {Function|null}
   * @private
   */
  _windowPrompt() {
    return (typeof window !== "undefined" && typeof window["prompt"] === "function")
      ? window["prompt"] : null;
  }

  /**
   * YYYY-MM-DD from a Date's LOCAL calendar fields (never UTC).
   * @param {Date} d
   * @returns {string}
   * @private
   */
  _localISO(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
}
