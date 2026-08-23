// @ts-check
/**
 * Tests for the Svelte 4 entry-capture components.
 *
 * The existing EntryModal.test.js covers the modal orchestration against a
 * minimal mock reader. These tests exercise the NEW Svelte-specific
 * behaviour: device/route field visibility, the two-phase controller
 * contract, the type dispatcher, and the picker grid — using a richer
 * Cannabis-like FileClass mock that includes the device/route-specific
 * fields (pax_mode, craft_temp, amount_g, amount_ml, draws_total).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { tick } from 'svelte';
import TrackerTypePicker from '../../../src/plugin/capture/TrackerTypePicker.svelte';
import CaptureForm from '../../../src/plugin/capture/CaptureForm.svelte';
import CaptureModal from '../../../src/plugin/capture/CaptureModal.svelte';
import Field from '../../../src/plugin/capture/fields/Field.svelte';
import SelectField from '../../../src/plugin/capture/fields/SelectField.svelte';
import NumberField from '../../../src/plugin/capture/fields/NumberField.svelte';
import TextField from '../../../src/plugin/capture/fields/TextField.svelte';
import BooleanField from '../../../src/plugin/capture/fields/BooleanField.svelte';
import TimeField from '../../../src/plugin/capture/fields/TimeField.svelte';
import LoadOriginPickerField from '../../../src/plugin/capture/fields/LoadOriginPickerField.svelte';
import { createStore } from '../../../src/plugin/capture/reactive.js';
import { createCannabisCaptureAdapter } from '../../../src/plugin/capture/CannabisCaptureAdapter.js';

// Combined tracker configs: shipping generic defaults merged with the
// synthetic full-config fixture so formConfig/fallback resolution matches a
// fully configured vault.
import { DEFAULT_SETTINGS } from '../../../src/plugin/settings.js';
import { TRACKER_CONFIG_FIXTURE } from '../../fixtures/tracker-config-fixture.js';

const ALL_TRACKER_CONFIGS = {
  ...DEFAULT_SETTINGS.trackerConfigs,
  ...TRACKER_CONFIG_FIXTURE,
};

/**
 * Mock tracker configs for testing.
 * @type {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>}
 */
const MOCK_TRACKER_CONFIGS = {
  'type/cannabis-dose-log': { label: 'Cannabis', icon: '🌿', folder: 'Trackers/Cannabis', required: [], active: true, template: '' },
  'type/sleep': { label: 'Sleep', icon: '💤', folder: 'Trackers/Sleep', required: ['restedness'], active: true, template: '' },
  'type/nicotine-log': { label: 'Nicotine', icon: '🚬', folder: 'Trackers/Nicotine', required: ['amount'], active: true, template: '' },
  'type/caffeine-log': { label: 'Caffeine', icon: '☕', folder: 'Trackers/Caffeine', required: ['mg_estimated'], active: true, template: '' },
};

/**
 * A Cannabis-like mock reader including device-specific temperature fields
 * and route-specific amount/draws fields so the CaptureForm visibility
 * logic has fields to show/hide.
 * @returns {Object}
 */
function createCannabisReader() {
  const fields = {
    product: { name: 'product', type: 'Select' },
    device: { name: 'device', type: 'Select' },
    route: { name: 'route', type: 'Select' },
    pax_mode: { name: 'pax_mode', type: 'Select' },
    craft_temp: { name: 'craft_temp', type: 'Select' },
    crafty_temp: { name: 'crafty_temp', type: 'Select' },
    volcano_temp: { name: 'volcano_temp', type: 'Select' },
    amount_g: { name: 'amount_g', type: 'Number' },
    amount_ml: { name: 'amount_ml', type: 'Number' },
    draws_total: { name: 'draws_total', type: 'Number' },
    with_food: { name: 'with_food', type: 'Boolean' },
    note: { name: 'note', type: 'Input' },
  };
  return {
    fields: () => fields,
    options: (_fc, field) => {
      if (field === 'product') return ['SOMAÍ T10:C10'];
      if (field === 'device') return ['PAX Mini', 'S&B Craft+', 'S&B Crafty', 'S&B Volcano', 'sublingual'];
      if (field === 'route') return ['flower', 'oil'];
      if (field === 'pax_mode') return ['Stealth', 'Normal'];
      return [];
    },
    range: (_fc, field) => (field.startsWith('amount') ? { min: 0, max: 100, step: 0.1 } : {}),
    type: (_fc, field) => fields[field]?.type || null,
    tagFor: () => '#type/cannabis-dose-log',
    tracker: () => ({}),
  };
}

