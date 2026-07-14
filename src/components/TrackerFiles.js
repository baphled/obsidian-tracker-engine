// @ts-check
/**
 * British English throughout.
 *
 * Usage:
 *   import { TrackerFiles } from '../components/TrackerFiles.js';
 *   const tf = new TrackerFiles({ fsAdapter, obsAdapter });
 *   const ok = await tf.writeFrontmatter("path/to/note.md", (fm) => { fm.foo = 1; });
 *
 * @module
 */

import { TIMEOUTS } from '../constants/timeouts.js';

/** @typedef {import("../i18n/index.js").LocalisationAdapter} LocalisationAdapter */

export class TrackerFiles {
  /**
   * @param {Object} [opts]
   * @param {Object} [opts.fsAdapter] - FileSystemAdapter instance
   * @param {Object} [opts.obsAdapter] - ObsidianAdapter instance
   * @param {LocalisationAdapter} [opts.i18n] - LocalisationAdapter instance
   */
  constructor(/** @type {any} */ opts = {}) {
    opts = opts || {};
    if (!opts.i18n || typeof opts.i18n.t !== 'function') {
      throw new Error('TrackerFiles requires an i18n LocalisationAdapter instance');
    }
    /** @type {Object} */
    this._fs = opts.fsAdapter;
    /** @type {Object} */
    this._obs = opts.obsAdapter;
    /** @type {LocalisationAdapter} */
    this._i18n = opts.i18n;
  }

  /**
   * Resolve a vault path to a TFile, returning { file, error }.
   * @param {string} filePath — vault-relative path
   * @returns {{ file: Object|null, error: string|null }}
   */
  resolveTFile(filePath) {
    const f = this._fs.getAbstractFileByPath(filePath);
    const isTFile = this._obs && this._obs.TFile ? f instanceof this._obs.TFile : true;
    if (!f) return { file: null, error: this._i18n.t('file.resolve_failed', { path: filePath }) };
    if (!isTFile) {
      return {
        file: null,
        error: this._i18n.t('file.not_tfile', { type: f.constructor && f.constructor.name }),
      };
    }
    return { file: f, error: null };
  }

  /**
   * Mutate frontmatter via FileSystemAdapter (which delegates to
   * Obsidian's processFrontMatter API). Auto-stamps `modified`.
   * Returns true on success, false on failure.
   * @param {string} filePath — vault-relative path
   * @param {(fm: Object) => void} mutator — receives parsed frontmatter
   * @returns {Promise<boolean>}
   */
  async writeFrontmatter(filePath, mutator) {
    const { file, error } = this.resolveTFile(filePath);
    if (error) {
      if (this._obs) this._obs.notify(error);
      return false;
    }
    try {
      return await this._fs.processFrontMatter(file, (fm) => {
        mutator(fm);
        fm.modified = new Date().toISOString();
      });
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      if (this._obs) this._obs.notify(this._i18n.t('file.write_failed', { err: msg }));
      return false;
    }
  }

  /**
   * Append free-text content to a note's Notes section. Looks for heading
   * variants (## 📝 Notes, ## Notes, ## Observations). Falls back to
   * appending a new section at end-of-file.
   * Returns true on success, false on failure.
   * @param {string} filePath — vault-relative path
   * @param {string} content — free-text to append
   * @returns {Promise<boolean>}
   */
  async appendToNotesSection(filePath, content) {
    if (!content || typeof content !== "string") {
      return false;
    }
    const { file, error } = this.resolveTFile(filePath);
    if (error) {
      if (this._obs) this._obs.notify(error);
      return false;
    }
    try {
      const original = await this._fs.read(file);
      const headingPatterns = [
        /^##\s+📝\s+Notes\s*$/im,
        /^##\s+Notes\s*$/im,
        /^##\s+Observations\s*$/im,
      ];
      const stamp = this._localStamp(new Date());
      const line = `\n- ${stamp} — ${content.trim()}`;
      let updated = original;
      let matched = false;

      for (const re of headingPatterns) {
        const m = original.match(re);
        if (!m) continue;
        matched = true;
        const idx = /** @type {number} */ (m.index) + m[0].length;
        updated = original.slice(0, idx) + line + original.slice(idx);
        break;
      }
      if (!matched) {
        const heading = this._i18n.t('file.notes_heading');
        updated = original.replace(/\s*$/, "") + `\n\n${heading}${line}\n`;
      }
      await this._fs.write(file, updated);
      return true;
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      if (this._obs) this._obs.notify(this._i18n.t('file.append_failed', { err: msg }));
      return false;
    }
  }

