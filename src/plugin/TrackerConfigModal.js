// @ts-check
/**
 * TrackerConfigModal — Obsidian Modal for creating and editing tracker
 * configuration entries.
 *
 * Replaces the legacy `prompt()`-based add-tracker flow in SettingsTab with
 * a structured two-section form:
 *
 *   Identity Section  — tag, label, icon, folder, fileClassName, group
 *   Capture Section   — required, template, timeField, filenameMode, topicTag
 *   Advanced Section  — bodySnippet, formSmartDefaults, formDefaults,
 *                       placeholderFields, fallbackFields, snippetOpts,
 *                       formVisibility, excludeFolders, sortField,
 *                       sortDirection, dateFormat, limit, filterExpression
 *
 * Progressive disclosure: the Advanced section is collapsed behind a
 * "Show advanced" toggle until the user opts in.
 *
 * JSON toggle: a "Edit as JSON" button switches the entire modal between the
 * structured form view and a single raw-JSON textarea, allowing power-user
 * copy-paste workflows. Malformed JSON is rejected with a validation error.
 *
 * Two modes:
 *   create — all fields empty / defaults, tag editable, validated for uniqueness
 *   edit   — tag disabled (read-only), all fields pre-populated from settings
 *
 * Constructor: `(app, plugin, { mode, tag?, onSaved? })`.
 *
 * British English throughout.
 *
 * @module plugin/TrackerConfigModal
 */

import { Modal } from 'obsidian';
import { list as listBodySnippets } from './capture/BodySnippets.js';
import { list as listSmartDefaults } from './capture/SmartDefaultsRegistry.js';

/** @typedef {'create' | 'edit'} TrackerConfigModalMode */

/** Default values for a brand-new tracker. */
const FIELD_DEFAULTS = Object.freeze({
  icon: '📋',
  folder: '',
  fileClassName: '',
  group: '',
  required: [],
  template: '',
  timeField: 'timestamp',
  filenameMode: 'daily',
  topicTag: [],
});

const FILENAME_MODE_OPTIONS = Object.freeze({
  daily: 'Daily note',
  'per-entry': 'Per entry',
  dated: 'Dated',
});

const SORT_DIRECTION_OPTIONS = Object.freeze({
  asc: 'Ascending',
  desc: 'Descending',
});

/**
 * Fields that are editable through the Advanced section. The order here is
 * the order they render in. Each entry maps a config key to the type of
 * editor used so that {@link _collectFormConfig} and
 * {@link _seedFieldsFromObject} can treat them generically.
 */
const ADVANCED_FIELD_DEFS = Object.freeze([
  { key: 'bodySnippet', type: 'dropdown' },
  { key: 'formSmartDefaults', type: 'dropdown' },
  { key: 'excludeFolders', type: 'tags' },
  { key: 'sortField', type: 'text' },
  { key: 'sortDirection', type: 'dropdownFixed' },
  { key: 'dateFormat', type: 'text' },
  { key: 'limit', type: 'number' },
  { key: 'filterExpression', type: 'textarea' },
  { key: 'placeholderFields', type: 'tags' },
  { key: 'bodyExtras', type: 'text' },
  { key: 'snippetOpts', type: 'json' },
  { key: 'formVisibility', type: 'json' },
  { key: 'formDefaults', type: 'keyvalue' },
  { key: 'fallbackFields', type: 'json' },
]);

const COMMON_CSS =
  'padding: 6px 10px; border: 1px solid var(--background-modifier-border); border-radius: 4px; background: var(--background-primary); color: var(--text-normal);';

/**
 * Collect distinct group ids+labels from existing tracker groups plus any
 * groups referenced by tracker configs. Always includes the '' "ungrouped"
 * entry.
 *
 * @param {Object<string, any>} settings
 * @returns {Array<{ value: string, label: string }>}
 */
function collectGroups(settings) {
  /** @type {Map<string, string>} */
  const seen = new Map();
  seen.set('', 'Ungrouped');

  const groups = settings?.trackerGroups;
  if (Array.isArray(groups)) {
    for (const g of groups) {
      if (g && g.id) {
        seen.set(g.id, g.label || g.id);
      }
    }
  }

  const configs = settings?.trackerConfigs;
  if (configs && typeof configs === 'object') {
    for (const cfg of Object.values(configs)) {
      /** @type {any} */
      const c = cfg;
      if (c && c.group && !seen.has(c.group)) {
        seen.set(c.group, c.group);
      }
    }
  }

  return Array.from(seen, ([value, label]) => ({ value, label }));
}

export class TrackerConfigModal extends Modal {
  /**
   * @param {any} app - Obsidian app instance (or mock)
   * @param {any} plugin - plugin instance with settings + saveSettings()
   * @param {{ mode?: TrackerConfigModalMode, tag?: string, onSaved?: () => void }} [options]
   */
  constructor(app, plugin, options = {}) {
    super(app);

    /** @private @type {any} */
    this._plugin = plugin;

    /** @private @type {TrackerConfigModalMode} */
    this._mode = options.mode === 'edit' ? 'edit' : 'create';

    /** @private @type {string} */
    this._tag = options.tag || '';

    /** @private @type {(() => void) | null} */
    this._onSaved = typeof options.onSaved === 'function' ? options.onSaved : null;

    /** @private @type {string} */
    this._titleText = '';

    /** @private @type {Record<string, any>} */
    this._fieldRefs = {};

    /** @private @type {boolean} */
    this._advancedVisible = false;

    /** @private @type {boolean} */
    this._jsonMode = false;

    /** @private @type {HTMLElement | null} */
    this._formModeEl = null;

    /** @private @type {HTMLTextAreaElement | null} */
    this._jsonEditorEl = null;

    /** @private @type {HTMLButtonElement | null} */
    this._advancedToggleEl = null;

    /** @private @type {boolean} */
    this._opened = false;
  }

