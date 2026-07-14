// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createStore } from '../../../src/plugin/capture/reactive.js';
import { attachOverrides } from '../../../src/plugin/capture/OverrideBridge.js';

describe('attachOverrides', () => {
  /** @type {ReturnType<typeof createStore>} */
  let store;

  beforeEach(() => {
    store = createStore();
  });

  // ── Safety / no-op cases ────────────────────────────────────────────────

  it('returns a no-op detach for null config', () => {
    const detach = attachOverrides(store, null, {});
    expect(typeof detach).toBe('function');
    expect(() => detach()).not.toThrow();
  });

  it('returns a no-op detach for undefined config', () => {
    const detach = attachOverrides(store, undefined, {});
    expect(typeof detach).toBe('function');
    expect(() => detach()).not.toThrow();
  });

  it('returns a no-op detach for empty config object', () => {
    const detach = attachOverrides(store, {}, {});
    expect(typeof detach).toBe('function');
    expect(() => detach()).not.toThrow();
  });

  it('skips entries whose config is not an object', () => {
    const detach = attachOverrides(store, { bad: null, alsoBad: 'string' }, {});
    expect(typeof detach).toBe('function');
    expect(() => detach()).not.toThrow();
  });

  it('ignores unknown pattern names gracefully', () => {
    const detach = attachOverrides(
      store,
      { field: { pattern: 'not-a-real-pattern' } },
      {},
    );
    expect(typeof detach).toBe('function');
    expect(() => detach()).not.toThrow();
  });

  // ── derived-default pattern ─────────────────────────────────────────────

  it('fills empty target when a single source changes (derived-default)', () => {
    const deriveFns = { double: (v) => Number(v) * 2 };
    attachOverrides(store, {
      target_field: { pattern: 'derived-default', derive: 'double', source: 'src' },
    }, deriveFns);

    store.set('src', '21');

    expect(store.get('target_field')).toBe('42');
  });

  it('skips filling when the target already has a value (derived-default)', () => {
    const deriveFns = { double: (v) => Number(v) * 2 };
    store.set('target_field', '99');
    attachOverrides(store, {
      target_field: { pattern: 'derived-default', derive: 'double', source: 'src' },
    }, deriveFns);

    store.set('src', '21');

    expect(store.get('target_field')).toBe('99');
  });

  it('builds an object from multiple sources (derived-default, array source)', () => {
    const deriveFns = {
      sum: (vals) => String(Number(vals.a) + Number(vals.b)),
    };
    attachOverrides(store, {
      total: { pattern: 'derived-default', derive: 'sum', source: ['a', 'b'] },
    }, deriveFns);

    store.set('a', '10');
    store.set('b', '5');

    expect(store.get('total')).toBe('15');
  });

  it('is a no-op when the derive function is missing (derived-default)', () => {
    attachOverrides(store, {
      target_field: { pattern: 'derived-default', derive: 'nonexistent', source: 'src' },
    }, {});

    store.set('src', '21');

    expect(store.get('target_field')).toBeUndefined();
  });

  it('does not set target when derive returns null (derived-default)', () => {
    const deriveFns = { maybe: () => null };
    attachOverrides(store, {
      target_field: { pattern: 'derived-default', derive: 'maybe', source: 'src' },
    }, deriveFns);

    store.set('src', '1');

    expect(store.get('target_field')).toBeUndefined();
  });

  it('re-fills target after it is cleared back to empty (derived-default)', () => {
    const deriveFns = { echo: (v) => v };
    attachOverrides(store, {
      target_field: { pattern: 'derived-default', derive: 'echo', source: 'src' },
    }, deriveFns);

    store.set('src', 'hello');
    expect(store.get('target_field')).toBe('hello');

    // User clears the field
    store.set('target_field', '');
    // Source changes again — should re-fill
    store.set('src', 'world');
    expect(store.get('target_field')).toBe('world');
  });

  // ── re-derive pattern ───────────────────────────────────────────────────

  it('recomputes target when a sibling changes (re-derive)', () => {
    const computeFn = vi.fn((vals) => String(Number(vals.x) + Number(vals.y)));
    const deriveFns = { computeTotal: computeFn };
    attachOverrides(store, {
      x: { pattern: 're-derive', compute: 'computeTotal', siblings: ['x', 'y'], target: 'result' },
    }, deriveFns);

    store.set('x', '3');
    store.set('y', '4');

    expect(store.get('result')).toBe('7');
  });

  it('all siblings trigger recompute (re-derive, multiple siblings)', () => {
    const deriveFns = {
      product: (vals) => String(Number(vals.a) * Number(vals.b) * Number(vals.c)),
    };
    attachOverrides(store, {
      a: { pattern: 're-derive', compute: 'product', siblings: ['a', 'b', 'c'], target: 'prod' },
    }, deriveFns);

    store.set('a', '2');
    store.set('b', '3');
    store.set('c', '4');

    expect(store.get('prod')).toBe('24');
  });

  it('is a no-op when the compute function is missing (re-derive)', () => {
    attachOverrides(store, {
      a: { pattern: 're-derive', compute: 'nonexistent', siblings: ['a'], target: 'result' },
    }, {});

    store.set('a', '5');

    expect(store.get('result')).toBeUndefined();
  });

  it('is a no-op when target is missing (re-derive)', () => {
    const deriveFns = { compute: () => '42' };
    const detach = attachOverrides(store, {
      a: { pattern: 're-derive', compute: 'compute', siblings: ['a'] },
    }, deriveFns);

    expect(typeof detach).toBe('function');
    store.set('a', '5');
    expect(store.get('result')).toBeUndefined();
  });

  // ── Detach ──────────────────────────────────────────────────────────────

  it('detach stops all derived-default subscriptions', () => {
    const deriveFns = { double: (v) => Number(v) * 2 };
    const detach = attachOverrides(store, {
      target_field: { pattern: 'derived-default', derive: 'double', source: 'src' },
    }, deriveFns);

    detach();

    store.set('src', '21');
    expect(store.get('target_field')).toBeUndefined();
  });

  it('detach stops all re-derive subscriptions', () => {
    const deriveFns = { compute: (vals) => String(vals.a) };
    const detach = attachOverrides(store, {
      a: { pattern: 're-derive', compute: 'compute', siblings: ['a'], target: 'result' },
    }, deriveFns);

    detach();

    store.set('a', 'hello');
    expect(store.get('result')).toBeUndefined();
  });

  // ── Multiple patterns together ──────────────────────────────────────────

  it('attaches both derived-default and re-derive patterns simultaneously', () => {
    const deriveFns = {
      double: (v) => Number(v) * 2,
      add: (vals) => String(Number(vals.x) + Number(vals.y)),
    };
    attachOverrides(store, {
      derived_target: { pattern: 'derived-default', derive: 'double', source: 'src' },
      x: { pattern: 're-derive', compute: 'add', siblings: ['x', 'y'], target: 'sum' },
    }, deriveFns);

    store.set('src', '10');
    expect(store.get('derived_target')).toBe('20');

    store.set('x', '3');
    store.set('y', '4');
    expect(store.get('sum')).toBe('7');
  });
});
