// @ts-check

/**
 * FileSystemAdapter — wraps Obsidian vault I/O behind an injectable interface.
 *
 * Real implementation delegates to app.vault, app.fileManager and
 * app.metadataCache. Mock implementations use in-memory stores for testing.
 *
 * Usage (real):
 *   const fsAdapter = new FileSystemAdapter();
 *   const file = fsAdapter.getAbstractFileByPath("path/to/note.md");
 *   const content = await fsAdapter.read(file);
 *
 * Usage (mock):
 *   const fsAdapter = new MockFileSystemAdapter({ "path/to/note.md": "---\nfoo: 1\n---\nbody" });
 *   const content = await fsAdapter.readByPath("path/to/note.md");
 */
export class FileSystemAdapter {
  constructor() {
    /** @type {import("obsidian").TFile|null} */
    this._TFile = null;
    this._init();
  }

  /** Initialise the Obsidian dependency. */
  _init() {
    try {
      const obs = require("obsidian");
      this._TFile = obs.TFile;
    } catch (e) {
      // Not running inside Obsidian — mock implementations handle this.
    }
  }

  /**
   * Resolve a vault path to a TFile instance.
   * @param {string} path — vault-relative path
   * @returns {import("obsidian").TFile|null}
   */
  getAbstractFileByPath(path) {
    try {
      const f = app.vault.getAbstractFileByPath(path);
      return f || null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Resolve a path to a TFile (strict — rejects non-TFile results).
   * @param {string} path
   * @returns {import("obsidian").TFile|null}
   */
  getFileByPath(path) {
    try {
      const f = app.vault.getFileByPath ? app.vault.getFileByPath(path) : null;
      if (f && this._TFile && f instanceof this._TFile) return f;
      return null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Read a file's text content.
   * @param {import("obsidian").TFile} file
   * @returns {Promise<string>}
   */
  async read(file) {
    try {
      return await app.vault.read(file);
    } catch (e) {
      console.warn("[FileSystemAdapter] read failed:", file.path, e);
      throw e;
    }
  }

  /**
   * Write text content to a file.
   * @param {import("obsidian").TFile} file
   * @param {string} content
   * @returns {Promise<void>}
   */
  async write(file, content) {
    try {
      await app.vault.modify(file, content);
    } catch (e) {
      console.warn("[FileSystemAdapter] write failed:", file.path, e);
      throw e;
    }
  }

  /**
   * Process a file's frontmatter via Obsidian's safe API.
   * @param {import("obsidian").TFile} file
   * @param {(fm: Object) => void} mutator
   * @returns {Promise<boolean>} — true on success
   */
  async processFrontMatter(file, mutator) {
    try {
      await app.fileManager.processFrontMatter(file, mutator);
      return true;
    } catch (e) {
      console.warn("[FileSystemAdapter] processFrontMatter failed:", file.path, e);
      return false;
    }
  }

  /**
   * Get cached frontmatter/metadata for a file.
   * @param {import("obsidian").TFile} file
   * @returns {Object|null}
   */
  getFileCache(file) {
    try {
      return app.metadataCache.getFileCache(file) || null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Get all files in the vault.
   * @returns {import("obsidian").TFile[]}
   */
  getFiles() {
    try {
      return app.vault.getFiles();
    } catch (e) {
      return [];
    }
  }

  /**
   * Get the currently active file.
   * @returns {import("obsidian").TFile|null}
   */
  getActiveFile() {
    try {
      return app.workspace.getActiveFile() || null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Rename a file to a new path.
   * @param {import("obsidian").TFile} file
   * @param {string} newPath
   * @returns {Promise<void>}
   */
  async renameFile(file, newPath) {
    try {
      await app.fileManager.renameFile(file, newPath);
    } catch (e) {
      console.warn("[FileSystemAdapter] renameFile failed:", file.path, "->", newPath, e);
      throw e;
    }
  }

  /**
   * Subscribe to vault events.
   * @param {"modified"|"deleted"|"renamed"|"created"} event
   * @param {Function} callback
   * @returns {Object|null} — event reference (for offref)
   */
  on(event, callback) {
    try {
      return app.vault.on(event, callback);
    } catch (e) {
      return null;
    }
  }

  /**
   * Subscribe to metadataCache events.
   * @param {"changed"|"resolved"} event
   * @param {Function} callback
   * @returns {Object|null}
   */
  onMetadataChange(event, callback) {
    try {
      return app.metadataCache.on(event, callback);
    } catch (e) {
      return null;
    }
  }

  /**
   * Detach an event listener.
   * @param {Object} eventRef — the reference returned by `on()` / `onMetadataChange()`
   */
  offref(eventRef) {
    try {
      if (eventRef && typeof eventRef === "object") {
        // Obsidian's event system: the owner exposes offref(ref).
        // We need to know which owner produced the ref.
        // This method attempts both vault and metadataCache.
        if (app.vault && typeof app.vault.offref === "function") {
          app.vault.offref(eventRef);
        }
        if (app.metadataCache && typeof app.metadataCache.offref === "function") {
          app.metadataCache.offref(eventRef);
        }
      }
    } catch (e) {
      // Best-effort cleanup
    }
  }
}