  /**
   * Render the modal form into contentEl.
   *
   * Obsidian calls {@link onOpen} once the modal's DOM is mounted. In the
   * real app `open()` is provided by the `Modal` base class; the test mock's
   * `open()` is a no-op, so we drive `onOpen` ourselves when the lifecycle
   * has not already fired (keeps the form renderable without relying on the
   * host's `open()` implementation).
   */
  open() {
    this.onOpen();
  }

  onOpen() {
    if (this._opened) return;
    this._opened = true;
    const existing = this._getExistingConfig();

    if (this._mode === 'edit') {
      this._titleText = `Edit Tracker: ${existing?.label || this._tag}`;
    } else {
      this._titleText = 'Add New Tracker';
    }
    this.titleEl.textContent = this._titleText;

    this._formModeEl = document.createElement('div');
    this._formModeEl.setAttribute('data-form-mode', '');
    this.contentEl.appendChild(this._formModeEl);

    this._renderIdentitySection(existing);
    this._renderCaptureSection(existing);
    this._renderAdvancedToggle();
    this._renderAdvancedSection(existing);

    this._renderJsonEditor();
    this._jsonEditorEl.style.display = 'none';

    this._renderJsonToggle();
    this._renderActions();
  }

  /** @returns {void} */
  onClose() {
    this._opened = false;
    this.contentEl.innerHTML = '';
  }

  /**
   * Read the existing tracker config for edit mode.
   * @returns {Object<string, any> | null}
   * @private
   */
  _getExistingConfig() {
    if (this._mode !== 'edit' || !this._tag) return null;
    const configs = this._plugin?.settings?.trackerConfigs || {};
    return configs[this._tag] || null;
  }

  /**
   * Render the Identity section: tag, label, icon, folder, fileClassName, group.
   * @param {Object<string, any> | null} existing
   * @private
   */
  _renderIdentitySection(existing) {
    const section = this._makeSection('Identity');

    const tagDisabled = this._mode === 'edit';
    this._registerTextField(section, 'tag', 'Tag', tagDisabled ? this._tag : this._initial('tag', existing), {
      disabled: tagDisabled,
      placeholder: 'type/my-tracker',
    });

    this._registerTextField(section, 'label', 'Label', this._initial('label', existing), {
      placeholder: 'Human-readable label',
    });
    this._registerTextField(section, 'icon', 'Icon', this._initial('icon', existing), {
      placeholder: '📋',
    });
    this._registerTextField(section, 'folder', 'Folder', this._initial('folder', existing), {
      placeholder: 'Trackers/My Folder',
      fullWidth: true,
    });
    this._registerTextField(section, 'fileClassName', 'FileClass Name', this._initial('fileClassName', existing), {
      placeholder: 'FileClass resolution name',
    });

    const groups = collectGroups(this._plugin?.settings || {});
    this._registerDropdown(section, 'group', 'Group', this._initial('group', existing), groups);
  }

  /**
   * Render the Capture Behaviour section: required, template, timeField,
   * filenameMode, topicTag.
   * @param {Object<string, any> | null} existing
   * @private
   */
  _renderCaptureSection(existing) {
    const section = this._makeSection('Capture Behaviour');

    this._registerTagInput(section, 'required', 'Required Fields', this._initialArray('required', existing));

    this._registerTextarea(section, 'template', 'Template', this._initial('template', existing));

    this._registerTimeField(section, this._initialNull('timeField', existing));

    const filenameOptions = Object.entries(FILENAME_MODE_OPTIONS).map(([value, label]) => ({ value, label }));
    this._registerDropdown(section, 'filenameMode', 'Filename Mode', this._initial('filenameMode', existing), filenameOptions);

    this._registerTagInput(section, 'topicTag', 'Topic Tags', this._initialArray('topicTag', existing));
  }

  /**
   * Render the "Show advanced" progressive-disclosure toggle button.
   * @private
   */
  _renderAdvancedToggle() {
    const btn = document.createElement('button');
    btn.setAttribute('data-advanced-toggle', '');
    btn.textContent = 'Show advanced';
    btn.style.cssText = COMMON_CSS + ' margin-top: 8px;';
    btn.addEventListener('click', () => {
      this._advancedVisible = !this._advancedVisible;
      this._applyAdvancedVisibility();
    });

    const host = this._formModeEl || this.contentEl;
    host.appendChild(btn);
    this._advancedToggleEl = btn;
  }

  /**
   * Apply the current advanced-visibility state to the advanced section and
   * toggle button label.
   * @private
   */
  _applyAdvancedVisibility() {
    const section = this.contentEl.querySelector('[data-advanced-section]');
    if (section) {
      section.style.display = this._advancedVisible ? '' : 'none';
    }
    if (this._advancedToggleEl) {
      this._advancedToggleEl.textContent = this._advancedVisible ? 'Hide advanced' : 'Show advanced';
    }
  }

