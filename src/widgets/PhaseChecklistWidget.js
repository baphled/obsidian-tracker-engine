// @ts-check
/**
 * PhaseChecklistWidget — time-of-day phase-driven incremental update widget.
 *
 * Detects the current phase (morning/evening/off) based on hour thresholds
 * and surfaces the relevant routine trackers with inline toggle-to-update
 * checklists:
 *
 *   - Morning (6-12):   Last night's Sleep fields + Morning Routine checklist
 *   - Evening (18-22):  Wind-Down Routine checklist
 *   - Off-hours:        Message indicating no routine items are due
 *
 * Boolean fields render as clickable checkboxes — clicking writes the new
 * value to frontmatter via FileSystemAdapter without opening a modal.
 * Non-Boolean fields (Number, Select, Input) open a modal picker on click,
 * matching CapturedTableComponent behaviour.
 *
 * When an entry doesn't exist for the relevant day, a "Create entry" button
 * is shown, using Templater via ObsidianAdapter (when available) to scaffold
 * a new note.
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 *
 * Usage:
 *   const widget = new PhaseChecklistWidget({
 *     queries: trackerQueries,
 *     dates: trackerDates,
 *     modals: trackerModals,
 *     obsAdapter: obsidianAdapter,
 *     fsAdapter: fileSystemAdapter,
 *     i18n: localisationAdapter,
 *   });
 *   widget.render(dv, container);
 *
 * @module widgets/PhaseChecklistWidget
 */

import { TAGS } from '../constants/tags.js';
import { THRESHOLDS } from '../constants/thresholds.js';
import { buildDerivedFieldUpdate } from '../plugin/capture/timeUtils.js';

/** @typedef {import("../i18n/index.js").LocalisationAdapter} LocalisationAdapter */

/**
 * @typedef {Object} FieldDescriptor
 * @property {string} name — frontmatter field name
 * @property {string} label — display label
 * @property {'Boolean'|'Number'|'Select'|'Input'} type — field type
 * @property {string[]} [options] - options for Select fields
 * @property {{ min?: number, max?: number, step?: number }} [range] - range for Number fields
 */

/**
 * @typedef {Object} SectionDescriptor
 * @property {string} tag — Dataview tag (e.g. "#type/morning-routine")
 * @property {string} label — display heading
 * @property {string} templateName — FileClass/template name for creation (e.g. "Morning Routine")
 * @property {boolean} nightBefore — true = check yesterday's entry, not today's
 * @property {FieldDescriptor[]} fields — field definitions for the checklist
 */

export class PhaseChecklistWidget {
  /**
 * @param {Object} [opts]
 * @param {Object} [opts.queries] - TrackerQueries-like (safePagesByTag)
 * @param {Object} [opts.dates] - TrackerDates-like (todayISO, pageDateISO, daysAgoISO)
 * @param {Object} [opts.modals] - TrackerModals-like (pickYesNo, askNumber, pickFrom)
 * @param {Object} [opts.obsAdapter] - ObsidianAdapter instance (optional; for notifications + Templater)
 * @param {Object} [opts.fsAdapter] - FileSystemAdapter instance (optional; for frontmatter writes)
  * @param {LocalisationAdapter} [opts.i18n] - LocalisationAdapter instance
  * @param {Object} [opts.fileClassReader] - FileClassReader instance for tracker manifest lookups
   */
  constructor(opts = {}) {
    const { queries, dates, modals, obsAdapter, fsAdapter, i18n, fileClassReader } = opts;

    if (!i18n || typeof i18n.t !== 'function') {
      throw new Error('PhaseChecklistWidget requires an i18n LocalisationAdapter instance');
    }
    if (!queries) throw new Error('PhaseChecklistWidget requires { queries }');
    if (!dates) throw new Error('PhaseChecklistWidget requires { dates }');

    /** @private */ this._queries = queries;
    /** @private */ this._dates = dates;
    /** @private */ this._modals = modals || null;
    /** @private */ this._obs = obsAdapter || null;
    /** @private */ this._fs = fsAdapter || null;
    /** @private */ this._i18n = i18n;
    /** @private */ this._fileClassReader = fileClassReader || null;
  }

