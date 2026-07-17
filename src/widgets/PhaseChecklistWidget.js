// @ts-check
/**
 * PhaseChecklistWidget — always-on routines checklist widget.
 *
 * Renders ALL routine sections (Sleep, Morning Routine, Wind-Down) at all
 * times, regardless of time of day. Boolean fields render as clickable
 * checkboxes — clicking writes the new value to frontmatter via
 * FileSystemAdapter without opening a modal. Non-Boolean fields (Number,
 * Select, Input) open a modal picker on click, matching CapturedTableComponent
 * behaviour.
 *
 * When an entry doesn't exist for the relevant day, the widget auto-creates
 * one (via openEntryModal or Templater) and shows a brief status indicator.
 * A backfill input beneath each section allows creating entries for arbitrary
 * past dates.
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
import { TIMEOUTS } from '../constants/timeouts.js';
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

    /**
     * Tracks "tag:isoDate" keys that have already attempted auto-creation,
     * preventing duplicate creation on re-render.
     * @private @type {Set<string>}
     */
    this._autoCreateAttempted = new Set();
  }

  // --- Section definitions -------------------------------------------------

  /**
   * Return ALL routine sections as a flat array. Every section is rendered
   * regardless of time of day. Returns a fresh array each call so callers
   * can safely mutate.
   *
   * @returns {SectionDescriptor[]}
   */
  _allSections() {
    return [
      {
        tag: TAGS.SLEEP,
        label: '\u{1f4a4} Last Night\u2019s Sleep',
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
        label: '\u2600\ufe0f Morning Routine',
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
      {
        tag: TAGS.NIGHT_ROUTINE,
        label: '\u{1f319} Wind-Down',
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
    ];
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

  // --- Entry lookup --------------------------------------------------------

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

  // --- Main render ---------------------------------------------------------

  /**
   * Render the routines checklist into a container. All sections are always
   * rendered regardless of time of day.
   *
   * @param {Object} _dv — Dataview API (unused but kept for signature parity)
   * @param {HTMLElement} container — DOM element to render into
   * @param {Object} [opts] — Reserved for backward compatibility. The
   *   legacy `phaseOverride` property is accepted but ignored.
   */
  render(_dv, container, opts = {}) {
    const t = this._i18n.t.bind(this._i18n);
    const td = this._dates;

    const todayISO = td.todayISO();
    const yesterdayISO = typeof td.daysAgoISO === 'function'
      ? td.daysAgoISO(1)
      : this._daysAgo(1);

    const root = document.createElement('div');
    root.style.cssText = 'margin: 8px 0;';

    this._renderBanner(root, t);

    const sections = this._allSections();
    for (const section of sections) {
      this._renderSection(root, section, todayISO, yesterdayISO, t);
    }

    container.appendChild(root);
  }

  // --- Banner --------------------------------------------------------------

  /**
   * Render a generic non-phased banner at the top of the widget.
   *
   * @param {HTMLElement} root
   * @param {Function} t — i18n translate function
   */
  _renderBanner(root, t) {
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
    emoji.textContent = '\u{1f4cb}';

    const label = document.createElement('strong');
    label.textContent = "Today's Routines";

    banner.appendChild(emoji);
    banner.appendChild(label);
    root.appendChild(banner);
  }

  // --- Section renderer ----------------------------------------------------

  /**
   * Render a single tracker section: heading, entry status, checklist (or
   * auto-create), and a backfill row.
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
      this._renderAutoCreate(card, section, targetISO, t);
    }

    // Backfill row is always available, even when an entry exists.
    this._renderBackfillRow(card, section, t);

    root.appendChild(card);
  }

  // --- Auto-create ---------------------------------------------------------

  /**
   * Render an auto-create status placeholder and fire creation in the
   * background. If creation succeeds the status updates to "Entry created";
   * if it fails (no obsAdapter, no Templater, template missing, etc.) the
   * status is replaced by the standard create button as a fallback.
   *
   * Each section+date combination is only auto-created once per widget
   * instance to prevent duplicate creation on re-render.
   *
   * @param {HTMLElement} card
   * @param {SectionDescriptor} section
   * @param {string} targetISO
   * @param {Function} t
   */
  _renderAutoCreate(card, section, targetISO, t) {
    // No obsAdapter at all — auto-create is impossible; show button/hint now.
    if (!this._obs) {
      this._renderCreateButton(card, section, t);
      return;
    }

    // Guard: only attempt once per section+date to avoid duplicate creation.
    const key = `${section.tag}:${targetISO}`;
    if (this._autoCreateAttempted.has(key)) {
      this._renderCreateButton(card, section, t);
      return;
    }
    this._autoCreateAttempted.add(key);

    const statusEl = document.createElement('div');
    statusEl.textContent = '\u23f3 Creating entry...';
    statusEl.style.cssText = 'margin: 6px 0; font-size: 0.85em; opacity: 0.7; font-style: italic;';
    card.appendChild(statusEl);

    // Fire and forget — render is not blocked by creation.
    this._autoCreateEntry(section).then((ok) => {
      if (ok) {
        statusEl.textContent = '\u2713 Entry created';
        if (typeof this._obs.notify === 'function') {
          this._obs.notify(t('widget.phase_checklist.created', { tracker: section.templateName }));
        }
      } else {
        // Creation failed — replace status with create button fallback.
        statusEl.remove();
        this._renderCreateButton(card, section, t);
      }
    });
  }

  /**
   * Auto-create an entry for the given section using the same creation logic
   * as the create button: openEntryModal (plugin) first, then Templater.
   *
   * @param {SectionDescriptor} section
   * @returns {Promise<boolean>} — true if creation was triggered, false on failure
   */
  async _autoCreateEntry(section) {
    if (!this._obs) return false;

    try {
      const fileClassName = section.templateName;
      const plugin = typeof window !== 'undefined'
        ? /** @type {any} */ (window).TrackerEngine?.plugin
        : null;

      if (plugin && typeof plugin.openEntryModal === 'function' && fileClassName) {
        plugin.openEntryModal({ fileClassName });
        return true;
      }

      const vault = this._obs.vault;
      const templater = this._obs.templater;
      if (!vault || !templater || typeof templater.create_new_note_from_template !== 'function') {
        return false;
      }

      const templatePath = `templates/${section.templateName}.md`;
      const templateFile = vault.getAbstractFileByPath(templatePath);
      if (!templateFile) return false;

      await templater.create_new_note_from_template(templateFile, null, undefined, true);
      return true;
    } catch (err) {
      console.error('[PhaseChecklistWidget] auto-create failed:', err);
      return false;
    }
  }

  // --- Backfill ------------------------------------------------------------

  /**
   * Render a backfill row with a date input and submit button. Allows the
   * user to create an entry for an arbitrary past date.
   *
   * @param {HTMLElement} card
   * @param {SectionDescriptor} section
   * @param {Function} t
   */
  _renderBackfillRow(card, section, t) {
    const row = document.createElement('div');
    row.style.cssText = 'display: flex; align-items: center; gap: 6px; margin-top: 8px; padding-top: 6px; border-top: 1px solid var(--background-modifier-border);';

    const label = document.createElement('span');
    label.textContent = '\u21b6 Backfill:';
    label.style.cssText = 'font-size: 0.8em; opacity: 0.6;';

    const dateInput = document.createElement('input');
    dateInput.type = 'date';
    dateInput.style.cssText = 'font-size: 0.8em; padding: 2px 6px; border-radius: 4px; border: 1px solid var(--background-modifier-border); background: var(--background-primary);';

    const btn = document.createElement('button');
    btn.textContent = 'Create';
    btn.style.cssText = `
      padding: 2px 10px;
      font-size: 0.8em;
      background: var(--background-secondary);
      color: var(--text-normal);
      border: 1px solid var(--background-modifier-border);
      border-radius: 4px;
      cursor: pointer;
    `;
    btn.addEventListener('mouseenter', () => { btn.style.opacity = '0.85'; });
    btn.addEventListener('mouseleave', () => { btn.style.opacity = '1'; });

    btn.addEventListener('click', async () => {
      const dateStr = dateInput.value;
      if (!dateStr) {
        if (this._obs && typeof this._obs.notify === 'function') {
          this._obs.notify('Please pick a date first.');
        }
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        if (this._obs && typeof this._obs.notify === 'function') {
          this._obs.notify('Invalid date format.');
        }
        return;
      }
      const todayISO = this._dates.todayISO();
      if (dateStr > todayISO) {
        if (this._obs && typeof this._obs.notify === 'function') {
          this._obs.notify('Cannot backfill a future date.');
        }
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Creating...';
      try {
        const ok = await this._backfillEntry(section, dateStr, t);
        if (ok) {
          btn.textContent = '\u2713 Done';
        } else {
          btn.textContent = 'Create';
        }
      } catch (err) {
        console.error('[PhaseChecklistWidget] backfill click failed:', err);
        btn.textContent = 'Create';
      } finally {
        btn.disabled = false;
      }
    });

    row.appendChild(label);
    row.appendChild(dateInput);
    row.appendChild(btn);
    card.appendChild(row);
  }

  /**
   * Create a dated entry for a past date via Templater, then re-date the
   * note's frontmatter (date, created, title, aliases) and filename to the
   * target date. Follows the TrackerFiles.createDatedEntry pattern.
   *
   * @param {SectionDescriptor} section
   * @param {string} targetDateISO — YYYY-MM-DD
   * @param {Function} t — i18n translate function
   * @returns {Promise<boolean>}
   */
  async _backfillEntry(section, targetDateISO, t) {
    const obs = this._obs;
    if (!obs) return false;

    const templater = obs.templater;
    const vault = obs.vault;
    if (!templater || typeof templater.create_new_note_from_template !== 'function') {
      if (typeof obs.notify === 'function') {
        obs.notify(t('widget.phase_checklist.templater_unavailable'));
      }
      return false;
    }
    if (!vault) return false;

    const templatePath = `templates/${section.templateName}.md`;
    const templateFile = vault.getAbstractFileByPath(templatePath);
    if (!templateFile) {
      if (typeof obs.notify === 'function') {
        obs.notify(t('widget.phase_checklist.template_not_found', { path: templatePath }));
      }
      return false;
    }

    try {
      // 1. Create via Templater
      await templater.create_new_note_from_template(templateFile, undefined, undefined, true);

      // 2. Wait for file to land
      await new Promise((r) => setTimeout(r, TIMEOUTS.FILE_OPERATION_DELAY_MS));

      // 3. Get the active file
      const activeFile = obs.workspace && typeof obs.workspace.getActiveFile === 'function'
        ? obs.workspace.getActiveFile()
        : null;
      if (!activeFile) {
        if (typeof obs.notify === 'function') {
          obs.notify('Could not get the created entry to re-date it.');
        }
        return false;
      }

      // 4. Re-date frontmatter
      const todayISO = this._dates.todayISO();
      if (this._fs) {
        await this._fs.processFrontMatter(activeFile, (fm) => {
          fm.date = `${targetDateISO}T00:00`;
          fm.created = `${targetDateISO}T00:00`;
          if (typeof fm.title === 'string' && fm.title.includes(todayISO)) {
            fm.title = fm.title.split(todayISO).join(targetDateISO);
          }
          if (Array.isArray(fm.aliases)) {
            fm.aliases = fm.aliases.map((a) =>
              typeof a === 'string' && a.includes(todayISO)
                ? a.split(todayISO).join(targetDateISO)
                : a
            );
          } else if (typeof fm.aliases === 'string' && fm.aliases.includes(todayISO)) {
            fm.aliases = fm.aliases.split(todayISO).join(targetDateISO);
          }
        });
      }

      // 5. Rename file if it embeds today's date
      if (activeFile.basename && activeFile.basename.includes(todayISO)) {
        const fileManager = obs.fileManager;
        if (fileManager && typeof fileManager.renameFile === 'function') {
          const newBase = activeFile.basename.split(todayISO).join(targetDateISO);
          const folder = activeFile.parent ? `${activeFile.parent.path}/` : '';
          const newPath = `${folder}${newBase}.md`;
          if (newPath !== activeFile.path) {
            try {
              await fileManager.renameFile(activeFile, newPath);
            } catch (err) {
              console.error('[PhaseChecklistWidget] backfill rename failed:', err);
            }
          }
        }
      }

      if (typeof obs.notify === 'function') {
        obs.notify(`Backfilled ${section.templateName} for ${targetDateISO}`);
      }
      return true;
    } catch (err) {
      console.error('[PhaseChecklistWidget] backfill failed:', err);
      if (typeof obs.notify === 'function') {
        const errMsg = err && err.message ? err.message : String(err);
        obs.notify(t('widget.phase_checklist.create_failed', { tracker: section.templateName, error: errMsg }));
      }
      return false;
    }
  }

  // --- Checklist renderer --------------------------------------------------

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

  // --- Create button -------------------------------------------------------

  /**
   * Render a "Create [tracker]" button when no entry exists for this section.
   * Used as the fallback when auto-create is unavailable or has failed.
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

  // --- Formatting helpers --------------------------------------------------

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