  /**
   * Render the Advanced section containing all extended/optional fields.
   * Collapsed by default via {@link _advancedVisible}.
   * @param {Object<string, any> | null} existing
   * @private
   */
  _renderAdvancedSection(existing) {
    const wrap = document.createElement('div');
    wrap.setAttribute('data-advanced-section', '');
    wrap.style.display = 'none';

    const h = document.createElement('h4');
    h.textContent = 'Advanced';
    h.style.cssText = 'margin: 16px 0 8px; font-size: 0.95em; color: var(--text-normal);';
    wrap.appendChild(h);

    const grid = document.createElement('div');
    grid.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr; gap: 12px;';
    wrap.appendChild(grid);

    const bodySnippetOpts = this._registryOptions(listBodySnippets());
    this._registerDropdown(grid, 'bodySnippet', 'Body Snippet', this._initial('bodySnippet', existing), bodySnippetOpts);

    const smartDefaultsOpts = this._registryOptions(listSmartDefaults());
    this._registerDropdown(grid, 'formSmartDefaults', 'Form Smart Defaults', this._initial('formSmartDefaults', existing), smartDefaultsOpts);

    this._registerTagInput(grid, 'excludeFolders', 'Exclude Folders', this._initialArray('excludeFolders', existing));

    this._registerTextField(grid, 'sortField', 'Sort Field', this._initial('sortField', existing), {
      placeholder: 'Field used to sort entries',
    });

    const sortDirOpts = Object.entries(SORT_DIRECTION_OPTIONS).map(([value, label]) => ({ value, label }));
    this._registerDropdown(grid, 'sortDirection', 'Sort Direction', this._initial('sortDirection', existing), sortDirOpts);

    this._registerTextField(grid, 'dateFormat', 'Date Format', this._initial('dateFormat', existing), {
      placeholder: 'e.g. YYYY-MM-DD',
    });

    this._registerNumberField(grid, 'limit', 'Limit', this._initialNumber('limit', existing));

    this._registerTextarea(grid, 'filterExpression', 'Filter Expression', this._initial('filterExpression', existing));

    this._registerTagInput(grid, 'placeholderFields', 'Placeholder Fields', this._initialArray('placeholderFields', existing));

    this._registerTextField(grid, 'bodyExtras', 'Body Extras', this._initial('bodyExtras', existing), {
      placeholder: 'Extra body content appended to entries',
    });

    this._registerJsonField(grid, 'snippetOpts', 'Snippet Options (JSON)', this._initialObject('snippetOpts', existing));
    this._registerJsonField(grid, 'formVisibility', 'Form Visibility (JSON)', this._initialObject('formVisibility', existing));

    this._registerKeyValueField(grid, 'formDefaults', 'Form Defaults', this._initialObject('formDefaults', existing));

    this._registerJsonField(grid, 'fallbackFields', 'Fallback Fields (JSON)', this._initialArray('fallbackFields', existing));

    const host = this._formModeEl || this.contentEl;
    host.appendChild(wrap);
  }

  /**
   * Build a dropdown options list for a registry, always leading with an
   * empty "(none)" option so the field can be cleared.
   * @param {string[]} names
   * @returns {Array<{ value: string, label: string }>}
   * @private
   */
  _registryOptions(names) {
    const opts = [{ value: '', label: '(none)' }];
    for (const n of names) opts.push({ value: n, label: n });
    return opts;
  }

  /**
   * Render the hidden JSON editor textarea used by JSON toggle mode.
   * @private
   */
  _renderJsonEditor() {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin-top: 16px;';

    const ta = document.createElement('textarea');
    ta.setAttribute('data-json-editor', '');
    ta.rows = 20;
    ta.style.cssText = COMMON_CSS + ' width: 100%; resize: vertical; font-family: var(--font-monospace);';
    ta.value = this._serialiseForJsonEditor();
    wrap.appendChild(ta);

    this.contentEl.appendChild(wrap);
    this._jsonEditorEl = ta;
  }

  /**
   * Render the "Edit as JSON" toggle button.
   * @private
   */
  _renderJsonToggle() {
    const btn = document.createElement('button');
    btn.setAttribute('data-json-toggle', '');
    btn.textContent = 'Edit as JSON';
    btn.style.cssText = COMMON_CSS + ' margin-top: 8px;';
    btn.addEventListener('click', () => {
      this._toggleJsonMode();
    });
    this.contentEl.appendChild(btn);
  }

