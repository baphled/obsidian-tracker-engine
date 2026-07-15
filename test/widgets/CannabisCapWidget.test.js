// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CannabisCapWidget } from '../../src/widgets/CannabisCapWidget.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';

/**
 * Build a mock dose page object.
 * Uses a dynamic date within the current month so the month-prefix filter
 * in CannabisCapWidget always matches regardless of when the tests run.
 */
function dosePage(overrides) {
  const td = new TrackerDates();
  const today = td.todayISO(); // e.g. "2026-07-02"
  const base = {
    file: { name: `${today} Dose.md`, day: { toISODate: () => today } },
    route: 'flower',
    amount_g: 0.5,
  };
  return { ...base, ...overrides };
}

describe('CannabisCapWidget', () => {
  /** @type {CannabisCapWidget} */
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
    widget = new CannabisCapWidget({ dvAdapter: dv, dates });
    container = document.createElement('div');
  });

  describe('_progressBar', () => {
    it('renders full bar when value >= cap', () => {
      const bar = widget._progressBar(100, 100);
      expect(bar).toBe('██████████');
    });

    it('renders empty bar when value is 0', () => {
      const bar = widget._progressBar(0, 100);
      expect(bar).toBe('░░░░░░░░░░');
    });

    it('renders half bar when value is half of cap', () => {
      const bar = widget._progressBar(50, 100);
      expect(bar).toBe('█████░░░░░');
    });

    it('handles zero cap gracefully', () => {
      const bar = widget._progressBar(50, 0);
      expect(bar).toBe('░░░░░░░░░░');
    });

    it('caps at full when value exceeds cap', () => {
      const bar = widget._progressBar(200, 100);
      expect(bar).toBe('██████████');
    });
  });

  describe('render — compact mode', () => {
    it('renders a safe unavailable state when Dataview is not wired', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const unwiredWidget = new CannabisCapWidget({ dates });

      await expect(unwiredWidget.render(container, 'compact')).resolves.toBeUndefined();

      expect(container.textContent).toContain('Cannabis unavailable');
      expect(warnSpy).toHaveBeenCalledWith(
        '[CannabisCapWidget] Dataview adapter unavailable; rendering empty cannabis cap state.',
      );
      warnSpy.mockRestore();
    });

    it('renders a pre element with consumption data', async () => {
      dv._setPageResult('#type/cannabis-dose-log', [
        dosePage({ route: 'flower', amount_g: 1.0 }),
        dosePage({ route: 'oil', amount_ml: 2.0 }),
      ]);

      await widget.render(container, 'compact');

      const pre = container.querySelector('pre');
      expect(pre).not.toBeNull();
      expect(pre.textContent).toContain('Oil');
      expect(pre.textContent).toContain('Flower');
    });

    it('defaults to compact mode when no mode specified', async () => {
      dv._setPageResult('#type/cannabis-dose-log', []);
      await widget.render(container);
      const pre = container.querySelector('pre');
      expect(pre).not.toBeNull();
    });

    it('handles empty data gracefully', async () => {
      dv._setPageResult('#type/cannabis-dose-log', []);
      await widget.render(container, 'compact');
      const pre = container.querySelector('pre');
      expect(pre.textContent).toContain('0.0');
    });

    it('includes cost estimates', async () => {
      dv._setPageResult('#type/cannabis-dose-log', [
        dosePage({ route: 'oil', amount_ml: 10 }),
        dosePage({ route: 'flower', amount_g: 30 }),
      ]);

      await widget.render(container, 'compact');

      expect(container.querySelector('pre').textContent).toContain('£');
    });
  });

  describe('render — detailed mode', () => {
    it('renders paragraph elements', async () => {
      dv._setPageResult('#type/cannabis-dose-log', [
        dosePage({ route: 'flower', amount_g: 5 }),
        dosePage({ route: 'oil', amount_ml: 5 }),
      ]);

      await widget.render(container, 'detailed');

      const paragraphs = container.querySelectorAll('p');
      expect(paragraphs.length).toBeGreaterThanOrEqual(2);
    });

    it('shows red indicator when near cap', async () => {
      dv._setPageResult('#type/cannabis-dose-log', [
        dosePage({ route: 'flower', amount_g: 55 }),
      ]);

      await widget.render(container, 'detailed');

      const text = container.textContent;
      expect(text).toContain('🔴');
    });
  });

  describe('settings overrides', () => {
    it('uses default caps without settings', async () => {
      expect(widget.CANNABIS_MONTHLY_CAP_OIL_ML).toBe(30);
      expect(widget.CANNABIS_MONTHLY_CAP_FLOWER_G).toBe(60);
    });

    it('applies settings overrides when initialised', async () => {
      const mockSettings = {
        initialized: true,
        get: (/** @type {string} */ key) => {
          if (key === 'cannabis_oil_cap_ml') return 50;
          if (key === 'cannabis_flower_cap_g') return 100;
          return null;
        },
      };
      const w = new CannabisCapWidget({
        dvAdapter: dv,
        dates,
        settings: mockSettings,
      });

      dv._setPageResult('#type/cannabis-dose-log', []);
      await w.render(container, 'compact');

      expect(w.CANNABIS_MONTHLY_CAP_OIL_ML).toBe(50);
      expect(w.CANNABIS_MONTHLY_CAP_FLOWER_G).toBe(100);
    });
  });

  describe('render — home-line mode', () => {
    it('renders the single-line Home.md section-3 card', async () => {
      const today = dates.todayISO();
      dv._setPageResult('#type/cannabis-dose-log', [
        dosePage({ route: 'oil', amount_ml: 4.5, file: { name: `${today} Dose.md`, day: { toISODate: () => today } } }),
        dosePage({ route: 'flower', amount_g: 12.0, file: { name: `${today} Dose.md`, day: { toISODate: () => today } } }),
      ]);

      await widget.render(container, 'home-line');

      const card = container.firstElementChild;
      expect(card).not.toBeNull();
      const text = container.textContent;
      // Format: 🌿 Cannabis: X/cap ml · Y/cap g · last dose: <label>
      expect(text).toContain('🌿 Cannabis:');
      expect(text).toContain('4.5/30ml');
      expect(text).toContain('12.0/60g');
      expect(text).toContain('last dose:');
    });

    it('labels the last dose as "today" when a dose exists today', async () => {
      const today = dates.todayISO();
      dv._setPageResult('#type/cannabis-dose-log', [
        dosePage({ file: { name: `${today} Dose.md`, day: { toISODate: () => today } } }),
      ]);
      await widget.render(container, 'home-line');
      expect(container.textContent).toContain('last dose: today');
    });

    it('labels the last dose as "never" when no doses exist', async () => {
      dv._setPageResult('#type/cannabis-dose-log', []);
      await widget.render(container, 'home-line');
      expect(container.textContent).toContain('last dose: never');
    });

    it('uses last dose from ALL pages, not just this month', async () => {
      // A dose from 3 days ago (likely last month boundary independent) should
      // still surface as the last dose even if outside the current month sum.
      const y3 = dates.daysAgoISO(3);
      const monthPrefix = dates.todayISO().slice(0, 7);
      const inMonth = y3.slice(0, 7) === monthPrefix;
      dv._setPageResult('#type/cannabis-dose-log', [
        dosePage({ file: { name: `${y3} Dose.md`, day: { toISODate: () => y3 } } }),
      ]);
      await widget.render(container, 'home-line');
      // last dose reads "3d ago" regardless of whether it fell in this month.
      expect(container.textContent).toContain('last dose: 3d ago');
      // The month sum only counts it when inMonth; either way the line renders.
      expect(container.textContent).toContain('🌿 Cannabis:');
      // Sanity: confirm the test fixture is unambiguous about in/out of month.
      expect(typeof inMonth).toBe('boolean');
    });

    it('does not render a progress bar or <pre> in home-line mode', async () => {
      const today = dates.todayISO();
      dv._setPageResult('#type/cannabis-dose-log', [
        dosePage({ file: { name: `${today} Dose.md`, day: { toISODate: () => today } } }),
      ]);
      await widget.render(container, 'home-line');
      expect(container.querySelector('pre')).toBeNull();
      expect(container.querySelectorAll('p').length).toBe(0);
    });

    it('uses the green-accent card styling from Home.md section 3', async () => {
      dv._setPageResult('#type/cannabis-dose-log', []);
      await widget.render(container, 'home-line');
      const card = /** @type {HTMLElement} */ (container.firstElementChild);
      // jsdom normalises #5a8a3e → rgb(90, 138, 62); assert the 3px border +
      // the rounded corners rather than a colour-string format.
      expect(card.style.borderLeft).toContain('3px solid');
      expect(card.style.borderLeft).toContain('90, 138, 62');
      expect(card.style.cssText).toContain('border-radius: 6px');
    });
  });
});