function createMetadataBackedCannabisReader() {
  const fields = {
    product: { name: 'product', type: 'Select' },
    device: { name: 'device', type: 'Select' },
    route: { name: 'route', type: 'Select' },
    amount_g: { name: 'amount_g', type: 'Number' },
    amount_ml: { name: 'amount_ml', type: 'Number' },
    draws_total: { name: 'draws_total', type: 'Number' },
    temp: { name: 'temp', type: 'Input' },
  };
  return {
    fields: () => fields,
    options: (_fc, field) => {
      if (field === 'product') return ['Metadata Product A', 'Metadata Product B'];
      if (field === 'device') return ['Metadata Device A', 'Metadata Device B'];
      if (field === 'route') return ['edible', 'flower', 'oil'];
      return [];
    },
    range: (_fc, field) => (field.startsWith('amount') ? { min: 0, max: 100, step: 0.1 } : {}),
    type: (_fc, field) => fields[field]?.type || null,
    tagFor: () => '#type/cannabis-dose-log',
    tracker: () => ({}),
  };
}

/**
 * A partial Cannabis schema that omits time and route-specific amount fields.
 * This mirrors the user-reported mismatch path where template fields must be
 * injected even when FileClassReader returns only a subset of cannabis fields.
 * @returns {Object}
 */
function createPartialCannabisReader() {
  const fields = {
    product: { name: 'product', type: 'Select' },
    device: { name: 'device', type: 'Select' },
    route: { name: 'route', type: 'Select' },
    note: { name: 'note', type: 'Input' },
  };
  return {
    fields: () => fields,
    options: (_fc, field) => {
      if (field === 'product') return ['SOMAÍ T10:C10'];
      if (field === 'device') return ['PAX Mini', 'S&B Craft+'];
      if (field === 'route') return ['flower', 'oil'];
      return [];
    },
    range: (_fc, field) => (field.startsWith('amount') ? { min: 0, max: 100, step: 0.1 } : {}),
    type: (_fc, field) => fields[field]?.type || null,
    tagFor: () => '#type/cannabis-dose-log',
    tracker: () => ({}),
  };
}

/**
 * A broken Cannabis schema lookup that returns no fields object at all.
 * This mirrors the regression path where descriptor generation must fall back
 * safely instead of aborting the form render before the submit buttons.
 * @returns {Object}
 */
function createMissingCannabisFieldsReader() {
  return {
    fields: () => undefined,
    options: () => [],
    range: () => ({}),
    type: () => null,
    tagFor: () => '#type/cannabis-dose-log',
    tracker: () => ({}),
  };
}

/**
 * A Sleep-like mock reader with Sleep-specific fields.
 * @returns {Object}
 */
function createSleepReader() {
  const fields = {
    bedtime: { name: 'bedtime', type: 'Input' },
    wake_time: { name: 'wake_time', type: 'Input' },
    energy: { name: 'energy', type: 'Select' },
    mood: { name: 'mood', type: 'Select' },
  };
  return {
    fields: () => fields,
    options: (_fc, field) => {
      if (field === 'energy') return ['low', 'medium', 'high'];
      if (field === 'mood') return ['bad', 'ok', 'good'];
      return [];
    },
    range: () => ({}),
    type: (_fc, field) => fields[field]?.type || null,
    tagFor: () => '#type/sleep',
    tracker: () => ({}),
  };
}

/**
 * A Caffeine-like mock reader.
 * @returns {Object}
 */
function createCaffeineReader() {
  const fields = {
    product: { name: 'product', type: 'Select' },
    mg_estimated: { name: 'mg_estimated', type: 'Number' },
    context: { name: 'context', type: 'Input' },
  };
  return {
    fields: () => fields,
    options: (_fc, field) => {
      if (field === 'product') return ['Coffee', 'Tea', 'Energy Drink'];
      return [];
    },
    range: (_fc, field) => (field === 'mg_estimated' ? { min: 0, max: 500, step: 5 } : {}),
    type: (_fc, field) => fields[field]?.type || null,
    tagFor: () => '#type/caffeine-log',
    tracker: () => ({}),
  };
}

/**
 * Mount a Svelte component into a fresh DOM target.
 *
 * The returned `target` is typed as `any` because queried children are
 * dynamically shaped — this mirrors how EntryModal.test.js accesses DOM
 * through the untyped `modal.contentEl` surface.
 *
 * @param {any} Component - Svelte component constructor
 * @param {Record<string, any>} props - component props
 * @returns {{ target: any, instance: any }}
 */
function mount(Component, props) {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const instance = new Component({ target, props });
  return { target, instance };
}

describe('TrackerTypePicker.svelte', () => {
  it('renders one button per tracker type with the tracker tag', () => {
    const { target } = mount(TrackerTypePicker, { trackerConfigs: MOCK_TRACKER_CONFIGS });
    const buttons = target.querySelectorAll('button[data-tracker-tag]');
    expect(buttons.length).toBe(Object.keys(MOCK_TRACKER_CONFIGS).length);
  });

  it('dispatches select with the tracker tag on click', () => {
    const { target, instance } = mount(TrackerTypePicker, { trackerConfigs: MOCK_TRACKER_CONFIGS });
    /** @type {string|null} */
    let selected = null;
    instance.$on('select', (e) => { selected = e.detail; });

    target.querySelector('button[data-tracker-tag="type/sleep"]').click();
    expect(selected).toBe('type/sleep');
  });

  it('renders a Cancel button that dispatches cancel', () => {
    const { target, instance } = mount(TrackerTypePicker, { trackerConfigs: MOCK_TRACKER_CONFIGS });
    let cancelled = false;
    instance.$on('cancel', () => { cancelled = true; });

    const cancelBtn = target.querySelector('.tracker-picker-cancel');
    expect(cancelBtn).not.toBeNull();
    cancelBtn.click();
    expect(cancelled).toBe(true);
  });
});

