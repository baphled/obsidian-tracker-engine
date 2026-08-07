// @ts-nocheck
/**
 * TrackerEnginePlugin — Obsidian plugin entry point.
 *
 * Manages the plugin lifecycle: loads settings, registers views, commands,
 * and the settings tab. Exposes engine barrel exports on `window.TrackerEngine`.
 *
 * Uses constructor injection via opts for testability while extending the
 * real obsidian.Plugin base class for production use. When called with a
 * plain pluginInstance (second arg has `.manifest`), the class acts as a
 * standard Obsidian plugin. When called with an opts object, it runs in
 * test mode with stub recording.
 *
 * @module
 */

import { Plugin, Notice, Setting, PluginSettingTab } from 'obsidian';
import * as Engine from '../index.js';
import { LocalisationAdapter } from '../i18n/index.js';
import en from '../i18n/locales/en.json';
import { PickerRegistry } from './PickerRegistry.js';
import { registerNewEntryCommand } from './commands/new-entry.js';
import { EntryModal } from './capture/EntryModal.js';
import { ExplorerView } from './ExplorerView.js';
import { SettingsTab } from './SettingsTab.js';
import { registerOpenDashboardCommand } from './commands/open-dashboard.js';
import { registerRebuildCacheCommand } from './commands/rebuild-cache.js';
import { registerCreateTrackerCommand } from './commands/create-tracker.js';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from './settings.js';
import { FileSystemAdapter } from '../adapters/FileSystemAdapter.js';
import { FileClassReader } from '../components/FileClassReader.js';
import { TAGS } from '../constants/tags.js';

/**
 * Locale messages map for i18n injection.
 * Statically imported to avoid esbuild dynamic-import resolution issues in
 * the bundled CJS plugin output. Add new locale JSON imports here when adding
 * translation files to src/i18n/locales/.
 */
const LOCALE_MESSAGES = { en };

/**
 * A minimal PluginManifest fallback for test environments where Obsidian
 * does not provide a real plugin manifest.
 *
 * The real obsidian.Plugin constructor receives the parsed manifest.json
 * content directly (NOT wrapped inside a `{ manifest: … }` object), so this
 * fallback mirrors that shape — a flat object with `id` and `version`.
 *
 * @type {{ id: string, version: string }}
 */
const TEST_MANIFEST = Object.freeze({
  id: 'tracker-engine',
  version: '0.1.0',
});

/**
 * Obsidian plugin class for Tracker Engine.
 *
 * Extends the real `obsidian.Plugin` base class so that Obsidian can load
 * and enable the plugin normally. Stub methods (`addCommand`, `registerView`,
 * `addSettingTab`) record to internal `_calls` arrays for test assertions
 * AND delegate to `super.*` for actual Obsidian registration in production.
 *
 * The constructor accepts either a production (app, manifest) signature or a
 * test-friendly (app, opts) signature, auto-detecting which is in use by
 * checking whether the second argument has an `id` property (every manifest
 * is guaranteed to have one).
 *
 * @example
 * // Production (Obsidian passes the manifest directly):
 * const plugin = new TrackerEnginePlugin(app, { id: 'tracker-engine', version: '0.1.0' });
 * await plugin.onload(); // registers views, commands, settings tab
 *
 * // Tests (with injected deps):
 * const plugin = new TrackerEnginePlugin(mockApp, { explorerViewCtor: MockView });
 * await plugin.onload();
 * expect(plugin._calls.registerView[0].type).toBe('tracker-engine-explorer');
 */
export default class TrackerEnginePlugin extends Plugin {
  /**
   * Static reference to default settings for external access.
   * @type {typeof import('./settings.js').DEFAULT_SETTINGS}
   */
  static DEFAULT_SETTINGS = DEFAULT_SETTINGS;

  /**
   * @param {any} app — Obsidian app instance (or mock)
   * @param {Object|{ id: string }} [secondArg] —
   *   In production, Obsidian passes the PluginManifest directly
   *   (parsed manifest.json content — always has `id`).
   *   In tests, an opts object with `pickerRegistry`, `settingsTabCtor`, etc.
   * @param {PickerRegistry} [secondArg.pickerRegistry] — custom PickerRegistry instance
   * @param {Function} [secondArg.explorerViewCtor] — ExplorerView constructor
   * @param {Function} [secondArg.settingsTabCtor] — PluginSettingTab constructor
   */
  constructor(app, secondArg = {}) {
    // Detect whether secondArg is a PluginManifest (has `id` — all manifests
    // must have this) or an opts object for test-injected dependencies.
    const isManifest = secondArg && typeof secondArg.id === 'string';

    if (isManifest) {
      // Production path — secondArg IS the PluginManifest directly.
      super(app, secondArg);
      /** @private @type {Object} */
      this._opts = {};
      /** @private @type {boolean} */
      this._testMode = false;
      /** @private @type {Function} */
      this._explorerViewCtor = ExplorerView;
      /** @private @type {Function} */
      this._settingsTabCtor = function (app, plugin) {
        return new SettingsTab(app, plugin, { Setting, PluginSettingTab });
      };
    } else {
      // Test path — use the minimal fallback manifest.
      super(app, TEST_MANIFEST);
      /** @private @type {Object} */
      this._opts = secondArg || {};
      /** @private @type {boolean} */
      this._testMode = true;
    }

    /** @type {{ addCommand: Array<any>, addSettingTab: Array<any>, registerView: Array<{ type: string, ctor: Function }> }} */
    this._calls = { addCommand: [], addSettingTab: [], registerView: [] };

    /** @private @type {any} */
    this._savedData = null;
    /** @private @type {boolean} */
    this._hasSaved = false;

    /** @type {PickerRegistry} */
    this.pickerRegistry = (secondArg && secondArg.pickerRegistry) || new PickerRegistry();

    // Resolve injected constructors from opts (test mode); production defaults
    // set above are preserved via ?? — they are only overwritten in test mode.
    /** @private @type {Function|null} */
    this._explorerViewCtor = this._explorerViewCtor ?? ((secondArg && secondArg.explorerViewCtor) || null);

    /** @private @type {Function|null} */
    this._settingsTabCtor = this._settingsTabCtor ?? ((secondArg && secondArg.settingsTabCtor) || null);

    /** @private @type {Object|null} */
    this._settings = null;
    /** @type {Object|null} */
    this._settingsStore = null;
  }

