// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { InsightsWidget } from '../../src/widgets/InsightsWidget.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';

/**
 * Build a mock Dataview page.
 */
function page(tag, overrides) {
  const base = {
    file: { name: '2026-06-07 Note.md', day: { toISODate: () => '2026-06-07' } },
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
    widget = new InsightsWidget({ dvAdapter: dv, dates });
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
    const w = new InsightsWidget({ dvAdapter: dv, dates, correlations: mockCorr });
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
    const w = new InsightsWidget({ dvAdapter: dv, dates, correlations: mockCorr });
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

    expect(container.textContent).toContain('month-end');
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

    const w = new InsightsWidget({ dvAdapter: dv, dates, derive: { countByDate: () => new Map([['2026-06-07', 1]]), presentWithinHours: () => false } });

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

    const w = new InsightsWidget({ dvAdapter: breakingDv, dates, derive: { countByDate: () => new Map(), presentWithinHours: () => false } });
    await w.render(container);

    // Should still have rendered with other insights
    expect(container.querySelector('div')).not.toBeNull();
    expect(container.textContent).toContain('Insights');
    // The cap projection insight should still work since cannabis doses are set up
    expect(container.textContent).toContain('month-end');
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
    const w = new InsightsWidget({ dvAdapter: dv, dates, settings: mockSettings });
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
});
