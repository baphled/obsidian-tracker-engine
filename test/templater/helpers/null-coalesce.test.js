// @ts-check
import { describe, it, expect } from 'vitest';
import { orBlank, pickOrBlank } from '../../../src/templater/helpers/null-coalesce.js';

describe('null-coalesce', () => {

  // ── orBlank ────────────────────────────────────────────────────────────

  describe('orBlank', () => {
    it('returns empty string for null', () => {
      expect(orBlank(null)).toBe('');
    });

    it('returns empty string for undefined', () => {
      expect(orBlank(undefined)).toBe('');
    });

    it('returns value as-is for non-empty string', () => {
      expect(orBlank('hello')).toBe('hello');
    });

    it('returns empty string as-is', () => {
      expect(orBlank('')).toBe('');
    });

    it('returns number as-is', () => {
      expect(orBlank(42)).toBe(42);
    });

    it('returns zero as-is (not blank)', () => {
      expect(orBlank(0)).toBe(0);
    });

    it('returns false as-is (not blank)', () => {
      expect(orBlank(false)).toBe(false);
    });
  });

  // ── pickOrBlank ────────────────────────────────────────────────────────

  describe('pickOrBlank', () => {
    it('blanks out the default skip token "(skip)"', () => {
      expect(pickOrBlank('(skip)')).toBe('');
    });

    it('returns non-skip value as-is', () => {
      expect(pickOrBlank('Moderate')).toBe('Moderate');
    });

    it('blanks out custom skip token', () => {
      expect(pickOrBlank('N/A', 'N/A')).toBe('');
    });

    it('returns empty string for null input', () => {
      expect(pickOrBlank(null)).toBe('');
    });

    it('returns empty string for undefined input', () => {
      expect(pickOrBlank(undefined)).toBe('');
    });

    it('returns zero as-is when not skip token', () => {
      expect(pickOrBlank(0)).toBe(0);
    });
  });

});
