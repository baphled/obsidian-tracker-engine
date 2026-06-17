// @ts-check
import { describe, it, expect } from 'vitest';
import { intensityValue, energyValue } from '../../../src/templater/helpers/extract-number.js';

describe('extract-number', () => {

  // ── intensityValue ─────────────────────────────────────────────────────

  describe('intensityValue', () => {
    it('extracts leading number from labelled scale', () => {
      expect(intensityValue('3 - Moderate')).toBe('3');
    });

    it('extracts multi-digit number', () => {
      expect(intensityValue('10 - Intense')).toBe('10');
    });

    it('returns empty string when no leading number', () => {
      expect(intensityValue('Low')).toBe('');
    });

    it('returns empty string for "(skip)" token', () => {
      expect(intensityValue('(skip)')).toBe('');
    });

    it('returns empty string for empty string', () => {
      expect(intensityValue('')).toBe('');
    });
  });

  // ── energyValue ─────────────────────────────────────────────────────────

  describe('energyValue', () => {
    it('extracts leading number from labelled scale', () => {
      expect(energyValue('5 - High')).toBe('5');
    });

    it('returns empty string when no leading number', () => {
      expect(energyValue('Moderate')).toBe('');
    });

    it('returns empty string for "(skip)" token', () => {
      expect(energyValue('(skip)')).toBe('');
    });

    it('returns empty string for empty string', () => {
      expect(energyValue('')).toBe('');
    });
  });

});
