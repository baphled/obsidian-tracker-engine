// @ts-check
/**
 * SettingsTab — renders all plugin settings using the Obsidian `Setting`
 * builder pattern.
 *
 * Groups settings into four sections (General, Trackers, Dashboard, Advanced)
 * and creates the appropriate control type for each setting:
 * - boolean → toggle
 * - enum/string with options → dropdown
 * - string/number → text input
 *
 * Uses constructor injection to avoid importing obsidian directly:
 * the `Setting` builder class is passed via `opts.Setting`. In production,
 * the plugin entry point (main.js) passes `require("obsidian").Setting` or
 * an equivalent. In tests, the mock `Setting` is passed.
 *
 * @module
 */

import { DEFAULT_SETTINGS } from './settings.js';
import { CANNABIS_TRACKER, CANNABIS_TRACKER_FILE_CLASS } from '../compat/TrackerDefinitions.js';

/**
 * Setting metadata: display label, description, control type, section,
 * and dropdown options (if applicable).
 *
 * Omits `widgetConfigs` since it is an object that requires a specialised editor.
 *
 * @type {Object<string, { section: string, name: string, desc: string, type: string, options?: Object<string, string> }>}
 */
export const SETTING_META = Object.freeze({
  // ─── General ──────────────────────────────────────────────────────────────
  debugLogging: {
    section: 'General',
    name: 'Debug Logging',
    desc: 'Enable verbose debug logging to the console',
    type: 'toggle',
  },
  themeMode: {
    section: 'General',
    name: 'Theme Mode',
    desc: 'Colour theme preference for the dashboard',
    type: 'dropdown',
    options: { auto: 'Auto', light: 'Light', dark: 'Dark' },
  },
  engineLogLevel: {
    section: 'General',
    name: 'Engine Log Level',
    desc: 'Verbosity of internal engine logging',
    type: 'dropdown',
    options: { debug: 'Debug', info: 'Info', warn: 'Warn', error: 'Error' },
  },
  locale: {
    section: 'General',
    name: 'Locale',
    desc: 'UI language for dashboard messages and notifications. Add new locale JSON files to src/i18n/locales/',
    type: 'dropdown',
    options: { en: 'English' },
  },

  // ─── Caffeine Content ─────────────────────────────────────────────────────
  caffeineMg: {
    section: 'Caffeine Content',
    name: 'Default caffeine per serving (mg)',
    desc: 'Default mg of caffeine per serving when the source isn\'t specifically recognised',
    type: 'text',
    step: 1,
    min: 0,
    max: 500,
  },

  // ─── Trackers ─────────────────────────────────────────────────────────────
  trackerBasePath: {
    section: 'Trackers',
    name: 'Tracker Base Path',
    desc: 'Base vault path for tracker notes',
    type: 'text',
  },
  fileClassPath: {
    section: 'Trackers',
    name: 'File Class Path',
    desc: 'Path for file class definitions',
    type: 'text',
  },
  recentDaysCount: {
    section: 'Trackers',
    name: 'Recent Days Count',
    desc: 'Number of recent days to display',
    type: 'text',
  },
  cannabisCapGrams: {
    section: 'Trackers',
    name: 'Cannabis Cap (grams)',
    desc: 'Monthly cannabis consumption cap in grams',
    type: 'text',
  },
  entryMode: {
    section: 'Trackers',
    name: 'Entry Mode',
    desc: 'How new tracker entries are captured (Lens mode coming soon)',
    type: 'dropdown',
    options: { modal: 'Modal', lens: 'Lens (coming soon)' },
  },

  // ─── Thresholds — TrackerCapacity ─────────────────────────────────────────
  capacity_shortSleepH: {
    section: 'Capacity Thresholds',
    name: 'Short Sleep (hours)',
    desc: 'Sleep at or under this many hours is flagged as short sleep',
    type: 'text',
  },
  capacity_heavyCannabis: {
    section: 'Capacity Thresholds',
    name: 'Heavy Cannabis (sessions)',
    desc: 'Prior-day cannabis session count threshold for heavy-load flag',
    type: 'text',
  },
  capacity_heavyNicotine: {
    section: 'Capacity Thresholds',
    name: 'Heavy Nicotine (uses)',
    desc: 'Prior-day nicotine use count threshold for heavy-load flag',
    type: 'text',
  },
  capacity_energyDip: {
    section: 'Capacity Thresholds',
    name: 'Energy Dip',
    desc: 'Today\'s energy must be this far below baseline to flag an energy dip',
    type: 'text',
  },
  capacity_historyDays: {
    section: 'Capacity Thresholds',
    name: 'Capacity History (days)',
    desc: 'Number of days to include in the capacity history view',
    type: 'text',
  },

  // ─── Thresholds — DailySnapshot ─────────────────────────────────────────
  snapshot_tdee: {
    section: 'Snapshot Thresholds',
    name: 'TDEE (calories)',
    desc: 'Estimated total daily energy expenditure in calories',
    type: 'text',
  },
  snapshot_sleepThreshold: {
    section: 'Snapshot Thresholds',
    name: 'Sleep Target (hours)',
    desc: 'Minimum hours of sleep to meet the daily target',
    type: 'text',
  },
  snapshot_hydrationMl: {
    section: 'Snapshot Thresholds',
    name: 'Hydration Target (ml)',
    desc: 'Daily hydration goal in millilitres',
    type: 'text',
  },

  // ─── Hydration ────────────────────────────────────────────────────────────
  hydrationVolumeSip: {
    section: 'Hydration',
    name: 'Sip Volume (ml)',
    desc: 'Millilitres for a \'sip\' of water',
    type: 'text',
  },
  hydrationVolumeGlass: {
    section: 'Hydration',
    name: 'Glass Volume (ml)',
    desc: 'Millilitres for a \'glass\' of water',
    type: 'text',
  },
  hydrationVolumeMug: {
    section: 'Hydration',
    name: 'Mug Volume (ml)',
    desc: 'Millilitres for a \'mug\' of water',
    type: 'text',
  },
  hydrationVolumeBottle: {
    section: 'Hydration',
    name: 'Bottle Volume (ml)',
    desc: 'Millilitres for a \'bottle\' of water',
    type: 'text',
  },
  hydrationVolumePint: {
    section: 'Hydration',
    name: 'Pint Volume (ml)',
    desc: 'Millilitres for a \'pint\' of water',
    type: 'text',
  },
  hydrationKcalWater: {
    section: 'Hydration',
    name: 'Water (kcal/100ml)',
    desc: 'Calories per 100ml of water',
    type: 'text',
  },
  hydrationKcalDilute: {
    section: 'Hydration',
    name: 'Dilute Juice (kcal/100ml)',
    desc: 'Calories per 100ml of diluted juice',
    type: 'text',
  },
  hydrationKcalJuice: {
    section: 'Hydration',
    name: 'Juice (kcal/100ml)',
    desc: 'Calories per 100ml of pure juice',
    type: 'text',
  },
  hydrationKcalTea: {
    section: 'Hydration',
    name: 'Tea (kcal/100ml)',
    desc: 'Calories per 100ml of tea',
    type: 'text',
  },
  hydrationKcalCoffee: {
    section: 'Hydration',
    name: 'Coffee (kcal/100ml)',
    desc: 'Calories per 100ml of coffee',
    type: 'text',
  },
  hydrationKcalMilk: {
    section: 'Hydration',
    name: 'Milk (kcal/100ml)',
    desc: 'Calories per 100ml of milk (semi-skimmed)',
    type: 'text',
  },
  hydrationKcalSoftDrink: {
    section: 'Hydration',
    name: 'Soft Drink (kcal/100ml)',
    desc: 'Calories per 100ml of soft drink',
    type: 'text',
  },

  // ─── Thresholds — WeeklyReview ──────────────────────────────────────────
  weeklyReview_predWindowDays: {
    section: 'Weekly Thresholds',
    name: 'Prediction Window (days)',
    desc: 'Lookback window for recent-mean predictions in weekly review',
    type: 'text',
  },
  weeklyReview_predMinN: {
    section: 'Weekly Thresholds',
    name: 'Prediction Min Samples',
    desc: 'Minimum data points required before generating a prediction',
    type: 'text',
  },
  weeklyReview_minEnergyDays: {
    section: 'Weekly Thresholds',
    name: 'Min Energy Days',
    desc: 'Minimum days with energy data to report a trend figure',
    type: 'text',
  },
  weeklyReview_minSleepNights: {
    section: 'Weekly Thresholds',
    name: 'Min Sleep Nights',
    desc: 'Minimum nights with sleep data to report a sleep trend figure',
    type: 'text',
  },

  // ─── Exercise & Metabolism ────────────────────────────────────────────────
  exerciseMetLow: {
    section: 'Exercise & Metabolism',
    name: 'MET — Low Intensity',
    desc: 'MET multiplier for low-intensity exercise',
    type: 'text',
  },
  exerciseMetModerate: {
    section: 'Exercise & Metabolism',
    name: 'MET — Moderate Intensity',
    desc: 'MET multiplier for moderate-intensity exercise (baseline)',
    type: 'text',
  },
  exerciseMetHigh: {
    section: 'Exercise & Metabolism',
    name: 'MET — High Intensity',
    desc: 'MET multiplier for high-intensity exercise',
    type: 'text',
  },
  defaultWeightKg: {
    section: 'Exercise & Metabolism',
    name: 'Default Bodyweight (kg)',
    desc: 'Assumed bodyweight in kg for calorie-burn estimates',
    type: 'text',
  },

  // ─── Dashboard ────────────────────────────────────────────────────────────
  defaultLens: {
    section: 'Dashboard',
    name: 'Default Lens',
    desc: 'Default view lens for the tracker dashboard',
    type: 'dropdown',
    options: {
      reflect: 'Reflect',
      history: 'History',
      day: 'Day',
      week: 'Week',
    },
  },
  showCompletionBadge: {
    section: 'Dashboard',
    name: 'Show Completion Badge',
    desc: 'Display a completion badge on the dashboard',
    type: 'toggle',
  },
  insightsLookbackDays: {
    section: 'Dashboard',
    name: 'Insights Lookback Days',
    desc: 'Number of days to look back for trend insights',
    type: 'text',
  },
  mobileCompactMode: {
    section: 'Dashboard',
    name: 'Mobile Compact Mode',
    desc: 'Use a compact layout when viewed on mobile devices',
    type: 'toggle',
  },

  // ─── Advanced ─────────────────────────────────────────────────────────────
  // configPath removed — tracker configs now live in plugin settings (trackerConfigs)
  settingsPath: {
    section: 'Advanced',
    name: 'Settings Path',
    desc: 'Vault path for the tracker settings note',
    type: 'text',
  },
  enableAutoRefresh: {
    section: 'Advanced',
    name: 'Enable Auto Refresh',
    desc: 'Automatically refresh widget data on a timer',
    type: 'toggle',
  },
  autoRefreshInterval: {
    section: 'Advanced',
    name: 'Auto Refresh Interval (s)',
    desc: 'Interval in seconds between auto-refresh cycles',
    type: 'text',
  },
});