  // ─── Phase mapping ──────────────────────────────────────────────────────

  /**
   * Section descriptors keyed by phase name.
   * Returns fresh arrays each call so callers can safely mutate.
   *
   * @returns {Object<string, SectionDescriptor[]>}
   */
  _phaseSections() {
    return {
      morning: [
        {
          tag: TAGS.SLEEP,
          label: '💤 Last Night\u2019s Sleep',
          templateName: '\u{1f4a4} Daily Sleep Tracker',
          nightBefore: true,
          fields: [
            { name: 'hours_slept', label: 'Hours slept', type: 'Number' },
            { name: 'restedness', label: 'Restedness (0-5)', type: 'Number' },
            { name: 'quality', label: 'Quality', type: 'Select', options: ['restful', 'mixed', 'fragmented', 'poor'] },
            { name: 'sleep_mood', label: 'Mood', type: 'Select', options: ['positive', 'neutral', 'negative'] },
            { name: 'bedtime', label: 'Bedtime', type: 'Input' },
            { name: 'wake_time', label: 'Wake time', type: 'Input' },
            { name: 'trouble_falling_asleep', label: 'Trouble falling asleep', type: 'Boolean' },
            { name: 'trouble_staying_asleep', label: 'Trouble staying asleep', type: 'Boolean' },
            { name: 'vivid_dreams', label: 'Vivid dreams', type: 'Boolean' },
            { name: 'stress_before_bed', label: 'Stress before bed', type: 'Boolean' },
            { name: 'physical_discomfort', label: 'Physical discomfort', type: 'Boolean' },
            { name: 'noise_light_disturbance', label: 'Noise/light disturbance', type: 'Boolean' },
            { name: 'screens_before_bed', label: 'Screens before bed', type: 'Boolean' },
          ],
        },
        {
          tag: TAGS.MORNING_ROUTINE,
          label: '☀️ Morning Routine',
          templateName: '\u{1f31e} Morning Routine',
          nightBefore: false,
          fields: [
            { name: 'wake_no_phone', label: 'No phone first thing', type: 'Boolean' },
            { name: 'slow_breaths', label: 'Slow breaths', type: 'Boolean' },
            { name: 'water', label: 'Water', type: 'Boolean' },
            { name: 'brush_teeth', label: 'Brush teeth', type: 'Boolean' },
            { name: 'light_move', label: 'Light movement', type: 'Boolean' },
            { name: 'stillness', label: 'Stillness', type: 'Boolean' },
            { name: 'daylight', label: 'Daylight exposure', type: 'Boolean' },
            { name: 'shower', label: 'Shower', type: 'Boolean' },
            { name: 'review_priorities', label: 'Review priorities', type: 'Boolean' },
            { name: 'scan_calendar', label: 'Scan calendar', type: 'Boolean' },
            { name: 'set_intention', label: 'Set intention', type: 'Boolean' },
            { name: 'music', label: 'Music', type: 'Boolean' },
            { name: 'connect', label: 'Connect with someone', type: 'Boolean' },
          ],
        },
      ],
      evening: [
        {
          tag: TAGS.NIGHT_ROUTINE,
          label: '🌙 Wind-Down',
          templateName: '\u{1f319} Wind-Down Routine',
          nightBefore: false,
          fields: [
            { name: 'light_tidy', label: 'Light tidy', type: 'Boolean' },
            { name: 'prep_tomorrow', label: 'Prep tomorrow', type: 'Boolean' },
            { name: 'regulating_drink', label: 'Regulating drink', type: 'Boolean' },
            { name: 'warm_light', label: 'Warm light', type: 'Boolean' },
            { name: 'stop_scroll', label: 'Stop scroll', type: 'Boolean' },
            { name: 'calming_input', label: 'Calming input', type: 'Boolean' },
            { name: 'gentle_move', label: 'Gentle movement', type: 'Boolean' },
            { name: 'breathing', label: 'Breathing', type: 'Boolean' },
            { name: 'offload_jot', label: 'Offload jot', type: 'Boolean' },
            { name: 'brush_teeth_wind', label: 'Brush teeth', type: 'Boolean' },
            { name: 'phone_away', label: 'Phone away', type: 'Boolean' },
            { name: 'lights_dimmed', label: 'Lights dimmed', type: 'Boolean' },
            { name: 'comfort_check', label: 'Comfort check', type: 'Boolean' },
            { name: 'goodnight_cue', label: 'Goodnight cue', type: 'Boolean' },
          ],
        },
      ],
    };
  }