  /**
   * Plugin lifecycle: load settings, register views, commands, and expose engine.
   * @returns {Promise<void>}
   */
  async onload() {
    this._settings = await this._loadSettings();

    try {
      const fsAdapter = new FileSystemAdapter();
      this._settingsStore = new Engine.SettingsStore({
        fsAdapter,
        settingsPath: this._settings?.settingsPath || DEFAULT_SETTINGS.settingsPath,
      });
      await this._settingsStore.init();
    } catch (err) {
      console.warn('[TrackerEnginePlugin] settings note init failed:', err);
      this._settingsStore = null;
    }

    const ExplorerViewCtor = this._explorerViewCtor || ExplorerView;
    this.registerView('tracker-engine-explorer', (leaf) => new ExplorerViewCtor(leaf));

    this._registerCommands();

    // Create FileClassReader for SettingsTab (needed for required-field options)
    const fsAdapter = new FileSystemAdapter();
    const fileClassReader = new FileClassReader({ fsAdapter, trackerConfigs: this._settings?.trackerConfigs || DEFAULT_SETTINGS.trackerConfigs });

    const SettingsTabCtor = this._settingsTabCtor || function (app, plugin) {
      return new SettingsTab(app, plugin, { Setting, PluginSettingTab, fileClassReader, trackerGroups: this._settings?.trackerGroups || DEFAULT_SETTINGS.trackerGroups });
    };
    this.addSettingTab(new SettingsTabCtor(this.app, this));

    /**
     * Composable renderer for DataviewJS blocks.
     * Reads the current page's FileClass configuration and renders the
     * appropriate tracker view with declared override patterns applied.
     *
     * Usage from a DataviewJS block:
     *   app.plugins.plugins['tracker-engine'].renderView(dv);
     *
     * @param {any} dv — Dataview API object (provides `dv.current()`, `dv.container`)
     * @returns {Promise<void>}
     */
    this.renderView = async function (dv) {
      const {
        FileSystemAdapter,
        FileClassReader,
        TrackerView,
        ObsidianAdapter,
        TrackerFieldRenderer,
        TrackerModals,
        TrackerSchema,
        CapturedTableComponent,
      } = Engine;
      const { ComposableView } = await import('./ComposableView.js');
      const { OverridePatternResolver } = await import('./OverridePatternResolver.js');
      const fsAdapter = new FileSystemAdapter();
      const fileClassReader = new FileClassReader({ fsAdapter, trackerConfigs: this._settings?.trackerConfigs || DEFAULT_SETTINGS.trackerConfigs });
      const patternResolver = new OverridePatternResolver({
        pickerRegistry: this.pickerRegistry,
        deriveFns: this._buildDeriveFns ? this._buildDeriveFns() : {},
      });

      // i18n with graceful degradation if locale bundle fails to load
      let i18n = null;
      try {
        const locale = (this._settings && this._settings.locale) || 'en';
        const msgs = LOCALE_MESSAGES[locale] ? { [locale]: LOCALE_MESSAGES[locale] } : undefined;
        i18n = new LocalisationAdapter({ locale, messages: msgs });
        if (!msgs) await i18n.init();
      } catch (e) {
        console.warn('[TrackerEnginePlugin] i18n init failed in renderView:', e);
      }

      const obsAdapter = new ObsidianAdapter({ i18n });
      const fieldRenderer = new TrackerFieldRenderer({ fileClassReader });
      const modals = new TrackerModals({ obsAdapter, i18n });
      const schema = new TrackerSchema();
      const capturedTable = new CapturedTableComponent({ fsAdapter, obsAdapter, i18n });

      const view = new ComposableView({
        fileClassReader,
        patternResolver,
        fsAdapter,
        obsAdapter,
        CapturedTableComponent,
        TrackerModals,
        trackerViewFactory: () => new TrackerView({
          fileClassReader,
          fieldRenderer,
          modals,
          schema,
          capturedTable,
        }),
      });
      try {
        await view.renderView(dv, dv.container);
      } catch (err) {
        console.error('[TrackerEnginePlugin] renderView failed:', err);
        if (dv && dv.container) {
          const el = document.createElement('div');
          el.style.cssText = 'padding: 8px; border-left: 3px solid var(--text-error); opacity: 0.85;';
          el.textContent = '\u26A0 Could not render view \u2014 see console for details.';
          dv.container.appendChild(el);
        }
      }
    };





    /** with optional pre-selected tracker,
     * destination folder, and seeded initial values.
     *
     * @param {Object} [opts]
     * @param {string} [opts.tag]
     * @param {string} [opts.fileClassName]
     * @param {Object<string, any>} [opts.initialValues]
     * @param {string} [opts.folder]
     * @param {any} [opts.fsAdapter]
     * @param {any} [opts.fileClassReader]
     * @param {any} [opts.recentDoses]
     * @param {any} [opts.recentEntries]
     * @param {Function} [opts.EntryModalCtor]
     * @returns {any|null}
     */
    this.openEntryModal = function (opts = {}) {
      const app = this.app;
      const dvApi = app?.plugins?.plugins?.dataview?.api ?? null;
      const engine = window.TrackerEngine || Engine;
      const ModalClass = opts.EntryModalCtor || engine.EntryModal || EntryModal;
      if (!ModalClass) {
        new Notice('Tracker Engine: Entry modal unavailable');
        return null;
      }

      const fsAdapter = opts.fsAdapter || (engine.FileSystemAdapter ? new engine.FileSystemAdapter() : null);
      const fileClassReader = opts.fileClassReader || (engine.FileClassReader ? new engine.FileClassReader({ fsAdapter, trackerConfigs: this._settings?.trackerConfigs || DEFAULT_SETTINGS.trackerConfigs }) : null);

      let recentDoses = Object.prototype.hasOwnProperty.call(opts, 'recentDoses') ? opts.recentDoses : null;
      if (recentDoses === null && engine.RecentDosePicker && dvApi) {
        try {
          const picker = new engine.RecentDosePicker({ dataviewApi: dvApi, vault: app.vault });
          recentDoses = picker.recentDoses();
        } catch (_err) {
          recentDoses = null;
        }
      }

      let recentEntries = Object.prototype.hasOwnProperty.call(opts, 'recentEntries') ? opts.recentEntries : null;
      if (recentEntries === null && engine.RecentEntriesQuery && dvApi) {
        try {
          recentEntries = new engine.RecentEntriesQuery({ dataviewApi: dvApi, vault: app.vault });
        } catch (_err) {
          recentEntries = null;
        }
      }

      const modal = new ModalClass(app, {
        fileClassName: opts.fileClassName,
        fsAdapter,
        fileClassReader,
        recentDoses,
        recentEntries,
        folder: opts.folder,
        initialValues: opts.initialValues,
        trackerConfigs: this._settings?.trackerConfigs || {},
        trackerGroups: this._settings?.trackerGroups || DEFAULT_SETTINGS.trackerGroups,
      });
      modal.open();
      return modal;
    };

    /**
     * Render an "Add observation" button that creates a new Observation Log
     * note pre-linked to the current page.
     *
     * Usage from a DataviewJS block:
     *   app.plugins.plugins['tracker-engine'].renderObservationButton(dv, dv.container);
     *
     * @param {any} dv
     * @param {HTMLElement} container
     */
    this.renderObservationButton = function (dv, container) {
      const page = dv.current();
      const sourceName = page?.file?.name ? `[[${page.file.name}]]` : null;

      const btn = document.createElement('button');
      btn.textContent = '📓 Add observation';
      btn.style.cssText = 'padding: 8px 16px; font-size: 0.95em; cursor: pointer; margin: 10px 0; border-radius: 6px; background: var(--background-modifier-border); border: none;';

      btn.addEventListener('click', async () => {
        this.openEntryModal({
          fileClassName: 'Observation Log',
          initialValues: {
            linked_entry: sourceName || '',
          },
        });
      });

      container.appendChild(btn);
    };

    /**
     * Create a helper for Templater wizard templates — provides FileClass
     * option lists and TrackerDerive smart-default lookups without requiring
     * cJS() or inline fallback maps.
     *
     * Usage in a Templater wizard:
     *   const plugin = app.plugins.plugins['tracker-engine'];
     *   const h = plugin.trackerHelper('Cannabis Dose Log');
     *   const PRODUCTS = h.options('product');
     *   const defaultDevice = h.derive.cannabisProductDefaultDevice(product);
     *
     * @param {string} fileClassName — e.g. "Cannabis Dose Log"
     * @returns {{ options: Function, fields: Function, range: Function, type: Function, tag: Function, manifest: Function, derive: Object }}
     */
    this.trackerHelper = function (fileClassName, settings) {
      const { FileSystemAdapter, FileClassReader, TrackerDerive } = Engine;
      const fsAdapter = new FileSystemAdapter();
      const reader = new FileClassReader({ fsAdapter, trackerConfigs: this._settings?.trackerConfigs || DEFAULT_SETTINGS.trackerConfigs });
      const derive = new TrackerDerive({ fileClassReader: reader });
      const s = settings || this._settings || {};

      // Wrap derive methods with settings-aware overrides so Templater
      // wizard templates get user-configured values instead of hardcoded
      // PARAMS defaults. Explicit overrides passed by callers still win.
      {
        const _caffeine = derive.caffeineMgForSource.bind(derive);
        derive.caffeineMgForSource = (source, caffeineMg) => _caffeine(source, caffeineMg ?? s.caffeineMg);
        const _exercise = derive.exerciseCaloriesBurned.bind(derive);
        derive.exerciseCaloriesBurned = (args, weightKgOverride, scaleOverrides) => _exercise(
          args, weightKgOverride ?? s.defaultWeightKg, scaleOverrides ?? {
            low: s.exerciseMetLow,
            moderate: s.exerciseMetModerate,
            high: s.exerciseMetHigh,
          },
        );
        const _hydration = derive.hydrationCaloriesForType.bind(derive);
        derive.hydrationCaloriesForType = (type, volume, kcalOverrides, volOverrides) => _hydration(type, volume, kcalOverrides ?? {
          water: s.hydrationKcalWater,
          dilute: s.hydrationKcalDilute,
          juice: s.hydrationKcalJuice,
          tea: s.hydrationKcalTea,
          coffee: s.hydrationKcalCoffee,
          milk: s.hydrationKcalMilk,
          "soft drink": s.hydrationKcalSoftDrink,
        }, volOverrides);
      }

      return {
        /**
         * Option list for a Select/Multi field.
         * @param {string} fieldName
         * @returns {string[]}
         */
        options: function (fieldName) {
          try {
            const v = reader.options(fileClassName, fieldName);
            if (!Array.isArray(v) || !v.length) {
              console.warn('[trackerHelper] no FileClass options for', fileClassName, fieldName, '— template fallback will be used');
            }
            return (Array.isArray(v) && v.length) ? v : [];
          } catch (err) {
            console.warn('[trackerHelper] options lookup failed:', fileClassName, fieldName, err);
            return [];
          }
        },

        /**
         * Ordered field definitions (display order, not raw fieldsOrder).
         * Each entry: { id, name, type, icon?, tooltip?, options? }
         * @returns {Array<Object>}
         */
        fields: function () {
          const map = reader.fields(fileClassName);
          const order = reader.fieldsOrder(fileClassName);
          const defs = Object.values(map);
          if (!defs.length) return [];
          if (!order.length) return defs;
          const byId = {};
          for (const d of defs) if (d.id) byId[d.id] = d;
          const seen = new Set();
          const result = [];
          for (const id of order) {
            const d = byId[id];
            if (d) { result.push(d); seen.add(d.name); }
          }
          for (const d of defs) if (!seen.has(d.name)) result.push(d);
          return result;
        },

        /**
         * Number range for a Number field.
         * @param {string} fieldName
         * @returns {{ min?: number, max?: number, step?: number }}
         */
        range: function (fieldName) {
          return reader.range(fileClassName, fieldName);
        },

        /**
         * Field type (Select / Number / Boolean / Input / Multi / File).
         * @param {string} fieldName
         * @returns {string|null}
         */
        type: function (fieldName) {
          return reader.type(fileClassName, fieldName);
        },

        /**
         * Canonical tag from FileClass tagNames.
         * @returns {string|null}
         */
        tag: function () {
          return reader.tagFor(fileClassName);
        },

        /**
         * Tracker manifest block from FileClass frontmatter.
         * @returns {Object}
         */
        manifest: function () {
          return reader.tracker(fileClassName);
        },

        derive,
      };
    };

    /**
     * List all available tracker types from plugin settings (trackerConfigs).
     * Used by the unified TrackerEngineTemplate to build a tracker picker.
     * Falls back to ConfigDefaults for any trackers not in settings.
     *
     * @returns {Array<{ tag: string, label: string, icon: string, folder: string, fileClassName: string }>}
     */
    this.listTrackers = function () {
      const { ConfigDefaults } = Engine;
      const trackerConfigs = this._settings?.trackerConfigs || {};
      const nameOverrides = {
        'type/prescription-order': 'Prescription Order Log',
        'type/state-check-log': 'State Check',
        'type/sleep': 'Daily Sleep Tracker',
        'type/night-routine': 'Wind-Down Routine',
        'type/self-care': 'Self-Care Tracker',
        'type/calorie-tracker': 'Daily Burn Tracker',
        'type/quick-log': 'Quick Regulation Log',
        'self-care/panic': 'Panic Debrief',
      };
      const result = [];
      
      // First add trackers from plugin settings (trackerConfigs)
      for (const [tag, config] of Object.entries(trackerConfigs)) {
        if (!config.icon || !config.folder) continue;
        const base = nameOverrides[tag] || tag.replace(/^(type\/)|(self-care\/)/, '').split('-').map((segment) => {
          if (segment.toLowerCase() === 'audhd') return 'AuDHD';
          return segment.charAt(0).toUpperCase() + segment.slice(1);
        }).join(' ');
        result.push({
          tag,
          label: config.label,
          icon: config.icon,
          folder: config.folder,
          fileClassName: `${config.icon} ${base}`,
        });
      }
      
      // Then add built-in trackers from ConfigDefaults that aren't already in settings
      for (const [tag, config] of Object.entries(ConfigDefaults)) {
        if (!config.icon || !config.folder) continue;
        if (trackerConfigs[tag]) continue; // Already added from settings
        const base = nameOverrides[tag] || tag.replace(/^(type\/)|(self-care\/)/, '').split('-').map((segment) => {
          if (segment.toLowerCase() === 'audhd') return 'AuDHD';
          return segment.charAt(0).toUpperCase() + segment.slice(1);
        }).join(' ');
        result.push({
          tag,
          label: config.label,
          icon: config.icon,
          folder: config.folder,
          fileClassName: `${config.icon} ${base}`,
        });
      }
      
      return result;
    };

    /**
     * Run the full entry-creation wizard: file setup, field-by-field prompts,
     * and frontmatter generation.
     *
     * When fileClassName is passed (from a per-tracker template), the tracker
     * picker is skipped. Otherwise a picker is shown to choose the tracker type.
     *
     * Called from templates:
     *   const result = await plugin.createEntry(tp);                  // picker
     *   const result = await plugin.createEntry(tp, '☕ Caffeine Log'); // direct
     *   if (!result) return; // cancelled
     *
     * @param {any} tp — Templater API (tp.system.suggester, tp.system.prompt, tp.file.*)
     * @param {string} [fileClassName] — optional, skips the tracker picker
     * @returns {Promise<{ title: string, frontmatter: string } | null>}
     */
    this.createEntry = async function (tp, fileClassName) {
      const orBlank = (v) => (v === null || v === undefined) ? "" : v;

      // ── Resolve tracker ──
      const allTrackers = this.listTrackers();
      const findTracker = (fcName) => {
        const norm = fcName.replace(/^[^\w]+\s*/, '');
        return allTrackers.find(t =>
          t.fileClassName === fcName ||
          t.fileClassName.replace(/^[^\w]+\s*/, '') === norm ||
          t.label === fcName ||
          t.label === norm
        );
      };

      let fileClass, h, tag, folder;
      const resolveFromFolder = () => {
        // Auto-resolve from the file's current folder
        const fileFolder = tp.file.folder(true);
        return allTrackers.find(t => t.folder === fileFolder);
      };

      if (fileClassName) {
        // Called from a per-tracker template — skip picker
        fileClass = fileClassName;
        h = this.trackerHelper(fileClass);
        tag = h.tag();
        const t = findTracker(fileClassName);
        folder = t ? t.folder : allTrackers[0].folder;
      } else {
        // Try to auto-resolve from the current file's folder first
        const auto = resolveFromFolder();
        let tracker;
        if (auto) {
          tracker = auto;
        } else {
          // Show picker as fallback
          const labels = allTrackers.map(t => `${t.icon} ${t.label}`);
          const pickedIdx = await tp.system.suggester(labels, labels, false, "Tracker type?");
          if (pickedIdx === null || pickedIdx === undefined) return null;
          tracker = allTrackers[pickedIdx];
        }
        fileClass = tracker.fileClassName;
        h = this.trackerHelper(fileClass);
        tag = h.tag() || tracker.tag;
        folder = tracker.folder;
      }

      // ── File setup ──
      const now = tp.date.now("YYYY-MM-DD HHmm");
      let TITLE = `${fileClass} - ${now}`;
      const DEST = folder;
      const TARGET = `${DEST}/${TITLE}.md`;

      if (await tp.file.exists(TARGET)) {
        await app.workspace.openLinkText(TARGET, "", false);
        return null;
      }
      let n = 1;
      while (await tp.file.exists(`${DEST}/${TITLE}${n>1?` - ${n}`:""}.md`)) n++;
      if (n > 1) TITLE = `${TITLE} - ${n}`;
      await tp.file.rename(TITLE);
      if (tp.file.folder(true) !== DEST) await tp.file.move(`${DEST}/${TITLE}`);

      // ── Wizard: iterate fields, prompt by type ──
      const fields = h.fields();
      const answers = {};
      for (const field of fields) {
        const label = (field.tooltip || field.name).split(/[—(]/)[0].trim();
        let value = "";
        switch (field.type) {
          case 'Select': {
            const opts = h.options(field.name);
            if (opts.length) {
              value = orBlank(await tp.system.suggester(opts, opts, false, `${label}?`));
            } else {
              value = orBlank(await tp.system.prompt(`${label}?`));
            }
            break;
          }
          case 'Multi': {
            // Multi-select — prompt as free text for now
            value = orBlank(await tp.system.prompt(`${label}?`));
            break;
          }
          case 'Boolean':
            // Skip — defer to in-entry captured table
            break;
          default:
            value = orBlank(await tp.system.prompt(`${label}?`));
        }
        if (value !== "") answers[field.name] = value;
      }

      // ── Build frontmatter ──
      const timeNow = tp.date.now("YYYY-MM-DDTHH:mm");
      let fm = '---\n';
      fm += `title: ${TITLE}\n`;
      fm += `fileClass: ${fileClass}\n`;
      fm += `tags:\n  - ${tag}\n  - type/tracker\n`;
      if (tag.startsWith('type/')) fm += `  - ${tag.replace(/^type\//, 'topic/')}\n`;
      fm += `  - resources/health\n`;
      fm += `aliases:\n  - ${TITLE}\n`;
      fm += `created: ${timeNow}\n`;
      for (const [key, value] of Object.entries(answers)) {
        fm += `${key}: ${value}\n`;
      }
      fm += '---\n';

      return { title: TITLE, frontmatter: fm };
    };

    /**
     * Open the unified TrackerEngineTemplate for entry creation.
     * Used by the "New Entry" command (settings.entryMode = 'template').
     */
    this.openEntryTemplate = function () {
      const tp = app.plugins.plugins['templater-obsidian'];
      if (!tp || !tp.templater || !tp.templater.create_new_note_from_template) {
        new Notice('Tracker Engine: Templater plugin not found');
        return;
      }
      const tf = app.vault.getAbstractFileByPath('templates/TrackerEngineTemplate.md');
      if (!tf) {
        if (Notice) new Notice('Tracker Engine: TrackerEngineTemplate.md not found in templates/');
        return;
      }
      tp.templater.create_new_note_from_template(tf, null, undefined, true);
    };

await this._exposeGlobal();
  }
  onunload() {
    delete window.TrackerEngine;
    super.onunload();
  }

  /**
   * Register a command: records for test assertion AND delegates to
   * the real `obsidian.Plugin.addCommand()` in production.
   * @param {Object} cmd
   */
  addCommand(cmd) {
    this._calls.addCommand.push(cmd);
    super.addCommand(cmd);
  }

  /**
   * Register a settings tab: records for test assertion AND delegates
   * to the real `obsidian.Plugin.addSettingTab()` in production.
   * @param {any} tab
   */
  addSettingTab(tab) {
    this._calls.addSettingTab.push(tab);
    super.addSettingTab(tab);
  }

  /**
   * Register a view type: records for test assertion AND delegates
   * to the real `obsidian.Plugin.registerView()` in production.
   * @param {string} type
   * @param {Function} ctor
   */
  registerView(type, ctor) {
    this._calls.registerView.push({ type, ctor });
    super.registerView(type, ctor);
  }

  /**
   * Load persisted plugin data. In test mode uses the in-memory fallback;
   * in production delegates to the real `obsidian.Plugin.loadData()`.
   * @returns {Promise<any>}
   */
  async loadData() {
    if (this._hasSaved) return this._savedData;
    if (this._testMode) return null;
    return super.loadData();
  }

  /**
   * Persist plugin data. In test mode stores in memory; in production
   * delegates to the real `obsidian.Plugin.saveData()`.
   * @param {any} data
   * @returns {Promise<void>}
   */
  async saveData(data) {
    this._savedData = data;
    this._hasSaved = true;
    if (!this._testMode) {
      await super.saveData(data);
    }
  }

  /**
   * Persist settings via settings.js saveSettings (which calls saveData).
   * Called by SettingsTab when user changes settings.
   * @param {Object<string, any>} settings
   * @returns {Promise<void>}
   */
  async saveSettings(settings) {
    await saveSettings(this, settings);
  }

  /**
   * Load and merge settings from saved data over defaults using settings.js.
   * @returns {Promise<Object>}
   * @private
   */
  async _loadSettings() {
    return loadSettings(this);
  }

  /**
   * Register commands. The new-entry command is wired to the real
   * implementation; the remaining three are stubs pending later milestones.
   * @private
   */
  _registerCommands() {
    registerNewEntryCommand(this, { Notice, EntryModal });
    registerOpenDashboardCommand(this, ExplorerView);
    registerRebuildCacheCommand(this);
    registerCreateTrackerCommand(this);
  }

  /**
   * Expose engine barrel exports and plugin reference on window.TrackerEngine.
   * Logs a warning if already set (double-load guard).
   * @private
   */
  async _exposeGlobal() {
    if (window.TrackerEngine) {
      console.warn(
        '[TrackerEnginePlugin] window.TrackerEngine already exists — overwriting.',
        window.TrackerEngine,
      );
    }

    // Create + initialise the default i18n singleton.
    // Uses static imports to avoid esbuild dynamic-import resolution issues
    // in the bundled CJS plugin output.
    let i18n = null;
    try {
      const locale = (this._settings && this._settings.locale) || 'en';
      const msgs = LOCALE_MESSAGES[locale] ? { [locale]: LOCALE_MESSAGES[locale] } : undefined;
      i18n = new LocalisationAdapter({ locale, messages: msgs });
      if (!msgs) await i18n.init();
    } catch (e) {
      console.warn('[TrackerEnginePlugin] i18n init failed:', e);
    }

    window.TrackerEngine = {
      ...Engine,
      EntryModal,
      plugin: this,
      i18n,
      deriveFns: this._buildDeriveFns(),
    };
  }

  /**
   * Get a pre-wired dashboard widget by its short name.
   *
   * Creates shared infrastructure (dates, queries, derive, etc.) on first call
   * and reuses it across subsequent calls in the same session. Each widget
   * instance is constructed fresh per call (no memoisation) because the render
   * lifecycle is caller-managed.
   *
   * @param {string} name — Widget short name, matching the pattern used by the
   *   old `WidgetLoader.load("name")` convention:
   *   `today-board`, `inventory`, `to-log-complete`, `forecast`,
   *   `state-comparison`, `day-overview`, `weekly-board`, `monthly-board`,
   *   `yearly-board`, `sleep-cannabis-correlation`, `audhd-leverage`,
   *   `capacity-dashboard`, `quick-capture`.
   * @returns {Object|null} — A widget instance with a `.render(dv, container, opts)`
   *   method, or `null` if the name is unknown or shared deps could not be
   *   initialised (Dataview unavailable).
   */
  getDashboardWidget(name) {
    if (!this._dashboardDeps) {
      this._dashboardDeps = this._initDashboardDeps();
    }
    const d = this._dashboardDeps;
    if (!d) return null;

      const {
        dates, derive, queries, modals, files,
        correlations, viz, weeklyReview, monthlyReview, yearlyReview, capacity, format,
        fsAdapter, obsAdapter, i18n, dvAdapter, schema, fileClassReader,
      } = d;

    switch (name) {
      case 'today-board': {
        const CannabisDoseLogReader = Engine.CannabisDoseLogReader;
        const CannabisCapWidget = Engine.CannabisCapWidget;
        const doseLogReader = new CannabisDoseLogReader({
          dates,
          queryPages: (dv) => queries.safePagesByTag(dv, TAGS.CANNABIS),
        });
        return new Engine.TodayBoardWidget({
          queries,
          dates,
          derive,
          doseLogReader,
          cannabisCapWidget: new CannabisCapWidget({ dvAdapter, dates, derive, i18n, settings: this._settingsStore, doseLogReader }),
          settings: this._settingsStore,
          modals,
          obsAdapter,
          fsAdapter,
          fileClassReader,
          i18n,
        });
      }
      case 'inventory':
        return new Engine.InventoryWidget({ derive, dates, i18n, settings: this._settingsStore });
      case 'to-log-complete':
        return new Engine.ToLogCompleteWidget({
          queries,
          dates,
          widgetLoader: { load: (n) => this.getDashboardWidget(n) },
          app: this.app,
          i18n,
        });
      case 'forecast':
        return new Engine.ForecastWidget({ derive, queries, dates, i18n });
      case 'state-comparison':
        return new Engine.StateComparisonWidget({ derive, queries, dates });
      case 'day-overview': {
        const dayDoseLogReader = new Engine.CannabisDoseLogReader({
          dates,
          queryPages: (dv) => queries.safePagesByTag(dv, TAGS.CANNABIS),
        });
        return new Engine.DayOverviewWidget({
          queries,
          dates,
          modals,
          files,
          derive,
          doseLogReader: dayDoseLogReader,
          i18n,
          notify: {
            notify: (msg) => {
              try { new (require('obsidian').Notice)(msg); } catch (_) { }
            },
          },
        });
      }
      case 'weekly-board':
        return new Engine.WeeklyBoardWidget({ weeklyReview, viz, i18n });
      case 'monthly-board':
        return new Engine.MonthlyBoardWidget({ monthlyReview, viz, i18n });
      case 'yearly-board':
        return new Engine.YearlyBoardWidget({ yearlyReview, viz, i18n });
      case 'sleep-cannabis-correlation':
        return new Engine.SleepCannabisCorrelationWidget({ correlations, dates, i18n });
      case 'audhd-leverage':
        return new Engine.AuDHDLeverageWidget({ queries, format });
      case 'capacity-dashboard':
        return new Engine.CapacityDashboardWidget({ capacity, dates, i18n });
      case 'incomplete-logs':
        return new Engine.IncompleteLogsWidget({ schema, queries, dates });
      case 'quick-capture':
        return new Engine.QuickCaptureWidget({
          capture: new Engine.TemplaterCapture({ obsAdapter, i18n }),
        });
      case 'tracker-dashboard': {
        const configStore = new Engine.ConfigStore({
          trackerConfigs: this._settings?.trackerConfigs || DEFAULT_SETTINGS.trackerConfigs,
        });
        // ConfigStore.init() is purely synchronous — merges settings + defaults, no I/O
        configStore.init();
        const widget = new Engine.TrackerDashboardWidget();
        const ctx = {
          configStore,
          dvAdapter: d.dvAdapter,
          trackerDates: d.dates,
          i18n: d.i18n,
          openEntry: async (path) => {
            try { await this.app.workspace.openLinkText(path, '', false); } catch (_) {}
          },
        };
        return {
          render: (dv, container, opts) => widget.render(container, ctx),
        };
      }
      default:
        console.warn(`[TrackerEnginePlugin] Unknown dashboard widget: "${name}"`);
        return null;
    }
  }

  /**
   * Initialise shared dependencies for dashboard widgets.
   *
   * Creates singleton instances of all adapter-backed and pure-value helpers
   * that the ten dashboard widgets need. Cached on `this._dashboardDeps` so
   * subsequent `getDashboardWidget()` calls skip re-creation.
   *
   * Returns `null` when the Dataview API is unavailable (graceful degradation
   * outside Obsidian or before Dataview has initialised).
   *
   * @returns {Object|null}
   * @private
   */
  _initDashboardDeps() {
    let dvApi;
    try {
      dvApi = this.app.plugins?.plugins?.dataview?.api;
    } catch (_) { /* no-op outside Obsidian */ }
    if (!dvApi) {
      console.warn('[TrackerEnginePlugin] Dataview API unavailable — dashboard widgets will not render.');
      return null;
    }

    let i18n;
    try {
      const locale = (this._settings && this._settings.locale) || 'en';
      const msgs = LOCALE_MESSAGES[locale] ? { [locale]: LOCALE_MESSAGES[locale] } : undefined;
      const adapter = new Engine.LocalisationAdapter({ locale, messages: msgs });
      i18n = (typeof adapter.t === 'function') ? adapter : null;
    } catch (_) {
      i18n = null;
    }
    if (!i18n || typeof i18n.t !== 'function') {
      i18n = { t: (k) => k, translate: (k) => k };
    }

    const dvAdapter = new Engine.DataviewAdapter(dvApi);
    const fsAdapter = new Engine.FileSystemAdapter();
    const obsAdapter = new Engine.ObsidianAdapter({ i18n });
    const fileClassReader = new Engine.FileClassReader({
      fsAdapter,
      trackerConfigs: this._settings?.trackerConfigs || DEFAULT_SETTINGS.trackerConfigs,
    });
    const thresholdStore = new Engine.ThresholdStore({
      settingsStore: this._settingsStore,
      pluginSettings: this._settings || {},
      fileClassReader,
    });

    const dates = new Engine.TrackerDates();
    const derive = new Engine.TrackerDerive({ fileClassReader });
    const queries = new Engine.TrackerQueries({ dvAdapter, fsAdapter });
    const schema = new Engine.TrackerSchema();
    const modals = new Engine.TrackerModals({ obsAdapter, i18n });
    const files = new Engine.TrackerFiles({ fsAdapter, i18n });
    const correlations = new Engine.TrackerCorrelations();
    const capacity = new Engine.TrackerCapacity({ queries, dates, thresholdStore });
    const weeklyReview = new Engine.WeeklyReview({ queries, dates, derive, correlations, capacity, thresholdStore });
    const monthlyReview = new Engine.MonthlyReview({ queries, dates, derive, correlations, capacity, thresholdStore });
    const yearlyReview = new Engine.YearlyReview({ queries, dates, derive, capacity, thresholdStore });

    return {
      dates,
      derive,
      queries,
      modals,
      files,
      correlations,
      viz: new Engine.TrackerViz(),
      weeklyReview,
      monthlyReview,
      yearlyReview,
      capacity,
      thresholdStore,
      format: Engine.TrackerFormat,
      fsAdapter,
      obsAdapter,
      dvAdapter,
      i18n,
      schema,
      fileClassReader,
    };
  }

  /**
   * Build the map of derive-function names → callable functions consumed by
   * OverrideBridge (via EntryModal) to resolve FileClass `derived-default` and
   * `re-derive` override patterns at runtime.
   *
   * Each entry must match the calling convention of OverrideBridge:
   *  - derived-default (single source):  fn(sourceValue)
   *  - derived-default (array source):   fn({ field1: v1, field2: v2 })
   *  - re-derive:                         fn({ sibling1: v1, sibling2: v2 })
   *
   * The atom methods that accept positional args are wrapped to accept the
   * object calling convention used by OverrideBridge.
   *
   * @returns {Object<string, Function>}
   * @private
   */
  _buildDeriveFns() {
    const derive = new Engine.TrackerDerive({ fileClassReader: this._dashboardDeps?.fileClassReader });
    const s = this._settings || {};
    return {
      caffeineMgForSource: (source) => derive.caffeineMgForSource(source),
      exerciseCaloriesBurned: (args) => derive.exerciseCaloriesBurned(args, s.defaultWeightKg, {
        low: s.exerciseMetLow,
        moderate: s.exerciseMetModerate,
        high: s.exerciseMetHigh,
      }),
      alcoholUnits: (vals) => derive.alcoholUnits(vals?.volume_ml, vals?.abv_pct),
      hydrationCaloriesForType: (args) => derive.hydrationCaloriesForType(args?.type, args?.volume, {
        water: s.hydrationKcalWater,
        dilute: s.hydrationKcalDilute,
        juice: s.hydrationKcalJuice,
        tea: s.hydrationKcalTea,
        coffee: s.hydrationKcalCoffee,
        milk: s.hydrationKcalMilk,
        "soft drink": s.hydrationKcalSoftDrink,
      }),
    };
  }
}