/**
 * Ordered list of section headings.
 * @type {readonly string[]}
 */
const SECTIONS = Object.freeze(['General', 'Caffeine Content', 'Trackers', 'Capacity Thresholds', 'Snapshot Thresholds', 'Hydration', 'Weekly Thresholds', 'Exercise & Metabolism', 'Tracker Configs', 'Tracker Groups', 'Dashboard', 'Advanced']);

/**
 * Default required-field options for trackers not yet in FileClass.
 * Used as fallback when FileClassReader is not available.
 * @type {Object<string, string[]>}
 */
const DEFAULT_REQUIRED_OPTIONS = {
  'type/cannabis-dose-log': [...CANNABIS_TRACKER.required],
  'type/nicotine-log': ['amount'],
  'type/caffeine-log': ['mg_estimated'],
  'type/supplement-log': ['supplement', 'amount'],
  'type/prescription-order': ['product', 'amount', 'unit', 'order_date'],
  'type/observation-log': ['observation'],
  'type/food-log': ['calories_estimated'],
  'type/alcohol-log': ['units'],
  'type/sleep': ['restedness'],
  'type/hydration-log': [],
  'type/exercise-log': ['calories_burned'],
  'type/audhd-log': ['domain', 'valence'],
  'type/state-check-log': [],
  'type/morning-routine': [],
  'type/energy-restoration': [],
  'type/night-routine': [],
  'type/mental-floss': [],
  'type/self-care': [],
  'type/calorie-tracker': [],
  'type/quick-log': ['intensity_before', 'intensity_after', 'intervention'],
  'self-care/panic': ['peak_intensity', 'recovery_state'],
  'type/financial-action': ['action_id', 'stream', 'phase', 'status'],
  'type/revenue-pipeline': ['engagement_name', 'stream', 'stage'],
  'type/financial-review': ['week_of', 'review_complete'],
};

