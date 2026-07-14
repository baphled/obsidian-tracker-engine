// @ts-check
import { describe, it, expect, vi } from 'vitest';
import { createStore } from '../../../src/plugin/capture/reactive.js';

describe('createStore', () => {
  it('returns the initial value for a known key', () => {
    const store = createStore({ colour: 'red', count: 3 });
    expect(store.get('colour')).toBe('red');
    expect(store.get('count')).toBe(3);
  });

  it('returns undefined for an unknown key', () => {
    const store = createStore({ colour: 'red' });
    expect(store.get('missing')).toBeUndefined();
  });

  it('defaults to an empty object when no initial state is given', () => {
    const store = createStore();
    expect(store.get('anything')).toBeUndefined();
  });

  it('stores a value via set and retrieves it via get', () => {
    const store = createStore();
    store.set('flavour', 'mint');
    expect(store.get('flavour')).toBe('mint');
  });

  it('notifies subscribers when a value changes', () => {
    const store = createStore({ count: 0 });
    const spy = vi.fn();
    store.subscribe('count', spy);

    store.set('count', 5);

    expect(spy).toHaveBeenCalledOnce();
    expect(spy).toHaveBeenCalledWith(5, 'count');
  });

  it('does NOT notify when the value is unchanged (referential equality)', () => {
    const store = createStore({ label: 'same' });
    const spy = vi.fn();
    store.subscribe('label', spy);

    store.set('label', 'same');

    expect(spy).not.toHaveBeenCalled();
  });

  it('does NOT notify other keys when one key changes', () => {
    const store = createStore({ a: 1, b: 2 });
    const spyA = vi.fn();
    const spyB = vi.fn();
    store.subscribe('a', spyA);
    store.subscribe('b', spyB);

    store.set('a', 99);

    expect(spyA).toHaveBeenCalledOnce();
    expect(spyB).not.toHaveBeenCalled();
  });

  it('supports multiple subscribers for the same key', () => {
    const store = createStore({ x: 0 });
    const spy1 = vi.fn();
    const spy2 = vi.fn();
    store.subscribe('x', spy1);
    store.subscribe('x', spy2);

    store.set('x', 1);

    expect(spy1).toHaveBeenCalledWith(1, 'x');
    expect(spy2).toHaveBeenCalledWith(1, 'x');
  });

  it('returns an unsubscribe function that stops further notifications', () => {
    const store = createStore({ val: 'init' });
    const spy = vi.fn();
    const unsubscribe = store.subscribe('val', spy);

    store.set('val', 'first');
    unsubscribe();
    store.set('val', 'second');

    expect(spy).toHaveBeenCalledOnce();
    expect(spy).toHaveBeenCalledWith('first', 'val');
  });

  it('snapshot returns a shallow copy of the current state', () => {
    const store = createStore({ a: 1, b: 2 });
    const snap = store.snapshot();

    expect(snap).toEqual({ a: 1, b: 2 });

    // Mutating the snapshot must not affect the store
    snap.a = 999;
    expect(store.get('a')).toBe(1);
  });

  it('snapshot reflects updates made via set', () => {
    const store = createStore({ a: 1 });
    store.set('a', 42);
    store.set('new', 'value');

    expect(store.snapshot()).toEqual({ a: 42, new: 'value' });
  });

  it('does not mutate the initial state object passed to the constructor', () => {
    const initial = { count: 0 };
    const store = createStore(initial);

    store.set('count', 5);

    expect(initial.count).toBe(0);
  });
});
