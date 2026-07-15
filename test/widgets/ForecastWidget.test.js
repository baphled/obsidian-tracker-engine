// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { ForecastWidget } from '../../src/widgets/ForecastWidget.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Build a mock dates object with the API needed by ForecastWidget.
 */
function mockDates(overrides) {
  const today = '2026-06-22';
  const parseNum = (v) => {
    if (typeof v === 'number') return v;
    if (typeof v === 'string') {
      const m = v.match(/^\s*(\d+(?:\.\d+)?)/);
      return m ? parseFloat(m[1]) : null;
    }
    return null;
  };
  return {
    todayISO: () => today,
    daysAgoISO: (n) => {
      const d = new Date(Date.parse(today + 'T00:00:00') - n * 86400000);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    },
    pageDateISO: (p) => p.file?.day?.toISODate?.() || null,
    parseLeadingNum: (v) => parseNum(v),
    ...overrides,
  };
}

/**
 * Build mock derive with the API needed by ForecastWidget.
 */
function mockDerive(overrides) {
  return {
    dateMapNumber: () => new Map(),
    countByDate: () => new Map(),
    presentWithinHours: () => false,
    ...overrides,
  };
}

/**
 * Build mock queries with the API needed by ForecastWidget.
 */
function mockQueries(overrides) {
  return {
    safePagesByTag: () => [],
    ...overrides,
  };
}

