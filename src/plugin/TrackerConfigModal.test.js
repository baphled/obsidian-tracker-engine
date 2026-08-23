// @ts-check
/**
 * BDD tests for TrackerConfigModal — Phase 1 Settings UI Registration.
 *
 * Modal must support two modes: 'create' (empty fields, editable tag) and
 * 'edit' (pre-populated, disabled tag). Validation on Save; no-mutate on Cancel.
 *
 * @module plugin/TrackerConfigModal.test
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TrackerConfigModal } from './TrackerConfigModal.js';
import { list as listBodySnippets } from './capture/BodySnippets.js';
import { list as listSmartDefaults } from './capture/SmartDefaultsRegistry.js';

/**
 * Build a fake plugin with settings + saveSettings spy.
 *
 * @param {Object<string, any>} [trackerConfigs]
 * @param {Array<{id:string,label:string,order:number}>} [trackerGroups]
 */
function makePlugin(trackerConfigs = {}, trackerGroups = []) {
  const settings = {
    trackerConfigs: { ...trackerConfigs },
    trackerGroups,
    trackerBasePath: 'Tracker',
  };
  return {
    settings,
    saveSettings: vi.fn(async () => {}),
  };
}

describe('TrackerConfigModal', () => {
  /** @type {any} */
  let app;

  beforeEach(() => {
    app = {};
  });

  describe('create mode', () => {
    it('opens in create mode with empty fields', () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const inputs = modal.contentEl.querySelectorAll('input, textarea, select');
      // Identity + Capture fields exist
      expect(modal.contentEl.querySelector('[data-field="tag"]')).toBeTruthy();
      expect(modal.contentEl.querySelector('[data-field="label"]')).toBeTruthy();

      // tag input is editable (not disabled) in create mode
      const tagInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="tag"] input'));
      expect(tagInput).toBeTruthy();
      expect(tagInput.disabled).toBe(false);

      // fields start empty / default
      expect(tagInput.value).toBe('');
      const labelInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="label"] input'));
      expect(labelInput.value).toBe('');

      // title reflects create mode
      const title = modal.titleEl.textContent;
      expect(title).toMatch(/add/i);
    });
  });

  describe('edit mode', () => {
    it('opens in edit mode pre-populated from settings', () => {
      const plugin = makePlugin({
        'type/custom': {
          label: 'Custom Tracker',
          icon: '🎯',
          folder: 'Trackers/Custom',
          required: ['amount'],
          active: true,
          template: 'tmpl',
          group: 'substances',
          fileClassName: '🎯 Custom',
          topicTag: 'topic/custom',
          timeField: 'ts',
          filenameMode: 'per-entry',
        },
      });
      const modal = new TrackerConfigModal(app, plugin, { mode: 'edit', tag: 'type/custom' });
      modal.open();

      const labelInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="label"] input'));
      expect(labelInput.value).toBe('Custom Tracker');

      const iconInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="icon"] input'));
      expect(iconInput.value).toBe('🎯');
    });

    it('disables tag field in edit mode', () => {
      const plugin = makePlugin({
        'type/custom': { label: 'X', icon: '📋', required: [], active: true },
      });
      const modal = new TrackerConfigModal(app, plugin, { mode: 'edit', tag: 'type/custom' });
      modal.open();

      const tagInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="tag"] input'));
      expect(tagInput.disabled).toBe(true);
      expect(tagInput.value).toBe('type/custom');
    });
  });

  describe('validation', () => {
    it('validates required tag field on create', async () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();
      // click save with empty tag
      const saved = await modal.save();
      expect(saved).toBe(false);
      expect(plugin.saveSettings).not.toHaveBeenCalled();
    });

    it('validates duplicate tag on create', async () => {
      const plugin = makePlugin({
        'type/existing': { label: 'E', icon: '📋', required: [], active: true },
      });
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      // Set tag to existing
      const tagInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="tag"] input'));
      tagInput.value = 'type/existing';
      tagInput.dispatchEvent(new Event('input'));

      const labelInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="label"] input'));
      labelInput.value = 'New';
      labelInput.dispatchEvent(new Event('input'));

      const result = await modal.save();
      expect(result).toBe(false);
      expect(plugin.saveSettings).not.toHaveBeenCalled();
    });

    it('validates required label field', async () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const tagInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="tag"] input'));
      tagInput.value = 'type/no-label';
      tagInput.dispatchEvent(new Event('input'));

      // label left empty
      const result = await modal.save();
      expect(result).toBe(false);
      expect(plugin.saveSettings).not.toHaveBeenCalled();
    });
  });

  describe('save behaviour', () => {
    it('writes config to plugin.settings.trackerConfigs', async () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const tagInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="tag"] input'));
      tagInput.value = 'type/new-tracker';
      tagInput.dispatchEvent(new Event('input'));

      const labelInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="label"] input'));
      labelInput.value = 'New Tracker';
      labelInput.dispatchEvent(new Event('input'));

      const result = await modal.save();
      expect(result).toBe(true);
      expect(plugin.settings.trackerConfigs['type/new-tracker']).toBeTruthy();
      expect(plugin.settings.trackerConfigs['type/new-tracker'].label).toBe('New Tracker');
    });

    it('calls plugin.saveSettings', async () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const tagInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="tag"] input'));
      tagInput.value = 'type/x';
      tagInput.dispatchEvent(new Event('input'));

      const labelInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="label"] input'));
      labelInput.value = 'X';
      labelInput.dispatchEvent(new Event('input'));

      await modal.save();
      expect(plugin.saveSettings).toHaveBeenCalledTimes(1);
    });

    it('calls onSaved callback after save', async () => {
      const plugin = makePlugin();
      const onSaved = vi.fn();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create', onSaved });
      modal.open();

      const tagInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="tag"] input'));
      tagInput.value = 'type/cb';
      tagInput.dispatchEvent(new Event('input'));

      const labelInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="label"] input'));
      labelInput.value = 'CB';
      labelInput.dispatchEvent(new Event('input'));

      await modal.save();
      expect(onSaved).toHaveBeenCalledTimes(1);
    });
  });

  describe('cancel behaviour', () => {
    it('does not modify settings', () => {
      const plugin = makePlugin({
        'type/existing': { label: 'E', icon: '📋', required: [], active: true },
      });
      const beforeKeys = Object.keys(plugin.settings.trackerConfigs);
      const beforeSnapshot = JSON.stringify(plugin.settings.trackerConfigs);

      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();
      modal.cancel();

      expect(Object.keys(plugin.settings.trackerConfigs)).toEqual(beforeKeys);
      expect(JSON.stringify(plugin.settings.trackerConfigs)).toBe(beforeSnapshot);
      expect(plugin.saveSettings).not.toHaveBeenCalled();
    });
  });

  describe('group dropdown', () => {
    it('is populated from existing tracker groups', () => {
      const plugin = makePlugin(
        {},
        [
          { id: 'substances', label: 'Substances', order: 1 },
          { id: 'health-vitals', label: 'Health & Vitals', order: 2 },
        ],
      );
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const groupSelect = /** @type {HTMLSelectElement} */ (modal.contentEl.querySelector('[data-field="group"] select'));
      expect(groupSelect).toBeTruthy();

      const optionValues = Array.from(groupSelect.options).map((o) => o.value);
      expect(optionValues).toContain('substances');
      expect(optionValues).toContain('health-vitals');
      // ungrouped option always present
      expect(optionValues).toContain('');
    });
  });

  describe('advanced fields (progressive disclosure)', () => {
    it('hides advanced fields by default', () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const advancedSection = modal.contentEl.querySelector('[data-advanced-section]');
      expect(advancedSection).toBeTruthy();
      expect(advancedSection.style.display).toBe('none');

      const bodySnippetField = modal.contentEl.querySelector('[data-field="bodySnippet"]');
      expect(bodySnippetField).toBeTruthy();
      expect(bodySnippetField.closest('[data-advanced-section]')).toBe(advancedSection);
    });

    it('reveals advanced fields after clicking the Show advanced toggle', () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const toggle = /** @type {HTMLButtonElement} */ (
        modal.contentEl.querySelector('[data-advanced-toggle]')
      );
      expect(toggle).toBeTruthy();
      expect(toggle.textContent).toMatch(/show advanced/i);

      toggle.click();

      const advancedSection = modal.contentEl.querySelector('[data-advanced-section]');
      expect(advancedSection.style.display).not.toBe('none');
      expect(toggle.textContent).toMatch(/hide advanced/i);
    });

    it('collapses advanced fields again when toggled a second time', () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const toggle = /** @type {HTMLButtonElement} */ (
        modal.contentEl.querySelector('[data-advanced-toggle]')
      );
      toggle.click();
      toggle.click();

      const advancedSection = modal.contentEl.querySelector('[data-advanced-section]');
      expect(advancedSection.style.display).toBe('none');
    });

    it('populates bodySnippet dropdown from registered BodySnippets', () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const bodySnippetSelect = /** @type {HTMLSelectElement} */ (
        modal.contentEl.querySelector('[data-field="bodySnippet"] select')
      );
      expect(bodySnippetSelect).toBeTruthy();

      const optionValues = Array.from(bodySnippetSelect.options).map((o) => o.value);
      const emptyOpt = optionValues.find((v) => v === '');
      expect(emptyOpt).toBe('');
      for (const name of listBodySnippets()) {
        expect(optionValues).toContain(name);
      }
    });

    it('populates formSmartDefaults dropdown from registered SmartDefaultsRegistry', () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const select = /** @type {HTMLSelectElement} */ (
        modal.contentEl.querySelector('[data-field="formSmartDefaults"] select')
      );
      expect(select).toBeTruthy();

      const optionValues = Array.from(select.options).map((o) => o.value);
      expect(optionValues).toContain('');
      for (const name of listSmartDefaults()) {
        expect(optionValues).toContain(name);
      }
    });

    it('saves advanced fields alongside core fields', async () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const tagInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="tag"] input'));
      tagInput.value = 'type/adv';
      tagInput.dispatchEvent(new Event('input'));

      const labelInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="label"] input'));
      labelInput.value = 'Adv';
      labelInput.dispatchEvent(new Event('input'));

      const excludeInput = /** @type {HTMLInputElement} */ (
        modal.contentEl.querySelector('[data-field="excludeFolders"] input')
      );
      excludeInput.value = 'Archive';
      excludeInput.dispatchEvent(new Event('input'));

      const dateFormatInput = /** @type {HTMLInputElement} */ (
        modal.contentEl.querySelector('[data-field="dateFormat"] input')
      );
      dateFormatInput.value = 'YYYY-MM-DD';
      dateFormatInput.dispatchEvent(new Event('input'));

      const limitInput = /** @type {HTMLInputElement} */ (
        modal.contentEl.querySelector('[data-field="limit"] input')
      );
      limitInput.value = '50';
      limitInput.dispatchEvent(new Event('input'));

      const sortDirSelect = /** @type {HTMLSelectElement} */ (
        modal.contentEl.querySelector('[data-field="sortDirection"] select')
      );
      sortDirSelect.value = 'desc';
      sortDirSelect.dispatchEvent(new Event('change'));

      const result = await modal.save();
      expect(result).toBe(true);

      const saved = plugin.settings.trackerConfigs['type/adv'];
      expect(saved.excludeFolders).toEqual(['Archive']);
      expect(saved.dateFormat).toBe('YYYY-MM-DD');
      expect(saved.limit).toBe(50);
      expect(saved.sortDirection).toBe('desc');
    });

    it('renders and saves the bodyExtras advanced text field', async () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      // bodyExtras is registered inside the advanced section.
      const bodyExtrasInput = /** @type {HTMLInputElement} */ (
        modal.contentEl.querySelector('[data-field="bodyExtras"] input')
      );
      expect(bodyExtrasInput).toBeTruthy();

      const tagInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="tag"] input'));
      tagInput.value = 'type/extras';
      tagInput.dispatchEvent(new Event('input'));

      const labelInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="label"] input'));
      labelInput.value = 'Extras';
      labelInput.dispatchEvent(new Event('input'));

      bodyExtrasInput.value = 'Extra body content';
      bodyExtrasInput.dispatchEvent(new Event('input'));

      const result = await modal.save();
      expect(result).toBe(true);

      const saved = plugin.settings.trackerConfigs['type/extras'];
      expect(saved.bodyExtras).toBe('Extra body content');
    });
  });

  describe('JSON toggle', () => {
    it('shows a JSON toggle button', () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const jsonToggle = modal.contentEl.querySelector('[data-json-toggle]');
      expect(jsonToggle).toBeTruthy();
      expect(jsonToggle.textContent).toMatch(/json/i);
    });

    it('switches to a raw JSON textarea with the current config when toggled on', () => {
      const plugin = makePlugin({
        'type/existing': {
          label: 'Existing',
          icon: '📋',
          required: [],
          active: true,
          dateFormat: 'YYYY',
          limit: 10,
        },
      });
      const modal = new TrackerConfigModal(app, plugin, { mode: 'edit', tag: 'type/existing' });
      modal.open();

      const jsonToggle = /** @type {HTMLButtonElement} */ (
        modal.contentEl.querySelector('[data-json-toggle]')
      );
      jsonToggle.click();

      const jsonEditor = /** @type {HTMLTextAreaElement} */ (
        modal.contentEl.querySelector('[data-json-editor]')
      );
      expect(jsonEditor).toBeTruthy();
      expect(jsonEditor.style.display).not.toBe('none');

      const parsed = JSON.parse(jsonEditor.value);
      expect(parsed.label).toBe('Existing');
      expect(parsed.dateFormat).toBe('YYYY');
      expect(parsed.limit).toBe(10);
    });

    it('hides the form fields when JSON mode is active', () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const jsonToggle = /** @type {HTMLButtonElement} */ (
        modal.contentEl.querySelector('[data-json-toggle]')
      );
      jsonToggle.click();

      const formContainer = modal.contentEl.querySelector('[data-form-mode]');
      expect(formContainer.style.display).toBe('none');
    });

    it('persists JSON edits when switching back to form mode', () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const tagInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="tag"] input'));
      tagInput.value = 'type/json';
      tagInput.dispatchEvent(new Event('input'));

      const labelInput = /** @type {HTMLInputElement} */ (modal.contentEl.querySelector('[data-field="label"] input'));
      labelInput.value = 'Json';
      labelInput.dispatchEvent(new Event('input'));

      const jsonToggle = /** @type {HTMLButtonElement} */ (
        modal.contentEl.querySelector('[data-json-toggle]')
      );
      jsonToggle.click();

      const jsonEditor = /** @type {HTMLTextAreaElement} */ (
        modal.contentEl.querySelector('[data-json-editor]')
      );
      const edited = JSON.parse(jsonEditor.value);
      edited.dateFormat = 'DD/MM/YYYY';
      edited.limit = 99;
      jsonEditor.value = JSON.stringify(edited, null, 2);
      jsonEditor.dispatchEvent(new Event('input'));

      jsonToggle.click();

      const dateFormatInput = /** @type {HTMLInputElement} */ (
        modal.contentEl.querySelector('[data-field="dateFormat"] input')
      );
      const limitInput = /** @type {HTMLInputElement} */ (
        modal.contentEl.querySelector('[data-field="limit"] input')
      );
      expect(dateFormatInput.value).toBe('DD/MM/YYYY');
      expect(limitInput.value).toBe('99');
    });

    it('shows a validation error when switching back with malformed JSON', () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const jsonToggle = /** @type {HTMLButtonElement} */ (
        modal.contentEl.querySelector('[data-json-toggle]')
      );
      jsonToggle.click();

      const jsonEditor = /** @type {HTMLTextAreaElement} */ (
        modal.contentEl.querySelector('[data-json-editor]')
      );
      jsonEditor.value = '{ this is not valid json }}';
      jsonEditor.dispatchEvent(new Event('input'));

      jsonToggle.click();

      const errorEl = modal.contentEl.querySelector('[data-error]');
      expect(errorEl).toBeTruthy();
      expect(errorEl.textContent).toMatch(/json/i);
      const jsonEditor2 = modal.contentEl.querySelector('[data-json-editor]');
      expect(jsonEditor2).toBeTruthy();
      expect(jsonEditor2.style.display).not.toBe('none');
    });

    it('saves the config from JSON mode', async () => {
      const plugin = makePlugin();
      const modal = new TrackerConfigModal(app, plugin, { mode: 'create' });
      modal.open();

      const jsonToggle = /** @type {HTMLButtonElement} */ (
        modal.contentEl.querySelector('[data-json-toggle]')
      );
      jsonToggle.click();

      const jsonEditor = /** @type {HTMLTextAreaElement} */ (
        modal.contentEl.querySelector('[data-json-editor]')
      );
      const base = JSON.parse(jsonEditor.value);
      base.tag = 'type/json-save';
      base.label = 'Json Save';
      base.limit = 7;
      jsonEditor.value = JSON.stringify(base, null, 2);
      jsonEditor.dispatchEvent(new Event('input'));

      const result = await modal.save();
      expect(result).toBe(true);

      const saved = plugin.settings.trackerConfigs['type/json-save'];
      expect(saved.label).toBe('Json Save');
      expect(saved.limit).toBe(7);
    });
  });
});
