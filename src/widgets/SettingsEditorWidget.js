// @ts-check
/**
 * SettingsEditorWidget — dashboard widget that renders the settings note as an
 * editable preferences table.
 *
 * Uses the CapturedTableComponent to display settings frontmatter fields.
 * Reads settings data from `ctx.settingsStore` (should be provided by the dashboard).
 *
 * If no settingsStore is available on ctx, renders a status notice.
 *
 * British English throughout.
 *
 * Usage (via TrackerDashboard spec):
 *   widgets: ["settings-editor"]
 *
 * @module
 */

import { CapturedTableComponent } from '../components/CapturedTableComponent.js';

export class SettingsEditorWidget {
  /**
   * Render the settings editor into a container.
   *
   * @param {HTMLElement} container
   * @param {Object} ctx
   * @param {Object} [ctx.i18n]
   * @param {Object} [ctx.settingsStore] - SettingsStore instance
   * @param {Object} [ctx.fsAdapter] - FileSystemAdapter (for writes)
   * @param {Object} [ctx.obsAdapter] - ObsidianAdapter (for notifications)
   */
  render(container, ctx) {
    ctx = ctx || {};
    const t = ctx.i18n.t.bind(ctx.i18n);
    const store = ctx.settingsStore;

    if (!store || typeof store.all !== 'function') {
      const el = document.createElement('div');
      el.style.cssText = 'margin: 8px 0; padding: 10px 12px; border: 1px solid var(--background-modifier-border); border-radius: 8px; opacity: 0.7;';
      el.textContent = t('widget.settings_editor.not_wired');
      container.appendChild(el);
      return;
    }

    const allSettings = store.all();
    const keys = Object.keys(allSettings);

    if (keys.length === 0) {
      const el = document.createElement('div');
      el.style.cssText = 'margin: 8px 0; padding: 10px 12px; border: 1px solid var(--background-modifier-border); border-radius: 8px;';
      el.textContent = t('widget.settings_editor.no_settings');
      container.appendChild(el);
      return;
    }

    // Build rows from settings keys
    const rows = this._settingsToRows(allSettings, keys, t);

    // Section heading
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'margin: 8px 0;';

    const heading = document.createElement('div');
    heading.style.cssText = 'font-weight: 600; margin: 0 0 8px 0; padding: 4px 0; border-bottom: 1px solid var(--background-modifier-border);';
     heading.textContent = t('widget.settings_editor.heading');
    wrapper.appendChild(heading);

    const tableContainer = document.createElement('div');
    const ctc = new CapturedTableComponent({
      fsAdapter: ctx.fsAdapter || null,
      obsAdapter: ctx.obsAdapter || null,
      i18n: ctx.i18n,
    });
    ctc.render(tableContainer, { rows });
    wrapper.appendChild(tableContainer);

    container.appendChild(wrapper);
  }

  /**
   * Convert settings key-value pairs into CapturedTableComponent row specs.
   *
   * @param {Object} allSettings
   * @param {string[]} keys
   * @param {Function} t
   * @returns {Array<Object>}
   */
  _settingsToRows(allSettings, keys, t) {
    const humanLabels = {
      cannabis_oil_cap_ml: 'Cannabis Oil Cap (ml)',
      cannabis_flower_cap_g: 'Cannabis Flower Cap (g)',
      cannabis_allowance_cycle_end_day: 'Cannabis Allowance Cycle End Day',
      cannabis_oil_price_per_ml: 'Oil Price per ml (£)',
      cannabis_flower_price_per_g: 'Flower Price per g (£)',
      default_dashboard_window: 'Default Dashboard Window (days)',
      insights_enabled: 'Insights Enabled',
      default_dashboard_sections: 'Default Dashboard Sections',
    };

    return keys.map((key) => {
      const label = humanLabels[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      let display = String(allSettings[key]);

      if (Array.isArray(allSettings[key])) {
        display = allSettings[key].join(', ');
      } else if (typeof allSettings[key] === 'boolean') {
         display = allSettings[key] ? t('widget.config_editor.yes') : t('widget.config_editor.no');
      }

      return {
        icon: '🔧',
        label,
        display,
        edit: null, // Read-only for now
      };
    });
  }
}
