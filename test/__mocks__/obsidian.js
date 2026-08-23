// @ts-check
/**
 * Mock implementation of the `obsidian` module for testing.
 *
 * The real `obsidian` is an external dependency provided at runtime by
 * Obsidian itself and is not installed in the project's node_modules.
 * This mock provides a minimal `Plugin` base class that satisfies the
 * constructor contract (`app`, `pluginInstance`) and provides no-op
 * implementations of the standard lifecycle methods.
 *
 * @module
 */

/**
 * Minimal mock of the Obsidian Plugin base class.
 *
 * The real Obsidian Plugin constructor signature is:
 *   constructor(app: App, manifest: PluginManifest)
 * where `manifest` IS the parsed manifest.json content directly
 * (an object with `id`, `name`, `version`, …), NOT a wrapper
 * with a `.manifest` property.
 */
export class Plugin {
  /**
   * @param {any} app - Obsidian app instance (or mock)
   * @param {Object} [manifest] - PluginManifest (the parsed manifest.json content)
   */
  constructor(app, manifest) {
    this.app = app;
    this.manifest = manifest || {};
  }

  addCommand() {}
  registerView() {}
  addSettingTab() {}
  async loadData() { return null; }
  async saveData() {}
  onunload() {}
}

/**
 * Minimal mock of the Obsidian Notice class.
 * Records the message for test assertions.
 */
export class Notice {
  /**
   * @param {string} message
   * @param {number} [timeout]
   */
  constructor(message, timeout) {
    this.message = message;
    this.timeout = timeout;
  }
}

/**
 * Minimal mock of the Obsidian Modal base class.
 * Provides a real DOM contentEl and no-op open/close lifecycle.
 */
export class Modal {
  /** @param {any} app */
  constructor(app) {
    this.app = app;
    this._contentEl = null;
    this._titleEl = null;
    this._modalEl = null;
  }

  /** @returns {HTMLElement} */
  get contentEl() {
    if (!this._contentEl) {
      this._contentEl = document.createElement('div');
    }
    return this._contentEl;
  }

  /** @returns {HTMLElement} */
  get titleEl() {
    if (!this._titleEl) {
      this._titleEl = document.createElement('div');
    }
    return this._titleEl;
  }

  /** @returns {HTMLElement} */
  get modalEl() {
    if (!this._modalEl) {
      this._modalEl = document.createElement('div');
    }
    return this._modalEl;
  }

  /** @param {string} _title */
  setTitle(_title) {}

  open() {}

  close() {}

  onOpen() {}

  onClose() {}
}
