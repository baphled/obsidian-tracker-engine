// @ts-check
import { describe, it, expect, vi } from 'vitest';
import { createSelect } from '../../../../src/plugin/capture/fields/selectField.js';
import { createStore } from '../../../../src/plugin/capture/reactive.js';

describe('createSelect', () => {
  it('renders a div.tracker-field containing a label and select', () => {
    const store = createStore();
    const { el } = createSelect(
      { name: 'product', label: 'Product', type: 'Select', options: ['A', 'B'] },
      store,
    );

    expect(el.className).toBe('tracker-field');
    const select = el.querySelector('select');
    expect(select).not.toBeNull();
    const label = el.querySelector('label');
    expect(label).not.toBeNull();
    expect(label?.textContent).toBe('Product');
  });

  it('populates option elements from descriptor.options', () => {
    const store = createStore();
    const { el } = createSelect(
      { name: 'route', label: 'Route', type: 'Select', options: ['flower', 'oil'] },
      store,
    );

    const opts = el.querySelectorAll('select option');
    expect(opts.length).toBe(2);
    expect(opts[0].value).toBe('flower');
    expect(opts[1].value).toBe('oil');
  });

  it('associates the label with the select via for/id for accessibility', () => {
    const store = createStore();
    const { el } = createSelect(
      { name: 'device', label: 'Device', type: 'Select', options: ['PAX'] },
      store,
    );

    const label = el.querySelector('label');
    const select = el.querySelector('select');
    expect(label?.getAttribute('for')).toBe(select?.getAttribute('id'));
  });

  it('binds change events to the store on selection', () => {
    const store = createStore();
    const { el } = createSelect(
      { name: 'product', label: 'Product', type: 'Select', options: ['A', 'B'] },
      store,
    );

    const select = el.querySelector('select');
    select.value = 'B';
    select.dispatchEvent(new Event('change'));

    expect(store.get('product')).toBe('B');
  });

  it('initialises the select value from the store default', () => {
    const store = createStore({ product: 'B' });
    const { el } = createSelect(
      { name: 'product', label: 'Product', type: 'Select', options: ['A', 'B'], default: 'B' },
      store,
    );

    const select = el.querySelector('select');
    expect(select.value).toBe('B');
  });

  it('handles empty or missing options gracefully', () => {
    const store = createStore();
    const { el } = createSelect(
      { name: 'empty', label: 'Empty', type: 'Select', options: [] },
      store,
    );

    const opts = el.querySelectorAll('select option');
    expect(opts.length).toBe(0);
  });

  it('unsubscribe removes store subscription and event listener', () => {
    const store = createStore();
    const optsSpy = vi.fn();
    store.subscribe('product:options', optsSpy);

    const { el, unsubscribe } = createSelect(
      { name: 'product', label: 'Product', type: 'Select', options: ['A'] },
      store,
    );

    unsubscribe();

    const select = el.querySelector('select');
    select.value = 'A';
    select.dispatchEvent(new Event('change'));

    expect(store.get('product')).toBeUndefined();
  });

  it('updates options reactively when the <name>:options key changes', () => {
    const store = createStore({ 'product:options': ['A', 'B'] });
    const { el } = createSelect(
      { name: 'product', label: 'Product', type: 'Select', options: ['A', 'B'] },
      store,
    );

    store.set('product:options', ['X', 'Y', 'Z']);

    const opts = el.querySelectorAll('select option');
    expect(opts.length).toBe(3);
    expect(opts[0].value).toBe('X');
    expect(opts[2].value).toBe('Z');
  });
});
