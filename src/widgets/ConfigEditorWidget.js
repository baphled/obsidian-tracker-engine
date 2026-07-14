// @ts-check
/**
 * ConfigEditorWidget — dashboard widget that renders tracker config notes as
 * editable captured tables.
 *
 * Uses the CapturedTableComponent to display config frontmatter fields.
 * Reads config data from `ctx.configStore` (should be provided by the dashboard).
 *
 * If no configStore is available on ctx, renders a status notice.
 *
 * British English throughout.
 *
 * Usage (via TrackerDashboard spec):
 *   widgets: ["config-editor"]
 *
 *   or with explicit params:
 *   widgets: [{ widget: "config-editor" }]
 *
 * @module
 */

import { CapturedTableComponent } from '../components/CapturedTableComponent.js';

export class ConfigEditorWidget {
  /**
   * Render the config editor into a container.
   *
   * @param {HTMLElement} container
   * @param {Object} ctx
   * @param {Object} [ctx.i18n]
   * @param {Object} [ctx.configStore] - ConfigStore instance
   * @param {Object} [ctx.fsAdapter] - FileSystemAdapter (for writes)
   * @param {Object} [ctx.obsAdapter] - ObsidianAdapter (for notifications)
   * @param {Object} [ctx.trackerDates] - TrackerDates instance
   */
  render(container, ctx) {
    ctx = ctx || {};
    const t = ctx.i18n.t.bind(ctx.i18n);
    const store = ctx.configStore;

    if (!store || typeof store.allConfigs !== 'function') {
      const el = document.createElement('div');
      el.style.cssText = 'margin: 8px 0; padding: 10px 12px; border: 1px solid var(--background-modifier-border); border-radius: 8px; opacity: 0.7;';
      el.textContent = t('widget.config_editor.not_wired');
      container.appendChild(el);
      return;
    }

    const allConfigs = store.allConfigs();
    const tags = store.tags ? store.tags() : Object.keys(allConfigs);

    if (!tags || tags.length === 0) {
      const el = document.createElement('div');
      el.style.cssText = 'margin: 8px 0; padding: 10px 12px; border: 1px solid var(--background-modifier-border); border-radius: 8px;';
      el.textContent = t('widget.config_editor.no_configs');
      container.appendChild(el);
      return;
    }

    // Build a wrapper for all config editors
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'margin: 8px 0;';

    for (const tag of tags) {
      const cfg = allConfigs[tag] || {};
      const label = cfg.label || tag;

      // Section heading
      const heading = document.createElement('div');
      heading.style.cssText = 'font-weight: 600; margin: 12px 0 4px 0; padding: 4px 0; border-bottom: 1px solid var(--background-modifier-border);';
      heading.textContent = `${cfg.icon || '📋'} ${label}`;
      wrapper.appendChild(heading);

      // Build rows from config fields
      const rows = this._configToRows(tag, cfg, t);

      if (rows.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'padding: 6px 8px; opacity: 0.6; font-size: 0.85em;';
        empty.textContent = t('widget.config_editor.no_fields');
        wrapper.appendChild(empty);
        continue;
      }

      // Render using CapturedTableComponent
      const tableContainer = document.createElement('div');
      const ctc = new CapturedTableComponent({
        fsAdapter: ctx.fsAdapter || null,
        obsAdapter: ctx.obsAdapter || null,
        i18n: ctx.i18n,
      });
      ctc.render(tableContainer, {
        rows,
      });
      wrapper.appendChild(tableContainer);
    }

    container.appendChild(wrapper);
  }

  /**
   * Convert a config object into CapturedTableComponent row specs.
   *
   * @param {string} tag
   * @param {Object} cfg
   * @param {Function} t
   * @returns {Array<Object>}
   */
  _configToRows(tag, cfg, t) {
    const fieldMeta = {
       label: { icon: '🏷️', label: t('widget.config_editor.field_label'), type: 'string' },
       icon: { icon: '🖼️', label: t('widget.config_editor.field_icon'), type: 'string' },
       folder: { icon: '📁', label: t('widget.config_editor.field_folder'), type: 'string' },
       template: { icon: '📝', label: t('widget.config_editor.field_template'), type: 'string' },
       required: { icon: '⭐', label: t('widget.config_editor.field_required'), type: 'string[]' },
       active: { icon: '🔘', label: t('widget.config_editor.field_active'), type: 'boolean' },
    };

    const rows = [];
    for (const [key, meta] of Object.entries(fieldMeta)) {
      let display;
      if (key === 'required' && Array.isArray(cfg[key])) {
         display = cfg[key].join(', ') || t('widget.config_editor.none');
       } else if (key === 'active') {
         display = cfg[key] !== false ? t('widget.config_editor.yes') : t('widget.config_editor.no');
       } else {
         display = cfg[key] !== undefined ? String(cfg[key]) : t('widget.config_editor.not_set');
       }

      rows.push({
        icon: meta.icon,
        label: meta.label,
        display,
        edit: null, // Read-only for now — will be wired when stores support writes
      });
    }

    // Add the tag as a read-only row
    rows.unshift({
      icon: '#️⃣',
      label: t('widget.config_editor.field_tag'),
      display: tag,
    });

    return rows;
  }
}
