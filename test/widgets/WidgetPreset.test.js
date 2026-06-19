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
    expect(names).toContain('cannabis-cap');
    expect(names).toContain('new-entry');
    expect(names).toContain('observation');
    expect(names).toContain('config-editor');
    expect(names).toContain('settings-editor');
    expect(names).toContain('recent-doses');
    expect(names).toContain('capacity-dashboard');
    expect(names).toContain('forecast');
    expect(names).toContain('sleep-cannabis-correlation');
    expect(names).toContain('state-comparison');
    expect(names).toContain('what-helped');
    expect(names).toContain('inventory');
    expect(names).toContain('energy-strip');
    expect(names).toContain('history-table');
    expect(names).toContain('history-chart');
    expect(names).toContain('weekly-overview-table');
    expect(names).toContain('day-lens');
    expect(names).toContain('history-lens');
    expect(names).toContain('power-dashboard');
    expect(names.length).toBe(22);
  });

  it('registers the M6.5 Power Dashboard widgets', () => {
    const reg = WidgetPreset.create();
    const names = reg.names();
    expect(names).toContain('energy-strip');
    expect(names).toContain('history-table');
    expect(names).toContain('history-chart');
    expect(names).toContain('weekly-overview-table');
    expect(names).toContain('day-lens');
    expect(names).toContain('history-lens');
    expect(names).toContain('power-dashboard');
  });

  it('registered widgets can be instantiated and have a render or mount method', () => {
    const reg = WidgetPreset.create();
    const i18n = createTestI18n();
    const mockDates = { todayISO: () => '2026-06-22', daysAgoISO: () => '', pageDateISO: () => null, lastNDays: () => [] };
    const mockDerive = { dateMapNumber: () => new Map(), countByDate: () => new Map(), presentWithinHours: () => false };
    const mockQueries = { safePagesByTag: () => [] };
    const mockCapacity = { read: () => null };
    const mockCorrelations = { correlate: () => ({ rows: [], stats: {} }) };
    const mobileDetection = { isMobile: () => false };
    const historyData = {
      build: () => ({ rows: [] }),
      sliceSevenDay: () => [],
    };

    /** @type {Object<string, Object>} */
    const widgetOpts = {
      'recent-doses': { queries: mockQueries, dates: mockDates },
      'capacity-dashboard': { capacity: mockCapacity, dates: mockDates },
      'forecast': { derive: mockDerive, queries: mockQueries, dates: mockDates },
      'sleep-cannabis-correlation': { correlations: mockCorrelations, dates: mockDates },
      'state-comparison': { derive: mockDerive, queries: mockQueries, dates: mockDates },
      'what-helped': { derive: mockDerive },
      'inventory': { derive: mockDerive, dates: mockDates },
    };

    for (const name of reg.names()) {
      const WidgetClass = /** @type {new (opts?: any) => any} */ (reg.get(name));
      let instance;
      switch (name) {
        case 'energy-strip':
        case 'history-table':
        case 'weekly-overview-table':
        case 'day-lens':
          instance = new WidgetClass({ i18n });
          break;
        case 'history-chart':
          instance = new WidgetClass({ i18n, mobileDetection });
          break;
        case 'history-lens':
          instance = new WidgetClass({ i18n, historyData, mobileDetection });
          break;
        case 'power-dashboard':
          instance = new WidgetClass({
            i18n,
            widgetLoader: { load: () => Promise.resolve(null) },
            mobileDetection,
            queries: {},
            dates: {},
            derive: {},
          });
          break;
        default:
          instance = new WidgetClass(widgetOpts[name] || { i18n });
      }
      const hasRender = typeof instance.render === 'function';
      const hasMount = typeof instance.mount === 'function';
      expect(hasRender || hasMount).toBe(true);
    }
  });
});
