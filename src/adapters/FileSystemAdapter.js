// @ts-check

import { ADAPTER_PREFIXES } from "../constants/messages.js";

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
      console.warn(`${ADAPTER_PREFIXES.FILESYSTEM} read failed:`, file.path, e);
      throw e;
    }
  }

  /**
   * Write text content to an existing file.
   * @param {import("obsidian").TFile} file
   * @param {string} content
   * @returns {Promise<void>}
   */
  async write(file, content) {
    try {
      await app.vault.modify(file, content);
    } catch (e) {
      console.warn(`${ADAPTER_PREFIXES.FILESYSTEM} write failed:`, file.path, e);
      throw e;
    }
  }

  /**
   * Create a new file in the vault with the given content.
   * Ensures parent directory exists before creating the file.
   * @param {string} path — vault-relative path
   * @param {string} content — file content
   * @returns {Promise<import("obsidian").TFile>}
   */
  async create(path, content) {
    try {
      // Ensure parent directory exists
      const dirPath = path.substring(0, path.lastIndexOf('/'));
      if (dirPath) {
        await this.ensureDir(dirPath);
      }
      return await app.vault.create(path, content);
    } catch (e) {
      console.warn(`${ADAPTER_PREFIXES.FILESYSTEM} create failed:`, path, e);
      throw e;
    }
  }

  /**
   * Ensure a directory exists, creating parent directories recursively.
   * @param {string} dirPath — vault-relative directory path
   * @returns {Promise<void>}
   */
  async ensureDir(dirPath) {
    try {
      await app.vault.adapter.mkdir(dirPath);
    } catch (e) {
      // Directory might already exist, or there's a race condition
      // Only warn if it's not an "already exists" error
      if (!e.message?.includes('already exists') && !e.message?.includes('EEXIST')) {
        console.warn(`${ADAPTER_PREFIXES.FILESYSTEM} ensureDir failed:`, dirPath, e);
        throw e;
      }
    }
  }

  /**
   * Process a file's frontmatter via Obsidian's safe API.
   *
   * Accepts either a TFile or a `{ path: string }` descriptor (resolving
   * the path via `app.vault.getAbstractFileByPath`). All three call sites
   * (PhaseChecklistWidget, CapturedTableComponent) use the `{ path }` form.
   *
   * @param {import("obsidian").TFile|{ path: string }} file
   * @param {(fm: Object) => void} mutator
   * @returns {Promise<boolean>} — true on success
   */
  async processFrontMatter(file, mutator) {
    try {
      // Resolve { path: string } → TFile (the common call-site pattern)
      let tfile;
      if (file && typeof file.path === 'string') {
        // file is { path: 'vault/path/to/note.md' } — resolve to a proper TFile
        tfile = app.vault.getAbstractFileByPath(file.path);
        if (!tfile || !(tfile instanceof this._TFile)) {
          console.warn(
            `${ADAPTER_PREFIXES.FILESYSTEM} processFrontMatter: cannot resolve`,
            file.path, 'to a TFile — got', tfile ? typeof tfile : null,
          );
          return false;
        }
      } else if (file instanceof this._TFile) {
        tfile = file;
      } else {
        console.warn(
          `${ADAPTER_PREFIXES.FILESYSTEM} processFrontMatter: expected TFile or { path }`,
          'got', typeof file,
        );
        return false;
      }
      await app.fileManager.processFrontMatter(tfile, mutator);
      return true;
    } catch (e) {
      console.warn(`${ADAPTER_PREFIXES.FILESYSTEM} processFrontMatter failed:`, file?.path, e);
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
      console.warn(`${ADAPTER_PREFIXES.FILESYSTEM} renameFile failed:`, file.path, "->", newPath, e);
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
