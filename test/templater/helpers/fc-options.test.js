// @ts-check
import { describe, it, expect } from 'vitest';
import { createOptionsReader } from '../../../src/templater/helpers/fc-options.js';

describe('fc-options', () => {

  // ── createOptionsReader ────────────────────────────────────────────────

  describe('createOptionsReader', () => {
    it('returns FileClassReader options when available', () => {
      const mockReader = {
        options: (fc, field) => ['Opt A', 'Opt B'],
      };
      const reader = createOptionsReader(mockReader);
      expect(reader('MyFC', 'myField', ['fallback'])).toEqual(['Opt A', 'Opt B']);
    });

    it('returns fallback when FileClassReader returns null', () => {
      const mockReader = {
        options: () => null,
      };
      const reader = createOptionsReader(mockReader);
      expect(reader('MyFC', 'myField', ['default'])).toEqual(['default']);
    });

    it('returns fallback when FileClassReader returns empty array', () => {
      const mockReader = {
        options: () => [],
      };
      const reader = createOptionsReader(mockReader);
      expect(reader('MyFC', 'myField', ['default'])).toEqual(['default']);
    });

    it('returns fallback when FileClassReader throws', () => {
      const mockReader = {
        options: () => {
          throw new Error('FileClass not found');
        },
      };
      const reader = createOptionsReader(mockReader);
      expect(reader('MissingFC', 'myField', ['safe'])).toEqual(['safe']);
    });

    it('returns fallback as empty array when fallback is empty', () => {
      const mockReader = {
        options: () => null,
      };
      const reader = createOptionsReader(mockReader);
      expect(reader('MyFC', 'myField', [])).toEqual([]);
    });
  });

});
