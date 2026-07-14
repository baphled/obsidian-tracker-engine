// @ts-check
import { describe, it, expect } from 'vitest';
import { createText } from '../../../../src/plugin/capture/fields/textField.js';
import { createStore } from '../../../../src/plugin/capture/reactive.js';

describe('createText', () => {
  it('renders a div.tracker-field with label and text input', () => {
    const store = createStore();
    const { el } = createText(
      { name: 'strain', label: 'Strain', type: 'Input' },
      store,
    );

    expect(el.className).toBe('tracker-field');
    const input = el.querySelector('input[type="text"]');
    expect(input).not.toBeNull();
    const label = el.querySelector('label');
    expect(label?.textContent).toBe('Strain');
  });

  it('binds input events to the store', () => {
    const store = createStore();
    const { el } = createText(
      { name: 'strain', label: 'Strain', type: 'Input' },
      store,
    );

    const input = el.querySelector('input');
    input.value = 'Sour Diesel';
    input.dispatchEvent(new Event('input'));

    expect(store.get('strain')).toBe('Sour Diesel');
  });

  it('initialises the value from the store default', () => {
    const store = createStore({ strain: 'OG Kush' });
    const { el } = createText(
      { name: 'strain', label: 'Strain', type: 'Input', default: 'OG Kush' },
      store,
    );

    const input = el.querySelector('input');
    expect(input.value).toBe('OG Kush');
  });

  it('associates label and input via for/id for accessibility', () => {
    const store = createStore();
    const { el } = createText(
      { name: 'note', label: 'Note', type: 'Input' },
      store,
    );

    const label = el.querySelector('label');
    const input = el.querySelector('input');
    expect(label?.getAttribute('for')).toBe(input?.getAttribute('id'));
  });

  it('unsubscribe cleans up the event listener', () => {
    const store = createStore();
    const { el, unsubscribe } = createText(
      { name: 'strain', label: 'Strain', type: 'Input' },
      store,
    );

    unsubscribe();

    const input = el.querySelector('input');
    input.value = 'test';
    input.dispatchEvent(new Event('input'));

    expect(store.get('strain')).toBeUndefined();
  });
});