/**
 * Default tracker configs (from ConfigDefaults) — used to determine which
 * trackers are built-in vs user-added (for showing/hiding delete button).
 * @type {Object<string, true>}
 */
const BUILTIN_TRACKERS = {
  [CANNABIS_TRACKER.tag]: true,
  'type/nicotine-log': true,
  'type/caffeine-log': true,
  'type/supplement-log': true,
  'type/prescription-order': true,
  'type/observation-log': true,
  'type/food-log': true,
  'type/alcohol-log': true,
  'type/sleep': true,
  'type/hydration-log': true,
  'type/exercise-log': true,
  'type/audhd-log': true,
  'type/state-check-log': true,
  'type/morning-routine': true,
  'type/energy-restoration': true,
  'type/night-routine': true,
  'type/mental-floss': true,
  'type/self-care': true,
  'type/calorie-tracker': true,
  'type/quick-log': true,
  'self-care/panic': true,
  'type/financial-action': true,
  'type/revenue-pipeline': true,
  'type/financial-review': true,
};

/**
 * Group options for tracker categorization.
 * Loaded from settings.trackerGroups, with fallback to defaults.
 * @returns {Object<string, string>}
 */
function getGroupOptions(settings) {
  const groups = settings.trackerGroups || {};
  const defaults = {
    'Substances': 'Substances',
    'Health & Vitals': 'Health & Vitals',
    'Neurodivergent': 'Neurodivergent',
    'Observations': 'Observations',
    'Routines & Self-Care': 'Routines & Self-Care',
    'Quick Regulation': 'Quick Regulation',
    'Financial': 'Financial',
    'Other': 'Other'
  }
  // Merge settings groups with defaults
  const merged = { ...defaults };
  for (const [key, value] of Object.entries(groups)) {
    merged[key] = value;
  }
  return merged;
}

/**
 * Plugin setting tab that renders all Tracker Engine settings.
 *
 * Does NOT extend `PluginSettingTab` directly — avoids importing obsidian.
 * Instead, the `Setting` builder class is injected via `opts.Setting`.
 * In production the plugin's `onload()` wraps this with the real
 * `PluginSettingTab` base; in tests the mock Setting is injected.
 *
 * Accepts an optional `PluginSettingTab` base class via opts which will
 * return a proper PluginSettingTab subclass instance instead.
 */
export class SettingsTab {
  /**
   * @param {any} app — Obsidian app instance
   * @param {any} plugin — plugin instance with settings + saveData
   * @param {Object} [opts]
   * @param {any} [opts.Setting] - Obsidian Setting builder class (injected)
   * @param {any} [opts.PluginSettingTab] - base class for proper Obsidian tab
   * @param {any} [opts.fileClassReader] - FileClassReader instance for field options
   * @param {Function} [opts.propsecSync] - optional Propsec schema sync callback
   */
  constructor(app, plugin, opts = {}) {
    this.app = app;
    this.plugin = plugin;
    this._Setting = opts.Setting;
    this._fileClassReader = opts.fileClassReader || null;
    this._propsecSync = typeof opts.propsecSync === 'function' ? opts.propsecSync : null;

    // When PluginSettingTab is provided, return a proper Obsidian tab instance
    if (opts.PluginSettingTab) {
      const Self = this;
      const TabClass = /** @type {any} */ (class extends opts.PluginSettingTab {
        constructor() {
          super(app, plugin);
        }
        display() {
          Self._display(this.containerEl, Self._Setting, this.plugin);
        }
      });
      return new TabClass();
    }

    // Standalone / test mode
    this.containerEl = document.createElement('div');
  }

