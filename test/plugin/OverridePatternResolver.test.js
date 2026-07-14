// @ts-check
import { describe, it, expect } from 'vitest';
import { OverridePatternResolver } from '../../src/plugin/OverridePatternResolver.js';

/**
 * Helper: create a mock modals object with stubbed methods.
 * Each method records its call and returns a configurable value.
 */
function mockModals(overrides = {}) {
  return {
    pickFrom: overrides.pickFrom || (() => Promise.resolve(null)),
    askMulti: overrides.askMulti || (() => Promise.resolve(null)),
    askNumber: overrides.askNumber || (() => Promise.resolve(null)),
    pickYesNo: overrides.pickYesNo || (() => Promise.resolve(null)),
  };
}

/**
 * Helper: create a default row matching TrackerFieldRenderer output.
 */
function defaultRow(label, display, edit) {
  const row = { label, display };
  if (edit) row.edit = edit;
  return row;
}

describe('OverridePatternResolver', () => {
  describe('resolve() — empty and invalid inputs', () => {
    it('returns empty map for empty config', () => {
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns: {} });
      const result = resolver.resolve({});
      expect(result).toEqual({});
    });

    it('returns empty map for null config', () => {
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns: {} });
      const result = resolver.resolve(null);
      expect(result).toEqual({});
    });

    it('returns empty map for undefined config', () => {
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns: {} });
      const result = resolver.resolve(undefined);
      expect(result).toEqual({});
    });
  });

  describe('resolve() — unknown pattern', () => {
    it('throws descriptive error for unknown pattern', () => {
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns: {} });
      expect(() => resolver.resolve({ field1: { pattern: 'nonexistent-pattern' } }))
        .toThrow('Unknown override pattern: nonexistent-pattern');
    });
  });

  describe('derived-default pattern', () => {
    it('offers derived value when field is unanswered', async () => {
      const deriveFns = {
        caffeineMg: (source) => source === 'coffee' ? 95 : 40,
      };
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns });

      const overrides = resolver.resolve({
        mg_estimated: {
          pattern: 'derived-default',
          derive: 'caffeineMg',
          source: 'source',
        },
      });

      const page = { source: 'coffee' };
      const modals = mockModals({
        pickFrom: (items, prompt) => {
          // Should offer "Use 95" and "Enter manually"
          expect(items).toEqual(['Use 95', 'Enter manually']);
          return Promise.resolve('Use 95');
        },
      });
      const base = defaultRow('Mg Estimated', '—');

      const result = await overrides.mg_estimated(page, modals, 'Caffeine Log', base);
      expect(result.display).toBe('95');
    });

    it('returns defaultRow unchanged when field already answered', async () => {
      const deriveFns = {
        caffeineMg: () => 95,
      };
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns });

      const overrides = resolver.resolve({
        mg_estimated: {
          pattern: 'derived-default',
          derive: 'caffeineMg',
          source: 'source',
        },
      });

      const page = { source: 'coffee', mg_estimated: 120 };
      const modals = mockModals();
      const base = defaultRow('Mg Estimated', '120');

      const result = await overrides.mg_estimated(page, modals, 'Caffeine Log', base);
      expect(result).toBe(base);
    });

    it('returns defaultRow when user picks "Enter manually"', async () => {
      const deriveFns = {
        caffeineMg: () => 95,
      };
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns });

      const overrides = resolver.resolve({
        mg_estimated: {
          pattern: 'derived-default',
          derive: 'caffeineMg',
          source: 'source',
        },
      });

      const page = { source: 'coffee' };
      const modals = mockModals({
        pickFrom: () => Promise.resolve('Enter manually'),
      });
      const base = defaultRow('Mg Estimated', '—');

      const result = await overrides.mg_estimated(page, modals, 'Caffeine Log', base);
      expect(result).toBe(base);
    });

    it('supports array source fields by joining values', async () => {
      const deriveFns = {
        exerciseCalories: (data) => data.type === 'running' ? 300 : 150,
      };
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns });

      const overrides = resolver.resolve({
        calories_burned: {
          pattern: 'derived-default',
          derive: 'exerciseCalories',
          source: ['type', 'duration_min'],
        },
      });

      const page = { type: 'running', duration_min: 30 };
      const modals = mockModals({
        pickFrom: (items) => {
          expect(items[0]).toBe('Use 300');
          return Promise.resolve('Use 300');
        },
      });
      const base = defaultRow('Calories Burned', '—');

      const result = await overrides.calories_burned(page, modals, 'Exercise Log', base);
      expect(result.display).toBe('300');
    });
  });

  describe('re-derive pattern', () => {
    it('re-derives target field after edit completes', async () => {
      const deriveFns = {
        totalCalories: (siblings) => (siblings.calories_burned || 0) + (siblings.calories_consumed || 0),
      };
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns });

      const overrides = resolver.resolve({
        calories_burned: {
          pattern: 're-derive',
          compute: 'totalCalories',
          siblings: ['calories_burned', 'calories_consumed'],
          target: 'total_net',
        },
      });

      const page = { calories_burned: 200, calories_consumed: 1500 };
      const modals = mockModals();
      const base = defaultRow('Calories Burned', '200', async () => ({ calories_burned: 300 }));

      const result = await overrides.calories_burned(page, modals, 'Daily Log', base);

      // The returned row wraps the edit: calling edit should return
      // the original edit result PLUS the re-derived target
      expect(typeof result.edit).toBe('function');
      const editResult = await result.edit();
      expect(editResult.calories_burned).toBe(300);
      expect(editResult.total_net).toBe(1800); // 300 + 1500
    });

    it('preserves original edit result when derive function is missing', async () => {
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns: {} });

      const overrides = resolver.resolve({
        calories_burned: {
          pattern: 're-derive',
          compute: 'nonexistent',
          siblings: ['calories_burned'],
          target: 'total_net',
        },
      });

      const page = { calories_burned: 200 };
      const modals = mockModals();
      const base = defaultRow('Calories Burned', '200', async () => ({ calories_burned: 300 }));

      const result = await overrides.calories_burned(page, modals, 'Daily Log', base);
      const editResult = await result.edit();
      expect(editResult.calories_burned).toBe(300);
      expect(editResult.total_net).toBeUndefined();
    });

    it('returns defaultRow unchanged when it has no edit function', async () => {
      const deriveFns = { totalCalories: () => 500 };
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns });

      const overrides = resolver.resolve({
        field_a: {
          pattern: 're-derive',
          compute: 'totalCalories',
          siblings: ['field_a'],
          target: 'field_b',
        },
      });

      const page = { field_a: 100 };
      const modals = mockModals();
      const base = defaultRow('Field A', '100'); // no edit

      const result = await overrides.field_a(page, modals, 'Test Log', base);
      expect(result).toBe(base);
    });
  });

  describe('cross-tracker-picker pattern', () => {
    it('queries recent entries and presents as multi-picker', async () => {
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns: {} });

      const overrides = resolver.resolve({
        recent_entries: {
          pattern: 'cross-tracker-picker',
          tag: '#type/exercise-log',
          days: 3,
        },
      });

    const today = new Date();
    const day1 = new Date(today); day1.setDate(today.getDate() - 1);
    const day2 = new Date(today); day2.setDate(today.getDate() - 2);
    const fmt = (d) => d.toISOString().slice(0, 10);
      const name1 = `${fmt(day1)} Run`;
      const name2 = `${fmt(day2)} Swim`;
      const mockPages = [
        { file: { name: name1 }, type: 'running' },
        { file: { name: name2 }, type: 'swimming' },
      ];

      const page = {};
      const modals = mockModals({
        askMulti: (items, prompt, opts) => {
          expect(items.length).toBe(2);
          expect(items).toContain(name1);
          expect(items).toContain(name2);
          return Promise.resolve([name1]);
        },
      });
      const base = defaultRow('Recent Entries', '—');

      // The override needs dv.pages access — injected via page._dvPages
      const enrichedPage = { ...page, _dvPages: () => mockPages };
      const result = await overrides.recent_entries(enrichedPage, modals, 'Test Log', base);
       expect(result.display).toBe(name1);
    });

    it('returns defaultRow when no recent entries found', async () => {
      const resolver = new OverridePatternResolver({ pickerRegistry: {}, deriveFns: {} });

      const overrides = resolver.resolve({
        recent_entries: {
          pattern: 'cross-tracker-picker',
          tag: '#type/unknown',
          days: 3,
        },
      });

      const page = { _dvPages: () => [] };
      const modals = mockModals();
      const base = defaultRow('Recent Entries', '—');

      const result = await overrides.recent_entries(page, modals, 'Test Log', base);
      expect(result).toBe(base);
    });
  });

  describe('external-picker pattern', () => {
    it('delegates to registered picker function', async () => {
      const pickerRegistry = {
        get: (id) => {
          if (id === 'strain-picker') {
            return async (page, modals, fileClass, defaultRow) => ({
              ...defaultRow,
              display: 'OG Kush',
            });
          }
          return null;
        },
      };
      const resolver = new OverridePatternResolver({ pickerRegistry, deriveFns: {} });

      const overrides = resolver.resolve({
        strain: {
          pattern: 'external-picker',
          pickerId: 'strain-picker',
        },
      });

      const page = {};
      const modals = mockModals();
      const base = defaultRow('Strain', '—');

      const result = await overrides.strain(page, modals, 'Cannabis Log', base);
      expect(result.display).toBe('OG Kush');
    });

    it('returns defaultRow when picker ID is not registered', async () => {
      const pickerRegistry = {
        get: () => null,
      };
      const resolver = new OverridePatternResolver({ pickerRegistry, deriveFns: {} });

      const overrides = resolver.resolve({
        strain: {
          pattern: 'external-picker',
          pickerId: 'missing-picker',
        },
      });

      const page = {};
      const modals = mockModals();
      const base = defaultRow('Strain', '—');

      const result = await overrides.strain(page, modals, 'Cannabis Log', base);
      expect(result).toBe(base);
    });
  });

  describe('resolve() — multiple fields', () => {
    it('resolves multiple fields at once', () => {
      const deriveFns = {
        caffeineMg: () => 95,
      };
      const pickerRegistry = {
        get: () => null,
      };
      const resolver = new OverridePatternResolver({ pickerRegistry, deriveFns });

      const result = resolver.resolve({
        mg_estimated: {
          pattern: 'derived-default',
          derive: 'caffeineMg',
          source: 'source',
        },
        strain: {
          pattern: 'external-picker',
          pickerId: 'missing',
        },
      });

      expect(Object.keys(result)).toEqual(['mg_estimated', 'strain']);
      expect(typeof result.mg_estimated).toBe('function');
      expect(typeof result.strain).toBe('function');
    });
  });
});
