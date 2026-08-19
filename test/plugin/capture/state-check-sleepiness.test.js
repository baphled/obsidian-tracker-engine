// @ts-check
import { describe, it, expect } from 'vitest';
import { buildTemplates, TEMPLATES } from '../../../src/plugin/capture/TemplateBuilder.js';
import { PERSONAL_TRACKER_DEFINITIONS } from '../../../src/plugin/capture/personal-tracker-definitions.js';

/**
 * T1.1 — add `sleepiness` (0–10 number) to the State Check hub so capacity
 * (energy) and alertness (sleepiness) are separately expressible.
 *
 * Dual-write: the field must exist in BOTH the seed config
 * (personal-tracker-definitions.js) and the hardcoded TEMPLATES entry, and
 * buildTemplates output must match the hardcoded entry (same invariant as the
 * existing structural-equivalence suite).
 */
const SLEEPINESS_FIELD = {
  name: 'sleepiness',
  label: 'Sleepiness (0-10)',
  type: 'Number',
  inputType: 'stepper',
  range: { min: 0, max: 10, step: 1 },
};

describe('T1.1 State Check sleepiness field', () => {
  it('seed config defines sleepiness as a 0-10 stepper Number field', () => {
    const cfg = PERSONAL_TRACKER_DEFINITIONS['type/state-check-log'];
    const field = (cfg.fallbackFields || []).find((f) => f.name === 'sleepiness');
    expect(field).toBeDefined();
    expect(field.type).toBe('Number');
    expect(field.range).toEqual({ min: 0, max: 10, step: 1 });
  });

  it('hardcoded TEMPLATES State Check includes the sleepiness field', () => {
    const field = (TEMPLATES['State Check'].fallbackFields || []).find((f) => f.name === 'sleepiness');
    expect(field).toEqual(SLEEPINESS_FIELD);
  });

  it('buildTemplates State Check output matches hardcoded sleepiness field (dual-write)', () => {
    const generated = buildTemplates(PERSONAL_TRACKER_DEFINITIONS)['State Check'];
    const field = (generated.fallbackFields || []).find((f) => f.name === 'sleepiness');
    expect(field).toEqual(SLEEPINESS_FIELD);
  });

  it('placeholderFields gains sleepiness so blank entries still carry the key', () => {
    expect(TEMPLATES['State Check'].placeholderFields).toContain('sleepiness');
    const cfg = PERSONAL_TRACKER_DEFINITIONS['type/state-check-log'];
    expect(cfg.placeholderFields).toContain('sleepiness');
  });

  it('backcompat: no existing State Check field is removed', () => {
    const names = (TEMPLATES['State Check'].fallbackFields || []).map((f) => f.name);
    for (const existing of ['mood', 'focus']) {
      if (names.length > 0) expect(names).toContain(existing);
    }
  });
});
