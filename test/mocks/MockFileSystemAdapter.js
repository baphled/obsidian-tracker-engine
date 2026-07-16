// @ts-check

/**
 * MockFileSystemAdapter — in-memory file system for testing.
 *
 * Accepts an optional map of path → content in the constructor.
 * Tracks all calls for assertion in tests.
 */
export class MockFileSystemAdapter {
  /**
   * @param {Object<string,string>} [files] — path → content map
   */
  constructor(files) {
    /** @type {Object<string,string>} */
    this._files = files || {};
    /** @type {Array<{method: string, args: Array}>} */
    this._calls = [];
    this._nextReadResult = null;
    this._eventListeners = {};

    // Simulated TFile objects keyed by path
    this._fileObjects = {};
    for (const p of Object.keys(this._files)) {
      this._fileObjects[p] = { path: p, basename: p.replace(/.*\//, "").replace(/\.md$/, ""), name: p.replace(/.*\//, ""), extension: p.endsWith(".md") ? "md" : "" };
    }
  }

  /** Reset recorded calls. */
  _reset() {
    this._calls = [];
  }

  /** @returns {Array<{method: string, args: Array}>} */
  get calls() { return this._calls; }

  /** Add or update a file in the mock store. */
  _addFile(path, content) {
    this._files[path] = content;
    this._fileObjects[path] = { path, basename: path.replace(/.*\//, "").replace(/\.md$/, ""), name: path.replace(/.*\//, ""), extension: path.endsWith(".md") ? "md" : "" };
  }

  getAbstractFileByPath(path) {
    this._calls.push({ method: "getAbstractFileByPath", args: [path] });
    return this._fileObjects[path] || null;
  }

  getFileByPath(path) {
    this._calls.push({ method: "getFileByPath", args: [path] });
    return this._fileObjects[path] || null;
  }

  /** Read a file's text content by TFile-like object. */
  async read(file) {
    this._calls.push({ method: "read", args: [file && file.path] });
    if (this._nextReadResult !== null) {
      const r = this._nextReadResult;
      this._nextReadResult = null;
      return r;
    }
    return this._files[file && file.path] || "";
  }

  /** Set the next read() call to return a specific value. */
  _setNextReadResult(content) {
    this._nextReadResult = content;
  }

  /** Read a file's content directly by path (convenience for tests). */
  async readByPath(path) {
    this._calls.push({ method: "readByPath", args: [path] });
    return this._files[path] || "";
  }

  async write(file, content) {
    this._calls.push({ method: "write", args: [file && file.path, content] });
    if (file && file.path) this._files[file.path] = content;
  }

  async processFrontMatter(file, mutator) {
    this._calls.push({ method: "processFrontMatter", args: [file && file.path] });
    try {
      const content = this._files[file && file.path] || "";
      const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
      let fm = {};
      if (fmMatch) {
        for (const line of fmMatch[1].split("\n")) {
          const idx = line.indexOf(":");
          if (idx > 0) {
            const k = line.slice(0, idx).trim();
            let v = line.slice(idx + 1).trim();
            // Strip surrounding quotes
            if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
              v = v.slice(1, -1);
            } else if (v === "true") {
              v = true;
            } else if (v === "false") {
              v = false;
            } else if (/^\d+(\.\d+)?$/.test(v)) {
              v = Number(v);
            }
            if (typeof v === 'string' && (v.startsWith('[') || v.startsWith('{'))) {
              try { v = JSON.parse(v); } catch(e) { /* keep as string */ }
            }
            fm[k] = v;
          }
        }
      }
      mutator(fm);
      // Rebuild frontmatter as YAML-ish
      const newFm = Object.entries(fm)
        .map(([k, v]) => {
          if (typeof v === "boolean") return `${k}: ${v}`;
          if (typeof v === "number") return `${k}: ${v}`;
          if (typeof v === "string" && /[:\s]/.test(v)) return `${k}: "${v}"`;
          return `${k}: ${v}`;
        })
        .join("\n");
      const body = fmMatch ? content.slice(fmMatch[0].length) : content;
      this._files[file.path] = `---\n${newFm}\n---${body}`;
      return true;
    } catch (e) {
      return false;
    }
  }

  /** Parse YAML-ish frontmatter into an object with proper types. */
  _parseFrontmatter(content) {
    const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
    if (!fmMatch) return null;
    const fm = {};
    for (const line of fmMatch[1].split("\n")) {
      const idx = line.indexOf(":");
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        let v = line.slice(idx + 1).trim();
        // Strip surrounding quotes
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        } else if (v === "true") { v = true; }
        else if (v === "false") { v = false; }
        else if (v === "null" || v === "~") { v = null; }
        else if (/^-?\d+(\.\d+)?$/.test(v)) { v = Number(v); }
        if (typeof v === 'string' && (v.startsWith('[') || v.startsWith('{'))) {
          try { v = JSON.parse(v); } catch(e) { /* keep as string */ }
        }
        fm[k] = v;
      }
    }
    return fm;
  }

  getFileCache(file) {
    this._calls.push({ method: "getFileCache", args: [file && file.path] });
    const content = this._files[file && file.path] || "";
    const fm = this._parseFrontmatter(content);
    if (!fm) return null;
    return { frontmatter: fm };
  }

  getFiles() {
    this._calls.push({ method: "getFiles" });
    return Object.values(this._fileObjects);
  }

  getActiveFile() {
    this._calls.push({ method: "getActiveFile" });
    return this._activeFile || null;
  }

  /** Set the active file for testing. */
  _setActiveFile(path) {
    this._activeFile = this._fileObjects[path] || null;
  }

  async renameFile(file, newPath) {
    this._calls.push({ method: "renameFile", args: [file && file.path, newPath] });
    if (file && file.path && this._files[file.path]) {
      this._files[newPath] = this._files[file.path];
      this._fileObjects[newPath] = { path: newPath, basename: newPath.replace(/.*\//, "").replace(/\.md$/, ""), name: newPath.replace(/.*\//, ""), extension: "md" };
      delete this._files[file.path];
      delete this._fileObjects[file.path];
    }
  }

  on(event, callback) {
    this._calls.push({ method: "on", args: [event] });
    if (!this._eventListeners[event]) this._eventListeners[event] = [];
    this._eventListeners[event].push(callback);
    return { _event: event, _idx: this._eventListeners[event].length - 1 };
  }

  onMetadataChange(event, callback) {
    this._calls.push({ method: "onMetadataChange", args: [event] });
    if (!this._eventListeners[event]) this._eventListeners[event] = [];
    this._eventListeners[event].push(callback);
    return { _event: event, _idx: this._eventListeners[event].length - 1 };
  }

  /** Fire an event to test reactivity. */
  _fireEvent(event, ...args) {
    const listeners = this._eventListeners[event] || [];
    for (const cb of listeners) cb(...args);
  }

  offref(eventRef) {
    this._calls.push({ method: "offref", args: [eventRef] });
  }

  /** Create a new file in the mock store and return a TFile-like object. */
  async create(path, content) {
    this._calls.push({ method: "create", args: [path, content] });
    this._files[path] = content;
    const fileObj = { path, basename: path.replace(/.*\//, "").replace(/\.md$/, ""), name: path.replace(/.*\//, ""), extension: path.endsWith(".md") ? "md" : "" };
    this._fileObjects[path] = fileObj;
    return fileObj;
  }

  /** Ensure a directory exists (mock implementation - no-op in tests). */
  async ensureDir(dirPath) {
    this._calls.push({ method: "ensureDir", args: [dirPath] });
    // No-op in mock - directories don't need to exist in memory
  }
}
