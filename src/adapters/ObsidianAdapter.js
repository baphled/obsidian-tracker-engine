// @ts-check
/* global app */

import { ADAPTER_PREFIXES } from "../constants/messages.js";

/**
 * @typedef {import("../i18n/index.js").LocalisationAdapter} LocalisationAdapter
 */

/**
 * ObsidianAdapter — wraps Obsidian-specific APIs behind an injectable interface.
 *
 * The real implementation delegates to `require("obsidian")` and the global `app`.
 * Mock implementations extend this interface for unit testing (no Obsidian needed).
 *
 * Usage (real):
 *   const adapter = new ObsidianAdapter();
 *   adapter.notify("Entry saved");
 *
 * Usage (mock):
 *   const adapter = new MockObsidianAdapter(); // test helper
 *   adapter.notify("test");
 *   assert.equal(adapter.notifications[0], "test");
 */
export class ObsidianAdapter {
  /**
   * @param {{ i18n?: LocalisationAdapter } | undefined} [options]
   */
  constructor(options) {
    const { i18n } = options || {};
    if (!i18n || typeof i18n.t !== "function") {
      throw new Error("ObsidianAdapter requires an i18n LocalisationAdapter instance");
    }
    /** @type {LocalisationAdapter} */
    this._i18n = i18n;
    /** @type {any} */
    this._TFile = null;
    this._init();
  }

  /** Initialise by requiring Obsidian. Safe to call multiple times. */
  _init() {
    try {
      // @ts-ignore - Obsidian types are provided only in the Obsidian runtime.
      const obs = require("obsidian");
      this._TFile = obs.TFile;
    } catch (e) {
      // Not running inside Obsidian — mock implementations handle this.
    }
  }

  /**
   * Show a notification to the user.
   * @param {string} message
   */
  notify(message) {
    try {
      // @ts-ignore - Obsidian types are provided only in the Obsidian runtime.
      const obs = require("obsidian");
      new obs.Notice(message);
    } catch (e) {
      console.log(`${ADAPTER_PREFIXES.OBSIDIAN} Notice:`, this._i18n.t('notification.entry_saved'));
    }
  }

  /**
   * Display a modal. `ModalClass` is a constructor that takes `app` and has
   * `.open()` — e.g. an Obsidian Modal or SuggestModal subclass.
   * @param {new(app: any) => { open(): void }} ModalClass
   */
  showModal(ModalClass) {
    try {
      // @ts-ignore - app is injected by Obsidian at runtime.
      new ModalClass(app).open();
    } catch (e) {
      console.warn(`${ADAPTER_PREFIXES.OBSIDIAN} showModal failed:`, e);
    }
  }

  /** The TFile class for instanceof checks. */
  get TFile() { return this._TFile; }

  /** The vault API (app.vault). */
  get vault() {
    // @ts-ignore - app is injected by Obsidian at runtime.
    return (typeof app !== "undefined") ? app.vault : null;
  }

  /** The metadata cache (app.metadataCache). */
  get metadataCache() {
    // @ts-ignore - app is injected by Obsidian at runtime.
    return (typeof app !== "undefined") ? app.metadataCache : null;
  }

  /** The file manager (app.fileManager). */
  get fileManager() {
    // @ts-ignore - app is injected by Obsidian at runtime.
    return (typeof app !== "undefined") ? app.fileManager : null;
  }

  /** The workspace API (app.workspace). */
  get workspace() {
    // @ts-ignore - app is injected by Obsidian at runtime.
    return (typeof app !== "undefined") ? app.workspace : null;
  }

  /** The commands API (app.commands). */
  get commands() {
    // @ts-ignore - app is injected by Obsidian at runtime.
    return (typeof app !== "undefined") ? app.commands : null;
  }

  /** The Templater plugin (app.plugins.plugins["templater-obsidian"]). */
  get templater() {
    try {
      // @ts-ignore - app is injected by Obsidian at runtime.
      const tp = app.plugins.plugins["templater-obsidian"];
      return tp && tp.templater ? tp.templater : null;
    } catch (e) {
      return null;
    }
  }

  /** The SuggestModal class from Obsidian. */
  get SuggestModal() {
    try { // @ts-ignore - Obsidian types are provided only in the Obsidian runtime.
      return require("obsidian").SuggestModal; } catch (e) { return null; }
  }

  /** The Modal class from Obsidian. */
  get Modal() {
    try { // @ts-ignore - Obsidian types are provided only in the Obsidian runtime.
      return require("obsidian").Modal; } catch (e) { return null; }
  }

  /** The Notice class from Obsidian. */
  get Notice() {
    try { // @ts-ignore - Obsidian types are provided only in the Obsidian runtime.
      return require("obsidian").Notice; } catch (e) { return null; }
  }
}
