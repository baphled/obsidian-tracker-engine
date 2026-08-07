// @ts-check
import { describe, it, expect } from 'vitest';
import { WidgetPreset } from '../../src/widgets/WidgetPreset.js';
import { createTestI18n } from '../helpers/i18n.js';

describe('WidgetPreset', () => {
  it('creates registry with all standard widgets', () => {
    const reg = WidgetPreset.create();
    const names = reg.names();
    expect(names).toContain('today');
    expect(names).toContain('recent-days');
    expect(names).toContain('insights');
    expect(names).toContain('new-entry');
    expect(names).toContain('observation');
    expect(names).toContain('config-editor');
    expect(names).toContain('settings-editor');
    expect(names).toContain('capacity-dashboard');
    expect(names).toContain('forecast');
    expect(names).toContain('state-comparison');
    expect(names).toContain('what-helped');
    expect(names.length).toBe(11);
  });

  it('registered widgets can be instantiated and have render method', () => {
    const reg = WidgetPreset.create();
    const i18n = createTestI18n();
    const mockDates = { todayISO: () => '2026-06-22', daysAgoISO: () => '', pageDateISO: () => null, lastNDays: () => [] };
    const mockDerive = { dateMapNumber: () => new Map(), countByDate: () => new Map(), presentWithinHours: () => false };
    const mockQueries = { safePagesByTag: () => [] };
    const mockCapacity = { read: () => null };
    const mockCorrelations = { correlate: () => ({ rows: [], stats: {} }) };

    /** @type {Object<string, Object>} */
    const widgetOpts = {
      'capacity-dashboard': { capacity: mockCapacity, dates: mockDates },
      'forecast': { derive: mockDerive, queries: mockQueries, dates: mockDates },
      'state-comparison': { derive: mockDerive, queries: mockQueries, dates: mockDates },
      'what-helped': { derive: mockDerive },
    };

    for (const name of reg.names()) {
      const WidgetClass = /** @type {new (opts?: any) => any} */ (reg.get(name));
      const opts = widgetOpts[name] || { i18n };
      const instance = new WidgetClass(opts);
      expect(typeof instance.render).toBe('function');
    }
  });
});
