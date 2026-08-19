// @ts-check
import { describe, it, expect } from 'vitest';
import { buildTemplates, TEMPLATES } from '../../../src/plugin/capture/TemplateBuilder.js';
import { PERSONAL_TRACKER_DEFINITIONS } from '../../../src/plugin/capture/personal-tracker-definitions.js';
import { createMultiSelectField } from '../../../src/plugin/capture/fields/multiSelectField.js';

/**
 * T1.2 — add `restoration` (multi-select) to the State Check hub.
 *
 * Restoration is its own concept and must NEVER be merged with `energy`
 * (hard user constraint, 2026-08-19). restoration_impact is dropped (≤6 fields).
 */
const RESTORATION_OPTIONS = ['sleep', 'rest', 'movement', 'social', 'solitude', 'nature', 'hobby', 'none'];

const RESTORATION_FIELD = {
  name: 'restoration',
  label: 'Restoration',
  type: 'Multi',
  inputType: 'multiSelect',
  options: RESTORATION_OPTIONS,
};

describe('T1.2 State Check restoration multi-select field', () => {
  it('seed config defines restoration as a Multi quick-pick field', () => {
    const cfg = PERSONAL_TRACKER_DEFINITIONS['type/state-check-log'];
    const field = (cfg.fallbackFields || []).find((f) => f.name === 'restoration');
    expect(field).toBeDefined();
    expect(field.type).toBe('Multi');
    expect(field.inputType).toBe('multiSelect');
    expect(field.options).toEqual(RESTORATION_OPTIONS);
  });

  it('hardcoded TEMPLATES State Check includes the restoration field (dual-write)', () => {
    const field = (TEMPLATES['State Check'].fallbackFields || []).find((f) => f.name === 'restoration');
    expect(field).toEqual(RESTORATION_FIELD);
  });

  it('buildTemplates output matches the hardcoded restoration field', () => {
    const generated = buildTemplates(PERSONAL_TRACKER_DEFINITIONS)['State Check'];
    const field = (generated.fallbackFields || []).find((f) => f.name === 'restoration');
    expect(field).toEqual(RESTORATION_FIELD);
  });

  it('restoration is never nested under or aliased to energy', () => {
    const names = (TEMPLATES['State Check'].fallbackFields || []).map((f) => f.name);
    expect(names).toContain('restoration');
    expect(names).not.toContain('energy_restoration');
    expect(names).not.toContain('restored_energy');
    // no restoration_impact — dropped to stay ≤6 fields
    expect(names).not.toContain('restoration_impact');
  });

  it('hub keeps ≤6 quick-pick fields', () => {
    const cfg = PERSONAL_TRACKER_DEFINITIONS['type/state-check-log'];
    expect((cfg.fallbackFields || []).length).toBeLessThanOrEqual(6);
  });
});

describe('createMultiSelectField', () => {
  const makeStore = (initial = []) => {
    const values = { restoration: [...initial] };
    const listeners = new Map();
    return {
      get: (k) => values[k],
      set: (k, v) => { values[k] = v; (listeners.get(k) || []).forEach((fn) => fn(v, k)); },
      subscribe: (k, fn) => {
        if (!listeners.has(k)) listeners.set(k, []);
        listeners.get(k).push(fn);
        return () => {
          listeners.set(k, listeners.get(k).filter((f) => f !== fn));
        };
      },
    };
  };

  it('renders one toggleable chip per option with aria-pressed state', () => {
    const store = makeStore();
    const { el } = createMultiSelectField(RESTORATION_FIELD, store);
    const chips = el.querySelectorAll('button.chip');
    expect(chips.length).toBe(RESTORATION_OPTIONS.length);
    expect(chips[0].getAttribute('aria-pressed')).toBe('false');
  });

  it('toggling a chip updates the store array and aria-pressed', () => {
    const store = makeStore();
    const { el } = createMultiSelectField(RESTORATION_FIELD, store);
    const sleepChip = [...el.querySelectorAll('button.chip')].find((c) => c.textContent === 'sleep');
    sleepChip.click();
    expect(store.get('restoration')).toEqual(['sleep']);
    expect(sleepChip.getAttribute('aria-pressed')).toBe('true');

    sleepChip.click();
    expect(store.get('restoration')).toEqual([]);
    expect(sleepChip.getAttribute('aria-pressed')).toBe('false');
  });

  it('multiple selections accumulate in the store array', () => {
    const store = makeStore();
    const { el } = createMultiSelectField(RESTORATION_FIELD, store);
    const pick = (label) => [...el.querySelectorAll('button.chip')].find((c) => c.textContent === label).click();
    pick('nature'); pick('solitude');
    expect(store.get('restoration')).toEqual(['nature', 'solitude']);
  });

  it('pre-selects chips from the stored initial value', () => {
    const store = makeStore(['rest']);
    const { el } = createMultiSelectField(RESTORATION_FIELD, store);
    const restChip = [...el.querySelectorAll('button.chip')].find((c) => c.textContent === 'rest');
    expect(restChip.getAttribute('aria-pressed')).toBe('true');
  });

  it('unsubscribe removes listeners', () => {
    const store = makeStore();
    const { el, unsubscribe } = createMultiSelectField(RESTORATION_FIELD, store);
    unsubscribe();
    const chip = el.querySelectorAll('button.chip')[0];
    chip.click();
    // store untouched after unmount
    expect(store.get('restoration')).toEqual([]);
  });
});