  /**
   * Resolve the current phase from the hour of day.
   *
   * @param {number} hour — 0-23
   * @returns {'morning'|'evening'|'off'}
   */
  _phaseForHour(hour) {
    if (hour >= THRESHOLDS.PHASE_MORNING_HOUR && hour < THRESHOLDS.PHASE_DAY_HOUR) {
      return 'morning';
    }
    if (hour >= THRESHOLDS.PHASE_EVENING_HOUR && hour < THRESHOLDS.PHASE_NIGHT_HOUR) {
      return 'evening';
    }
    return 'off';
  }

  /**
   * Compute a date string N days ago (fallback when dates.daysAgoISO is unavailable).
   *
   * @param {number} n
   * @returns {string}
   */
  _daysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  // ─── Entry lookup ───────────────────────────────────────────────────────

  /**
   * Find a single entry page for a given tag on a given ISO date.
   *
   * @param {string} tag
   * @param {string} isoDate
   * @returns {Object|null} — page object or null
   */
  _entryForDate(tag, isoDate) {
    const pages = this._queries.safePagesByTag(tag) || [];
    for (const p of pages) {
      const pg = /** @type {any} */ (p);
      const pageISO = this._dates.pageDateISO(pg);
      if (pageISO === isoDate) return pg;
    }
    return null;
  }

  // ─── Main render ────────────────────────────────────────────────────────

  /**
   * Render the phase-adaptive checklist into a container.
   *
   * @param {Object} _dv — Dataview API (unused but kept for signature parity)
   * @param {HTMLElement} container — DOM element to render into
   * @param {Object} [opts]
   * @param {'morning'|'evening'|'off'} [opts.phaseOverride] - override the auto-detected phase.
   *   Useful for testing or manual overrides.
   */
  render(_dv, container, opts = {}) {
    const t = this._i18n.t.bind(this._i18n);
    const td = this._dates;

    const now = new Date();
    const hour = now.getHours();
    const phase = (opts && opts.phaseOverride) || this._phaseForHour(hour);
    const todayISO = td.todayISO();
    const yesterdayISO = typeof td.daysAgoISO === 'function'
      ? td.daysAgoISO(1)
      : this._daysAgo(1);

    const root = document.createElement('div');
    root.style.cssText = 'margin: 8px 0;';

    this._renderBanner(root, phase, t);

    if (phase === 'off') {
      const offMsg = root.appendChild(document.createElement('div'));
      offMsg.textContent = t('widget.phase_checklist.off_hours');
      offMsg.style.cssText = 'margin: 6px 0; opacity: 0.65; font-style: italic;';
      container.appendChild(root);
      return;
    }

    /** @type {SectionDescriptor[]} */
    const sections = this._phaseSections()[phase] || [];

    for (const section of sections) {
      this._renderSection(root, section, todayISO, yesterdayISO, t);
    }

    container.appendChild(root);
  }

  // ─── Banner ─────────────────────────────────────────────────────────────

