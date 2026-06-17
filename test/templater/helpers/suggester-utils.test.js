// @ts-check
import { describe, it, expect } from 'vitest';
import { withDefaultFirst } from '../../../src/templater/helpers/suggester-utils.js';

describe('suggester-utils', () => {

  // ── withDefaultFirst ───────────────────────────────────────────────────

  describe('withDefaultFirst', () => {
    it('moves default to front of list', () => {
      const list = ['a', 'b', 'c'];
      expect(withDefaultFirst(list, 'b')).toEqual(['b', 'a', 'c']);
    });

    it('returns original list when default is already first', () => {
      const list = ['a', 'b', 'c'];
      expect(withDefaultFirst(list, 'a')).toEqual(['a', 'b', 'c']);
    });

    it('returns original list when default not in list', () => {
      const list = ['a', 'b', 'c'];
      expect(withDefaultFirst(list, 'z')).toEqual(['a', 'b', 'c']);
    });

    it('returns original list when no default provided', () => {
      const list = ['a', 'b', 'c'];
      expect(withDefaultFirst(list)).toEqual(['a', 'b', 'c']);
    });

    it('returns empty list unchanged', () => {
      expect(withDefaultFirst([], 'a')).toEqual([]);
    });

    it('handles list with duplicates — removes all from tail', () => {
      const list = ['a', 'b', 'a'];
      expect(withDefaultFirst(list, 'a')).toEqual(['a', 'b']);
    });

    it('returns list unchanged when default is null', () => {
      const list = ['a', 'b'];
      expect(withDefaultFirst(list, null)).toEqual(['a', 'b']);
    });

    it('returns list unchanged when default is undefined', () => {
      const list = ['a', 'b'];
      expect(withDefaultFirst(list, undefined)).toEqual(['a', 'b']);
    });
  });

});
