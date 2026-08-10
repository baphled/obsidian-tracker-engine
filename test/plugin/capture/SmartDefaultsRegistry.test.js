// @ts-check
import { describe, it, expect } from 'vitest';
import * as SmartDefaultsRegistry from '../../../src/plugin/capture/SmartDefaultsRegistry.js';

describe('SmartDefaultsRegistry', () => {
  describe('register / get / list / has API', () => {
    it('list() returns the pre-registered default names sorted', () => {
      const names = SmartDefaultsRegistry.list();
      expect(names).toEqual(['cannabisLastDose', 'foodLast', 'supplementLast']);
    });

    it('has() returns true for registered defaults and false for unknown', () => {
      expect(SmartDefaultsRegistry.has('cannabisLastDose')).toBe(true);
      expect(SmartDefaultsRegistry.has('supplementLast')).toBe(true);
      expect(SmartDefaultsRegistry.has('nope')).toBe(false);
    });

    it('get() returns a function for a registered default', () => {
      expect(typeof SmartDefaultsRegistry.get('cannabisLastDose')).toBe('function');
    });

    it('get() throws for an unknown default name', () => {
      expect(() => SmartDefaultsRegistry.get('totally-unknown')).toThrow(/unknown default/);
    });

    it('register() adds a new default that is then retrievable', () => {
      SmartDefaultsRegistry.register('custom-test', () => ({ a: 1 }));
      expect(SmartDefaultsRegistry.has('custom-test')).toBe(true);
      expect(SmartDefaultsRegistry.get('custom-test')(null, null)).toEqual({ a: 1 });
    });

    it('register() throws for a non-function value', () => {
      expect(() => SmartDefaultsRegistry.register('bad', /** @type {any} */ ('not a fn'))).toThrow(/fn must be a function/);
    });

    it('register() throws for an empty name', () => {
      expect(() => SmartDefaultsRegistry.register('', () => ({}))).toThrow(/name must be a non-empty string/);
    });

    it('register() overwrites an existing default', () => {
      SmartDefaultsRegistry.register('overwrite-me', () => ({ first: true }));
      SmartDefaultsRegistry.register('overwrite-me', () => ({ second: true }));
      expect(SmartDefaultsRegistry.get('overwrite-me')(null, null)).toEqual({ second: true });
    });
  });

  describe('resolve', () => {
    it('resolves a string name to the registered function', () => {
      const fn = SmartDefaultsRegistry.resolve('cannabisLastDose');
      expect(typeof fn).toBe('function');
    });

    it('passes through an inline function unchanged', () => {
      const inline = () => ({ inline: true });
      expect(SmartDefaultsRegistry.resolve(inline)).toBe(inline);
    });

    it('returns undefined for falsy values', () => {
      expect(SmartDefaultsRegistry.resolve(undefined)).toBeUndefined();
      expect(SmartDefaultsRegistry.resolve(null)).toBeUndefined();
      expect(SmartDefaultsRegistry.resolve('')).toBeUndefined();
    });

    it('throws for an unknown string name', () => {
      expect(() => SmartDefaultsRegistry.resolve('does-not-exist')).toThrow(/unknown default/);
    });
  });

  describe('pre-registered cannabisLastDose', () => {
    it('returns product and device from the last cannabis entry', () => {
      const fn = SmartDefaultsRegistry.get('cannabisLastDose');
      const recentEntries = {
        mostRecent: () => ({ dayISO: '2026-08-09', fields: { product: 'Bedrocan', device: 'Mighty+' } }),
      };
      expect(fn(null, recentEntries)).toEqual({ product: 'Bedrocan', device: 'Mighty+' });
    });

    it('returns empty object when no last entry', () => {
      const fn = SmartDefaultsRegistry.get('cannabisLastDose');
      expect(fn(null, { mostRecent: () => null })).toEqual({});
    });

    it('returns empty object when recentEntries is null', () => {
      const fn = SmartDefaultsRegistry.get('cannabisLastDose');
      expect(fn(null, null)).toEqual({});
    });
  });

  describe('pre-registered supplementLast', () => {
    it('returns supplement and unit from the last supplement entry', () => {
      const fn = SmartDefaultsRegistry.get('supplementLast');
      const recentEntries = {
        mostRecent: () => ({ dayISO: '2026-08-09', fields: { supplement: 'Magnesium', unit: 'tablet' } }),
      };
      expect(fn(null, recentEntries)).toEqual({ supplement: 'Magnesium', unit: 'tablet' });
    });

    it('returns empty object when no last entry', () => {
      const fn = SmartDefaultsRegistry.get('supplementLast');
      expect(fn(null, { mostRecent: () => null })).toEqual({});
    });
  });

  describe('pre-registered foodLast', () => {
    it('returns item and recipe fields from the last food entry', () => {
      const fn = SmartDefaultsRegistry.get('foodLast');
      const recentEntries = {
        mostRecent: () => ({ dayISO: '2026-08-09', fields: { item: 'Oats', recipe_uri: 'x', recipe_name: 'Porridge' } }),
      };
      expect(fn(null, recentEntries)).toEqual({ item: 'Oats', recipe_uri: 'x', recipe_name: 'Porridge' });
    });

    it('returns empty object when no last entry', () => {
      const fn = SmartDefaultsRegistry.get('foodLast');
      expect(fn(null, { mostRecent: () => null })).toEqual({});
    });
  });
});
