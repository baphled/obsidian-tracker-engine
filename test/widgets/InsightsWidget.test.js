// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { InsightsWidget } from '../../src/widgets/InsightsWidget.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';

function mockCannabisReader() {
  return {
    options: (_fc, field) => {
      if (field === 'product') return ['SOMAÍ T10:C10', 'Blackberry CBG', 'Tangerine Boost', 'Apple Gelato'];
      return [];
    },
  };
}

/**
 * Build a mock Dataview page.
 * Uses a dynamic date within the current month so month-prefix filters
 * in InsightsWidget always match regardless of when the tests run.
 */
function page(tag, overrides) {
  const td = new TrackerDates();
  const today = td.todayISO(); // always current month
  const base = {
    file: { name: `${today} Note.md`, day: { toISODate: () => today } },
  };
  // Add tag field — Dataview surfaces it as the tag name minus #
  const tagShort = tag.replace(/^#/, '');
  base[tagShort] = true;
  return { ...base, ...overrides };
}

describe('InsightsWidget', () => {
  /** @type {InsightsWidget} */
  let widget;
  /** @type {MockDataviewAdapter} */
  let dv;
  /** @type {TrackerDates} */
  let dates;
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    dv = new MockDataviewAdapter();
    dates = new TrackerDates();
    widget = new InsightsWidget({ dvAdapter: dv, dates, fileClassReader: mockCannabisReader() });
    container = document.createElement('div');
  });

  it('renders an insight card container', async () => {
    dv._setPageResult('#type/cannabis-dose-log', []);
    dv._setPageResult('#type/quick-log', []);
    dv._setPageResult('#type/morning-routine', []);
    dv._setPageResult('#type/night-routine', []);
    dv._setPageResult('#type/nicotine-log', []);

    await widget.render(container);

    const root = container.querySelector('div');
    expect(root).not.toBeNull();
    expect(root.textContent).toContain('Insights');
  });

  it('reads cannabis products from FileClassReader metadata', () => {
    expect(widget._cannabisProducts).toEqual(['SOMAÍ T10:C10', 'Blackberry CBG', 'Tangerine Boost', 'Apple Gelato']);
  });

  it('shows all-gated nudge when no insights have data', async () => {
    dv._setPageResult('#type/cannabis-dose-log', []);
    dv._setPageResult('#type/quick-log', []);
    dv._setPageResult('#type/morning-routine', []);
    dv._setPageResult('#type/night-routine', []);
    dv._setPageResult('#type/nicotine-log', []);

    await widget.render(container);

    expect(container.textContent).toContain('Keep logging');
  });

  it('shows sleep × cannabis insight with enough data', async () => {
    const mockCorr = {
      correlate: () => ({
        stats: {
          pairedCannabisWithSleep: 5,
          avgSleepAfterCannabis: 7.5,
          avgSleepAfterNoCannabis: 8.0,
        },
      }),
    };
    const w = new InsightsWidget({ dvAdapter: dv, dates, correlations: mockCorr, fileClassReader: mockCannabisReader() });
    dv._setPageResult('#type/cannabis-dose-log', []);
    dv._setPageResult('#type/quick-log', []);
    dv._setPageResult('#type/morning-routine', []);
    dv._setPageResult('#type/night-routine', []);
    dv._setPageResult('#type/nicotine-log', []);

    await w.render(container);

    expect(container.textContent).toContain('sleep');
  });

  it('shows sleep insight waiting message with too little data', async () => {
    const mockCorr = {
      correlate: () => ({
        stats: {
          pairedCannabisWithSleep: 1,
          avgSleepAfterCannabis: null,
          avgSleepAfterNoCannabis: null,
        },
      }),
    };
    const w = new InsightsWidget({ dvAdapter: dv, dates, correlations: mockCorr, fileClassReader: mockCannabisReader() });
    dv._setPageResult('#type/cannabis-dose-log', []);
    dv._setPageResult('#type/quick-log', []);
    dv._setPageResult('#type/morning-routine', []);
    dv._setPageResult('#type/night-routine', []);
    dv._setPageResult('#type/nicotine-log', []);

    await w.render(container);

    expect(container.textContent).toContain('need');
    expect(container.textContent).toContain('paired');
  });

  it('shows cap projection insight when doses exist', async () => {
    dv._setPageResult('#type/cannabis-dose-log', [
      page('type/cannabis-dose-log', { route: 'flower', amount_g: 2 }),
      page('type/cannabis-dose-log', { route: 'flower', amount_g: 3 }),
      page('type/cannabis-dose-log', { route: 'oil', amount_ml: 1 }),
    ]);
    dv._setPageResult('#type/quick-log', []);
    dv._setPageResult('#type/morning-routine', []);
    dv._setPageResult('#type/night-routine', []);
    dv._setPageResult('#type/nicotine-log', []);

    await widget.render(container);

    expect(container.textContent).toContain('allowance end');
  });

  it('shows regulation trigger insight', async () => {
    dv._setPageResult('#type/cannabis-dose-log', []);
    dv._setPageResult('#type/quick-log', [
      page('type/quick-log', { trigger: 'stress' }),
      page('type/quick-log', { trigger: 'stress' }),
      page('type/quick-log', { trigger: 'boredom' }),
    ]);
    dv._setPageResult('#type/morning-routine', []);
    dv._setPageResult('#type/night-routine', []);
    dv._setPageResult('#type/nicotine-log', []);

    await widget.render(container);

    expect(container.textContent).toContain('stress');
  });

  it('shows routine adherence insight', async () => {
    dv._setPageResult('#type/cannabis-dose-log', []);
    dv._setPageResult('#type/quick-log', []);
    dv._setPageResult('#type/morning-routine', [
      page('type/morning-routine'),
    ]);
    dv._setPageResult('#type/night-routine', [
      page('type/night-routine'),
    ]);
    dv._setPageResult('#type/nicotine-log', []);

    const w = new InsightsWidget({ dvAdapter: dv, dates, derive: { countByDate: () => new Map([[dates.todayISO(), 1]]), presentWithinHours: () => false }, fileClassReader: mockCannabisReader() });

    await w.render(container);

    expect(container.textContent).toContain('Routines');
  });

  it('gracefully handles individual insight failures', async () => {
    // Make one insight source throw — others should still render
    const breakingDv = new MockDataviewAdapter();
    breakingDv._setPageResult('#type/cannabis-dose-log', [
      page('type/cannabis-dose-log', { route: 'flower', amount_g: 5 }),
      page('type/cannabis-dose-log', { route: 'flower', amount_g: 3 }),
      page('type/cannabis-dose-log', { route: 'oil', amount_ml: 1 }),
    ]);
    breakingDv._setPageResult('#type/quick-log', []);
    breakingDv._setPageResult('#type/morning-routine', []);
    breakingDv._setPageResult('#type/night-routine', []);
    // Make nicotine-log query throw
    breakingDv._setPageResult('#type/nicotine-log', null);
    const origPages = breakingDv.pages.bind(breakingDv);
    breakingDv.pages = (query) => {
      if (query === '#type/nicotine-log') throw new Error('nicotine query failed');
      return origPages(query);
    };

    const w = new InsightsWidget({ dvAdapter: breakingDv, dates, derive: { countByDate: () => new Map(), presentWithinHours: () => false }, fileClassReader: mockCannabisReader() });
    await w.render(container);

    // Should still have rendered with other insights
    expect(container.querySelector('div')).not.toBeNull();
    expect(container.textContent).toContain('Insights');
    // The cap projection insight should still work since cannabis doses are set up
    expect(container.textContent).toContain('allowance end');
  });

  it('handles missing derive gracefully', async () => {
    dv._setPageResult('#type/cannabis-dose-log', []);
    dv._setPageResult('#type/quick-log', []);
    dv._setPageResult('#type/morning-routine', []);
    dv._setPageResult('#type/night-routine', []);
    dv._setPageResult('#type/nicotine-log', []);

    await widget.render(container);

    // Should render without throwing — some insights will be "unavailable"
    expect(container.textContent).toContain('Insights');
  });

  it('settings override cap values', async () => {
    const mockSettings = {
      initialized: true,
      get: (key) => {
        if (key === 'cannabis_flower_cap_g') return 200;
        if (key === 'cannabis_oil_cap_ml') return 100;
        return null;
      },
    };
    const w = new InsightsWidget({ dvAdapter: dv, dates, settings: mockSettings, fileClassReader: mockCannabisReader() });
    dv._setPageResult('#type/cannabis-dose-log', [
      page('type/cannabis-dose-log', { route: 'flower', amount_g: 5 }),
      page('type/cannabis-dose-log', { route: 'flower', amount_g: 5 }),
      page('type/cannabis-dose-log', { route: 'oil', amount_ml: 2 }),
    ]);
    dv._setPageResult('#type/quick-log', []);
    dv._setPageResult('#type/morning-routine', []);
    dv._setPageResult('#type/night-routine', []);
    dv._setPageResult('#type/nicotine-log', []);

    await w.render(container);

    expect(w.CANNABIS_MONTHLY_CAP_FLOWER_G).toBe(200);
    expect(w.CANNABIS_MONTHLY_CAP_OIL_ML).toBe(100);
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Insight 6: Wind-Down × Sleep quality
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('insight 6 — Wind-Down × Sleep quality', () => {
    beforeEach(() => {
      dv._setPageResult('#type/cannabis-dose-log', []);
      dv._setPageResult('#type/quick-log', []);
      dv._setPageResult('#type/morning-routine', []);
      dv._setPageResult('#type/nicotine-log', []);
    });

    it('shows restful percentages when enough wind-down + sleep data', async () => {
      // 5 sleep entries WITH prior-day wind-down, 5 WITHOUT
      const sleepPages = [];
      const wdPages = [];
      for (let i = 0; i < 5; i++) {
        const sleepISO = `2026-06-${String(10 + i).padStart(2, '0')}`;
        sleepPages.push(page('type/sleep', {
          file: { name: `${sleepISO} Note.md`, day: { toISODate: () => sleepISO } },
          quality: 'restful',
        }));
        wdPages.push(page('type/night-routine', {
          file: { name: `2026-06-${String(9 + i).padStart(2, '0')} Note.md`, day: { toISODate: () => `2026-06-${String(9 + i).padStart(2, '0')}` } },
        }));
      }
      // 5 sleep entries WITHOUT prior-day wind-down
      for (let i = 0; i < 5; i++) {
        const sleepISO = `2026-06-${String(17 + i).padStart(2, '0')}`;
        sleepPages.push(page('type/sleep', {
          file: { name: `${sleepISO} Note.md`, day: { toISODate: () => sleepISO } },
          quality: 'poor',
        }));
      }
      dv._setPageResult('#type/sleep', sleepPages);
      dv._setPageResult('#type/night-routine', wdPages);

      await widget.render(container);

      expect(container.textContent).toContain('🌙');
      expect(container.textContent).toContain('restful');
    });

    it('gates when insufficient nights each side', async () => {
      dv._setPageResult('#type/sleep', [
        page('type/sleep', { quality: 'good' }),
      ]);
      dv._setPageResult('#type/night-routine', []);

      await widget.render(container);

      expect(container.textContent).toContain('need');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Insight 7: Energy × Sleep hours
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('insight 7 — Energy × Sleep hours', () => {
    beforeEach(() => {
      dv._setPageResult('#type/cannabis-dose-log', []);
      dv._setPageResult('#type/quick-log', []);
      dv._setPageResult('#type/morning-routine', []);
      dv._setPageResult('#type/night-routine', []);
      dv._setPageResult('#type/nicotine-log', []);
    });

    it('shows avg energy comparison on long vs short sleep nights', async () => {
      const iso = '2026-06-10';
      const sleepPages = [
        page('type/sleep', { file: { name: `${iso} Note.md`, day: { toISODate: () => iso } }, hours_slept: 8 }),
        page('type/sleep', { file: { name: `${iso} Note.md`, day: { toISODate: () => iso } }, hours_slept: 7.5 }),
        page('type/sleep', { file: { name: `${iso} Note.md`, day: { toISODate: () => iso } }, hours_slept: 6 }),
        page('type/sleep', { file: { name: `${iso} Note.md`, day: { toISODate: () => iso } }, hours_slept: 5.5 }),
        page('type/sleep', { file: { name: `${iso} Note.md`, day: { toISODate: () => iso } }, hours_slept: 8.5 }),
      ];
      const energyPages = [
        page('type/state-check-log', { file: { name: `${iso} Note.md`, day: { toISODate: () => iso } }, energy: 7 }),
        page('type/state-check-log', { file: { name: `${iso} Note.md`, day: { toISODate: () => iso } }, energy: 8 }),
        page('type/state-check-log', { file: { name: `${iso} Note.md`, day: { toISODate: () => iso } }, energy: 4 }),
        page('type/state-check-log', { file: { name: `${iso} Note.md`, day: { toISODate: () => iso } }, energy: 5 }),
        page('type/state-check-log', { file: { name: `${iso} Note.md`, day: { toISODate: () => iso } }, energy: 9 }),
      ];
      dv._setPageResult('#type/sleep', sleepPages);
      dv._setPageResult('#type/state-check-log', energyPages);

      await widget.render(container);

      expect(container.textContent).toContain('🔋');
      expect(container.textContent).toContain('≥7h');
    });

    it('gates when fewer than 5 paired observations', async () => {
      dv._setPageResult('#type/sleep', [
        page('type/sleep', { hours_slept: 7 }),
      ]);
      dv._setPageResult('#type/state-check-log', [
        page('type/state-check-log', { energy: 5 }),
      ]);

      await widget.render(container);

      expect(container.textContent).toContain('need');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Insight 8: Day-of-week cannabis clustering
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('insight 8 — Day-of-week cannabis clustering', () => {
    beforeEach(() => {
      dv._setPageResult('#type/quick-log', []);
      dv._setPageResult('#type/morning-routine', []);
      dv._setPageResult('#type/night-routine', []);
      dv._setPageResult('#type/nicotine-log', []);
      dv._setPageResult('#type/sleep', []);
      dv._setPageResult('#type/state-check-log', []);
    });

    it('shows weekday cluster with heaviest day when enough doses', async () => {
      const cutoff = new Date(Date.now() - 27 * 86400000);
      const dates = [];
      for (let i = 0; i < 10; i++) {
        const d = new Date(cutoff.getTime() + i * 86400000);
        dates.push(d.toISOString().slice(0, 10));
      }
      // dates[0] is Monday, dates[1] Tuesday, etc. — put 5 on Monday, rest spread
      const dosePages = [];
      for (let i = 0; i < 5; i++) {
        dosePages.push(page('type/cannabis-dose-log', {
          file: { name: `${dates[0]} Note.md`, day: { toISODate: () => dates[0] } },
        }));
      }
      for (let i = 1; i < 5; i++) {
        dosePages.push(page('type/cannabis-dose-log', {
          file: { name: `${dates[i]} Note.md`, day: { toISODate: () => dates[i] } },
        }));
      }
      dv._setPageResult('#type/cannabis-dose-log', dosePages);

      await widget.render(container);

      expect(container.textContent).toContain('🌿');
      expect(container.textContent).toContain('weekday cluster');
      expect(container.textContent).toContain('Mon');
    });

    it('gates when fewer than 7 doses in last 28 days', async () => {
      dv._setPageResult('#type/cannabis-dose-log', [
        page('type/cannabis-dose-log'),
      ]);

      await widget.render(container);

      expect(container.textContent).toContain('need');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Insight 9: Product effectiveness
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('insight 9 — Product effectiveness', () => {
    beforeEach(() => {
      dv._setPageResult('#type/quick-log', []);
      dv._setPageResult('#type/morning-routine', []);
      dv._setPageResult('#type/night-routine', []);
      dv._setPageResult('#type/nicotine-log', []);
      dv._setPageResult('#type/sleep', []);
      dv._setPageResult('#type/state-check-log', []);
    });

    it('shows product effectiveness with avg shift when enough sessions', async () => {
      const dosePages = [];
      for (let i = 0; i < 4; i++) {
        dosePages.push(page('type/cannabis-dose-log', {
          product: 'SOMAÍ T10:C10',
          state_before: 3,
          state_after: 6,
        }));
      }
      dv._setPageResult('#type/cannabis-dose-log', dosePages);

      await widget.render(container);

      expect(container.textContent).toContain('🎯');
      expect(container.textContent).toContain('SOMAÍ');
    });

    it('uses substring fallback for product matching', async () => {
      const dosePages = [];
      for (let i = 0; i < 4; i++) {
        dosePages.push(page('type/cannabis-dose-log', {
          product: 'Blackberry',
          state_before: 2,
          state_after: 5,
        }));
      }
      dv._setPageResult('#type/cannabis-dose-log', dosePages);

      await widget.render(container);

      expect(container.textContent).toContain('Blackberry CBG');
    });

    it('gates when all products under threshold', async () => {
      dv._setPageResult('#type/cannabis-dose-log', [
        page('type/cannabis-dose-log', { product: 'Unknown Product', state_before: 3, state_after: 5 }),
      ]);

      await widget.render(container);

      expect(container.textContent).toContain('need');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Insight 10: Cannabis use trend
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('insight 10 — Cannabis use trend', () => {
    beforeEach(() => {
      dv._setPageResult('#type/quick-log', []);
      dv._setPageResult('#type/morning-routine', []);
      dv._setPageResult('#type/night-routine', []);
      dv._setPageResult('#type/nicotine-log', []);
      dv._setPageResult('#type/sleep', []);
      dv._setPageResult('#type/state-check-log', []);
    });

    it('shows trend with direction arrow when 4+ weeks of data', async () => {
      const dosePages = [];
      // Create doses across 5 distinct weeks
      const today = new Date();
      for (let w = 0; w < 5; w++) {
        const weekStart = new Date(today.getTime() - w * 7 * 86400000);
        const iso = weekStart.toISOString().slice(0, 10);
        // Week 0 (current): 5 doses; others: 2 each
        const count = w === 0 ? 5 : 2;
        for (let d = 0; d < count; d++) {
          dosePages.push(page('type/cannabis-dose-log', {
            file: { name: `${iso} Note.md`, day: { toISODate: () => iso } },
          }));
        }
      }
      dv._setPageResult('#type/cannabis-dose-log', dosePages);

      await widget.render(container);

      expect(container.textContent).toContain('📈');
      expect(container.textContent).toContain('trend');
      // Current week 5 doses, avg will be (5+2+2+2)/4 = 2.75, so 5 > 2.75+0.5 = 3.25 → ↗
      expect(container.textContent).toContain('↗');
    });

    it('gates when fewer than 4 weeks of data', async () => {
      dv._setPageResult('#type/cannabis-dose-log', [
        page('type/cannabis-dose-log'),
        page('type/cannabis-dose-log'),
      ]);

      await widget.render(container);

      expect(container.textContent).toContain('need');
    });
  });
});
