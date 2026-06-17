// @ts-check
import { describe, it, expect } from 'vitest';
import { PickerRegistry } from '../../src/plugin/PickerRegistry.js';

/** @returns {Function} a no-op picker function for testing */
function noopPicker() {
  return () => {};
}

describe('PickerRegistry', () => {
  describe('register + get round-trip (happy path)', () => {
    it('registers a picker and retrieves it', () => {
      const registry = new PickerRegistry();
      const fn = noopPicker();
      registry.register('test-picker', fn);
      expect(registry.get('test-picker')).toBe(fn);
    });
  });

  describe('multiple registrations', () => {
    it('stores multiple pickers independently', () => {
      const registry = new PickerRegistry();
      const fn1 = noopPicker();
      const fn2 = noopPicker();
      registry.register('picker-a', fn1);
      registry.register('picker-b', fn2);
      expect(registry.get('picker-a')).toBe(fn1);
      expect(registry.get('picker-b')).toBe(fn2);
    });
  });

  describe('duplicate register throws "already registered"', () => {
    it('throws when registering an id that already exists', () => {
      const registry = new PickerRegistry();
      registry.register('dupe', noopPicker());
      expect(() => registry.register('dupe', noopPicker()))
        .toThrow('already registered');
    });
  });

  describe('get unregistered returns undefined', () => {
    it('returns undefined for an id that was never registered', () => {
      const registry = new PickerRegistry();
      expect(registry.get('nonexistent')).toBeUndefined();
    });
  });

  describe('has', () => {
    it('returns true for a registered id', () => {
      const registry = new PickerRegistry();
      registry.register('exists', noopPicker());
      expect(registry.has('exists')).toBe(true);
    });

    it('returns false for an unregistered id', () => {
      const registry = new PickerRegistry();
      expect(registry.has('missing')).toBe(false);
    });
  });

  describe('unregister', () => {
    it('removes a registered picker', () => {
      const registry = new PickerRegistry();
      registry.register('temp', noopPicker());
      expect(registry.has('temp')).toBe(true);
      registry.unregister('temp');
      expect(registry.has('temp')).toBe(false);
      expect(registry.get('temp')).toBeUndefined();
    });

    it('is a no-op when id is not registered (does not throw)', () => {
      const registry = new PickerRegistry();
      expect(() => registry.unregister('ghost')).not.toThrow();
    });
  });

  describe('list', () => {
    it('returns all registered IDs', () => {
      const registry = new PickerRegistry();
      registry.register('alpha', noopPicker());
      registry.register('beta', noopPicker());
      registry.register('gamma', noopPicker());
      const ids = registry.list();
      expect(ids).toHaveLength(3);
      expect(ids).toContain('alpha');
      expect(ids).toContain('beta');
      expect(ids).toContain('gamma');
    });

    it('returns empty array for a fresh registry', () => {
      const registry = new PickerRegistry();
      expect(registry.list()).toEqual([]);
    });

    it('reflects unregistrations', () => {
      const registry = new PickerRegistry();
      registry.register('a', noopPicker());
      registry.register('b', noopPicker());
      registry.unregister('a');
      expect(registry.list()).toEqual(['b']);
    });
  });

  describe('register validation — invalid id', () => {
    const invalidIds = [
      { value: '', label: 'empty string' },
      { value: 42, label: 'number' },
      { value: null, label: 'null' },
      { value: undefined, label: 'undefined' },
      { value: true, label: 'boolean' },
      { value: {}, label: 'object' },
    ];

    it.each(invalidIds)('throws for $label id', ({ value }) => {
      const registry = new PickerRegistry();
      expect(() => registry.register(value, noopPicker())).toThrow();
    });

    it('throws a descriptive error mentioning "id" for empty string', () => {
      const registry = new PickerRegistry();
      expect(() => registry.register('', noopPicker())).toThrow(/id/i);
    });

    it('throws a descriptive error mentioning "string" for non-string id', () => {
      const registry = new PickerRegistry();
      expect(() => registry.register(42, noopPicker())).toThrow(/string/i);
    });
  });

  describe('register validation — invalid fn', () => {
    const invalidFns = [
      { value: 'not-a-fn', label: 'string' },
      { value: 42, label: 'number' },
      { value: null, label: 'null' },
      { value: undefined, label: 'undefined' },
      { value: true, label: 'boolean' },
      { value: {}, label: 'object' },
    ];

    it.each(invalidFns)('throws for $label fn', ({ value }) => {
      const registry = new PickerRegistry();
      expect(() => registry.register('valid-id', value)).toThrow();
    });

    it('throws a descriptive error mentioning "function"', () => {
      const registry = new PickerRegistry();
      expect(() => registry.register('valid-id', 'not-a-fn')).toThrow(/function/i);
    });
  });
});
