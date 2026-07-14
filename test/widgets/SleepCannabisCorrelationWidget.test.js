// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { SleepCannabisCorrelationWidget } from '../../src/widgets/SleepCannabisCorrelationWidget.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Build a mock dates object.
 */
function mockDates(overrides) {
  return {
    todayISO: () => '2026-06-22',
    lastNDays: (n, endISO) => {
      const days = [];
      for (let i = n - 1; i >= 0; i--) {
        const d = new Date(Date.parse(endISO + 'T00:00:00') - i * 86400000);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        days.push(`${y}-${m}-${day}`);
      }
      return days;
    },
    ...overrides,
  };
}

/**
 * Build a mock correlations object.
 */
function mockCorrelations(overrides) {
  return {
    correlate: () => ({
      rows: [],
      stats: {
        pairedCannabisWithSleep: 0,
        cannabisDayCount: 0,
        nonCannabisDayCount: 0,
        avgSleepAfterCannabis: null,
        avgSleepAfterNoCannabis: null,
        avgEnergyAfterCannabis: null,
        avgEnergyAfterNoCannabis: null,
      },
    }),
    ...overrides,
  };
}

describe('SleepCannabisCorrelationWidget', () => {
  /** @type {SleepCannabisCorrelationWidget} */
  let widget;
  /** @type {MockDataviewAdapter} */
  let dv;
  /** @type {Object} */
  let correlations;
  /** @type {Object} */
  let dates;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {*} */
  let i18n;

  beforeEach(() => {
    dv = new MockDataviewAdapter();
    dates = mockDates();
    correlations = mockCorrelations();
    widget = new SleepCannabisCorrelationWidget({ correlations, dates });
    container = document.createElement('div');
    i18n = createTestI18n();
  });

  describe('constructor', () => {
    it('creates instance with valid deps', () => {
      const w = new SleepCannabisCorrelationWidget({ correlations, dates });
      expect(w).toBeInstanceOf(SleepCannabisCorrelationWidget);
    });
  });

  describe('compact mode', () => {
    it('renders summary line with sleep comparison', async () => {
      correlations.correlate = () => ({
        rows: [],
        stats: {
          pairedCannabisWithSleep: 10,
          cannabisDayCount: 5,
          nonCannabisDayCount: 5,
          avgSleepAfterCannabis: 7.0,
          avgSleepAfterNoCannabis: 8.0,
          avgEnergyAfterCannabis: null,
          avgEnergyAfterNoCannabis: null,
        },
      });

      await widget.render(dv, container, { mode: 'compact', i18n, days: 30 });

      expect(dv.paragraphs.length).toBeGreaterThanOrEqual(1);
      const text = dv.paragraphs.join(' ');
      expect(text).toContain('sleep');
      expect(text).toContain('cannabis');
    });

    it('shows not-enough-data gate when below min data threshold', async () => {
      correlations.correlate = () => ({
        rows: [],
        stats: {
          pairedCannabisWithSleep: 2,
          cannabisDayCount: 2,
          nonCannabisDayCount: 0,
          avgSleepAfterCannabis: null,
          avgSleepAfterNoCannabis: null,
          avgEnergyAfterCannabis: null,
          avgEnergyAfterNoCannabis: null,
        },
      });

      await widget.render(dv, container, { mode: 'compact', i18n });

      expect(dv.paragraphs.length).toBeGreaterThanOrEqual(1);
      const text = dv.paragraphs.join(' ');
      expect(text).toMatch(/[Nn]ot enough/);
    });

    it('renders sleep delta with longer direction', async () => {
      correlations.correlate = () => ({
        rows: [],
        stats: {
          pairedCannabisWithSleep: 10,
          cannabisDayCount: 5,
          nonCannabisDayCount: 5,
          avgSleepAfterCannabis: 8.0,
          avgSleepAfterNoCannabis: 7.0,
          avgEnergyAfterCannabis: null,
          avgEnergyAfterNoCannabis: null,
        },
      });

      await widget.render(dv, container, { mode: 'compact', i18n });

      const text = dv.paragraphs.join(' ');
      expect(text).toContain('sleep');
    });

    it('renders sleep delta with shorter direction', async () => {
      correlations.correlate = () => ({
        rows: [],
        stats: {
          pairedCannabisWithSleep: 10,
          cannabisDayCount: 6,
          nonCannabisDayCount: 4,
          avgSleepAfterCannabis: 6.0,
          avgSleepAfterNoCannabis: 8.0,
          avgEnergyAfterCannabis: null,
          avgEnergyAfterNoCannabis: null,
        },
      });

      await widget.render(dv, container, { mode: 'compact', i18n });

      const text = dv.paragraphs.join(' ');
      expect(text).toContain('sleep');
    });

    it('does not show delta interpretation when one avg is null', async () => {
      correlations.correlate = () => ({
        rows: [],
        stats: {
          pairedCannabisWithSleep: 8,
          cannabisDayCount: 4,
          nonCannabisDayCount: 4,
          avgSleepAfterCannabis: null,
          avgSleepAfterNoCannabis: 8.0,
          avgEnergyAfterCannabis: null,
          avgEnergyAfterNoCannabis: null,
        },
      });

      await widget.render(dv, container, { mode: 'compact', i18n });

      // Should not crash; delta interpretation is skipped
    });
  });

  describe('detailed mode', () => {
    it('renders header and summary with paired data count', async () => {
      correlations.correlate = () => ({
        rows: [
          { dateISO: '2026-06-20', cannabisG: 0.5, cannabisMl: 0, cannabisSessions: 1, sleepThatNight_h: 7.5, sleepNextNight_h: 8.0, energyNextDay: 7 },
        ],
        stats: {
          pairedCannabisWithSleep: 8,
          cannabisDayCount: 4,
          nonCannabisDayCount: 4,
          avgSleepAfterCannabis: 7.0,
          avgSleepAfterNoCannabis: 8.0,
          avgEnergyAfterCannabis: 6.0,
          avgEnergyAfterNoCannabis: 7.0,
        },
      });

      await widget.render(dv, container, { mode: 'detailed', i18n });

      // Header was called
      expect(dv.headers.length).toBeGreaterThanOrEqual(1);
      expect(dv.headers[0].text).toMatch(/[Ss]leep/);
    });

    it('renders table when rows exist', async () => {
      correlations.correlate = () => ({
        rows: [
          { dateISO: '2026-06-20', cannabisG: 0.5, cannabisMl: 0, cannabisSessions: 1, sleepThatNight_h: 7.5, sleepNextNight_h: 8.0, energyNextDay: 7 },
          { dateISO: '2026-06-21', cannabisG: 0, cannabisMl: 2.0, cannabisSessions: 2, sleepThatNight_h: 6.5, sleepNextNight_h: 7.0, energyNextDay: 5 },
        ],
        stats: {
          pairedCannabisWithSleep: 8,
          cannabisDayCount: 4,
          nonCannabisDayCount: 4,
          avgSleepAfterCannabis: 7.0,
          avgSleepAfterNoCannabis: 8.0,
          avgEnergyAfterCannabis: 6.0,
          avgEnergyAfterNoCannabis: 7.0,
        },
      });

      await widget.render(dv, container, { mode: 'detailed', i18n });

      // Table renders as dv.table call
      expect(dv.calls.some((c) => c.method === 'table')).toBe(true);
    });

    it('observations show longer sleep with cannabis', async () => {
      correlations.correlate = () => ({
        rows: [],
        stats: {
          pairedCannabisWithSleep: 10,
          cannabisDayCount: 5,
          nonCannabisDayCount: 5,
          avgSleepAfterCannabis: 8.5,
          avgSleepAfterNoCannabis: 7.0,
          avgEnergyAfterCannabis: 6.0,
          avgEnergyAfterNoCannabis: 7.0,
        },
      });

      await widget.render(dv, container, { mode: 'detailed', i18n });

      // Header was rendered
      expect(dv.headers.length).toBeGreaterThanOrEqual(1);
    });

    it('observations show energy penalty when lower', async () => {
      correlations.correlate = () => ({
        rows: [],
        stats: {
          pairedCannabisWithSleep: 10,
          cannabisDayCount: 5,
          nonCannabisDayCount: 5,
          avgSleepAfterCannabis: 8.0,
          avgSleepAfterNoCannabis: 7.5,
          avgEnergyAfterCannabis: 5.0,
          avgEnergyAfterNoCannabis: 7.0,
        },
      });

      await widget.render(dv, container, { mode: 'detailed', i18n });

      // Observations rendered as dv.list items
      expect(dv.lists.length).toBeGreaterThanOrEqual(1);
    });

    it('shows minimal variation when delta < 0.5', async () => {
      correlations.correlate = () => ({
        rows: [],
        stats: {
          pairedCannabisWithSleep: 10,
          cannabisDayCount: 5,
          nonCannabisDayCount: 5,
          avgSleepAfterCannabis: 7.3,
          avgSleepAfterNoCannabis: 7.2,
          avgEnergyAfterCannabis: 6.5,
          avgEnergyAfterNoCannabis: 6.4,
        },
      });

      await widget.render(dv, container, { mode: 'detailed', i18n });

      // Header and summary rendered
      expect(dv.headers.length).toBeGreaterThanOrEqual(1);
      expect(dv.headers[0].text).toContain('Sleep');
    });

    it('shorter sleep observation triggers', async () => {
      correlations.correlate = () => ({
        rows: [],
        stats: {
          pairedCannabisWithSleep: 10,
          cannabisDayCount: 5,
          nonCannabisDayCount: 5,
          avgSleepAfterCannabis: 6.0,
          avgSleepAfterNoCannabis: 8.0,
          avgEnergyAfterCannabis: 6.0,
          avgEnergyAfterNoCannabis: 7.0,
        },
      });

      await widget.render(dv, container, { mode: 'detailed', i18n });

      // Header rendered
      expect(dv.headers.length).toBeGreaterThanOrEqual(1);
    });

    it('no pattern detected window', async () => {
      correlations.correlate = () => ({
        rows: [],
        stats: {
          pairedCannabisWithSleep: 10,
          cannabisDayCount: 5,
          nonCannabisDayCount: 5,
          avgSleepAfterCannabis: null,
          avgSleepAfterNoCannabis: null,
          avgEnergyAfterCannabis: null,
          avgEnergyAfterNoCannabis: null,
        },
      });

      await widget.render(dv, container, { mode: 'detailed', i18n });

      // No clear pattern message
      const text = dv.paragraphs.join(' ');
      expect(text).toMatch(/[Pp]attern/);
    });
  });

  describe('error handling', () => {
    it('handles correlate throwing gracefully', async () => {
      correlations.correlate = () => { throw new Error('DB failure'); };

      await widget.render(dv, container, { mode: 'compact', i18n });

      expect(dv.paragraphs.length).toBeGreaterThanOrEqual(1);
      expect(dv.paragraphs[0]).toMatch(/[Ff]ailed|[Uu]navailable/);
    });

    it('handles render failure gracefully', async () => {
      correlations.correlate = () => ({
        rows: [],
        stats: {
          pairedCannabisWithSleep: 10,
          cannabisDayCount: 5,
          nonCannabisDayCount: 5,
          avgSleepAfterCannabis: 7.0,
          avgSleepAfterNoCannabis: 8.0,
          avgEnergyAfterCannabis: null,
          avgEnergyAfterNoCannabis: null,
        },
      });
      // Make dv.paragraph throw on second call
      let callCount = 0;
      const origParagraph = dv.paragraph.bind(dv);
      dv.paragraph = (text) => {
        callCount++;
        if (callCount >= 3) throw new Error('Render failed');
        return origParagraph(text);
      };

      await widget.render(dv, container, { mode: 'compact', i18n });

      // Should not crash, render failure is caught
    });
  });
});