  /**
   * Render the phase banner at the top of the widget.
   *
   * @param {HTMLElement} root
   * @param {string} phase
   * @param {Function} t — i18n translate function
   */
  _renderBanner(root, phase, t) {
    const banner = document.createElement('div');
    banner.style.cssText = `
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 14px;
      margin: 0 0 10px 0;
      border-radius: 6px;
      background: var(--background-secondary);
      border-left: 3px solid var(--text-accent);
      font-size: 0.95em;
    `;

    const emoji = document.createElement('span');
    emoji.style.fontSize = '1.3em';
    const label = document.createElement('strong');

    switch (phase) {
      case 'morning':
        emoji.textContent = '\u2600\ufe0f';
        label.textContent = t('widget.phase_checklist.morning_title');
        break;
      case 'evening':
        emoji.textContent = '\u{1f31b}';
        label.textContent = t('widget.phase_checklist.evening_title');
        break;
      default:
        emoji.textContent = '\u{1f31a}';
        label.textContent = t('widget.phase_checklist.off_title');
    }

    banner.appendChild(emoji);
    banner.appendChild(label);
    root.appendChild(banner);
  }

  // ─── Section renderer ───────────────────────────────────────────────────

  /**
   * Render a single tracker section: heading, entry status, and checklist.
   *
   * @param {HTMLElement} root
   * @param {SectionDescriptor} section
   * @param {string} todayISO
   * @param {string} yesterdayISO
   * @param {Function} t
   */
  _renderSection(root, section, todayISO, yesterdayISO, t) {
    const targetISO = section.nightBefore ? yesterdayISO : todayISO;
    const entry = this._entryForDate(section.tag, targetISO);

    const card = document.createElement('div');
    card.style.cssText = `
      margin: 8px 0;
      padding: 10px 14px;
      border-radius: 8px;
      background: var(--background-primary);
      border: 1px solid var(--background-modifier-border);
    `;

    // Section heading with progress
    const headingRow = document.createElement('div');
    headingRow.style.cssText = 'display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;';

    const title = document.createElement('div');
    title.style.cssText = 'font-weight: 600; font-size: 0.95em;';
    title.textContent = section.label;

    const progress = document.createElement('span');
    progress.style.cssText = 'font-size: 0.85em; opacity: 0.7;';

    if (entry) {
      const done = section.fields.filter((f) => entry[f.name] === true).length;
      const total = section.fields.length;
      progress.textContent = t('widget.phase_checklist.progress', { done, total });
    } else {
      progress.textContent = targetISO === todayISO
        ? t('widget.phase_checklist.not_logged_today')
        : t('widget.phase_checklist.not_logged_yesterday');
    }

    headingRow.appendChild(title);
    headingRow.appendChild(progress);
    card.appendChild(headingRow);

    if (entry) {
      this._renderChecklist(card, entry, section, t);
    } else {
      this._renderCreateButton(card, section, t);
    }

    root.appendChild(card);
  }

  // ─── Checklist renderer ──────────────────────────────────────────────────

  /**
   * Render the inline checklist for an existing entry.
   *
   * @param {HTMLElement} card
   * @param {Object} entry — page object with field values
   * @param {SectionDescriptor} section
   * @param {Function} t
   */
  _renderChecklist(card, entry, section, t) {
    const filePath = /** @type {any} */ (entry).file && /** @type {any} */ (entry).file.path
      ? String(/** @type {any} */ (entry).file.path)
      : null;

    const grid = document.createElement('div');
    grid.style.cssText = 'display: grid; grid-template-columns: 1fr; gap: 4px;';

    for (const field of section.fields) {
      const row = document.createElement('div');
      row.style.cssText = `
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 6px;
        border-radius: 4px;
        cursor: pointer;
        transition: background 0.15s ease;
      `;
      row.addEventListener('mouseenter', () => {
        row.style.background = 'var(--background-secondary)';
      });
      row.addEventListener('mouseleave', () => {
        row.style.background = '';
      });

      if (field.type === 'Boolean') {
        this._renderBooleanField(row, entry, field, filePath, t);
      } else {
        this._renderNonBooleanField(row, entry, field, filePath, t, section.templateName);
      }

      grid.appendChild(row);
    }

    card.appendChild(grid);
  }