  /**
   * Render the settings UI into `this.containerEl`.
   */
  display() {
    this._display(/** @type {any} */ (this.containerEl), this._Setting, this.plugin);
  }

  /**
   * Core render logic, usable both from standalone mode and from a
   * PluginSettingTab subclass instance.
   *
   * @param {HTMLElement|null} containerEl
   * @param {Function|undefined} SettingCtor — Setting builder class
   * @param {any} plugin
   * @private
   */
  _display(containerEl, SettingCtor, plugin) {
    if (!containerEl) return;
    containerEl.innerHTML = '';

    const Setting = /** @type {any} */ (SettingCtor);
    if (!Setting) return;

    const settings = (plugin && (plugin.settings || plugin._settings)) || {};

    for (const section of SECTIONS) {
      const heading = document.createElement('h3');
      heading.textContent = section;
      containerEl.appendChild(heading);

      if (section === 'Tracker Configs') {
        this._renderTrackerConfigs(containerEl, Setting, settings);
        continue;
      }

      if (section === 'Tracker Groups') {
        this._renderTrackerGroups(containerEl, Setting, settings);
        continue;
      }

      for (const [key, meta] of Object.entries(SETTING_META)) {
        if (meta.section !== section) continue;

        const value = key in settings ? settings[key] : DEFAULT_SETTINGS[key];
        const setting = new Setting(containerEl)
          .setName(meta.name)
          .setDesc(meta.desc);

        if (meta.type === 'toggle') {
          setting.addToggle((toggle) => {
            toggle
              .setValue(!!value)
              .onChange((val) => {
                settings[key] = val;
                this._saveSettings(plugin, settings);
              });
          });
        } else if (meta.type === 'dropdown') {
          setting.addDropdown((dropdown) => {
            for (const [optVal, optLabel] of Object.entries(meta.options ?? {})) {
              dropdown.addOption(optVal, optLabel);
            }
            dropdown
              .setValue(String(value))
              .onChange((val) => {
                settings[key] = val;
                this._saveSettings(plugin, settings);
              });
          });
        } else if (meta.type === 'text') {
          setting.addText((text) => {
            text
              .setValue(String(value))
              .onChange((val) => {
                settings[key] = val;
                this._saveSettings(plugin, settings);
              });
          });
        };
      }
    };
  }

  /**
   * Render the Tracker Configs section with per-tracker editors.
   *
   * @param {HTMLElement} containerEl
   * @param {Function} Setting
   * @param {Object<string, any>} settings
   * @private
   */
  _renderTrackerConfigs(containerEl, Setting, settings) {
    const trackerConfigs = settings.trackerConfigs || DEFAULT_SETTINGS.trackerConfigs || {};

    // Intro text
    const desc = document.createElement('p');
    desc.style.cssText = 'color: var(--text-muted); font-size: 0.9em; margin-bottom: 12px;';
    desc.textContent = 'Per-tracker UI configuration. Built-in trackers cannot be deleted; use "Add New Tracker" to create custom ones.';
    containerEl.appendChild(desc);

    // Get required-field options from FileClassReader if available
    const requiredOptions = this._getRequiredOptions();

    // Sort trackers for stable display
    const sortedTags = Object.keys(trackerConfigs).sort();

    for (const tag of sortedTags) {
      const config = trackerConfigs[tag];
      const isBuiltin = BUILTIN_TRACKERS[tag];
      const options = requiredOptions[tag] || DEFAULT_REQUIRED_OPTIONS[tag] || [];

      this._renderTrackerCard(containerEl, Setting, settings, tag, config, options, isBuiltin);
    }

    // Add New Tracker button
    this._renderAddTrackerButton(containerEl, Setting, settings);
  }

  /**
   * Get required-field options from FileClassReader for all known trackers.
   * Falls back to DEFAULT_REQUIRED_OPTIONS if reader not available.
   *
   * @returns {Object<string, string[]>}
   * @private
   */
  _getRequiredOptions() {
    if (!this._fileClassReader) return /** @type {Object<string, string[]>} */ ({});

    /** @type {Object<string, string[]>} */
    const options = {};
    try {
      // Map tags to FileClass names (from main.js listTrackers logic)
      const tagToFileClass = {
        [CANNABIS_TRACKER.tag]: CANNABIS_TRACKER_FILE_CLASS,
        'type/nicotine-log': 'Nicotine Log',
        'type/caffeine-log': 'Caffeine Log',
        'type/supplement-log': 'Supplement Log',
        'type/prescription-order': 'Prescription Order Log',
        'type/observation-log': 'Observation Log',
        'type/food-log': 'Food Log',
        'type/alcohol-log': 'Alcohol Log',
        'type/sleep': 'Daily Sleep Tracker',
        'type/hydration-log': 'Hydration Log',
        'type/exercise-log': 'Exercise Log',
        'type/audhd-log': 'AuDHD Log',
        'type/state-check-log': 'State Check',
        'type/morning-routine': 'Morning Routine',
        'type/energy-restoration': 'Energy Restoration',
        'type/night-routine': 'Wind-Down Routine',
        'type/mental-floss': 'Mental Floss',
        'type/self-care': 'Self-Care Tracker',
        'type/calorie-tracker': 'Daily Burn Tracker',
        'type/quick-log': 'Quick Regulation Log',
        'self-care/panic': 'Panic Debrief',
        'type/financial-action': 'Financial Action',
        'type/revenue-pipeline': 'Revenue Pipeline',
        'type/financial-review': 'Weekly Review',
      };

      for (const [tag, fileClass] of Object.entries(tagToFileClass)) {
        try {
          const fields = this._fileClassReader.fields(fileClass);
          const fieldNames = Object.keys(fields);
          if (fieldNames.length) {
            options[tag] = fieldNames;
          }
        } catch (_e) {
          // Ignore — will use fallback
        }
      };
    } catch (_e) {
      // Ignore
    }
    return options;
  }