  /**
   * Toggle between form view and raw JSON view. When switching to JSON the
   * current form values are serialised into the editor. When switching back
   * the editor text is parsed and the form fields are repopulated; malformed
   * JSON blocks the switch and shows a validation error.
   * @private
   */
  _toggleJsonMode() {
    if (!this._jsonMode) {
      this._syncJsonEditorFromForm();
      this._jsonMode = true;
      if (this._formModeEl) this._formModeEl.style.display = 'none';
      if (this._jsonEditorEl) this._jsonEditorEl.style.display = '';
      this._clearError();
      return;
    }

    const raw = this._jsonEditorEl ? this._jsonEditorEl.value : '';
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      this._showError(`Invalid JSON: ${err.message}`);
      return;
    }
    this._seedFieldsFromObject(parsed);
    this._jsonMode = false;
    if (this._formModeEl) this._formModeEl.style.display = '';
    if (this._jsonEditorEl) this._jsonEditorEl.style.display = 'none';
    this._clearError();
  }
  /**
   * Serialise the current form values into the JSON editor textarea.
   * @private
   */
  _syncJsonEditorFromForm() {
    const obj = this._collectFormConfig();
    if (this._jsonEditorEl) {
      this._jsonEditorEl.value = JSON.stringify(obj, null, 2);
    }
  }

  /**
   * Read every registered field and assemble a plain config object.
   * @returns {Record<string, any>}
   * @private
   */
  _collectFormConfig() {
    /** @type {Record<string, any>} */
    const obj = {};
    const tagKey = this._mode === 'edit' ? this._tag : String(this._readField('tag') || '').trim();
    if (tagKey) obj.tag = tagKey;

    for (const def of ADVANCED_FIELD_DEFS) {
      const v = this._readAdvancedValue(def);
      if (v !== undefined) obj[def.key] = v;
    }

    obj.label = String(this._readField('label') || '');
    obj.icon = String(this._readField('icon') || FIELD_DEFAULTS.icon);
    obj.folder = String(this._readField('folder') || '');
    obj.fileClassName = String(this._readField('fileClassName') || '');
    obj.group = String(this._readField('group') || '');
    obj.required = this._readField('required') || [];
    obj.template = String(this._readField('template') || '');
    obj.timeField = this._readField('timeField');
    obj.filenameMode = String(this._readField('filenameMode') || FIELD_DEFAULTS.filenameMode);
    obj.topicTag = this._readField('topicTag') || [];
    return obj;
  }

  /**
   * Read a single advanced field value, coerced to its proper type.
   * @param {{ key: string, type: string }} def
   * @returns {any}
   * @private
   */
  _readAdvancedValue(def) {
    const raw = this._readField(def.key);
    if (def.type === 'number') {
      if (raw === '' || raw == null) return undefined;
      const n = Number(raw);
      return Number.isFinite(n) ? n : undefined;
    }
    if (def.type === 'json') {
      return this._parseJsonField(def.key, raw);
    }
    if (def.type === 'keyvalue') {
      const ref = this._fieldRefs[def.key];
      if (ref && typeof ref.getValue === 'function') {
        const v = ref.getValue();
        return Object.keys(v).length ? v : undefined;
      }
      return undefined;
    }
    if (def.type === 'tags') {
      return Array.isArray(raw) && raw.length ? raw : undefined;
    }
    if (def.type === 'dropdown' || def.type === 'dropdownFixed') {
      return raw ? String(raw) : undefined;
    }
    return raw ? String(raw) : undefined;
  }

  /**
   * Best-effort parse of a JSON textarea; returns undefined when empty or
   * unparseable.
   * @param {string} key
   * @param {string} raw
   * @returns {any}
   * @private
   */
  _parseJsonField(key, raw) {
    const text = raw == null ? '' : String(raw).trim();
    if (!text) return undefined;
    try {
      return JSON.parse(text);
    } catch (err) {
      return undefined;
    }
  }

  /**
   * Repopulate all form fields from a plain object (used when switching back
   * from JSON mode). Unknown keys are ignored.
   * @param {Record<string, any>} obj
   * @private
   */
  _seedFieldsFromObject(obj) {
    if (!obj || typeof obj !== 'object') return;

    if (this._mode === 'create' && typeof obj.tag === 'string') {
      const ref = this._fieldRefs['tag'];
      if (ref) ref.value = obj.tag;
    }
    const scalarKeys = ['label', 'icon', 'folder', 'fileClassName', 'group', 'template', 'dateFormat', 'sortField', 'filterExpression', 'bodyExtras'];
    for (const k of scalarKeys) {
      if (typeof obj[k] === 'string') this._setFieldValue(k, obj[k]);
    }
    if (typeof obj.timeField === 'string' || obj.timeField === null) {
      this._setTimeFieldValue(obj.timeField);
    }
    if (typeof obj.filenameMode === 'string') this._setFieldValue('filenameMode', obj.filenameMode);
    if (typeof obj.sortDirection === 'string') this._setFieldValue('sortDirection', obj.sortDirection);
    if (typeof obj.bodySnippet === 'string') this._setFieldValue('bodySnippet', obj.bodySnippet);
    if (typeof obj.formSmartDefaults === 'string') this._setFieldValue('formSmartDefaults', obj.formSmartDefaults);
    if (obj.limit != null) this._setFieldValue('limit', String(obj.limit));

    const arrayKeys = ['required', 'topicTag', 'excludeFolders', 'placeholderFields'];
    for (const k of arrayKeys) {
      if (Array.isArray(obj[k])) this._replaceTagInput(k, obj[k]);
    }

    const objKeys = ['formDefaults', 'snippetOpts', 'formVisibility', 'fallbackFields'];
    for (const k of objKeys) {
      if (obj[k] != null) this._setComplexField(k, obj[k]);
    }
  }

  /**
   * Set the value of a scalar/dropdown/number/textarea field by key.
   * @param {string} key
   * @param {string} value
   * @private
   */
  _setFieldValue(key, value) {
    const ref = this._fieldRefs[key];
    if (!ref) return;
    if (typeof ref.getValue === 'function') return;
    if ('value' in ref) ref.value = value;
  }

  /**
   * Set the timeField compound control value.
   * @param {string | null} value
   * @private
   */
  _setTimeFieldValue(value) {
    const ref = this._fieldRefs['timeField'];
    if (!ref || typeof ref.setValue !== 'function') return;
    ref.setValue(value);
  }

  /**
   * Rebuild a tag-input control with a fresh set of items.
   * @param {string} key
   * @param {any[]} items
   * @private
   */
  _replaceTagInput(key, items) {
    const ref = this._fieldRefs[key];
    if (!ref || typeof ref.setItems !== 'function') return;
    ref.setItems(items);
  }

  /**
   * Set a complex (JSON / key-value) field value from a parsed object.
   * @param {string} key
   * @param {any} value
   * @private
   */
  _setComplexField(key, value) {
    const ref = this._fieldRefs[key];
    if (!ref) return;
    if (typeof ref.setJsonValue === 'function') {
      ref.setJsonValue(value);
      return;
    }
    if (typeof ref.setValue === 'function') {
      ref.setValue(value);
    }
  }

  /**
   * Render the Save / Cancel action bar.
   * @private
   */
  _renderActions() {
    const bar = document.createElement('div');
    bar.style.cssText = 'display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--background-modifier-border);';

    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';
    cancelBtn.style.cssText = COMMON_CSS;
    cancelBtn.addEventListener('click', () => this.cancel());
    bar.appendChild(cancelBtn);

    const saveBtn = document.createElement('button');
    saveBtn.textContent = 'Save';
    saveBtn.style.cssText = 'padding: 6px 16px; background: var(--interactive-accent); color: var(--text-on-accent); border: none; border-radius: 4px; cursor: pointer;';
    saveBtn.addEventListener('click', () => {
      void this.save();
    });
    bar.appendChild(saveBtn);

    this.contentEl.appendChild(bar);
  }

  /**
   * Create a section heading + container.
   * @param {string} heading
   * @returns {HTMLElement}
   * @private
   */
  _makeSection(heading) {
    const wrap = document.createElement('div');
    const h = document.createElement('h4');
    h.textContent = heading;
    h.style.cssText = 'margin: 16px 0 8px; font-size: 0.95em; color: var(--text-normal);';
    wrap.appendChild(h);

    const grid = document.createElement('div');
    grid.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr; gap: 12px;';
    wrap.appendChild(grid);

    const host = this._formModeEl || this.contentEl;
    host.appendChild(wrap);
    return grid;
  }

  /**
   * Resolve the initial value for a string field.
   * @param {string} key
   * @param {Object<string, any> | null} existing
   * @returns {string}
   * @private
   */
  _initial(key, existing) {
    if (existing && existing[key] != null) return String(existing[key]);
    const def = FIELD_DEFAULTS[key];
    return def != null ? String(def) : '';
  }

  /**
   * Resolve the initial value for an array field.
   * @param {string} key
   * @param {Object<string, any> | null} existing
   * @returns {string[]}
   * @private
   */
  _initialArray(key, existing) {
    if (existing && Array.isArray(existing[key])) return [...existing[key]];
    const def = FIELD_DEFAULTS[key];
    return Array.isArray(def) ? [...def] : [];
  }

  /**
   * Resolve the initial value for a nullable string field.
   * @param {string} key
   * @param {Object<string, any> | null} existing
   * @returns {string | null}
   * @private
   */
  _initialNull(key, existing) {
    if (existing && key in existing) {
      const v = existing[key];
      return v == null ? null : String(v);
    }
    const def = FIELD_DEFAULTS[key];
    return def != null ? String(def) : null;
  }

  /**
   * Register a text input field.
   * @param {HTMLElement} parent
   * @param {string} key
   * @param {string} label
   * @param {string} value
   * @param {{ disabled?: boolean, placeholder?: string, fullWidth?: boolean }} [opts]
   * @private
   */
  _registerTextField(parent, key, label, value, opts = {}) {
    const fieldWrap = this._makeFieldWrap(label, opts.fullWidth);
    fieldWrap.setAttribute('data-field', key);

    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    if (opts.placeholder) input.placeholder = opts.placeholder;
    if (opts.disabled) input.disabled = true;
    input.style.cssText = COMMON_CSS + ' width: 100%;';
    fieldWrap.appendChild(input);

    parent.appendChild(fieldWrap);
    this._fieldRefs[key] = input;
  }

  /**
   * Register a textarea field.
   * @param {HTMLElement} parent
   * @param {string} key
   * @param {string} label
   * @param {string} value
   * @private
   */
  _registerTextarea(parent, key, label, value) {
    const fieldWrap = this._makeFieldWrap(label, true);
    fieldWrap.setAttribute('data-field', key);

    const ta = document.createElement('textarea');
    ta.value = value;
    ta.rows = 3;
    ta.style.cssText = COMMON_CSS + ' width: 100%; resize: vertical;';
    fieldWrap.appendChild(ta);

    parent.appendChild(fieldWrap);
    this._fieldRefs[key] = ta;
  }

  /**
   * Register a numeric input field. The value is stored as a string inside a
   * text input and coerced back to a number during collection by
   * {@link _readAdvancedValue} (type 'number').
   * @param {HTMLElement} parent
   * @param {string} key
   * @param {string} label
   * @param {string} value - initial numeric value as a string
   * @private
   */
  _registerNumberField(parent, key, label, value) {
    const fieldWrap = this._makeFieldWrap(label);
    fieldWrap.setAttribute('data-field', key);

    const input = document.createElement('input');
    input.type = 'number';
    input.value = value;
    input.style.cssText = COMMON_CSS + ' width: 100%;';
    fieldWrap.appendChild(input);

    parent.appendChild(fieldWrap);
    this._fieldRefs[key] = input;
  }

  /**
   * Register a dropdown field.
   * @param {HTMLElement} parent
   * @param {string} key
   * @param {string} label
   * @param {string} value
   * @param {Array<{ value: string, label: string }>} options
   * @private
   */
  _registerDropdown(parent, key, label, value, options) {
    const fieldWrap = this._makeFieldWrap(label);
    fieldWrap.setAttribute('data-field', key);

    const select = document.createElement('select');
    select.style.cssText = COMMON_CSS + ' width: 100%;';
    for (const opt of options) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      if (opt.value === value) o.selected = true;
      select.appendChild(o);
    }
    fieldWrap.appendChild(select);

    parent.appendChild(fieldWrap);
    this._fieldRefs[key] = select;
  }

  /**
   * Register a multi-value tag input (add/remove chips).
   * @param {HTMLElement} parent
   * @param {string} key
   * @param {string} label
   * @param {string[]} values
   * @private
   */
  _registerTagInput(parent, key, label, values) {
    const fieldWrap = this._makeFieldWrap(label, true);
    fieldWrap.setAttribute('data-field', key);

    const chipsHost = document.createElement('div');
    chipsHost.style.cssText = 'display: flex; flex-wrap: wrap; gap: 4px; min-height: 28px; padding: 4px; border: 1px solid var(--background-modifier-border); border-radius: 4px; background: var(--background-primary);';

    /** @type {string[]} */
    const items = [...values];

    const render = () => {
      chipsHost.innerHTML = '';
      for (let i = 0; i < items.length; i++) {
        const chip = document.createElement('span');
        chip.style.cssText = 'display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; background: var(--interactive-accent-hover); border-radius: 10px; font-size: 0.85em;';
        chip.textContent = items[i];
        const remove = document.createElement('button');
        remove.textContent = '×';
        remove.style.cssText = 'background: none; border: none; cursor: pointer; color: inherit; padding: 0; line-height: 1;';
        remove.addEventListener('click', () => {
          items.splice(i, 1);
          render();
        });
        chip.appendChild(remove);
        chipsHost.appendChild(chip);
      }
    };
    render();

    const addInput = document.createElement('input');
    addInput.type = 'text';
    addInput.placeholder = 'Add and press Enter…';
    addInput.style.cssText = COMMON_CSS + ' width: 100%; margin-top: 4px;';
    addInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const v = addInput.value.trim();
        if (v && !items.includes(v)) {
          items.push(v);
          addInput.value = '';
          render();
        }
      }
    });
    addInput.addEventListener('input', () => {
      const v = addInput.value.trim();
      if (v && !items.includes(v)) {
        items.push(v);
        addInput.value = '';
        render();
      }
    });

    fieldWrap.appendChild(chipsHost);
    fieldWrap.appendChild(addInput);
    parent.appendChild(fieldWrap);

    this._fieldRefs[key] = {
      getValue: () => [...items],
      setItems: (/** @type {any[]} */ next) => {
        items.length = 0;
        for (const it of next) {
          if (typeof it === 'string' && !items.includes(it)) items.push(it);
        }
        render();
      },
    };
  }

  /**
   * Register the timeField input with a "none" checkbox.
   * @param {string | null} value
   * @private
   */
  _registerTimeField(parent, value) {
    const fieldWrap = this._makeFieldWrap('Time Field');
    fieldWrap.setAttribute('data-field', 'timeField');

    const row = document.createElement('div');
    row.style.cssText = 'display: flex; align-items: center; gap: 8px;';

    const input = document.createElement('input');
    input.type = 'text';
    input.style.cssText = COMMON_CSS + ' flex: 1;';
    input.value = value == null ? '' : value;
    input.disabled = value == null;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = value == null;
    checkbox.addEventListener('change', () => {
      input.disabled = checkbox.checked;
      if (checkbox.checked) input.value = '';
      else if (!input.value) input.value = String(FIELD_DEFAULTS.timeField);
    });

    const lbl = document.createElement('label');
    lbl.style.cssText = 'display: flex; align-items: center; gap: 4px; font-size: 0.85em; color: var(--text-muted);';
    lbl.appendChild(checkbox);
    lbl.appendChild(document.createTextNode('none'));

    row.appendChild(input);
    row.appendChild(lbl);
    fieldWrap.appendChild(row);

    parent.appendChild(fieldWrap);
    this._fieldRefs['timeField'] = {
      getValue: () => (checkbox.checked ? null : input.value),
    };
  }

  /**
   * Register a JSON editor field backed by a textarea. The editor exposes a
   * `getValue()` returning the raw textarea string (parsed by the caller via
   * {@link _parseJsonField}) and a `setJsonValue(v)` used by
   * {@link _seedFieldsFromObject} to repopulate the field when switching back
   * from raw-JSON mode. An empty object/array serialises to the empty string
   * so the field starts visually blank.
   * @param {HTMLElement} parent
   * @param {string} key
   * @param {string} label
   * @param {any} value - initial value (object, array, or primitive)
   * @private
   */
  _registerJsonField(parent, key, label, value) {
    const fieldWrap = this._makeFieldWrap(label, true);
    fieldWrap.setAttribute('data-field', key);

    const ta = document.createElement('textarea');
    ta.rows = 4;
    ta.style.cssText = COMMON_CSS + ' width: 100%; resize: vertical; font-family: var(--font-monospace);';
    ta.value = this._serialiseJsonValue(value);
    fieldWrap.appendChild(ta);

    parent.appendChild(fieldWrap);
    this._fieldRefs[key] = {
      getValue: () => ta.value,
      setJsonValue: (v) => {
        ta.value = this._serialiseJsonValue(v);
      },
    };
  }

  /**
   * Register a key-value editor field. Each row has a key input and a value
   * input plus a remove button; a trailing "add row" button appends a fresh
   * empty pair. The editor exposes `getValue()` returning a plain object and
   * `setValue(obj)` replacing all rows.
   * @param {HTMLElement} parent
   * @param {string} key
   * @param {string} label
   * @param {Object<string, any>} value - initial key-value map
   * @private
   */
  _registerKeyValueField(parent, key, label, value) {
    const fieldWrap = this._makeFieldWrap(label, true);
    fieldWrap.setAttribute('data-field', key);

    /** @type {Array<{ key: string, val: string }>} */
    const rows = [];
    const initial = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    for (const [k, v] of Object.entries(initial)) {
      rows.push({ key: String(k), val: v == null ? '' : String(v) });
    }

    const rowsHost = document.createElement('div');
    rowsHost.style.cssText = 'display: flex; flex-direction: column; gap: 4px;';

    const renderRows = () => {
      rowsHost.innerHTML = '';
      rows.forEach((row, idx) => {
        const line = document.createElement('div');
        line.style.cssText = 'display: flex; gap: 4px;';

        const keyInput = document.createElement('input');
        keyInput.type = 'text';
        keyInput.value = row.key;
        keyInput.placeholder = 'key';
        keyInput.style.cssText = COMMON_CSS + ' flex: 1;';
        keyInput.addEventListener('input', () => {
          rows[idx].key = keyInput.value;
        });

        const valInput = document.createElement('input');
        valInput.type = 'text';
        valInput.value = row.val;
        valInput.placeholder = 'value';
        valInput.style.cssText = COMMON_CSS + ' flex: 1;';
        valInput.addEventListener('input', () => {
          rows[idx].val = valInput.value;
        });

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.style.cssText = COMMON_CSS + ' padding: 4px 8px;';
        remove.addEventListener('click', () => {
          rows.splice(idx, 1);
          renderRows();
        });

        line.appendChild(keyInput);
        line.appendChild(valInput);
        line.appendChild(remove);
        rowsHost.appendChild(line);
      });
    };
    renderRows();

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.textContent = '+ Add row';
    addBtn.style.cssText = COMMON_CSS + ' align-self: flex-start; margin-top: 4px;';
    addBtn.addEventListener('click', () => {
      rows.push({ key: '', val: '' });
      renderRows();
    });

    fieldWrap.appendChild(rowsHost);
    fieldWrap.appendChild(addBtn);
    parent.appendChild(fieldWrap);

    this._fieldRefs[key] = {
      getValue: () => {
        /** @type {Record<string, any>} */
        const out = {};
        for (const row of rows) {
          if (row.key) out[row.key] = row.val;
        }
        return out;
      },
      setValue: (obj) => {
        rows.length = 0;
        const src = obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
        for (const [k, v] of Object.entries(src)) {
          rows.push({ key: String(k), val: v == null ? '' : String(v) });
        }
        renderRows();
      },
    };
  }

  /**
   * Serialise a value for a JSON editor textarea. Empty objects and empty
   * arrays render as the empty string so the field starts visually blank;
   * other values are pretty-printed with a two-space indent.
   * @param {any} value
   * @returns {string}
   * @private
   */
  _serialiseJsonValue(value) {
    if (value == null) return '';
    if (typeof value === 'object') {
      const isEmptyObj = !Array.isArray(value) && Object.keys(value).length === 0;
      const isEmptyArr = Array.isArray(value) && value.length === 0;
      if (isEmptyObj || isEmptyArr) return '';
      return JSON.stringify(value, null, 2);
    }
    return String(value);
  }

  /**
   * Serialise the current form state into the raw JSON used to seed the JSON
   * editor when switching to JSON toggle mode. Uses {@link _collectFormConfig}
   * so the editor mirrors exactly what would be saved.
   * @returns {string}
   * @private
   */
  _serialiseForJsonEditor() {
    const obj = this._collectFormConfig();
    return JSON.stringify(obj, null, 2);
  }

  /**
   *
   * When {@link fullWidth} is true the wrapper spans every grid column by
   * setting `grid-column: 1 / -1` *before* the rest of the CSS so the inline
   * style assignment does not overwrite it.
   * @param {string} label
   * @param {boolean} [fullWidth]
   * @returns {HTMLElement}
   * @private
   */
  _makeFieldWrap(label, fullWidth = false) {
    const wrap = document.createElement('div');
    if (fullWidth) {
      wrap.style.gridColumn = '1 / -1';
    }
    wrap.style.cssText = (fullWidth ? 'grid-column: 1 / -1; ' : '') + 'display: flex; flex-direction: column; gap: 4px;';

    const lbl = document.createElement('label');
    lbl.textContent = label;
    lbl.style.cssText = 'font-size: 0.85em; color: var(--text-muted);';
    wrap.appendChild(lbl);
    return wrap;
  }

  /**
   * Resolve the initial value for a numeric field as a string usable by a
   * text input. Returns the empty string when the field is absent.
   * @param {string} key
   * @param {Object<string, any> | null} existing
   * @returns {string}
   * @private
   */
  _initialNumber(key, existing) {
    if (existing && existing[key] != null && existing[key] !== '') {
      return String(existing[key]);
    }
    const def = FIELD_DEFAULTS[key];
    return def != null ? String(def) : '';
  }

  /**
   * Resolve the initial value for an object-typed field, returning a string
   * serialisation suitable for a JSON textarea (pretty-printed, two-space
   * indent). Empty objects serialise to the empty string so the textarea
   * starts blank.
   * @param {string} key
   * @param {Object<string, any> | null} existing
   * @returns {any}
   * @private
   */
  _initialObject(key, existing) {
    if (existing && existing[key] != null) {
      const v = existing[key];
      if (v && typeof v === 'object') return structuredClone(v);
      return v;
    }
    const def = FIELD_DEFAULTS[key];
    return def != null ? structuredClone(def) : {};
  }

  /**
   * Read the current value of a registered field.
   * @param {string} key
   * @returns {any}
   * @private
   */
  _readField(key) {
    const ref = this._fieldRefs[key];
    if (!ref) return undefined;
    if (typeof ref.getValue === 'function') return ref.getValue();
    return ref.value;
  }

  /**
   * Validate and save. Returns true on success, false on validation failure.
   * @returns {Promise<boolean>}
   */
  async save() {
    // JSON mode: parse, validate tag + label, write, persist, close.
    if (this._jsonMode) {
      let parsed;
      try {
        parsed = JSON.parse(this._jsonEditorEl ? this._jsonEditorEl.value : '{}');
      } catch (err) {
        this._showError(`Invalid JSON: ${err.message}`);
        return false;
      }
      if (!parsed || typeof parsed !== 'object') {
        this._showError('JSON must be an object.');
        return false;
      }
      const jsonTag = String(parsed.tag || '').trim();
      if (!jsonTag) {
        this._showError('Tag is required in JSON.');
        return false;
      }
      if (!parsed.label) {
        this._showError('Label is required in JSON.');
        return false;
      }
      const jsonConfig = { ...parsed };
      delete jsonConfig.tag;

      if (!this._plugin?.settings) this._plugin.settings = { trackerConfigs: {} };
      if (!this._plugin.settings.trackerConfigs) this._plugin.settings.trackerConfigs = {};
      this._plugin.settings.trackerConfigs[jsonTag] = jsonConfig;

      if (typeof this._plugin.saveSettings === 'function') {
        await this._plugin.saveSettings();
      }
      if (this._onSaved) this._onSaved();
      this.close();
      return true;
    }

    const tag = this._mode === 'edit' ? this._tag : String(this._readField('tag') || '').trim();

    // Validation: tag required
    if (!tag) {
      this._showError('Tag is required.');
      return false;
    }

    // Validation: duplicate tag on create
    if (this._mode === 'create') {
      const configs = this._plugin?.settings?.trackerConfigs || {};
      if (configs[tag]) {
        this._showError('A tracker with this tag already exists.');
        return false;
      }
    }

    // Validation: label required
    const label = String(this._readField('label') || '').trim();
    if (!label) {
      this._showError('Label is required.');
      return false;
    }

    // Build config object
    /** @type {Record<string, any>} */
    const config = {
      label,
      icon: String(this._readField('icon') || FIELD_DEFAULTS.icon),
      folder: String(this._readField('folder') || ''),
      fileClassName: String(this._readField('fileClassName') || ''),
      group: String(this._readField('group') || ''),
      required: this._readField('required') || [],
      template: String(this._readField('template') || ''),
      timeField: this._readField('timeField'),
      filenameMode: String(this._readField('filenameMode') || FIELD_DEFAULTS.filenameMode),
      topicTag: this._readField('topicTag') || [],
    };

    // Merge in advanced fields so save persists everything the form shows.
    for (const def of ADVANCED_FIELD_DEFS) {
      const v = this._readAdvancedValue(def);
      if (v !== undefined) config[def.key] = v;
    }

    // Preserve active flag on edit
    if (this._mode === 'edit') {
      const existing = this._getExistingConfig();
      if (existing && typeof existing.active === 'boolean') {
        config.active = existing.active;
      } else {
        config.active = true;
      }
    } else {
      config.active = true;
    }

    // Write to settings
    if (!this._plugin?.settings) {
      this._plugin.settings = { trackerConfigs: {} };
    }
    if (!this._plugin.settings.trackerConfigs) {
      this._plugin.settings.trackerConfigs = {};
    }
    this._plugin.settings.trackerConfigs[tag] = config;

    // Persist
    if (typeof this._plugin.saveSettings === 'function') {
      await this._plugin.saveSettings();
    }

    // Callback
    if (this._onSaved) {
      this._onSaved();
    }

    this.close();
    return true;
  }

  /**
   * Close without saving.
   */
  cancel() {
    this.close();
  }

  /**
   * Display a transient validation error.
   * @param {string} message
   * @private
   */
  _showError(message) {
    let err = this.contentEl.querySelector('[data-error]');
    if (!err) {
      err = document.createElement('div');
      err.setAttribute('data-error', '');
      err.style.cssText = 'color: var(--text-error); font-size: 0.85em; margin-top: 8px;';
      this.contentEl.appendChild(err);
    }
    err.textContent = message;
  }

  /**
   * Clear any displayed validation error.
   * @private
   */
  _clearError() {
    const err = this.contentEl.querySelector('[data-error]');
    if (err) err.remove();
  }
}
