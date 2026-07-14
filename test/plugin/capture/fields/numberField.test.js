// @ts-check
import { describe, it, expect } from 'vitest';
import { createNumber } from '../../../../src/plugin/capture/fields/numberField.js';
import { createStore } from '../../../../src/plugin/capture/reactive.js';

describe('createNumber', () => {
  it('renders a div.tracker-field with label and number input', () => {
    const store = createStore();
    const { el } = createNumber(
      { name: 'amount', label: 'Amount', type: 'Number', range: { min: 0, max: 100, step: 0.5 } },
      store,
    );

    expect(el.className).toBe('tracker-field');
    const input = el.querySelector('input[type="number"]');
    expect(input).not.toBeNull();
    const label = el.querySelector('label');
    expect(label?.textContent).toBe('Amount');
  });

  it('sets min, max, and step attributes from descriptor.range', () => {
    const store = createStore();
    const { el } = createNumber(
      { name: 'amount', label: 'Amount', type: 'Number', range: { min: 0, max: 100, step: 0.5 } },
      store,
    );

    const input = el.querySelector('input');
    expect(input.getAttribute('min')).toBe('0');
    expect(input.getAttribute('max')).toBe('100');
    expect(input.getAttribute('step')).toBe('0.5');
  });

  it('binds input events to the store', () => {
    const store = createStore();
    const { el } = createNumber(
      { name: 'amount', label: 'Amount', type: 'Number', range: {} },
      store,
    );

    const input = el.querySelector('input');
    input.value = '42';
    input.dispatchEvent(new Event('input'));

    expect(store.get('amount')).toBe('42');
  });

  it('initialises the value from the store default', () => {
    const store = createStore({ amount: '10' });
    const { el } = createNumber(
      { name: 'amount', label: 'Amount', type: 'Number', range: {}, default: '10' },
      store,
    );

    const input = el.querySelector('input');
    expect(input.value).toBe('10');
  });

  it('associates label and input via for/id for accessibility', () => {
    const store = createStore();
    const { el } = createNumber(
      { name: 'score', label: 'Score', type: 'Number', range: {} },
      store,
    );

    const label = el.querySelector('label');
    const input = el.querySelector('input');
    expect(label?.getAttribute('for')).toBe(input?.getAttribute('id'));
  });

  it('unsubscribe cleans up the event listener', () => {
    const store = createStore();
    const { el, unsubscribe } = createNumber(
      { name: 'amount', label: 'Amount', type: 'Number', range: {} },
      store,
    );

    unsubscribe();

    const input = el.querySelector('input');
    input.value = '99';
    input.dispatchEvent(new Event('input'));

    expect(store.get('amount')).toBeUndefined();
  });

  it('handles missing range gracefully', () => {
    const store = createStore();
    const { el } = createNumber(
      { name: 'count', label: 'Count', type: 'Number' },
      store,
    );

    const input = el.querySelector('input');
    expect(input.getAttribute('min')).toBeNull();
    expect(input.getAttribute('max')).toBeNull();
  });
});