  /**
   * Render a single tracker's configuration card.
   *
   * @param {HTMLElement} containerEl
   * @param {Function} Setting
   * @param {Object<string, any>} settings
   * @param {string} tag
   * @param {Object} config
   * @param {string[]} requiredOptions
   * @param {boolean} isBuiltin
   * @private
   */
  _renderTrackerCard(containerEl, Setting, settings, tag, config, requiredOptions, isBuiltin) {
    const card = document.createElement('div');
    card.style.cssText = 'border: 1px solid var(--background-modifier-border); border-radius: 8px; padding: 12px; margin-bottom: 12px; background: var(--background-secondary);';

    // Header with toggle + delete button
    const header = document.createElement('div');
    header.style.cssText = 'display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;';

    const title = document.createElement('div');
    title.style.cssText = 'display: flex; align-items: center; gap: 8px; cursor: pointer;';
    title.innerHTML = `<span style="font-size: 1.2em;">${config.icon || '📋'}</span> <strong>${config.label || tag}</strong> <code style="font-size: 0.8em; color: var(--text-muted);">${tag}</code>`;

    const controls = document.createElement('div');
    controls.style.cssText = 'display: flex; align-items: center; gap: 8px;';

    // Active toggle
    const activeWrap = document.createElement('span');
    activeWrap.style.cssText = 'font-size: 0.85em; color: var(--text-muted);';
    activeWrap.textContent = 'Active';
    controls.appendChild(activeWrap);

    const activeToggle = document.createElement('input');
    activeToggle.type = 'checkbox';
    activeToggle.checked = config.active !== false;
    activeToggle.style.cssText = 'width: 16px; height: 16px;';
    activeToggle.addEventListener('change', () => {
      settings.trackerConfigs[tag].active = activeToggle.checked;
      this._saveSettings(this.plugin, settings);
    });
    controls.appendChild(activeToggle);

    // Delete button (only for user-added trackers)
    if (!isBuiltin) {
      const delBtn = document.createElement('button');
      delBtn.textContent = 'Delete';
      delBtn.style.cssText = 'padding: 4px 10px; font-size: 0.8em; background: var(--background-modifier-error); color: var(--text-on-accent); border: none; border-radius: 4px; cursor: pointer;';
      delBtn.addEventListener('click', () => {
        if (confirm(`Delete tracker "${config.label}" (${tag})?`)) {
          delete settings.trackerConfigs[tag];
          this._saveSettings(this.plugin, settings);
          // Re-render the whole section
          this._display(/** @type {HTMLElement | null} */ (containerEl.parentElement), this._Setting, this.plugin);
        }
      });
      controls.appendChild(delBtn);
    }

    header.appendChild(title);
    header.appendChild(controls);
    card.appendChild(header);

    // Collapsible content
    const content = document.createElement('div');
    content.style.cssText = 'display: none;';
    card.appendChild(content);

    // Toggle collapse on title click
    title.addEventListener('click', () => {
      const isHidden = content.style.display === 'none';
      content.style.display = isHidden ? 'block' : 'none';
    });

    // Fields grid
    const fieldsGrid = document.createElement('div');
    fieldsGrid.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr; gap: 12px;';

    // Label
    this._createTextField(fieldsGrid, 'Label', 'label', config.label || '', (val) => {
      settings.trackerConfigs[tag].label = val;
      this._saveSettings(this.plugin, settings);
      // Update title
      const strong = title.querySelector('strong');
      if (strong) strong.textContent = val || tag;
    });

    // Icon
    this._createTextField(fieldsGrid, 'Icon (emoji)', 'icon', config.icon || '📋', (val) => {
      settings.trackerConfigs[tag].icon = val;
      this._saveSettings(this.plugin, settings);
      const span = title.querySelector('span');
      if (span) span.textContent = val || '📋';
    });

    // Folder with autocomplete
    this._createAutocompleteField(fieldsGrid, 'Folder', 'folder', config.folder || '', (val) => {
      settings.trackerConfigs[tag].folder = val;
      this._saveSettings(this.plugin, settings);
    }, true); // full width

    // Template
    this._createTextField(fieldsGrid, 'Template Path', 'template', config.template || '', (val) => {
      settings.trackerConfigs[tag].template = val;
      this._saveSettings(this.plugin, settings);
    }, true); // full width

    // Required fields (multi-select with all FileClass fields, pre-select required ones)
    this._createFieldMultiSelect(fieldsGrid, 'Required Fields', 'required', config.required || [], tag, (val) => {
      settings.trackerConfigs[tag].required = val;
      this._saveSettings(this.plugin, settings);
    }, true); // full width

    // Group
    this._createDropdown(fieldsGrid, 'Group', 'group', config.group || '', getGroupOptions(settings), (val) => {
      settings.trackerConfigs[tag].group = val;
      this._saveSettings(this.plugin, settings);
    }, true); // full width

    content.appendChild(fieldsGrid);
    containerEl.appendChild(card);
  }

