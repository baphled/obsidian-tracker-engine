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
  configPath: {
    section: 'Advanced',
    name: 'Config Path',
    desc: 'Query path for tracker config notes (e.g. #type/tracker-config)',
    type: 'text',
  },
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
const SECTIONS = Object.freeze(['General', 'Trackers', 'Capacity Thresholds', 'Snapshot Thresholds', 'Weekly Thresholds', 'Dashboard', 'Advanced']);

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
   */
  constructor(app, plugin, opts = {}) {
    this.app = app;
    this.plugin = plugin;
    this._Setting = opts.Setting;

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
   * @param {HTMLElement} containerEl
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
        }
      }
    }
  }

  /**
   * Persist settings via the plugin's persistence API.
   *
   * @param {any} plugin
   * @param {Object<string, any>} updatedSettings
   * @returns {Promise<void>}
   * @private
   */
  async _saveSettings(plugin, updatedSettings) {
    if (!plugin) return;
    if (typeof plugin.saveSettings === 'function') {
      await plugin.saveSettings(updatedSettings);
    } else if (typeof plugin.saveData === 'function') {
      await plugin.saveData(updatedSettings);
    }
  }
}