describe('Field.svelte type dispatcher', () => {
  let store;

  beforeEach(() => {
    store = createStore();
  });

  it('renders a <select> for Select descriptors', () => {
    const { target } = mount(Field, {
      descriptor: { name: 'product', label: 'Product', type: 'Select', options: ['A', 'B'] },
      store,
    });
    expect(target.querySelector('select')).not.toBeNull();
    expect(target.querySelector('input')).toBeNull();
  });

  it('renders a number input for Number descriptors', () => {
    const { target } = mount(Field, {
      descriptor: { name: 'amount', label: 'Amount', type: 'Number', range: { min: 0 } },
      store,
    });
    const input = target.querySelector('input[type="number"]');
    expect(input).not.toBeNull();
    expect(input.min).toBe('0');
  });

  it('renders a checkbox for Boolean descriptors', () => {
    const { target } = mount(Field, {
      descriptor: { name: 'with_food', label: 'With food', type: 'Boolean' },
      store,
    });
    expect(target.querySelector('input[type="checkbox"]')).not.toBeNull();
  });

  it('renders a text input for unknown / Input descriptors', () => {
    const { target } = mount(Field, {
      descriptor: { name: 'note', label: 'Note', type: 'Input' },
      store,
    });
    expect(target.querySelector('input[type="text"]')).not.toBeNull();
  });

  it('renders a time input for fields ending in _time', () => {
    const { target } = mount(Field, {
      descriptor: { name: 'dose_time', label: 'Dose time', type: 'Input' },
      store,
    });
    expect(target.querySelector('input[type="time"]')).not.toBeNull();
    expect(target.querySelector('input[type="text"]')).toBeNull();
  });

  it('hides the field when ${name}:visible is set false', async () => {
    const { target } = mount(Field, {
      descriptor: { name: 'pax_mode', label: 'PAX mode', type: 'Select' },
      store,
    });
    store.set('pax_mode:visible', false);
    await tick();
    const row = target.querySelector('.tracker-field');
    expect(row.hidden).toBe(true);
    expect(row.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('typed field components', () => {
  let store;

  beforeEach(() => {
    store = createStore();
  });

  it('SelectField writes to the store on change and reacts to option updates', async () => {
    const { target } = mount(SelectField, {
      descriptor: { name: 'device', label: 'Device', type: 'Select', options: ['A'] },
      store,
    });
    const select = target.querySelector('select');
    select.value = 'A';
    select.dispatchEvent(new Event('change'));
    expect(store.get('device')).toBe('A');

    store.set('device:options', ['B', 'C']);
    await tick();
    const opts = Array.from(target.querySelectorAll('option')).map((o) => o.value);
    expect(opts).toEqual(['B', 'C']);
  });

  it('NumberField writes the typed value on input', () => {
    const { target } = mount(NumberField, {
      descriptor: { name: 'amount_g', label: 'Amount g', type: 'Number', range: { min: 0, max: 5, step: 0.1 } },
      store,
    });
    const input = target.querySelector('input[type="number"]');
    input.value = '2.5';
    input.dispatchEvent(new Event('input'));
    expect(store.get('amount_g')).toBe('2.5');
  });

  it('TextField writes text on input', () => {
    const { target } = mount(TextField, {
      descriptor: { name: 'note', label: 'Note', type: 'Input' },
      store,
    });
    const input = target.querySelector('input[type="text"]');
    input.value = 'hello';
    input.dispatchEvent(new Event('input'));
    expect(store.get('note')).toBe('hello');
  });

  it('BooleanField writes a boolean on change', () => {
    const { target } = mount(BooleanField, {
      descriptor: { name: 'with_food', label: 'With food', type: 'Boolean' },
      store,
    });
    const input = target.querySelector('input[type="checkbox"]');
    input.checked = true;
    input.dispatchEvent(new Event('change'));
    expect(store.get('with_food')).toBe(true);
  });

  it('SelectField reflects external store writes (cascade auto-fill)', async () => {
    store.set('route', 'flower');
    const { target } = mount(SelectField, {
      descriptor: { name: 'route', label: 'Route', type: 'Select', options: ['flower', 'oil'] },
      store,
    });
    expect(target.querySelector('select').value).toBe('flower');
    store.set('route', 'oil');
    await tick();
    expect(target.querySelector('select').value).toBe('oil');
  });

  it('routes device-specific temperature controls through the canonical temp store key', async () => {
    const { target } = mount(SelectField, {
      descriptor: { name: 'craft_temp', label: 'Craft temp', type: 'Select', options: [] },
      store,
    });

    store.set('temp:options', ['175°C', '180°C']);
    store.set('temp', '175°C');
    await tick();

    const select = target.querySelector('select');
    const opts = Array.from(target.querySelectorAll('option')).map((o) => o.value);
    expect(opts).toEqual(['175°C', '180°C']);
    expect(select.value).toBe('175°C');

    select.value = '180°C';
    select.dispatchEvent(new Event('change'));
    expect(store.get('temp')).toBe('180°C');
    expect(store.get('craft_temp')).toBeUndefined();
  });
});

describe('TimeField.svelte', () => {
  let store;

  beforeEach(() => {
    store = createStore();
  });

  it('renders an <input type="time"> element', () => {
    const { target } = mount(TimeField, {
      descriptor: { name: 'dose_time', label: 'Dose time', type: 'Input' },
      store,
    });
    const input = target.querySelector('input[type="time"]');
    expect(input).not.toBeNull();
  });

  it('auto-fills with current time on mount when store is empty', async () => {
    const { target } = mount(TimeField, {
      descriptor: { name: 'dose_time', label: 'Dose time', type: 'Input' },
      store,
    });
    await tick();
    const input = target.querySelector('input[type="time"]');
    expect(input.value).toMatch(/^\d{2}:\d{2}$/);
    expect(store.get('dose_time')).toMatch(/^\d{2}:\d{2}$/);
  });

  it('preserves existing store value instead of auto-filling', () => {
    store.set('dose_time', '14:30');
    const { target } = mount(TimeField, {
      descriptor: { name: 'dose_time', label: 'Dose time', type: 'Input' },
      store,
    });
    const input = target.querySelector('input[type="time"]');
    expect(input.value).toBe('14:30');
  });

  it('writes to store when user changes the time', () => {
    const { target } = mount(TimeField, {
      descriptor: { name: 'consumed_time', label: 'Consumed time', type: 'Input' },
      store,
    });
    const input = target.querySelector('input[type="time"]');
    input.value = '09:15';
    input.dispatchEvent(new Event('change'));
    expect(store.get('consumed_time')).toBe('09:15');
  });

  it('reacts to external store writes', async () => {
    const { target } = mount(TimeField, {
      descriptor: { name: 'exercise_time', label: 'Exercise time', type: 'Input' },
      store,
    });
    store.set('exercise_time', '06:00');
    await tick();
    expect(target.querySelector('input[type="time"]').value).toBe('06:00');
  });

  it('renders the label text', () => {
    const { target } = mount(TimeField, {
      descriptor: { name: 'check_time', label: 'Check time', type: 'Input' },
      store,
    });
    const label = target.querySelector('label');
    expect(label.textContent).toBe('Check time');
  });
});

describe('LoadOriginPickerField.svelte', () => {
  let store;

  beforeEach(() => {
    store = createStore();
  });

  it('renders with (none) option when no recentDoses are provided', () => {
    const { target } = mount(LoadOriginPickerField, { store, recentDoses: null });
    const select = target.querySelector('select');
    expect(select).not.toBeNull();
    expect(select.options.length).toBe(1);
    expect(select.options[0].value).toContain('none');
  });

  it('shows load origins (fresh, standalone, unlabelled) and filters out top-up/re-vape', () => {
    const { target } = mount(LoadOriginPickerField, {
      store,
      recentDoses: [
        { label: '20 Jun 10:00 — SOMAÍ', product: 'SOMAÍ', sessionRole: 'standalone' },
        { label: '19 Jun 12:00 — SOMAÍ', product: 'SOMAÍ', sessionRole: 'top-up' },
        { label: '18 Jun 09:00 — CBG', product: 'CBG', sessionRole: 'fresh' },
        { label: '17 Jun 14:00 — CBG', product: 'CBG', sessionRole: 're-vape' },
        { label: '16 Jun 08:00 — Gelato', product: 'Gelato', sessionRole: '' },
      ],
    });
    const options = Array.from(target.querySelectorAll('option')).map((o) => o.value);
    // standalone, fresh, and unlabelled should appear
    expect(options).toContain('20 Jun 10:00 — SOMAÍ');
    expect(options).toContain('18 Jun 09:00 — CBG');
    expect(options).toContain('16 Jun 08:00 — Gelato');
    // top-up and re-vape should NOT appear
    expect(options).not.toContain('19 Jun 12:00 — SOMAÍ');
    expect(options).not.toContain('17 Jun 14:00 — CBG');
  });

  it('writes dose label to store when selected', () => {
    const { target } = mount(LoadOriginPickerField, {
      store,
      recentDoses: [
        { label: '19 Jun 10:00 — SOMAÍ', product: 'SOMAÍ', sessionRole: 'fresh' },
      ],
    });
    const select = target.querySelector('select');
    select.value = '19 Jun 10:00 — SOMAÍ';
    select.dispatchEvent(new Event('change'));
    expect(store.get('load_origin')).toBe('19 Jun 10:00 — SOMAÍ');
  });

  it('writes empty string when (none) is selected', () => {
    store.set('load_origin', '19 Jun 10:00 — SOMAÍ');
    const { target } = mount(LoadOriginPickerField, {
      store,
      recentDoses: [{ label: '19 Jun 10:00 — SOMAÍ', product: 'SOMAÍ', sessionRole: 'fresh' }],
    });
    const select = target.querySelector('select');
    select.value = select.options[0].value;
    select.dispatchEvent(new Event('change'));
    expect(store.get('load_origin')).toBe('');
  });

  it('reacts to external load_origin writes', async () => {
    const { target } = mount(LoadOriginPickerField, {
      store,
      recentDoses: [{ label: '19 Jun 10:00 — SOMAÍ', product: 'SOMAÍ', sessionRole: 'fresh' }],
    });
    store.set('load_origin', '19 Jun 10:00 — SOMAÍ');
    await tick();
    expect(target.querySelector('select').value).toBe('19 Jun 10:00 — SOMAÍ');
  });
});

describe('CaptureForm.svelte visibility logic', () => {
  let store;
  let reader;
  /** @type {any} */
  let mounted;

  beforeEach(() => {
    store = createStore();
    reader = createCannabisReader();
    mounted = mount(CaptureForm, {
      store,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
      tag: '#type/cannabis-dose-log',
    });
  });

  afterEach(() => {
    if (mounted) mounted.instance.$destroy();
  });

  /** @param {string} fieldName */
  function fieldRow(fieldName) {
    return mounted.target.querySelector(`.tracker-field[data-field-name="${fieldName}"]`);
  }

  it('hides all device-specific temperature fields before a device is chosen', () => {
    for (const f of ['pax_mode', 'craft_temp', 'crafty_temp', 'volcano_temp']) {
      expect(fieldRow(f).hidden).toBe(true);
    }
  });

  it('shows only pax_mode when device is PAX Mini', async () => {
    store.set('device', 'PAX Mini');
    await tick();
    expect(fieldRow('pax_mode').hidden).toBe(false);
    expect(fieldRow('craft_temp').hidden).toBe(true);
    expect(fieldRow('crafty_temp').hidden).toBe(true);
    expect(fieldRow('volcano_temp').hidden).toBe(true);
  });

  it('shows only craft_temp when device is S&B Craft+', async () => {
    store.set('device', 'S&B Craft+');
    await tick();
    expect(fieldRow('craft_temp').hidden).toBe(false);
    expect(fieldRow('pax_mode').hidden).toBe(true);
  });

  it('shows only volcano_temp when device is S&B Volcano', async () => {
    store.set('device', 'S&B Volcano');
    await tick();
    expect(fieldRow('volcano_temp').hidden).toBe(false);
    expect(fieldRow('pax_mode').hidden).toBe(true);
  });

  it('hides all temperature fields when device is sublingual', async () => {
    store.set('device', 'sublingual');
    await tick();
    for (const f of ['pax_mode', 'craft_temp', 'crafty_temp', 'volcano_temp']) {
      expect(fieldRow(f).hidden).toBe(true);
    }
  });

  it('shows amount_g and draws_total for flower route, hides amount_ml', async () => {
    store.set('route', 'flower');
    await tick();
    expect(fieldRow('amount_g').hidden).toBe(false);
    expect(fieldRow('draws_total').hidden).toBe(false);
    expect(fieldRow('amount_ml').hidden).toBe(true);
  });

  it('shows amount_ml for oil route, hides amount_g and draws_total', async () => {
    store.set('route', 'oil');
    await tick();
    expect(fieldRow('amount_ml').hidden).toBe(false);
    expect(fieldRow('amount_g').hidden).toBe(true);
    expect(fieldRow('draws_total').hidden).toBe(true);
  });

  it('dispatches submit with the store snapshot', () => {
    store.set('note', 'captured');
    /** @type {any} */
    let detail = null;
    mounted.instance.$on('submit', (e) => { detail = e.detail; });

    mounted.target.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));

    expect(detail).not.toBeNull();
    expect(detail.fileClassName).toBe('Cannabis Dose Log');
    expect(detail.snapshot.note).toBe('captured');
  });

  it('dispatches cancel when the Cancel button is clicked', () => {
    let cancelled = false;
    mounted.instance.$on('cancel', () => { cancelled = true; });

    const cancelBtn = Array.from(mounted.target.querySelectorAll('button'))
      .find((b) => b.type === 'button');
    cancelBtn.click();
    expect(cancelled).toBe(true);
  });

  it('injects missing cannabis amount, temp, and dose_time descriptors from the template fallback', async () => {
    const partialStore = createStore();
    const partial = mount(CaptureForm, {
      store: partialStore,
      fileClassReader: createPartialCannabisReader(),
      fileClassName: 'Cannabis Dose Log',
      tag: '#type/cannabis-dose-log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
    });

    partialStore.set('route', 'flower');
    await tick();

    expect(partial.target.querySelector('[data-field-name="amount_g"]')).not.toBeNull();
    expect(partial.target.querySelector('[data-field-name="amount_ml"]')).not.toBeNull();
    expect(partial.target.querySelector('[data-field-name="temp"]')).not.toBeNull();
    expect(partial.target.querySelector('[data-field-name="dose_time"] input[type="time"]')).not.toBeNull();

    partialStore.set('route', 'oil');
    await tick();
    expect(partial.target.querySelector('[data-field-name="amount_ml"]').hidden).toBe(false);
    expect(partial.target.querySelector('[data-field-name="amount_g"]').hidden).toBe(true);

    partial.instance.$destroy();
  });

  it('still renders cannabis fallback fields and submit buttons when the schema fields object is missing', async () => {
    const fallbackStore = createStore();
    const fallback = mount(CaptureForm, {
      store: fallbackStore,
      fileClassReader: createMissingCannabisFieldsReader(),
      fileClassName: 'Cannabis Dose Log',
      tag: '#type/cannabis-dose-log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
    });

    fallbackStore.set('route', 'oil');
    await tick();

    expect(fallback.target.querySelector('[data-field-name="amount_ml"]')).not.toBeNull();
    expect(fallback.target.querySelector('[data-field-name="dose_time"] input[type="time"]')).not.toBeNull();
    expect(fallback.target.querySelector('.tracker-modal-buttons button[type="submit"]')).not.toBeNull();
    expect(fallback.target.querySelector('.tracker-modal-buttons button[type="button"]')).not.toBeNull();

    fallback.instance.$destroy();
  });
});

describe('CaptureForm.svelte non-Cannabis isolation', () => {
  let store;

  beforeEach(() => {
    store = createStore();
  });

  it('does NOT render LoadOriginPickerField for Sleep', () => {
    const { target } = mount(CaptureForm, {
      store,
      fileClassReader: createSleepReader(),
      fileClassName: 'Daily Sleep Tracker',
      tag: '#type/sleep',
    });
    expect(target.querySelector('.load-origin-picker')).toBeNull();
  });

  it('does NOT render RecentDosePickerField for Sleep', () => {
    const { target } = mount(CaptureForm, {
      store,
      fileClassReader: createSleepReader(),
      fileClassName: 'Daily Sleep Tracker',
      tag: '#type/sleep',
    });
    expect(target.querySelector('.recent-dose-picker')).toBeNull();
  });

  it('does NOT render LoadOriginPickerField for Caffeine', () => {
    const { target } = mount(CaptureForm, {
      store,
      fileClassReader: createCaffeineReader(),
      fileClassName: 'Caffeine Log',
      tag: '#type/caffeine-log',
    });
    expect(target.querySelector('.load-origin-picker')).toBeNull();
  });

  it('does NOT render RecentDosePickerField for Caffeine', () => {
    const { target } = mount(CaptureForm, {
      store,
      fileClassReader: createCaffeineReader(),
      fileClassName: 'Caffeine Log',
      tag: '#type/caffeine-log',
    });
    expect(target.querySelector('.recent-dose-picker')).toBeNull();
  });

  it('renders Sleep form fields correctly', () => {
    const { target } = mount(CaptureForm, {
      store,
      fileClassReader: createSleepReader(),
      fileClassName: 'Daily Sleep Tracker',
      tag: '#type/sleep',
    });
    expect(target.querySelector('[data-field-name="hours_slept"]')).toBeNull();
    expect(target.querySelector('[data-field-name="bedtime"]')).not.toBeNull();
    expect(target.querySelector('[data-field-name="wake_time"]')).not.toBeNull();
    expect(target.querySelector('[data-field-name="energy"]')).not.toBeNull();
  });

  it('renders Caffeine form fields correctly', () => {
    const { target } = mount(CaptureForm, {
      store,
      fileClassReader: createCaffeineReader(),
      fileClassName: 'Caffeine Log',
      tag: '#type/caffeine-log',
    });
    expect(target.querySelector('[data-field-name="product"]')).not.toBeNull();
    expect(target.querySelector('[data-field-name="mg_estimated"]')).not.toBeNull();
    expect(target.querySelector('[data-field-name="context"]')).not.toBeNull();
  });

  it('Sleep form dispatches submit with the store snapshot', () => {
    store.set('energy', 'medium');
    const { target, instance } = mount(CaptureForm, {
      store,
      fileClassReader: createSleepReader(),
      fileClassName: 'Daily Sleep Tracker',
      tag: '#type/sleep',
    });
    /** @type {any} */
    let detail = null;
    instance.$on('submit', (e) => { detail = e.detail; });

    target.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));

    expect(detail).not.toBeNull();
    expect(detail.fileClassName).toBe('Daily Sleep Tracker');
    expect(detail.snapshot.energy).toBe('medium');
  });

  it('Caffeine form dispatches submit with the store snapshot', () => {
    store.set('product', 'Coffee');
    store.set('mg_estimated', '150');
    const { target, instance } = mount(CaptureForm, {
      store,
      fileClassReader: createCaffeineReader(),
      fileClassName: 'Caffeine Log',
      tag: '#type/caffeine-log',
    });
    /** @type {any} */
    let detail = null;
    instance.$on('submit', (e) => { detail = e.detail; });

    target.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));

    expect(detail).not.toBeNull();
    expect(detail.fileClassName).toBe('Caffeine Log');
    expect(detail.snapshot.product).toBe('Coffee');
    expect(detail.snapshot.mg_estimated).toBe('150');
  });

  it('STILL renders Cannabis pickers for Cannabis Dose Log', () => {
    const { target } = mount(CaptureForm, {
      store,
      fileClassReader: createCannabisReader(),
      fileClassName: 'Cannabis Dose Log',
      tag: '#type/cannabis-dose-log',
      recentDoses: [{ label: 'Dose 1', product: 'SOMAÍ T10:C10' }],
    });
    expect(target.querySelector('.load-origin-picker')).not.toBeNull();
    // RecentDosePickerField is hidden by default (session_role not set to top-up/re-vape)
    // but the component IS mounted in the DOM tree
  });

  it('sources cannabis select options from FileClassReader metadata', () => {
    const { target } = mount(CaptureForm, {
      store,
      fileClassReader: createMetadataBackedCannabisReader(),
      fileClassName: 'Cannabis Dose Log',
      tag: '#type/cannabis-dose-log',
    });

    const fieldOptions = (fieldName) => Array.from(
      target.querySelectorAll(`[data-field-name="${fieldName}"] option`),
    ).map((option) => option.value);

    expect(fieldOptions('product')).toEqual(['Metadata Product A', 'Metadata Product B']);
    expect(fieldOptions('device')).toEqual(['Metadata Device A', 'Metadata Device B']);
    expect(fieldOptions('route')).toEqual(['edible', 'flower', 'oil']);
  });
});