  /**
   * Render a Boolean field as an inline checkbox toggle.
   *
   * @param {HTMLElement} row
   * @param {Object} entry
   * @param {FieldDescriptor} field
   * @param {string|null} filePath
   * @param {Function} t
   */
  _renderBooleanField(row, entry, field, filePath, t) {
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = entry[field.name] === true;
    cb.style.cssText = 'cursor: pointer; margin: 0; flex-shrink: 0;';

    const label = document.createElement('label');
    label.textContent = field.label;
    label.style.cssText = 'cursor: pointer; flex: 1; font-size: 0.9em;';
    label.htmlFor = `phc-${field.name}`;
    cb.id = `phc-${field.name}`;

    cb.addEventListener('change', async () => {
      const newValue = cb.checked;
      if (!filePath || !this._fs) {
        // No write capability — revert optimistically
        cb.checked = !newValue;
        return;
      }
      try {
        const ok = await this._fs.processFrontMatter({ path: filePath }, (fm) => {
          fm[field.name] = newValue;
        });
        if (!ok) {
          cb.checked = !newValue;
          console.warn('[PhaseChecklistWidget] toggle returned false for', field.name);
        }
      } catch (err) {
        // Revert on exception
        cb.checked = !newValue;
        console.error('[PhaseChecklistWidget] toggle failed:', err);
      }
    });

    row.appendChild(cb);
    row.appendChild(label);
  }

  /**
   * Render a non-Boolean field as a clickable row that opens a modal.
   *
   * @param {HTMLElement} row
   * @param {Object} entry
   * @param {FieldDescriptor} field
   * @param {string|null} filePath
   * @param {Function} t
   */
  _renderNonBooleanField(row, entry, field, filePath, t, fileClassName) {
    const value = entry[field.name];
    const display = this._fmtValue(value, field);

    const iconSpan = document.createElement('span');
    iconSpan.textContent = '\u25cb';  // unfilled circle
    iconSpan.style.cssText = 'flex-shrink: 0; opacity: 0.5;';
    row.appendChild(iconSpan);

    const labelEl = document.createElement('span');
    labelEl.textContent = field.label;
    labelEl.style.cssText = 'flex: 1; font-size: 0.9em;';
    row.appendChild(labelEl);

    const valEl = document.createElement('span');
    valEl.textContent = display;
    valEl.style.cssText = 'font-size: 0.85em; opacity: 0.65;';
    row.appendChild(valEl);

    if (!this._modals || !filePath || !this._fs) return; // read-only

    row.addEventListener('click', async () => {
      const update = await this._openModalForField(field, value);
      if (!update) return;

      const trackerManifest = this._fileClassReader?.tracker?.(fileClassName) || {};
      const frontmatterUpdate = buildDerivedFieldUpdate(entry, update, trackerManifest.derivedFields);

      try {
        const ok = await this._fs.processFrontMatter({ path: filePath }, (fm) => {
          for (const [k, v] of Object.entries(frontmatterUpdate)) fm[k] = v;
        });
        if (!ok) {
          console.warn('[PhaseChecklistWidget] field update returned false for', field.name);
          return;
        }
        // Update the display value in-place only on success
        const newVal = frontmatterUpdate[field.name];
        valEl.textContent = this._fmtValue(newVal, field);
        if (this._obs && typeof this._obs.notify === 'function') {
          this._obs.notify(t('widget.phase_checklist.updated', { field: field.label }));
        }
      } catch (err) {
        console.error('[PhaseChecklistWidget] field update failed:', err);
      }
    });
  }

