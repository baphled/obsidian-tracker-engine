// @ts-check
/**
 * TrackerScaffold — abstracts the Templater file preamble boilerplate.
 *
 * Handles file rename, move, and deduplication for tracker templates.
 * Each static method accepts the Templater `tp` object directly (not via
 * constructor) because `tp` is only available inside the `<%* %>` block
 * and changes per template invocation.
 *
 * British English throughout.
 *
 * @module templater/scaffold/TrackerScaffold
 */

/**
 * @typedef {Object} ScaffoldOptions
 * @property {string} prefix - Display prefix (e.g. "🌿 Cannabis Dose Log")
 * @property {string} dest - Destination folder path
 */

/**
 * @typedef {Object} SimpleOptions
 * @property {string} prefix - Display prefix
 * @property {string} dest - Destination folder path
 */

/**
 * @typedef {Object} RenameOptions
 * @property {string} prefix - Display prefix
 */

export class TrackerScaffold {
  /**
   * Canonical full preamble with dedup guard + TARGET check.
   *
   * 1. Builds TITLE from prefix + timestamp
   * 2. Checks if TARGET exists → opens existing if so
   * 3. Renames with dedup counter if needed
   * 4. Moves to destination folder
   *
   * Used by 31 templates (cannabis, audhd, nicotine, caffeine, etc.).
   *
   * @param {object} tp - Templater tp object
   * @param {ScaffoldOptions} options
   */
  static async create(tp, { prefix, dest }) {
    const timestamp = tp.date.now('YYYY-MM-DD HHmm');
    let title = `${prefix} - ${timestamp}`;
    const target = `${dest}/${title}.md`;

    if (await tp.file.exists(target)) {
      // @ts-expect-error — `app` is an Obsidian global injected at runtime
      await app.workspace.openLinkText(target, '', false);
      return;
    }

    let n = 1;
    while (await tp.file.exists(`${dest}/${title}${n > 1 ? ` - ${n}` : ''}.md`)) {
      n++;
    }
    if (n > 1) title = `${title} - ${n}`;

    await tp.file.rename(title);
    if (tp.file.folder(true) !== dest) {
      await tp.file.move(`${dest}/${title}`);
    }
  }

  /**
   * Simple rename + move (no dedup guard).
   *
   * Used by 14 templates (weekly check-in, emotion mapping, etc.).
   *
   * @param {object} tp - Templater tp object
   * @param {SimpleOptions} options
   */
  static async createSimple(tp, { prefix, dest }) {
    const title = `${prefix} - ${tp.date.now('YYYY-MM-DD')}`;
    await tp.file.rename(title);
    if (tp.file.folder(true) !== dest) {
      await tp.file.move(`${dest}/${title}`);
    }
  }

  /**
   * Rename only (no move, no dedup).
   *
   * Used by 5 templates (archetype, council meeting, etc.).
   *
   * @param {object} tp - Templater tp object
   * @param {RenameOptions} options
   */
  static async createRenameOnly(tp, { prefix }) {
    const title = `${prefix} - ${tp.date.now('YYYY-MM-DD')}`;
    await tp.file.rename(title);
  }
}