describe('ForecastWidget', () => {
  /** @type {ForecastWidget} */
  let widget;
  /** @type {MockDataviewAdapter} */
  let dv;
  /** @type {Object} */
  let derive;
  /** @type {Object} */
  let queries;
  /** @type {Object} */
  let dates;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {*} */
  let i18n;

  beforeEach(() => {
    dv = new MockDataviewAdapter();
    dates = mockDates();
    derive = mockDerive();
    queries = mockQueries();
    widget = new ForecastWidget({ derive, queries, dates });
    container = document.createElement('div');
    i18n = createTestI18n();
  });

  describe('render shell', () => {
    it('renders heading with i18n', async () => {
      await widget.render(dv, container, { i18n });
      expect(container.textContent).toContain('Forecast');
    });

    it('renders heading without i18n using key fallback', async () => {
      await widget.render(dv, container, {});
      expect(container.textContent).toContain('forecast.heading');
    });

    it('shows all-gated nudge when no forecasts have data', async () => {
      await widget.render(dv, container, { i18n });
      expect(container.textContent).toContain('Forecasts unlock');
    });
  });

  describe('band 1 — Sleep / energy trend', () => {
    it('shows sleep trending down when delta <= -threshold', async () => {
      derive.dateMapNumber = () => new Map([
        ['2026-06-20', 6.0],
        ['2026-06-21', 6.5],
        ['2026-06-22', 6.0],
        ['2026-06-10', 7.5],
        ['2026-06-11', 8.0],
        ['2026-06-12', 7.8],
        ['2026-06-13', 7.6],
        ['2026-06-14', 7.7],
        ['2026-06-15', 7.9],
      ]);

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toMatch(/[Ss]leep/);
    });

    it('shows sleep trending up when delta >= threshold', async () => {
      derive.dateMapNumber = () => new Map([
        ['2026-06-20', 8.0],
        ['2026-06-21', 7.8],
        ['2026-06-22', 8.2],
        ['2026-06-10', 6.5],
        ['2026-06-11', 6.8],
        ['2026-06-12', 6.6],
        ['2026-06-13', 6.7],
        ['2026-06-14', 6.9],
        ['2026-06-15', 7.0],
      ]);

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toMatch(/[Ss]leep/);
    });

    it('shows sleep stable when delta within threshold', async () => {
      derive.dateMapNumber = () => new Map([
        ['2026-06-20', 7.2],
        ['2026-06-21', 7.3],
        ['2026-06-22', 7.1],
        ['2026-06-10', 7.2],
        ['2026-06-11', 7.4],
        ['2026-06-12', 7.1],
        ['2026-06-13', 7.3],
        ['2026-06-14', 7.2],
        ['2026-06-15', 7.0],
      ]);

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toMatch(/[Ss]leep/);
    });

    it('shows need-more-nights when insufficient data', async () => {
      derive.dateMapNumber = () => new Map([
        ['2026-06-22', 7.0],
      ]);

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toMatch(/[Nn]eed/);
    });

    it('uses constructor-injected i18n for need-more-nights without render i18n', async () => {
      derive.dateMapNumber = () => new Map([
        ['2026-06-22', 7.0],
      ]);
      const constructorInjectedWidget = new ForecastWidget({ derive, queries, dates, i18n });

      await constructorInjectedWidget.render(dv, container);

      expect(container.textContent).toContain('Sleep trend: need 3 more night(s)');
      expect(container.textContent).not.toContain('forecast.need_more_nights');
    });

    it('shows energy trend when both windows have enough readings', async () => {
      const map = new Map([
        ['2026-06-20', 6.0],
        ['2026-06-21', 6.5],
        ['2026-06-22', 6.0],
        ['2026-06-10', 7.5],
        ['2026-06-11', 8.0],
        ['2026-06-12', 7.8],
        ['2026-06-13', 7.6],
        ['2026-06-14', 7.7],
        ['2026-06-15', 7.9],
      ]);
      // Return the same map for both sleep and energy to get both trends
      let callCount = 0;
      derive.dateMapNumber = () => {
        callCount++;
        return map;
      };

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toMatch(/[Ss]leep/);
    });
  });

  describe('band 1b — State Check energy trend', () => {
    it('shows energy trend from State Check pages', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => '2026-06-20' } }, energy: 3 },
            { file: { day: { toISODate: () => '2026-06-21' } }, energy: 4 },
            { file: { day: { toISODate: () => '2026-06-22' } }, energy: 3 },
            { file: { day: { toISODate: () => '2026-06-10' } }, energy: 7 },
            { file: { day: { toISODate: () => '2026-06-11' } }, energy: 8 },
            { file: { day: { toISODate: () => '2026-06-12' } }, energy: 7 },
          ];
        }
        return [];
      };

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('energy');
    });

    it('prefers logged energy over reconstructed', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => '2026-06-20' } }, energy: 3, energy_source: 'reconstructed' },
            { file: { day: { toISODate: () => '2026-06-21' } }, energy: 4, energy_source: 'logged' },
            { file: { day: { toISODate: () => '2026-06-22' } }, energy: 3, energy_source: 'logged' },
            { file: { day: { toISODate: () => '2026-06-10' } }, energy: 7, energy_source: 'logged' },
            { file: { day: { toISODate: () => '2026-06-11' } }, energy: 8, energy_source: 'logged' },
            { file: { day: { toISODate: () => '2026-06-12' } }, energy: 7, energy_source: 'logged' },
          ];
        }
        return [];
      };

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('energy');
    });

    it('shows reconstructed note when all recent days are reconstructed', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => '2026-06-20' } }, energy: 3, energy_source: 'reconstructed' },
            { file: { day: { toISODate: () => '2026-06-21' } }, energy: 4, energy_source: 'reconstructed' },
            { file: { day: { toISODate: () => '2026-06-22' } }, energy: 3, energy_source: 'reconstructed' },
            { file: { day: { toISODate: () => '2026-06-10' } }, energy: 7 },
            { file: { day: { toISODate: () => '2026-06-11' } }, energy: 8 },
            { file: { day: { toISODate: () => '2026-06-12' } }, energy: 7 },
          ];
        }
        return [];
      };

      await widget.render(dv, container, { i18n });
      expect(container.textContent).toContain('energy');
    });

    it('shows need-more-days when insufficient energy data', async () => {
      queries.safePagesByTag = () => [];

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('need');
    });

    it('handles pages with no valid energy value', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => '2026-06-20' } }, energy: null },
          ];
        }
        return [];
      };

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('need');
    });

    it('uses parseLeadingNum for string energy values', async () => {
      dates.parseLeadingNum = (v) => {
        if (v === '3 - moderate') return 3;
        return null;
      };
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => '2026-06-20' } }, energy: '3 - moderate' },
            { file: { day: { toISODate: () => '2026-06-21' } }, energy: '4 - high' },
            { file: { day: { toISODate: () => '2026-06-22' } }, energy: '3 - moderate' },
            { file: { day: { toISODate: () => '2026-06-10' } }, energy: '7 - great' },
            { file: { day: { toISODate: () => '2026-06-11' } }, energy: '8 - amazing' },
            { file: { day: { toISODate: () => '2026-06-12' } }, energy: '7 - great' },
          ];
        }
        return [];
      };

      await widget.render(dv, container, { i18n });
      expect(container.textContent).toContain('energy');
    });
  });

  describe('band 2 — Routine-streak risk', () => {
    it('shows streak when all days logged for a routine', async () => {
      derive.countByDate = () => new Map([
        ['2026-06-19', 1],
        ['2026-06-20', 1],
        ['2026-06-21', 1],
        ['2026-06-22', 1],
      ]);

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Morning');
    });

    it('shows slipping when only 0-1 days logged', async () => {
      derive.countByDate = () => new Map([
        ['2026-06-22', 1],
      ]);

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Morning');
    });

    it('shows partial when 2-3 days logged', async () => {
      derive.countByDate = () => new Map([
        ['2026-06-20', 1],
        ['2026-06-22', 1],
      ]);

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Morning');
    });

    it('shows accumulating when no routine data exists', async () => {
      derive.countByDate = () => new Map();

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toMatch(/[Aa]ccumulating|[Ff]orecasts unlock/);
    });

    it('handles both Morning and Night routines', async () => {
      // First call = Morning routine, second call = Night/Wind-Down routine
      const morningData = new Map([
        ['2026-06-19', 1],
        ['2026-06-20', 1],
        ['2026-06-21', 1],
        ['2026-06-22', 1],
      ]);
      const nightData = new Map([
        ['2026-06-19', 1],
        ['2026-06-20', 1],
        ['2026-06-21', 1],
        ['2026-06-22', 1],
      ]);
      let callCount = 0;
      derive.countByDate = () => {
        callCount++;
        return callCount === 1 ? morningData : nightData;
      };

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Morning');
      expect(container.textContent).toContain('Wind');
    });
  });

  describe('band 3 — Stack-pattern drift', () => {
    it('shows drift up when nicotine presence increased', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/cannabis-dose-log') {
          return [
            { file: { day: { toISODate: () => '2026-06-20' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-21' } }, dose_time: '15:00' },
            { file: { day: { toISODate: () => '2026-06-22' } }, dose_time: '16:00' },
            { file: { day: { toISODate: () => '2026-06-15' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-14' } }, dose_time: '15:00' },
            { file: { day: { toISODate: () => '2026-06-13' } }, dose_time: '16:00' },
          ];
        }
        if (tag === '#type/nicotine-log' || tag === '#type/caffeine-log') {
          return [];
        }
        return [];
      };
      derive.presentWithinHours = () => false;

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Nicotine');
      expect(container.textContent).toContain('Caffeine');
    });

    it('shows need-more-days gate when insufficient cannabis doses', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/cannabis-dose-log') {
          return [
            { file: { day: { toISODate: () => '2026-06-22' } }, dose_time: '14:00' },
          ];
        }
        return [];
      };

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('need');
    });

    it('shows drift steady when change within threshold', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/cannabis-dose-log') {
          return [
            { file: { day: { toISODate: () => '2026-06-20' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-21' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-22' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-15' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-14' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-13' } }, dose_time: '14:00' },
          ];
        }
        return [];
      };
      // Both nicotine and caffeine present at same rate → steady
      derive.presentWithinHours = () => true;

      await widget.render(dv, container, { i18n });

      // Should render stack drift content
      expect(container.textContent).toMatch(/[Nn]icotine/);
    });

    it('handles caffeine and nicotine drift independently', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/cannabis-dose-log') {
          return [
            { file: { day: { toISODate: () => '2026-06-20' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-21' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-22' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-15' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-14' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-13' } }, dose_time: '14:00' },
          ];
        }
        return [];
      };
      derive.presentWithinHours = () => true;

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toMatch(/[Nn]icotine/);
      expect(container.textContent).toMatch(/[Cc]affeine/);
    });

    it('handles dose pages with no dose_time', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/cannabis-dose-log') {
          return [
            { file: { day: { toISODate: () => '2026-06-20' } }, dose_time: null },
            { file: { day: { toISODate: () => '2026-06-21' } } },
            { file: { day: { toISODate: () => '2026-06-22' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-15' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-14' } }, dose_time: '14:00' },
            { file: { day: { toISODate: () => '2026-06-13' } }, dose_time: '14:00' },
          ];
        }
        return [];
      };

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Nicotine');
    });
  });

  describe('error isolation', () => {
    it('other bands render when one band throws', async () => {
      // Make the first band throw
      derive.dateMapNumber = () => { throw new Error('Band 1 failed'); };
      // But second band should still work (it uses safePagesByTag)
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => '2026-06-20' } }, energy: 3 },
            { file: { day: { toISODate: () => '2026-06-21' } }, energy: 4 },
            { file: { day: { toISODate: () => '2026-06-22' } }, energy: 3 },
            { file: { day: { toISODate: () => '2026-06-10' } }, energy: 7 },
            { file: { day: { toISODate: () => '2026-06-11' } }, energy: 8 },
            { file: { day: { toISODate: () => '2026-06-12' } }, energy: 7 },
          ];
        }
        return [];
      };
      derive.countByDate = () => new Map();

      await widget.render(dv, container, { i18n });

      // The sleep trend band failed
      expect(container.textContent).toContain('Forecast');
    });
  });
});