  /**
   * Create a text input field.
   *
   * @param {HTMLElement} parent
   * @param {string} label
   * @param {string} key
   * @param {string} value
   * @param {Function} onChange
   * @param {boolean} [fullWidth]
   * @private
   */
  _createTextField(parent, label, key, value, onChange, fullWidth = false) {
    const wrap = document.createElement('div');
    if (fullWidth) wrap.style.gridColumn = '1 / -1';
    wrap.style.cssText = 'display: flex; flex-direction: column; gap: 4px;';

    const lbl = document.createElement('label');
    lbl.textContent = label;
    lbl.style.cssText = 'font-size: 0.85em; color: var(--text-muted);';
    wrap.appendChild(lbl);

    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.style.cssText = 'padding: 6px 10px; border: 1px solid var(--background-modifier-border); border-radius: 4px; background: var(--background-primary); color: var(--text-normal);';
    input.addEventListener('input', () => onChange(input.value));
    wrap.appendChild(input);

    parent.appendChild(wrap);
  }

  /**
   * Create a dropdown (single select) for group selection.
   *
   * @param {HTMLElement} parent
   * @param {string} label
   * @param {string} key
   * @param {string} value
   * @param {Object<string, string>} options
   * @param {Function} onChange
   * @param {boolean} [fullWidth]
   * @private
   */

  _createDropdown(parent, label, key, value, options, onChange, fullWidth = false) {
    const wrap = document.createElement('div');
    if (fullWidth) wrap.style.gridColumn = '1 / -1';
    wrap.style.cssText = 'display: flex; flex-direction: column; gap: 4px;';

    const lbl = document.createElement('label');
    lbl.textContent = label;
    lbl.style.cssText = 'font-size: 0.85em; color: var(--text-muted);';
    wrap.appendChild(lbl);

    const select = document.createElement('select');
    select.style.cssText = 'padding: 6px 10px; border: 1px solid var(--background-modifier-border); border-radius: 4px; background: var(--background-primary); color: var(--text-normal);';

    // Add options from GROUP_OPTIONS
    for (const [optVal, optLabel] of Object.entries(options)) {
      const option = document.createElement('option');
      option.value = optVal;
      option.textContent = optLabel;
      option.selected = (optVal === value);
      select.appendChild(option);
    }

    select.addEventListener('change', () => {
      onChange(select.value);
    });

    wrap.appendChild(select);

    // Helper text
    const hint = document.createElement('span');
    hint.style.cssText = 'font-size: 0.75em; color: var(--text-muted);';
    hint.textContent = 'Group determines how trackers are organized in the picker.';
    wrap.appendChild(hint);

    parent.appendChild(wrap);
  }