describe('CaptureForm.svelte formConfig system', () => {
  let store;

  beforeEach(() => {
    store = createStore();
  });

  it('applies static defaults on mount', () => {
    mount(CaptureForm, {
      store,
      fileClassReader: {
        fields: () => ({
          mode_field: { id: 'mode_field', name: 'mode', type: 'Select' },
          energy_field: { id: 'energy_field', name: 'energy', type: 'Number' },
        }),
        fieldsOrder: () => ['mode_field', 'energy_field'],
        options: () => [],
        range: () => ({}),
        type: () => null,
      },
      fileClassName: 'State Check',
      tag: '#type/state-check-log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
    });

    expect(store.get('mode')).toBe('Quick state');
    expect(store.get('energy_source')).toBe('logged');
  });

  it('does not overwrite user-set values with defaults', () => {
    store.set('mode', 'Effect check-in');
    mount(CaptureForm, {
      store,
      fileClassReader: {
        fields: () => ({
          mode_field: { id: 'mode_field', name: 'mode', type: 'Select' },
        }),
        fieldsOrder: () => ['mode_field'],
        options: () => [],
        range: () => ({}),
        type: () => null,
      },
      fileClassName: 'State Check',
      tag: '#type/state-check-log',
    });

    expect(store.get('mode')).toBe('Effect check-in');
  });

  it('hides fields based on visibility rules (Quick state mode hides sensations)', () => {
    const { target } = mount(CaptureForm, {
      store,
      fileClassReader: {
        fields: () => ({
          mode_field: { id: 'mode_field', name: 'mode', type: 'Select' },
          sensations_field: { id: 'sensations_field', name: 'sensations', type: 'Multi' },
        }),
        fieldsOrder: () => ['mode_field', 'sensations_field'],
        options: () => [],
        range: () => ({}),
        type: () => null,
      },
      fileClassName: 'State Check',
      tag: '#type/state-check-log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
    });

    // mode defaults to 'Quick state', so sensations should be hidden
    expect(store.get('sensations:visible')).toBe(false);
    // The sensations field wrapper should have the hidden class
    const sensationsRow = target.querySelector('[data-field-name="sensations"]');
    expect(sensationsRow).not.toBeNull();
    expect(sensationsRow.classList.contains('field-hidden')).toBe(true);
  });

  it('shows hidden fields when the driving field changes', async () => {
    const { target } = mount(CaptureForm, {
      store,
      fileClassReader: {
        fields: () => ({
          mode_field: { id: 'mode_field', name: 'mode', type: 'Select' },
          sensations_field: { id: 'sensations_field', name: 'sensations', type: 'Multi' },
          phase_field: { id: 'phase_field', name: 'phase', type: 'Select' },
        }),
        fieldsOrder: () => ['mode_field', 'sensations_field', 'phase_field'],
        options: () => [],
        range: () => ({}),
        type: () => null,
      },
      fileClassName: 'State Check',
      tag: '#type/state-check-log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
    });

    // Initially hidden (mode = Quick state)
    expect(store.get('sensations:visible')).toBe(false);
    expect(store.get('phase:visible')).toBe(false);

    // Change mode to Effect check-in
    store.set('mode', 'Effect check-in');
    await tick();

    // Now visible
    expect(store.get('sensations:visible')).toBe(true);
    expect(store.get('phase:visible')).toBe(true);
  });

  it('applies Cannabis recent-dose defaults through the capture adapter seam', () => {
    const adapter = createCannabisCaptureAdapter({
      fileClassReader: createCannabisReader(),
    });

    adapter.attach(store, {
      recentDoses: [
        { label: 'Test', product: 'SOMAÍ T10:C10', device: 'PAX Mini', sessionRole: 'standalone' },
      ],
    });

    mount(CaptureForm, {
      store,
      fileClassReader: {
        fields: () => ({
          product_field: { id: 'product_field', name: 'product', type: 'Select' },
          device_field: { id: 'device_field', name: 'device', type: 'Select' },
        }),
        fieldsOrder: () => ['product_field', 'device_field'],
        options: () => [],
        range: () => ({}),
        type: () => null,
      },
      fileClassName: 'Cannabis Dose Log',
      tag: '#type/cannabis-dose-log',
      recentDoses: null,
    });

    expect(store.get('product')).toBe('SOMAÍ T10:C10');
    expect(store.get('device')).toBe('PAX Mini');
  });

  it('applies Supplement smart defaults from recentEntries', () => {
    const mockRecentEntries = {
      mostRecent: vi.fn((tag) => {
        if (tag === 'type/supplement-log') {
          return { dayISO: '2026-06-19', fields: { supplement: 'Magnesium', unit: 'tablet' } };
        }
        return null;
      }),
    };

    mount(CaptureForm, {
      store,
      fileClassReader: {
        fields: () => ({
          supplement_field: { id: 'supplement_field', name: 'supplement', type: 'Select' },
          unit_field: { id: 'unit_field', name: 'unit', type: 'Select' },
        }),
        fieldsOrder: () => ['supplement_field', 'unit_field'],
        options: () => [],
        range: () => ({}),
        type: () => null,
      },
      fileClassName: 'Supplement Log',
      tag: '#type/supplement-log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      recentEntries: mockRecentEntries,
    });

    expect(store.get('supplement')).toBe('Magnesium');
    expect(store.get('unit')).toBe('tablet');
  });

  it('does not error when formConfig is absent (generic trackers)', () => {
    mount(CaptureForm, {
      store,
      fileClassReader: {
        fields: () => ({
          test_field: { id: 'test_field', name: 'test', type: 'Input' },
        }),
        fieldsOrder: () => ['test_field'],
        options: () => [],
        range: () => ({}),
        type: () => null,
      },
      fileClassName: 'Custom Tracker',
      tag: '#type/custom',
    });

    // No defaults, no visibility — just renders
    expect(store.get('test')).toBeUndefined();
  });
});

