// @ts-check
/**
 * EntryModal — thin Obsidian Modal wrapper around the Svelte entry-capture UI.
 *
 * Owns the reactive store plus the cascade/override lifecycle, then mounts
 * CaptureModal.svelte into `contentEl` for all rendering. The Svelte layer
 * dispatches `select` (picker → form transition), `submit` (form snapshot),
 * and `cancel`; this class handles file writing via EntryWriter.
 *
 * Supports two modes:
 *   - Direct mode: a fileClassName is passed, the form builds immediately.
 *   - Picker mode: no fileClassName, the tracker-type picker renders first.
 *
 * All dependencies are injected via the constructor for testability.
 *
 * British English throughout.
 *
 * @module plugin/capture/EntryModal
 */

import { Modal, Notice } from 'obsidian';
import { createStore } from './reactive.js';
import { EntryWriter } from './EntryWriter.js';
import { attachTrackerCaptureReactivity } from './TrackerCaptureAdapters.js';
import { attachOverrides } from './OverrideBridge.js';
import { tagForFileClassName } from './TrackerTypePicker.js';
import { ConfigDefaults } from '../../atoms/ConfigDefaults.js';
import CaptureModal from './CaptureModal.svelte';
import { applyDerivedFields } from './timeUtils.js';

/**
 * @typedef {Object} FieldDescriptor
 * @property {string} name
 * @property {string} label
 * @property {string} type
 * @property {string[]} [options]
 * @property {{ min?: number, max?: number, step?: number }} [range]
 * @property {*} [default]
 */

export class EntryModal extends Modal {
  /**
   * @param {any} app - Obsidian app instance (or mock)
   * @param {Object} [opts]
   * @param {string} [opts.fileClassName] - FileClass to read schema from. When omitted, the picker phase shows.
   * @param {Object} [opts.fsAdapter] - FileSystemAdapter instance
   * @param {Object} [opts.fileClassReader] - FileClassReader instance
   * @param {Object} [opts.i18n] - optional localisation adapter
   * @param {Object} [opts.store] - pre-seeded reactive store (defaults to empty)
   * @param {string} [opts.folder] - destination folder override
    * @param {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} [opts.trackerConfigs] - tracker configs from plugin settings
    * @param {Array<{id:string, label:string, order:number}>} [opts.trackerGroups] - tracker groups from plugin settings
    * @param {Object} [opts.captureAdapter] - optional tracker capture adapter override for tests and specialised integrations
    * @param {Array<{ label: string, dayISO: string, doseTime: string, product: string }>} [opts.recentDoses] - pre-loaded recent cannabis doses for the load picker
    * @param {Object} [opts.recentEntries] - RecentEntriesQuery instance for smart defaults
    */
  constructor(app, opts = {}) {
    super(app);

    /** @private @type {string|null} */
    this._fileClassName = opts.fileClassName || null;

    /** @private @type {string|null} */
    this._tag = opts.fileClassName ? tagForFileClassName(opts.fileClassName, opts.trackerConfigs) : null;

    /** @private @type {Object} */
    this._fsAdapter = opts.fsAdapter;

    /** @private @type {Object} */
    this._fileClassReader = opts.fileClassReader;

    /** @private @type {Object|null} */
    this._i18n = opts.i18n || null;

    /** @private @type {Object} */
    this._store = opts.store || createStore(opts.initialValues || {});

    /** @private @type {string|undefined} */
    this._folder = opts.folder;

    /** @private @type {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} */
    this._trackerConfigs = opts.trackerConfigs || {};

    /** @private @type {Array<{id:string, label:string, order:number}>} */
    this._trackerGroups = opts.trackerGroups || [];

    /** @private @type {Array|null} */
    this._recentDoses = opts.recentDoses || null;

    /** @private @type {Object|null} */
    this._recentEntries = opts.recentEntries || null;

    /** @private @type {Object|null} */
    this._captureAdapter = opts.captureAdapter || null;

    /** @private @type {(() => void) | null} */
    this._detachCascade = null;

    /** @private @type {(() => void) | null} */
    this._detachOverrides = null;

    /** @private @type {Promise<void> | null} */
    this._pendingSubmit = null;

    /** @private @type {any} */
    this._component = null;

    /** @private @type {EntryWriter} */
    this._writer = new EntryWriter({ fsAdapter: this._fsAdapter, i18n: this._i18n });
  }

  /**
   * Mount the Svelte capture UI. In direct mode (fileClassName set) the
   * cascade/override reactivity is attached immediately; in picker mode it
   * attaches when the Svelte layer dispatches `select`.
   * @returns {Promise<void>}
   */
  async onOpen() {
    this._component = new CaptureModal({
      target: this.contentEl,
      props: {
        store: this._store,
        fileClassReader: this._fileClassReader,
        fileClassName: this._fileClassName,
        tag: this._tag,
        recentDoses: this._recentDoses,
        recentEntries: this._recentEntries,
        trackerConfigs: this._trackerConfigs,
        trackerGroups: this._trackerGroups,
      },
    });

    this._component.$on('select', (/** @type {CustomEvent} */ e) => {
      this._handleSelect(e.detail);
    });
    this._component.$on('submit', (/** @type {CustomEvent} */ e) => {
      this._pendingSubmit = this._handleSubmit(e.detail);
    });
    this._component.$on('cancel', () => {
      this.close();
    });

    if (this._fileClassName) {
      this._attachReactivity(this._fileClassName);
    }
  }

