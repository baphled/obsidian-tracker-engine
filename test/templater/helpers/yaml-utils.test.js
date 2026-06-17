// @ts-check
import { describe, it, expect } from 'vitest';
import { yamlList } from '../../../src/templater/helpers/yaml-utils.js';

describe('yaml-utils', () => {

  // ── yamlList ────────────────────────────────────────────────────────────

  describe('yamlList', () => {
    it('renders two-item array as YAML inline list', () => {
      expect(yamlList(['a', 'b'])).toBe('[\"a\", \"b\"]');
    });

    it('renders single-item array', () => {
      expect(yamlList(['only'])).toBe('[\"only\"]');
    });

    it('returns empty string for empty array', () => {
      expect(yamlList([])).toBe('');
    });

    it('returns empty string for null', () => {
      expect(yamlList(null)).toBe('');
    });

    it('returns empty string for undefined', () => {
      expect(yamlList(undefined)).toBe('');
    });

    it('handles items with special characters', () => {
      const input = ['hello world', "it's \"quoted\""];
      const result = yamlList(input);
      expect(result).toBe('[\"hello world\", \"it\'s \\\"quoted\\\"\"]');
    });

    it('handles numeric values', () => {
      expect(yamlList([1, 2, 3])).toBe('[1, 2, 3]');
    });
  });

});
