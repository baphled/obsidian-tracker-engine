// @ts-check

/**
 * MockObsidianAdapter — simulates Obsidian API calls for testing.
 * Tracks all calls for assertion.
 *
 * Provides mock Modal/SuggestModal classes for TrackerModals testing.
 */
class MockModal {

  constructor(app) {
    this.app = app;
    const onClose = /** @type {any} */ (this)["onClose"];
    if (typeof onClose === "function") this["onClose"] = onClose.bind(this);
    /** @type {HTMLElement|null} */
    this._contentEl = null;
    /** @type {boolean} */
    this._resolved = false;
  }

  get contentEl() {
    if (!this._contentEl) {
      this._contentEl = document.createElement('div');
    }
    return this._contentEl;
  }

  open() { /* no-op in tests */ }
  close() { if (this.onClose) this.onClose(); }
}

class MockSuggestModal {
  static _nextResult = null;


  constructor(app) {
    this.app = app;
    const choose = /** @type {any} */ (this)["onChooseSuggestion"];
    if (typeof choose === "function") this["onChooseSuggestion"] = choose.bind(this);
    const onClose = /** @type {any} */ (this)["onClose"];
    if (typeof onClose === "function") this["onClose"] = onClose.bind(this);
  }

  setPlaceholder(p) { this.placeholder = p; }

  open() {
    const next = MockSuggestModal._nextResult;
    MockSuggestModal._nextResult = null; // Consume immediately
      setTimeout(() => {
        // Always auto-close (simulate what Obsidian does)
        // If a result was pre-set, choose it; otherwise cancel (no choice)
        const choose = this.onChooseSuggestion;
        if (next !== null && typeof choose === 'function') {
          choose.call(this, next);
        }
        if (typeof this.onClose === 'function') {
          this.onClose();
        }
      }, 0);
  }

  close() {
    const close = this.onClose;
    if (typeof close === 'function') {
      setTimeout(() => close.call(this), 0);
    }
  }

  /** Test helper: simulate choosing an item. */
  _simulateChoose(item) {
    if (this.onChooseSuggestion) this.onChooseSuggestion(item);
  }

  /** Test helper: simulate closing without choice. */
  _simulateClose() {
    if (this.onClose) this.onClose();
  }
}

export class MockObsidianAdapter {
  /**
   * @param {{ i18n?: Object }} [options]
   */
  constructor(/** @type {{ i18n?: Object }} */ { i18n } = {}) {
    /** @type {Object|undefined} */
    this._i18n = i18n;
    this._calls = [];
    this._notifications = [];
    this._templater = null;
    this._vault = null;
    this._commands = null;
    this._modalClasses = {};
    this._activeFile = null;
    this._ModalClass = MockModal;
    this._SuggestModalClass = MockSuggestModal;

    // Default: provide a working vault + templater
    this._vault = {
      getAbstractFileByPath: (/** @type {string} */ path) => {
        this._calls.push({ method: "vault.getAbstractFileByPath", args: [path] });
        return { path, name: path.split("/").pop() };
      },
      getFiles: () => {
        this._calls.push({ method: "vault.getFiles" });
        return [];
      },
    };
    this._templater = {
      create_new_note_from_template: async (tmpl, folder, vars, open) => {
        this._calls.push({ method: "templater.create_new_note_from_template", args: [tmpl && tmpl.path, folder, vars, open] });
        const newFile = { path: "New Note.md", basename: "New Note", name: "New Note.md" };
        // Set as active file so createDatedEntry can find it
        this._activeFile = newFile;
        return newFile;
      },
    };
    this._commands = {
      executeCommandById: (/** @type {string} */ id) => {
        this._calls.push({ method: "commands.executeCommandById", args: [id] });
      },
    };
  }

  /** Reset recorded calls and notifications. */
  _reset() {
    this._calls = [];
    this._notifications = [];
  }

  /** @returns {Array<{method: string, args: Array}>} */
  get calls() { return this._calls; }

  /** @returns {string[]} — messages passed to notify() */
  get notifications() { return this._notifications; }

  notify(msg) {
    this._calls.push({ method: "notify", args: [msg] });
    this._notifications.push(msg);
  }

  showModal(ModalClass) {
    this._calls.push({ method: "showModal", args: [ModalClass && ModalClass.name] });
  }

  get templater() { return this._templater; }
  set templater(v) { this._templater = v; }

  get vault() { return this._vault; }
  set vault(v) { this._vault = v; }

  get commands() { return this._commands; }
  set commands(v) { this._commands = v; }

  get fileManager() {
    return {
      processFrontMatter: async (file, mutator) => {
        this._calls.push({ method: "fileManager.processFrontMatter", args: [file && file.path] });
        mutator({});
      },
      renameFile: async (file, newPath) => {
        this._calls.push({ method: "fileManager.renameFile", args: [file && file.path, newPath] });
      },
    };
  }

  /** Set the active file for testing. */
  _setActiveFile(path) {
    this._activeFile = path ? { path, basename: path.replace(/.*\//, "").replace(/\.md$/, ""), name: path.replace(/.*\//, "") } : null;
  }

  get metadataCache() {
    return {
      getFileCache: (/** @type {any} */ file) => {
        this._calls.push({ method: "metadataCache.getFileCache", args: [file && file.path] });
        return null;
      },
    };
  }

  get workspace() {
    const self = this;
    return {
      getActiveFile: () => {
        self._calls.push({ method: "workspace.getActiveFile" });
        return self._activeFile;
      },
    };
  }

  get SuggestModal() { return this._SuggestModalClass; }
  set SuggestModal(v) { this._SuggestModalClass = v; }

  get Modal() { return this._ModalClass; }
  set Modal(v) { this._ModalClass = v; }

  get Notice() {
    const self = this;
    return class MockNotice {
      constructor(msg) { self._calls.push({ method: "Notice", args: [msg] }); self._notifications.push(msg); }
    };
  }
  /** Mock TFile reference (null — only used for instanceof checks in real adapter). */
  get TFile() { return null; }
}