describe('CaptureModal.svelte two-phase controller', () => {
  let store;
  let reader;
  let trackerConfigs;

  beforeEach(() => {
    store = createStore();
    reader = createCannabisReader();
    // Mock trackerConfigs for picker
    trackerConfigs = {
      'type/cannabis-dose-log': { label: 'Cannabis', icon: '🌿', folder: 'Trackers/Cannabis', required: [], active: true, template: '' },
      'type/sleep': { label: 'Sleep', icon: '💤', folder: 'Trackers/Sleep', required: ['restedness'], active: true, template: '' },
      'type/nicotine-log': { label: 'Nicotine', icon: '🚬', folder: 'Trackers/Nicotine', required: ['amount'], active: true, template: '' },
      'type/caffeine-log': { label: 'Caffeine', icon: '☕', folder: 'Trackers/Caffeine', required: ['mg_estimated'], active: true, template: '' },
    };
  });

  it('starts in picker mode (no form) when no fileClassName is passed', () => {
    const { target } = mount(CaptureModal, { store, fileClassReader: reader, trackerConfigs });
    expect(target.querySelector('form')).toBeNull();
    expect(target.querySelectorAll('button[data-tracker-tag]').length).toBe(4);
  });

  it('starts in form mode when a fileClassName is passed', () => {
    const { target } = mount(CaptureModal, {
      store,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
      trackerConfigs,
    });
    expect(target.querySelector('form')).not.toBeNull();
    expect(target.querySelectorAll('button[data-tracker-tag]').length).toBe(0);
  });

  it('transitions picker→form on select and emits { tag, fileClassName }', () => {
    const { target, instance } = mount(CaptureModal, { store, fileClassReader: reader, trackerConfigs });
    /** @type {any} */
    let detail = null;
    instance.$on('select', (e) => { detail = e.detail; });

    target.querySelector('button[data-tracker-tag="type/cannabis-dose-log"]').click();

    expect(detail).toEqual({ tag: 'type/cannabis-dose-log', fileClassName: 'Cannabis Dose Log' });
    expect(target.querySelector('form')).not.toBeNull();
  });

  it('re-dispatches submit and cancel from the form phase', () => {
    const { target, instance } = mount(CaptureModal, {
      store,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
      trackerConfigs,
    });
    let submitted = false;
    let cancelled = false;
    instance.$on('submit', () => { submitted = true; });
    instance.$on('cancel', () => { cancelled = true; });

    target.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    expect(submitted).toBe(true);

    Array.from(target.querySelectorAll('button')).find((b) => b.type === 'button').click();
    expect(cancelled).toBe(true);
  });

  it('re-dispatches cancel from the picker phase', () => {
    const { target, instance } = mount(CaptureModal, { store, fileClassReader: reader, trackerConfigs });
    let cancelled = false;
    instance.$on('cancel', () => { cancelled = true; });

    target.querySelector('.tracker-picker-cancel').click();
    expect(cancelled).toBe(true);
  });
});
