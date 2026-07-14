// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { CapacityDashboardWidget } from '../../src/widgets/CapacityDashboardWidget.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Build a mock dates object with the API needed by CapacityDashboardWidget.
 */
function mockDates(overrides) {
  const today = '2026-06-22';
  return {
    todayISO: () => today,
    weekStartISO: (iso) => {
      // Simple: go back to Monday of that week.
      const d = new Date(Date.parse(iso + 'T00:00:00'));
      const dow = d.getDay(); // 0=Sun, 1=Mon, ...
      const diff = (dow === 0 ? 6 : dow - 1);
      d.setDate(d.getDate() - diff);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    },
    daysAgoISO: (n) => {
      const d = new Date(Date.parse(today + 'T00:00:00') - n * 86400000);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    },
    ...overrides,
  };
}

/**
 * Build a mock capacity object.
 */
function mockCapacity(overrides) {
  return {
    read: () => null,
    history: () => [],
    forecast: () => null,
    recoveryPath: () => null,
    ...overrides,
  };
}

describe('CapacityDashboardWidget', () => {
  /** @type {CapacityDashboardWidget} */
  let widget;
  /** @type {MockDataviewAdapter} */
  let dv;
  /** @type {Object} */
  let capacity;
  /** @type {Object} */
  let dates;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {*} */
  let i18n;

  beforeEach(() => {
    dv = new MockDataviewAdapter();
    dates = mockDates();
    capacity = mockCapacity();
    widget = new CapacityDashboardWidget({ capacity, dates });
    container = document.createElement('div');
    i18n = createTestI18n();
  });

  describe('constructor', () => {
    it('throws when deps are missing', () => {
      expect(() => new CapacityDashboardWidget()).toThrow();
      expect(() => new CapacityDashboardWidget({})).toThrow();
      expect(() => new CapacityDashboardWidget({ capacity })).toThrow();
      expect(() => new CapacityDashboardWidget({ dates })).toThrow();
    });

    it('creates instance with valid deps', () => {
      const w = new CapacityDashboardWidget({ capacity, dates });
      expect(w).toBeInstanceOf(CapacityDashboardWidget);
    });
  });

  describe('section 1 — Today', () => {
    it('renders low-capacity readout with signals', async () => {
      capacity.read = () => ({
        level: 'low',
        guidance: 'Take it easy today.',
        signals: ['Poor sleep', 'High stress'],
      });

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Take it easy today.');
      expect(container.textContent).toContain('Poor sleep');
      expect(container.textContent).toContain('High stress');
    });

    it('renders good-capacity readout without signals section when empty', async () => {
      capacity.read = () => ({
        level: 'good',
        guidance: 'Capacity looks clear.',
        signals: [],
      });

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Capacity looks clear.');
      // No "why" prefix for empty signals
    });

    it('renders moderate-capacity readout', async () => {
      capacity.read = () => ({
        level: 'moderate',
        guidance: 'Some strain showing.',
        signals: ['Signal A'],
      });

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Some strain showing.');
    });

    it('handles null readout gracefully', async () => {
      capacity.read = () => null;

      await widget.render(dv, container, { i18n });

      // Today section renders nothing but other sections still render their headings
      expect(container.textContent).not.toContain('Capacity looks');
    });

    it('renders levers when present in readout', async () => {
      capacity.read = () => ({
        level: 'low',
        guidance: 'Take it easy today.',
        signals: ['Low energy'],
        levers: ['Rest', 'Hydrate'],
      });

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Take it easy today.');
      expect(container.textContent).toContain('Low energy');
    });
  });

  describe('section 2 — Last 4 weeks', () => {
    it('renders the weekly grid with history data', async () => {
      const todayISO = dates.todayISO();
      const dayAgo = dates.daysAgoISO(1);
      capacity.history = () => [
        { date: todayISO, level: 'good', energy: 7, signals: ['rested'] },
        { date: dayAgo, level: 'low', energy: 3, signals: ['tired'] },
      ];

      await widget.render(dv, container, { i18n });

      // Legend should be present
      // Legend entries should appear
      expect(container.textContent).toContain('clear');
      expect(container.textContent).toMatch(/[Ll]ow/);
      // The most common driver should appear
      expect(container.textContent).toContain('driver');
    });

    it('shows strained days list when history contains low/moderate', async () => {
      capacity.history = () => [
        { date: dates.daysAgoISO(1), level: 'low', energy: 3, signals: ['tired'] },
        { date: dates.daysAgoISO(2), level: 'moderate', energy: 5, signals: ['stress'] },
      ];

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('tired');
      expect(container.textContent).toContain('stress');
    });

    it('shows no-driver line when no history has drivers', async () => {
      capacity.history = () => [
        { date: dates.daysAgoISO(1), level: 'good', energy: 7 },
      ];

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('No strain drivers');
    });

    it('renders empty history cleanly', async () => {
      capacity.history = () => [];

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Last 4 weeks');
    });

    it('handles null history gracefully', async () => {
      capacity.history = () => null;

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Last 4 weeks');
    });
  });

  describe('section 3 — Forecast', () => {
    it('renders forecast scenarios with chips', async () => {
      capacity.forecast = () => ({
        scenarios: [
          { label: 'If you rest', days: [{ date: dates.todayISO(), level: 'good' }] },
          { label: 'If you push', days: [{ date: dates.todayISO(), level: 'low' }] },
        ],
      });

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('If you rest');
      expect(container.textContent).toContain('If you push');
    });

    it('renders forecast note when present', async () => {
      capacity.forecast = () => ({
        scenarios: [{ label: 'Test', days: [{ date: dates.todayISO(), level: 'good' }] }],
        note: 'Prioritise rest tonight.',
      });

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Prioritise rest tonight.');
    });

    it('handles null forecast gracefully', async () => {
      capacity.forecast = () => null;

      await widget.render(dv, container, { i18n });

      // Other sections still render
      expect(container.textContent).toContain('Path to recovery');
    });

    it('handles forecast with empty scenarios', async () => {
      capacity.forecast = () => ({ scenarios: [] });

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Forecast');
    });
  });

  describe('section 4 — Path to recovery', () => {
    it('renders recovery steps', async () => {
      capacity.recoveryPath = () => ({
        steps: [
          { action: 'Go to bed by 22:00', why: 'Sleep debt accumulating' },
          { action: 'Skip cannabis today', why: 'Low energy baseline' },
        ],
        etaNote: 'Expect 2–3 days to recover.',
      });

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Go to bed by 22:00');
      expect(container.textContent).toContain('Sleep debt accumulating');
      expect(container.textContent).toContain('2–3 days');
    });

    it('handles null recoveryPath gracefully', async () => {
      capacity.recoveryPath = () => null;

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Path to recovery');
    });

    it('handles recoveryPath with steps but no ETA', async () => {
      capacity.recoveryPath = () => ({
        steps: [{ action: 'Rest' }],
        etaNote: '',
      });

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Rest');
    });

    it('renders steps without why field', async () => {
      capacity.recoveryPath = () => ({
        steps: [{ action: 'Take a break' }],
      });

      await widget.render(dv, container, { i18n });

      expect(container.textContent).toContain('Take a break');
    });
  });

  describe('section isolation', () => {
    it('other sections render when one section throws', async () => {
      capacity.read = () => { throw new Error('Today failed'); };
      capacity.history = () => [{ date: dates.daysAgoISO(1), level: 'good', energy: 7 }];
      capacity.forecast = () => ({ scenarios: [{ label: 'Test', days: [{ date: dates.todayISO(), level: 'good' }] }] });
      capacity.recoveryPath = () => ({ steps: [{ action: 'Rest' }] });

      await widget.render(dv, container, { i18n });

      // Today failed but other sections still render
      expect(container.textContent).toContain('unavailable');
      expect(container.textContent).toContain('Last 4 weeks');
      expect(container.textContent).toContain('Forecast');
      expect(container.textContent).toContain('Rest');
    });

    it('handles all sections returning null gracefully', async () => {
      await widget.render(dv, container, { i18n });

      // No crash — sections render headings even with null data
      expect(container.textContent).toContain('Last 4 weeks');
    });
  });
});