  /**
   * Picker→form transition: record the chosen tracker and attach the
   * matching cascade/override reactivity.
   * @param {{ tag: string, fileClassName: string }} detail
   * @private
   */
  _handleSelect(detail) {
    this._tag = detail.tag;
    this._fileClassName = detail.fileClassName;
    this._attachReactivity(this._fileClassName);
  }

  /**
   * Attach cascade (Cannabis only) and generic override bridges to the
   * store, detaching any previously-attached handles first.
   * @param {string} fileClassName
   * @private
   */
  _attachReactivity(fileClassName) {
    if (this._detachCascade) {
      this._detachCascade();
      this._detachCascade = null;
    }
    if (this._detachOverrides) {
      this._detachOverrides();
      this._detachOverrides = null;
    }

    this._detachCascade = attachTrackerCaptureReactivity(this._store, {
      fileClassName,
      fileClassReader: this._fileClassReader,
      captureAdapter: this._captureAdapter,
      recentDoses: this._recentDoses,
      recentEntries: this._recentEntries,
    });

    const trackerManifest = this._fileClassReader?.tracker?.(fileClassName) || {};
    const overrides = trackerManifest.overrides || {};
    const deriveFns = window.TrackerEngine?.deriveFns || {};
    this._detachOverrides = attachOverrides(this._store, overrides, deriveFns);
  }

  /**
   * Close the modal: detach cascade/overrides, destroy the Svelte
   * component, and clear the content element.
   */
  onClose() {
    if (this._detachCascade) {
      this._detachCascade();
      this._detachCascade = null;
    }
    if (this._detachOverrides) {
      this._detachOverrides();
      this._detachOverrides = null;
    }
    if (this._component) {
      this._component.$destroy();
      this._component = null;
    }
    this.contentEl.innerHTML = '';
  }

  /**
   * Handle the submit action: write the note and close.
   * @param {{ snapshot?: Object }} [detail]
   * @returns {Promise<void>}
   * @private
   */
  async _handleSubmit(detail) {
    if (!this._fileClassName) return;

    try {
      const snapshot = detail?.snapshot ?? this._store.snapshot();

      const trackerManifest = this._fileClassReader?.tracker?.(this._fileClassName) || {};
      applyDerivedFields(snapshot, trackerManifest.derivedFields);

      const tag = this._tag || null;
      const folder = this._resolveFolder();

      const result = await this._writer.write({
        fileClassName: this._fileClassName,
        tag,
        folder,
        frontmatter: snapshot,
        trackerConfigs: this._trackerConfigs,
      });

      this._openFile(result.file);
      this.close();
    } catch (err) {
      console.error(err);
      new Notice(`Tracker Engine: Failed to create entry — ${err.message}`);
    }
  }

  /**
   * Resolve the destination folder from trackerConfigs (plugin settings)
   * using the tracker tag. Falls back to ConfigDefaults, then to the plugin
   * settings basePath, then to 'Tracker'.
   * @returns {string}
   * @private
   */
  _resolveFolder() {
    if (this._folder) return this._folder;

    if (this._tag && this._trackerConfigs[this._tag]?.folder) {
      return this._trackerConfigs[this._tag].folder;
    }

    const derivedTag = tagForFileClassName(this._fileClassName || '', this._trackerConfigs);
    if (derivedTag && this._trackerConfigs[derivedTag]?.folder) {
      return this._trackerConfigs[derivedTag].folder;
    }

    // Fallback to ConfigDefaults for trackers not yet in plugin settings
    if (this._tag && ConfigDefaults[this._tag]?.folder) {
      return ConfigDefaults[this._tag].folder;
    }
    if (derivedTag && ConfigDefaults[derivedTag]?.folder) {
      return ConfigDefaults[derivedTag].folder;
    }

    try {
      /** @type {any} */
      const win = window;
      const plugin = win.TrackerEngine?.plugin;
      const settings = plugin?.settings || plugin?._settings || {};
      return settings.trackerBasePath || 'Tracker';
    } catch (_) {
      return 'Tracker';
    }
  }

  /**
   * Open the created file in the workspace (skipped in test mode).
   *
   * @param {any} file - TFile-like object
   * @private
   */
  _openFile(file) {
    try {
      const workspace = this.app?.workspace;
      if (!workspace || typeof workspace.getLeaf !== 'function') return;
      const leaf = workspace.getLeaf(false);
      if (leaf && typeof leaf.openFile === 'function') {
        leaf.openFile(file);
      }
    } catch (_) {
      // Test mode or workspace unavailable - skip gracefully
    }
  }
}