  /**
   * Create a tracker entry dated to an arbitrary day.
   *
   * Resolves the template, creates via Templater, then re-dates the
   * resulting note's frontmatter (date, created, title, aliases) and
   * filename to the target date.
   *
   * @param {string} templatePath — vault path or basename of template
   * @param {string} targetDateISO — YYYY-MM-DD
   * @returns {Promise<string|null>} — created/opened file path, or null on failure
   */
  async createDatedEntry(templatePath, targetDateISO) {
    try {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(targetDateISO || ""))) {
        if (this._obs) this._obs.notify(this._i18n.t('file.invalid_date', { date: targetDateISO }));
        return null;
      }

      // 1. Resolve template file (by path, then by basename under templates/)
      let templateFile = this._fs.getAbstractFileByPath(templatePath);
      const isTFile = this._obs && this._obs.TFile ? templateFile instanceof this._obs.TFile : true;
      if (!isTFile) {
        const wantBase = String(templatePath).replace(/^.*\//, "").replace(/\.md$/, "");
        templateFile = this._fs.getFiles().find((f) =>
          f.path && f.path.startsWith("templates/") && f.basename === wantBase
        ) || null;
      }
      if (!templateFile) {
        if (this._obs) this._obs.notify(this._i18n.t('file.template_not_found', { path: templatePath }));
        return null;
      }

      // Today's date string
      const todayISO = (() => {
        const d = new Date();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${d.getFullYear()}-${m}-${day}`;
      })();

      // 2. Create via Templater
      const templater = this._obs && this._obs.templater;
      if (!templater || typeof templater.create_new_note_from_template !== "function") {
        if (this._obs) this._obs.notify(this._i18n.t('file.templater_unavailable'));
        return null;
      }
      await templater.create_new_note_from_template(templateFile, undefined, undefined, true);

      // 3. Settle, then grab the created note
      await new Promise((r) => setTimeout(r, TIMEOUTS.FILE_OPERATION_DELAY_MS));
      const activeFile = this._obs.workspace && this._obs.workspace.getActiveFile();
      const isActiveTFile = this._obs && this._obs.TFile ? activeFile instanceof this._obs.TFile : true;
      if (!activeFile || !isActiveTFile) {
        if (this._obs) this._obs.notify(this._i18n.t('file.no_active_file'));
        return null;
      }

      // 4. Re-date frontmatter
      const success = await this._fs.processFrontMatter(activeFile, (fm) => {
        fm.date = `${targetDateISO}T00:00`;
        fm.created = `${targetDateISO}T00:00`;
        if (typeof fm.title === "string" && fm.title.includes(todayISO)) {
          fm.title = fm.title.split(todayISO).join(targetDateISO);
        }
        if (Array.isArray(fm.aliases)) {
          fm.aliases = fm.aliases.map((a) =>
            (typeof a === "string" && a.includes(todayISO)) ? a.split(todayISO).join(targetDateISO) : a
          );
        } else if (typeof fm.aliases === "string" && fm.aliases.includes(todayISO)) {
          fm.aliases = fm.aliases.split(todayISO).join(targetDateISO);
        }
      });

      // 5. Re-date filename if it embeds today's date
      let finalPath = activeFile.path;
      if (activeFile.basename && activeFile.basename.includes(todayISO)) {
        const newBase = activeFile.basename.split(todayISO).join(targetDateISO);
        const folder = activeFile.parent ? `${activeFile.parent.path}/` : "";
        const candidate = `${folder}${newBase}.md`;
        if (candidate !== activeFile.path && !this._fs.getAbstractFileByPath(candidate)) {
          try {
            await this._fs.renameFile(activeFile, candidate);
            finalPath = candidate;
          } catch (err) {
            const msg = err && err.message ? err.message : String(err);
            if (this._obs) this._obs.notify(this._i18n.t('file.entry_dated_rename_failed', { err: msg }));
          }
        }
      }

      if (this._obs) this._obs.notify(this._i18n.t('file.entry_dated', { date: targetDateISO }));
      return finalPath;
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      if (this._obs) this._obs.notify(this._i18n.t('file.add_entry_failed', { err: msg }));
      return null;
    }
  }

  /**
   * YYYY-MM-DD HH:mm for "now", read off LOCAL calendar fields.
   * @param {Date} d
   * @returns {string}
   */
  _localStamp(d) {
    const y = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${y}-${mo}-${day} ${hh}:${mm}`;
  }
}
