// @ts-check
import { describe, it, expect } from 'vitest';
import { createBoolean } from '../../../../src/plugin/capture/fields/booleanField.js';
import { createStore } from '../../../../src/plugin/capture/reactive.js';

describe('createBoolean', () => {
  it('renders a div.tracker-field with label and checkbox input', () => {
    const store = createStore();
    const { el } = createBoolean(
      { name: 'with_food', label: 'With Food', type: 'Boolean' },
      store,
    );

    expect(el.className).toBe('tracker-field');
    const input = el.querySelector('input[type="checkbox"]');
    expect(input).not.toBeNull();
    const label = el.querySelector('label');
    expect(label?.textContent).toBe('With Food');
  });

  it('binds change events to the store as a boolean', () => {
    const store = createStore();
    const { el } = createBoolean(
      { name: 'with_food', label: 'With Food', type: 'Boolean' },
      store,
    );

    const input = el.querySelector('input');
    input.checked = true;
    input.dispatchEvent(new Event('change'));

    expect(store.get('with_food')).toBe(true);
  });

  it('initialises the checked state from the store default', () => {
    const store = createStore({ with_food: true });
    const { el } = createBoolean(
      { name: 'with_food', label: 'With Food', type: 'Boolean', default: true },
      store,
    );

    const input = el.querySelector('input');
    expect(input.checked).toBe(true);
  });

  it('associates label and input via for/id for accessibility', () => {
    const store = createStore();
    const { el } = createBoolean(
      { name: 'flag', label: 'Flag', type: 'Boolean' },
      store,
    );

    const label = el.querySelector('label');
    const input = el.querySelector('input');
    expect(label?.getAttribute('for')).toBe(input?.getAttribute('id'));
  });

  it('unsubscribe cleans up the event listener', () => {
    const store = createStore();
    const { el, unsubscribe } = createBoolean(
      { name: 'flag', label: 'Flag', type: 'Boolean' },
      store,
    );

    unsubscribe();

    const input = el.querySelector('input');
    input.checked = true;
    input.dispatchEvent(new Event('change'));

    expect(store.get('flag')).toBeUndefined();
  });
});