  _createAutocompleteField(parent, label, key, value, onChange, fullWidth = false) {
    const wrap = document.createElement('div');
    if (fullWidth) wrap.style.gridColumn = '1 / -1';
    wrap.style.cssText = 'display: flex; flex-direction: column; gap: 4px; position: relative;';

    const lbl = document.createElement('label');
    lbl.textContent = label;
    lbl.style.cssText = 'font-size: 0.85em; color: var(--text-muted);';
    wrap.appendChild(lbl);

    // Get all existing folder paths from tracker configs for autocomplete
    const folderPaths = [...new Set(Object.values(this.plugin?.settings?.trackerConfigs || {}).map(c => c.folder).filter(Boolean))];

    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.setAttribute('list', `folder-suggestions-${key}`);
    input.style.cssText = 'padding: 6px 10px; border: 1px solid var(--background-modifier-border); border-radius: 4px; background: var(--background-primary); color: var(--text-normal);';
    input.addEventListener('input', () => onChange(input.value));

    // Create datalist for autocomplete
    const datalist = document.createElement('datalist');
    datalist.id = `folder-suggestions-${key}`;
    for (const path of folderPaths) {
      const option = document.createElement('option');
      option.value = path;
      datalist.appendChild(option);
    }
    wrap.appendChild(datalist);

    wrap.appendChild(input);
    wrap.appendChild(datalist);
    parent.appendChild(wrap);
  }

/**
   * Create a multi-select dropdown for required fields with all FileClass fields.
   *
   * @param {HTMLElement} parent
   * @param {string} label
   * @param {string} key
   * @param {string[]} selected
   * @param {string} tag - tracker tag for getting all fields
   * @param {Function} onChange
   * @param {boolean} [fullWidth]
   * @private
   */
  _createFieldMultiSelect(parent, label, key, selected, tag, onChange, fullWidth = false) {
    const wrap = document.createElement('div');
    if (fullWidth) wrap.style.gridColumn = '1 / -1';
    wrap.style.cssText = 'display: flex; flex-direction: column; gap: 4px;';

    const lbl = document.createElement('label');
    lbl.textContent = label;
    lbl.style.cssText = 'font-size: 0.85em; color: var(--text-muted);';
    wrap.appendChild(lbl);

    const select = document.createElement('select');
    select.multiple = true;
    select.style.cssText = 'padding: 6px 10px; border: 1px solid var(--background-modifier-border); border-radius: 4px; background: var(--background-primary); color: var(--text-normal); min-height: 120px;';

    // Get all fields from FileClassReader for this tracker
    let allFields = [];
    if (this._fileClassReader) {
      // Get the fileClassName from tracker config
      const settings = this.plugin?.settings || {};
      const trackerConfigs = settings.trackerConfigs || {};
      const trackerConfig = trackerConfigs[tag] || {};
      const fileClassName = trackerConfig.fileClassName || tag.replace(/^type\//, '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

      try {
        const fields = this._fileClassReader?.fields(fileClassName);
        if (fields) {
          allFields = Object.keys(fields).sort();
        }
      } catch (e) {
        // Ignore
      }
    };

    // Fallback to default options if no fields found
    if (allFields.length === 0) {
      allFields = ['amount', 'mg_estimated', 'consumed_time', 'dose_time', 'product', 'device', 'route', 'amount_g', 'amount_ml', 'temp', 'supplement', 'unit', 'context', 'calories_estimated', 'units', 'restedness', 'calories_burned', 'domain', 'valence', 'observation', 'intensity_before', 'intensity_after', 'intervention', 'peak_intensity', 'recovery_state', 'action_id', 'stream', 'phase', 'status', 'engagement_name', 'stage', 'week_of', 'review_complete'];
    }

    // Add options from all fields
    for (const opt of allFields) {
      const option = document.createElement('option');
      option.value = opt;
      option.textContent = opt;
      option.selected = selected.includes(opt);
      select.appendChild(option);
    }

    select.addEventListener('change', () => {
      const vals = Array.from(select.selectedOptions).map(o => o.value);
      onChange(vals);
    });

    wrap.appendChild(select);

    // Helper text
    const hint = document.createElement('span');
    hint.style.cssText = 'font-size: 0.75em; color: var(--text-muted);';
    hint.textContent = 'Hold Ctrl/Cmd to select multiple. All FileClass fields shown; required ones pre-selected.';
    wrap.appendChild(hint);

    parent.appendChild(wrap);
  }

  /**
   * Render the "Add New Tracker" button.
   *
   * @param {HTMLElement} containerEl
   * @param {Function} Setting
   * @param {Object<string, any>} settings
   * @private
   */
  _renderAddTrackerButton(containerEl, Setting, settings) {
    const btn = document.createElement('button');
    btn.textContent = '+ Add New Tracker';
    btn.style.cssText = 'width: 100%; padding: 10px; margin-top: 8px; background: var(--interactive-accent); color: var(--text-on-accent); border: none; border-radius: 6px; font-size: 0.95em; cursor: pointer;';
    btn.addEventListener('click', () => {
      const tag = prompt('Enter tracker tag (e.g., type/my-custom-tracker):');
      if (!tag || !tag.trim()) return;
      const normalizedTag = tag.trim();

      if (settings.trackerConfigs[normalizedTag]) {
        alert('A tracker with this tag already exists.');
        return;
      }

      // Create default config
      settings.trackerConfigs[normalizedTag] = {
        label: normalizedTag.split('/').pop() || 'New Tracker',
        icon: '📋',
        folder: '',
        required: [],
        active: true,
        template: ''
      };

      this._saveSettings(this.plugin, settings);
      // Re-render
      this._display(/** @type {HTMLElement | null} */ (containerEl.parentElement), this._Setting, this.plugin);
    });
    containerEl.appendChild(btn);
  }

  /**
   * Persist settings via the plugin's persistence API.
   *
   * @param {any} plugin
   * @param {Object<string, any>} updatedSettings
   * @returns {Promise<void>};
   * @private
   */
  async _saveSettings(plugin, updatedSettings) {
    if (!plugin) return;
    if (typeof plugin.saveSettings === 'function') {
      await plugin.saveSettings(updatedSettings);
    } else if (typeof plugin.saveData === 'function') {
      await plugin.saveData(updatedSettings);
    }

    if (this._propsecSync) {
      await this._propsecSync(this.app, updatedSettings, this._fileClassReader);
    }
  }

  /**
   * Render the Tracker Groups section.
   *
   * @param {HTMLElement} containerEl
   * @param {Function} Setting
   * @param {Object<string, any>} settings
   * @private
   */
  _renderTrackerGroups(containerEl, Setting, settings) {
    const trackerGroups = settings.trackerGroups || DEFAULT_SETTINGS.trackerGroups || [];

    // Intro text
    const desc = document.createElement('p');
    desc.style.cssText = 'color: var(--text-muted); font-size: 0.9em; margin-bottom: 12px;';
    desc.textContent = 'Groups organize trackers in the picker UI. Drag to reorder, click to edit, or add new groups.';
    containerEl.appendChild(desc);

    // Sort groups by order
    const sortedGroups = [...trackerGroups].sort((a, b) => (a.order || 99) - (b.order || 99));

    for (const group of sortedGroups) {
      this._renderGroupCard(containerEl, Setting, settings, group);
    }

    // Add New Group button
    this._renderAddGroupButton(containerEl, Setting, settings);
  }

  /**
   * Render a single group card.
   *
   * @param {HTMLElement} containerEl
   * @param {Function} Setting
   * @param {Object<string, any>} settings
   * @param {Object} group
   * @private
   */
  _renderGroupCard(containerEl, Setting, settings, group) {
    const card = document.createElement('div');
    card.style.cssText = 'border: 1px solid var(--background-modifier-border); border-radius: 8px; padding: 12px; margin-bottom: 12px; background: var(--background-secondary);';

    // Header
    const header = document.createElement('div');
    header.style.cssText = 'display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;';

    const title = document.createElement('div');
    title.style.cssText = 'display: flex; align-items: center; gap: 8px; cursor: pointer;';
    title.innerHTML = `<strong>${group.label}</strong> <code style="font-size: 0.8em; color: var(--text-muted);">${group.id}</code>`;

    const controls = document.createElement('div');
    controls.style.cssText = 'display: flex; align-items: center; gap: 8px;';

    // Order input
    const orderWrap = document.createElement('span');
    orderWrap.style.cssText = 'font-size: 0.85em; color: var(--text-muted);';
    orderWrap.textContent = 'Order';
    controls.appendChild(orderWrap);

    const orderInput = document.createElement('input');
    orderInput.type = 'number';
    orderInput.value = group.order;
    orderInput.style.cssText = 'width: 60px; padding: 4px 8px; font-size: 0.8em; border: 1px solid var(--background-modifier-border); border-radius: 4px; background: var(--background-primary); color: var(--text-normal);';
    orderInput.addEventListener('change', () => {
      const groups = settings.trackerGroups || [];
      const g = groups.find(g => g.id === group.id);
      if (g) {
        g.order = parseInt(orderInput.value, 10);
        this._saveSettings(this.plugin, settings);
        this._display(/** @type {HTMLElement | null} */ (containerEl.parentElement), this._Setting, this.plugin);
      }
    });
    controls.appendChild(orderInput);

    // Delete button (only for user-added groups)
    const builtinGroups = ['substances', 'health-vitals', 'neurodivergent', 'observations', 'routines', 'regulation', 'financial', 'other'];
    if (!builtinGroups.includes(group.id)) {
      const delBtn = document.createElement('button');
      delBtn.textContent = 'Delete';
      delBtn.style.cssText = 'padding: 4px 10px; font-size: 0.8em; background: var(--background-modifier-error); color: var(--text-on-accent); border: none; border-radius: 4px; cursor: pointer;';
      delBtn.addEventListener('click', () => {
        if (confirm(`Delete group "${group.label}" (${group.id})?`)) {
          const idx = settings.trackerGroups.findIndex(g => g.id === group.id);
          if (idx >= 0) {
            settings.trackerGroups.splice(idx, 1);
            this._saveSettings(this.plugin, settings);
            this._display(/** @type {HTMLElement | null} */ (containerEl.parentElement), this._Setting, this.plugin);
          }
        };
      });
      controls.appendChild(delBtn);
    }

    header.appendChild(title);
    header.appendChild(controls);
    card.appendChild(header);

    // Collapsible content
    const content = document.createElement('div');
    content.style.cssText = 'display: none;';
    card.appendChild(content);

    // Toggle collapse on title click
    title.addEventListener('click', () => {
      const isHidden = content.style.display === 'none';
      content.style.display = isHidden ? 'block' : 'none';
    });

    // Fields grid
    const fieldsGrid = document.createElement('div');
    fieldsGrid.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr; gap: 12px;';

    // Label
    this._createTextField(fieldsGrid, 'Label', 'label', group.label, (val) => {
      const groups = settings.trackerGroups || [];
      const g = groups.find(g => g.id === group.id);
      if (g) {
        g.label = val;
        this._saveSettings(this.plugin, settings);
        // Update title
        const strong = title.querySelector('strong');
        if (strong) strong.textContent = val;
      }
    });

    // ID (read-only for built-ins)
    const isBuiltin = ['substances', 'health-vitals', 'neurodivergent', 'observations', 'routines', 'regulation', 'financial', 'other'].includes(group.id);
    if (isBuiltin) {
      this._createTextField(fieldsGrid, 'ID (built-in)', 'id', group.id, () => {}, true);
      const input = fieldsGrid.querySelector('input');
      if (input) input.readOnly = true;
    } else {
      this._createTextField(fieldsGrid, 'ID', 'id', group.id, (val) => {
        const groups = settings.trackerGroups || [];
        const g = groups.find(g => g.id === group.id);
        if (g) {
          g.id = val;
          this._saveSettings(this.plugin, settings);
          const code = title.querySelector('code');
          if (code) code.textContent = val;
        }
      });
// Order
    this._createTextField(fieldsGrid, 'Order', 'order', String(group.order), (val) => {
      const groups = settings.trackerGroups || [];
      const g = groups.find(g => g.id === group.id);
      if (g) {
        g.order = parseInt(val, 10);
        this._saveSettings(this.plugin, settings);
        const input = fieldsGrid.querySelector('input[type="number"]');
        if (input instanceof HTMLInputElement) input.value = String(g.order);
      }
    }, true);

    content.appendChild(fieldsGrid);
    containerEl.appendChild(card);
  }
  }

  /**
   * Render the "Add New Group" button.
   *
   * @param {HTMLElement} containerEl
   * @param {Function} Setting
   * @param {Object<string, any>} settings
   * @private
   */
  _renderAddGroupButton(containerEl, Setting, settings) {
    const btn = document.createElement("button");
    btn.textContent = "+ Add New Group";
    btn.style.cssText = "width: 100%; padding: 10px; margin-top: 8px; background: var(--interactive-accent); color: var(--text-on-accent); border: none; border-radius: 6px; font-size: 0.95em; cursor: pointer;";
    btn.addEventListener("click", () => {
      const id = prompt("Enter group ID (e.g., custom-group):");
      if (!id || !id.trim()) return;
      const normalizedId = id.trim().toLowerCase().replace(/s+/g, "-");
      if (settings.trackerGroups.some(g => g.id === normalizedId)) {
        alert("A group with this ID already exists.");
        return;
      }
      const label = prompt("Enter group label:");
      if (!label || !label.trim()) return;
      settings.trackerGroups.push({
        id: normalizedId,
        label: label.trim(),
        order: 99
      });
      this._saveSettings(this.plugin, settings);
      this._display(/** @type {HTMLElement | null} */ (containerEl.parentElement), this._Setting, this.plugin);
    });
    containerEl.appendChild(btn);
  }
}
