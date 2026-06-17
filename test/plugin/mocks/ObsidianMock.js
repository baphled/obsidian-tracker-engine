// @ts-check

/**
 * ObsidianMock — stub classes and factory functions for plugin-level tests.
 *
 * Simulates the Obsidian API surface (Plugin, ItemView, PluginSettingTab,
 * Notice, Modal, Setting) and provides a `createMockApp()` factory that
 * returns a fully-wired app object with Dataview, vault, metadataCache,
 * and workspace stubs.
 *
 * Convention: every mock records calls on `this._calls` for assertion.
 */

/**
 * Mock Plugin class — simulates `obsidian.Plugin`.
 * Records calls to `addCommand`, `addSettingTab`, and `registerView`.
 * Supports `loadData`/`saveData` round-trip.
 */
export class Plugin {
  /** @param {any} [app] */
  constructor(app) {
    /** @type {any} */
    this.app = app ?? null;
    /** @type {{ addCommand: Array<any>, addSettingTab: Array<any>, registerView: Array<any> }} */
    this._calls = { addCommand: [], addSettingTab: [], registerView: [] };
    /** @type {any} */
    this._savedData = null;
    /** @type {boolean} */
    this._hasSaved = false;
  }

  /**
   * Record a command registration.
   * @param {any} cmd
   */
  addCommand(cmd) {
    this._calls.addCommand.push(cmd);
  }

  /**
   * Record a settings tab registration.
   * @param {any} tab
   */
  addSettingTab(tab) {
    this._calls.addSettingTab.push(tab);
  }

  /**
   * Record a view registration.
   * @param {string} type
   * @param {any} ctor
   */
  registerView(type, ctor) {
    this._calls.registerView.push({ type, ctor });
  }

  /**
   * Returns saved data or null if `saveData` has not been called.
   * @returns {Promise<any>}
   */
  async loadData() {
    return this._hasSaved ? this._savedData : null;
  }

  /**
   * Persist data for later retrieval via `loadData`.
   * @param {any} data
   * @returns {Promise<void>}
   */
  async saveData(data) {
    this._savedData = data;
    this._hasSaved = true;
  }
}

/**
 * Mock ItemView class — simulates `obsidian.ItemView`.
 * Provides a real DOM `containerEl` and stub lifecycle methods.
 */
export class ItemView {
  /** @param {any} leaf */
  constructor(leaf) {
    /** @type {any} */
    this.leaf = leaf;
    /** @type {HTMLElement|null} */
    this._containerEl = null;
  }

  /** @returns {HTMLElement} */
  get containerEl() {
    if (!this._containerEl) {
      this._containerEl = document.createElement('div');
    }
    return this._containerEl;
  }

  /** @returns {string} */
  getViewType() {
    return '';
  }

  /** Stub lifecycle — no-op. */
  onOpen() {}

  /** Stub lifecycle — no-op. */
  onClose() {}
}

/**
 * Mock PluginSettingTab class — simulates `obsidian.PluginSettingTab`.
 * Provides a real DOM `containerEl` and stub `display()`.
 */
export class PluginSettingTab {
  /**
   * @param {any} app
   * @param {any} plugin
   */
  constructor(app, plugin) {
    /** @type {any} */
    this.app = app;
    /** @type {any} */
    this.plugin = plugin;
    /** @type {HTMLElement|null} */
    this._containerEl = null;
  }

  /** @returns {HTMLElement} */
  get containerEl() {
    if (!this._containerEl) {
      this._containerEl = document.createElement('div');
    }
    return this._containerEl;
  }

  /** Stub — no-op. Override in tests as needed. */
  display() {}
}

/**
 * Mock Notice class — simulates `obsidian.Notice`.
 * Records the message and optional timeout.
 */
export class Notice {
  /**
   * @param {string} message
   * @param {number} [timeout]
   */
  constructor(message, timeout) {
    /** @type {string} */
    this.message = message;
    /** @type {number|undefined} */
    this.timeout = timeout;
  }
}

/**
 * Mock Modal class — simulates `obsidian.Modal`.
 * Provides a real DOM `contentEl` and stub `open()`/`close()`.
 */
export class Modal {
  /** @param {any} app */
  constructor(app) {
    /** @type {any} */
    this.app = app;
    /** @type {HTMLElement|null} */
    this._contentEl = null;
  }

  /** @returns {HTMLElement} */
  get contentEl() {
    if (!this._contentEl) {
      this._contentEl = document.createElement('div');
    }
    return this._contentEl;
  }

  /** Stub — no-op. */
  open() {}

  /** Stub — no-op. */
  close() {}
}

/**
 * Mock Setting class — simulates `obsidian.Setting`.
 * All chainable methods record their call and return `this`.
 */
export class Setting {
  /** @param {HTMLElement} containerEl */
  constructor(containerEl) {
    /** @type {HTMLElement} */
    this.containerEl = containerEl;
    /** @type {{ setName: Array<string>, setDesc: Array<string>, addToggle: Array<any>, addSlider: Array<any>, addDropdown: Array<any>, addText: Array<any>, addButton: Array<any> }} */
    this._calls = {
      setName: [],
      setDesc: [],
      addToggle: [],
      addSlider: [],
      addDropdown: [],
      addText: [],
      addButton: [],
    };
  }

  /**
   * @param {string} name
   * @returns {this}
   */
  setName(name) {
    this._calls.setName.push(name);
    return this;
  }

  /**
   * @param {string} desc
   * @returns {this}
   */
  setDesc(desc) {
    this._calls.setDesc.push(desc);
    return this;
  }

  /**
   * @param {any} cb
   * @returns {this}
   */
  addToggle(cb) {
    this._calls.addToggle.push(cb);
    return this;
  }

  /**
   * @param {any} cb
   * @returns {this}
   */
  addSlider(cb) {
    this._calls.addSlider.push(cb);
    return this;
  }

  /**
   * @param {any} cb
   * @returns {this}
   */
  addDropdown(cb) {
    this._calls.addDropdown.push(cb);
    return this;
  }

  /**
   * @param {any} cb
   * @returns {this}
   */
  addText(cb) {
    this._calls.addText.push(cb);
    return this;
  }

  /**
   * @param {any} cb
   * @returns {this}
   */
  addButton(cb) {
    this._calls.addButton.push(cb);
    return this;
  }
}

/**
 * Factory that creates a mock `app` object with commonly-needed stubs.
 *
 * @returns {{ plugins: { plugins: { dataview: { api: { page: Function, pages: Function } } } }, vault: { read: Function, modify: Function }, metadataCache: { getFileCache: Function }, workspace: { getActiveFile: Function } }}
 */
export function createMockApp() {
  return {
    plugins: {
      plugins: {
        dataview: {
          api: {
            /** @param {string} path */
            page(path) {
              return null;
            },
            /** @param {string} query */
            pages(query) {
              return [];
            },
          },
        },
      },
    },
    vault: {
      /** @param {any} file */
      async read(file) {
        return '';
      },
      /**
       * @param {any} file
       * @param {string} data
       */
      async modify(file, data) {},
    },
    metadataCache: {
      /** @param {any} file */
      getFileCache(file) {
        return null;
      },
    },
    workspace: {
      getActiveFile() {
        return null;
      },
    },
  };
}