  /**
   * Open the appropriate modal for a field type and return the update object.
   *
   * @param {FieldDescriptor} field
   * @param {*} currentValue
   * @returns {Promise<Object<string, *>|null>}
   */
  async _openModalForField(field, currentValue) {
    switch (field.type) {
      case 'Number': {
        const v = await this._modals.askNumber(`${field.label}?`, field.range || {});
        return v === null ? null : { [field.name]: v };
      }
      case 'Select': {
        if (!Array.isArray(field.options) || field.options.length === 0) return null;
        const v = await this._modals.pickFrom(field.options, `${field.label}?`);
        return v === null ? null : { [field.name]: v };
      }
      case 'Input': {
        const v = await this._modals.askText(`${field.label}?`);
        return v === null ? null : { [field.name]: v };
      }
      default:
        return null;
    }
  }

  // ─── Create button ──────────────────────────────────────────────────────

  /**
   * Render a "Create [tracker]" button when no entry exists for this section.
   *
   * @param {HTMLElement} card
   * @param {SectionDescriptor} section
   * @param {Function} t
   */
  _renderCreateButton(card, section, t) {
    if (!this._obs) {
      // No ObsidianAdapter: show a text hint instead
      const hint = document.createElement('div');
      hint.textContent = t('widget.phase_checklist.create_hint', { tracker: section.templateName });
      hint.style.cssText = 'margin: 6px 0; font-size: 0.85em; opacity: 0.6;';
      card.appendChild(hint);
      return;
    }

    const btn = document.createElement('button');
    btn.textContent = t('widget.phase_checklist.create_button', { tracker: section.templateName });
    btn.style.cssText = `
      padding: 8px 16px;
      font-size: 0.9em;
      font-weight: 500;
      background: var(--interactive-accent);
      color: var(--text-on-accent);
      border: none;
      border-radius: 6px;
      cursor: pointer;
      margin: 4px 0;
    `;
    btn.addEventListener('mouseenter', () => { btn.style.opacity = '0.85'; });
    btn.addEventListener('mouseleave', () => { btn.style.opacity = '1'; });

    btn.addEventListener('click', async () => {
      try {
        const fileClassName = section.templateName;
        const plugin = typeof window !== 'undefined'
          ? /** @type {any} */ (window).TrackerEngine?.plugin
          : null;
        if (plugin && typeof plugin.openEntryModal === 'function' && fileClassName) {
          plugin.openEntryModal({ fileClassName });
          return;
        }

        const vault = this._obs.vault;
        const templater = this._obs.templater;
        if (!vault || !templater || typeof templater.create_new_note_from_template !== 'function') {
          if (this._obs.notify) {
            this._obs.notify(t('widget.phase_checklist.templater_unavailable'));
          }
          return;
        }
        // Try to find the template file by name (the template naming convention in the vault)
        // Falls back to an in-modal creation path
        const templatePath = `templates/${section.templateName}.md`;
        const templateFile = vault.getAbstractFileByPath(templatePath);
        if (!templateFile) {
          if (this._obs.notify) {
            this._obs.notify(t('widget.phase_checklist.template_not_found', { path: templatePath }));
          }
          return;
        }
        await templater.create_new_note_from_template(templateFile, null, undefined, true);
        if (this._obs.notify) {
          this._obs.notify(t('widget.phase_checklist.created', { tracker: section.templateName }));
        }
      } catch (err) {
        console.error('[PhaseChecklistWidget] create entry failed:', err);
        if (this._obs.notify) {
          this._obs.notify(t('widget.phase_checklist.create_failed', { error: err.message || String(err) }));
        }
      }
    });

    card.appendChild(btn);
  }

  // ─── Formatting helpers ──────────────────────────────────────────────────

  /**
   * Format a field value for display.
   *
   * @param {*} value
   * @param {FieldDescriptor} _field
   * @returns {string}
   */
  _fmtValue(value, _field) {
    if (value === null || value === undefined) return '\u2014';
    if (typeof value === 'boolean') return value ? 'yes' : 'no';
    if (typeof value === 'number') return String(value);
    return String(value);
  }
}
