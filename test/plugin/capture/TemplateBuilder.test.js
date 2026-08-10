// @ts-check
import { describe, it, expect } from 'vitest';
import { buildTemplates, TEMPLATES } from '../../../src/plugin/capture/TemplateBuilder.js';
import { PERSONAL_TRACKER_DEFINITIONS } from '../../../src/plugin/capture/personal-tracker-definitions.js';

/**
 * The TemplateBuilder tests use the full personal tracker set (24 entries)
 * to verify structural and body equivalence with the old hardcoded TEMPLATES.
 * After Phase 5, DEFAULT_SETTINGS only contains generic examples, so we
 * use PERSONAL_TRACKER_DEFINITIONS directly for these equivalence checks.
 */
const TRACKER_CONFIGS = PERSONAL_TRACKER_DEFINITIONS;

const KEYS_TO_TEST = [
  'Cannabis Dose Log',
  'Caffeine Log',
  'Nicotine Log',
  'Supplement Log',
  'Prescription Order Log',
  'Observation Log',
  'Food Log',
  'Alcohol Log',
  'Daily Sleep Tracker',
  'Hydration Log',
  'Exercise Log',
  'AuDHD Log',
  'State Check',
  'Morning Routine',
  'Energy Restoration Tracker',
  'Wind-Down Routine',
  'Self-Care Tracker',
  'Daily Burn Tracker',
  'Quick Regulation Log',
  'Panic Debrief',
];

describe('buildTemplates generator (dual-write equivalence)', () => {
  describe('structural equivalence with hardcoded TEMPLATES', () => {
    for (const key of KEYS_TO_TEST) {
      it(`buildTemplates output matches TEMPLATES for "${key}"`, () => {
        const generated = buildTemplates(TRACKER_CONFIGS)[key];
        const hardcoded = TEMPLATES[key];
        expect(generated).toBeDefined();
        expect(hardcoded).toBeDefined();
        expect(generated.titlePrefix).toBe(hardcoded.titlePrefix);
        expect(generated.tags).toEqual(hardcoded.tags);
        expect(generated.placeholderFields).toEqual(hardcoded.placeholderFields);
        expect(generated.structuralFields).toEqual(hardcoded.structuralFields);
        expect(generated.timeField).toEqual(hardcoded.timeField);
        if (hardcoded.filenameMode) {
          expect(generated.filenameMode).toBe(hardcoded.filenameMode);
        }
        expect(generated.fallbackFields).toEqual(hardcoded.fallbackFields);
      });

      it(`buildTemplates body output matches TEMPLATES body for "${key}"`, () => {
        const generated = buildTemplates(TRACKER_CONFIGS)[key];
        const hardcoded = TEMPLATES[key];
        const sampleTitle = '2026-08-09 14:30 Test Entry';
        expect(generated.body(sampleTitle)).toBe(hardcoded.body(sampleTitle));
      });
    }

    it('buildTemplates covers all 20 keys tested', () => {
      const generated = buildTemplates(TRACKER_CONFIGS);
      for (const key of KEYS_TO_TEST) {
        expect(generated[key]).toBeDefined();
      }
    });
  });

  describe('formConfig assembly', () => {
    it('assembles defaults from formDefaults', () => {
      const generated = buildTemplates(TRACKER_CONFIGS);
      expect(generated['Caffeine Log'].formConfig?.defaults).toEqual({ source: 'coffee' });
      expect(generated['Nicotine Log'].formConfig?.defaults).toEqual({ form: 'spray' });
    });

    it('assembles visibility from formVisibility', () => {
      const generated = buildTemplates(TRACKER_CONFIGS);
      const stateCheck = generated['State Check'].formConfig;
      expect(stateCheck?.visibility?.sensations).toEqual({ when: 'mode', equals: 'Effect check-in' });
      expect(stateCheck?.visibility?.mood).toEqual({ when: 'mode', equals: '__never__' });
    });

    it('omits formConfig when no form fields are present', () => {
      const generated = buildTemplates(TRACKER_CONFIGS);
      expect(generated['AuDHD Log'].formConfig).toBeUndefined();
    });
  });

  describe('edge cases', () => {
    it('handles empty trackerConfigs gracefully', () => {
      const result = buildTemplates({});
      expect(result).toEqual({});
    });

    it('handles null trackerConfigs gracefully', () => {
      const result = buildTemplates(/** @type {any} */ (null));
      expect(result).toEqual({});
    });

    it('falls back to generic body when bodySnippet is missing', () => {
      const minimal = { 'type/test': { label: 'Test', icon: '🧪', folder: 'Test', required: [], active: true, template: '', group: 'other', fileClassName: '🧪 Test' } };
      const result = buildTemplates(/** @type {any} */ (minimal));
      // templateKey strips the leading emoji prefix, so the key is 'Test'
      expect(result['Test']).toBeDefined();
      expect(typeof result['Test'].body).toBe('function');
    });

    it('mental-floss tracker (no TEMPLATES entry, no extended config) produces a minimal valid template via buildTemplates fallback', () => {
      const generated = buildTemplates(TRACKER_CONFIGS);
      const mentalFloss = generated['Mental Floss'];
      expect(mentalFloss).toBeDefined();
      expect(typeof mentalFloss.titlePrefix).toBe('string');
      expect(mentalFloss.titlePrefix.length).toBeGreaterThan(0);
      expect(Array.isArray(mentalFloss.tags)).toBe(true);
      expect(mentalFloss.tags).toContain('type/mental-floss');
      expect(typeof mentalFloss.body).toBe('function');
      expect(mentalFloss.body('Test Title')).toContain('# Test Title');
      expect(mentalFloss.timeField).toBeNull();
    });
  });
});
