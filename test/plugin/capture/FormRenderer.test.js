// @ts-check
import { describe, it, expect, vi } from 'vitest';
import { FormRenderer } from '../../../src/plugin/capture/FormRenderer.js';
import { createStore } from '../../../src/plugin/capture/reactive.js';

describe('FormRenderer', () => {
  it('dispatches Select type to createSelect', () => {
    const renderer = new FormRenderer();
    const container = document.createElement('div');
    const store = createStore();
    const descriptors = [
      { name: 'product', label: 'Product', type: 'Select', options: ['A'] },
    ];

    const result = renderer.build(container, descriptors, store);

    expect(container.children.length).toBe(1);
    expect(container.querySelector('select')).not.toBeNull();
    expect(typeof result.unmount).toBe('function');
  });

  it('dispatches Number type to createNumber', () => {
    const renderer = new FormRenderer();
    const container = document.createElement('div');
    const store = createStore();
    const descriptors = [
      { name: 'amount', label: 'Amount', type: 'Number', range: { min: 0, max: 10 } },
    ];

    renderer.build(container, descriptors, store);

    expect(container.querySelector('input[type="number"]')).not.toBeNull();
  });

  it('dispatches Boolean type to createBoolean', () => {
    const renderer = new FormRenderer();
    const container = document.createElement('div');
    const store = createStore();
    const descriptors = [
      { name: 'flag', label: 'Flag', type: 'Boolean' },
    ];

    renderer.build(container, descriptors, store);

    expect(container.querySelector('input[type="checkbox"]')).not.toBeNull();
  });

  it('dispatches Input type to createText', () => {
    const renderer = new FormRenderer();
    const container = document.createElement('div');
    const store = createStore();
    const descriptors = [
      { name: 'note', label: 'Note', type: 'Input' },
    ];

    renderer.build(container, descriptors, store);

    expect(container.querySelector('input[type="text"]')).not.toBeNull();
  });

  it('dispatches Multi type to createSelect', () => {
    const renderer = new FormRenderer();
    const container = document.createElement('div');
    const store = createStore();
    const descriptors = [
      { name: 'tags', label: 'Tags', type: 'Multi', options: ['x', 'y'] },
    ];

    renderer.build(container, descriptors, store);

    expect(container.querySelector('select')).not.toBeNull();
  });

  it('falls back to text for unknown types with a console.warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const renderer = new FormRenderer();
    const container = document.createElement('div');
    const store = createStore();
    const descriptors = [
      { name: 'odd', label: 'Odd', type: 'File' },
    ];

    renderer.build(container, descriptors, store);

    expect(container.querySelector('input[type="text"]')).not.toBeNull();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('appends all field elements to the container', () => {
    const renderer = new FormRenderer();
    const container = document.createElement('div');
    const store = createStore();
    const descriptors = [
      { name: 'a', label: 'A', type: 'Input' },
      { name: 'b', label: 'B', type: 'Number', range: {} },
      { name: 'c', label: 'C', type: 'Boolean' },
    ];

    renderer.build(container, descriptors, store);

    expect(container.querySelectorAll('.tracker-field').length).toBe(3);
  });

  it('clears the container before building', () => {
    const renderer = new FormRenderer();
    const container = document.createElement('div');
    container.innerHTML = '<p>old</p>';
    const store = createStore();

    renderer.build(container, [{ name: 'a', label: 'A', type: 'Input' }], store);

    expect(container.querySelector('p')).toBeNull();
  });

  it('unmount calls unsubscribe on all fields', () => {
    const renderer = new FormRenderer();
    const container = document.createElement('div');
    const store = createStore();
    const descriptors = [
      { name: 'a', label: 'A', type: 'Input' },
      { name: 'b', label: 'B', type: 'Boolean' },
    ];

    const { unmount } = renderer.build(container, descriptors, store);

    expect(() => unmount()).not.toThrow();

    const input = container.querySelector('input');
    input.value = 'test';
    input.dispatchEvent(new Event('input'));

    expect(store.get('a')).toBeUndefined();
  });

  it('returns unmount function for clean teardown', () => {
    const renderer = new FormRenderer();
    const container = document.createElement('div');
    const store = createStore();

    const result = renderer.build(container, [{ name: 'x', label: 'X', type: 'Input' }], store);

    expect(typeof result.unmount).toBe('function');
  });

  describe('conditional field visibility', () => {
    it('hides a field when store sets <name>:visible to false', () => {
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'route', label: 'Route', type: 'Input' },
      ];

      renderer.build(container, descriptors, store);

      const fieldEl = container.querySelector('.tracker-field');
      expect(fieldEl.hidden).toBe(false);

      store.set('route:visible', false);
      expect(fieldEl.hidden).toBe(true);
    });

    it('shows a field when store sets <name>:visible to true', () => {
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'draws', label: 'Draws', type: 'Number' },
      ];

      renderer.build(container, descriptors, store);

      const fieldEl = container.querySelector('.tracker-field');
      store.set('draws:visible', false);
      expect(fieldEl.hidden).toBe(true);

      store.set('draws:visible', true);
      expect(fieldEl.hidden).toBe(false);
    });

    it('keeps a field visible by default when no visibility key is set', () => {
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'amount', label: 'Amount', type: 'Number' },
      ];

      renderer.build(container, descriptors, store);

      const fieldEl = container.querySelector('.tracker-field');
      expect(fieldEl.hidden).toBe(false);
    });

    it('cleans up visibility subscriptions on unmount', () => {
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'temp', label: 'Temp', type: 'Input' },
      ];

      const { unmount } = renderer.build(container, descriptors, store);
      const fieldEl = container.querySelector('.tracker-field');

      unmount();

      // After unmount, changing visibility should not affect the element
      store.set('temp:visible', false);
      expect(fieldEl.hidden).toBe(false);
    });

    it('sets data-field-name attribute on each field wrapper', () => {
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'product', label: 'Product', type: 'Input' },
      ];

      renderer.build(container, descriptors, store);

      const fieldEl = container.querySelector('.tracker-field');
      expect(fieldEl.dataset.fieldName).toBe('product');
    });
  });

  describe('accessibility (aria attributes)', () => {
    it('sets aria-required on required fields', () => {
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'product', label: 'Product', type: 'Input', required: true },
      ];

      renderer.build(container, descriptors, store);

      const fieldEl = container.querySelector('.tracker-field');
      expect(fieldEl.getAttribute('aria-required')).toBe('true');
      const input = container.querySelector('input');
      expect(input?.getAttribute('aria-required')).toBe('true');
    });

    it('does not set aria-required when the field is not required', () => {
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'note', label: 'Note', type: 'Input' },
      ];

      renderer.build(container, descriptors, store);

      const fieldEl = container.querySelector('.tracker-field');
      expect(fieldEl.getAttribute('aria-required')).toBeNull();
    });

    it('sets aria-required on select fields when required', () => {
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'product', label: 'Product', type: 'Select', options: ['A'], required: true },
      ];

      renderer.build(container, descriptors, store);

      const select = container.querySelector('select');
      expect(select?.getAttribute('aria-required')).toBe('true');
    });

    it('sets aria-hidden when a field is hidden via :visible', () => {
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'route', label: 'Route', type: 'Input' },
      ];

      renderer.build(container, descriptors, store);

      const fieldEl = container.querySelector('.tracker-field');
      expect(fieldEl.getAttribute('aria-hidden')).toBeNull();

      store.set('route:visible', false);
      expect(fieldEl.getAttribute('aria-hidden')).toBe('true');
    });

    it('removes aria-hidden when a field becomes visible again', () => {
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'draws', label: 'Draws', type: 'Number' },
      ];

      renderer.build(container, descriptors, store);

      const fieldEl = container.querySelector('.tracker-field');
      store.set('draws:visible', false);
      expect(fieldEl.getAttribute('aria-hidden')).toBe('true');

      store.set('draws:visible', true);
      expect(fieldEl.getAttribute('aria-hidden')).toBe('false');
    });
  });

  describe('inputType opt-in dispatch', () => {
    it("renders a stepper control when inputType is 'stepper'", () => {
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'actual_spoons', label: 'Actual spoons', type: 'Number', inputType: 'stepper', range: { min: 0, max: 12, step: 1 } },
      ];

      renderer.build(container, descriptors, store);

      const fieldEl = container.querySelector('.tracker-field');
      expect(fieldEl.dataset.fieldName).toBe('actual_spoons');
      const buttons = fieldEl.querySelectorAll('button');
      expect(buttons).toHaveLength(2);
      buttons[1].click();
      expect(store.get('actual_spoons')).toBe('1');
    });

    it('keeps the default Number control when inputType is absent', () => {
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'plain', label: 'Plain', type: 'Number', range: { min: 0, max: 10 } },
      ];

      renderer.build(container, descriptors, store);

      const fieldEl = container.querySelector('.tracker-field');
      expect(fieldEl.querySelector('input[type="number"]')).not.toBeNull();
    });

    it('falls back to type dispatch for unknown inputType values', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const renderer = new FormRenderer();
      const container = document.createElement('div');
      const store = createStore();
      const descriptors = [
        { name: 'mystery', label: 'Mystery', type: 'Input', inputType: 'nonexistent' },
      ];

      renderer.build(container, descriptors, store);

      const fieldEl = container.querySelector('.tracker-field');
      expect(fieldEl.querySelector('input')).not.toBeNull();
      warn.mockRestore();
    });
  });
});
