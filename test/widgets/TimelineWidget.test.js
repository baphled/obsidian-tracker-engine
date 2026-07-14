// @ts-check
/**
 * TimelineWidget tests — visual vertical timeline rendering.
 *
 * British English throughout.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TimelineWidget } from '../../src/widgets/TimelineWidget.js';
import { createTestI18n } from '../helpers/i18n.js';

const i18n = createTestI18n();

/**
 * Create a mock CrossTrackerTimeline instance.
 * @param {Array<Object>} events - events to return from gatherEvents
 * @returns {Object}
 */
function mockTimeline(events = []) {
  return {
    gatherEvents: vi.fn(() => events),
  };
}

/**
 * Create a mock Dataview page.
 * @param {Object} overrides
 * @returns {Object}
 */
function mockPage(overrides = {}) {
  return {
    file: {
      path: overrides.path || 'path/to/entry.md',
      name: overrides.name || 'entry.md',
      day: overrides.day ? { toISODate: () => overrides.day } : null,
    },
    ...overrides,
  };
}

/**
 * Create a timed event for tests.
 * @param {Object} opts
 * @returns {Object}
 */
function timedEvent({ time, sortKey, kind, label, icon, summary, page }) {
  return { time, sortKey, kind, label, icon: icon || '🌿', summary: summary || '', page: page || mockPage() };
}

/**
 * Create an untimed event for tests.
 * @param {Object} opts
 * @returns {Object}
 */
function untimedEvent({ kind, label, icon, summary, page }) {
  return { time: null, sortKey: Number.POSITIVE_INFINITY, kind, label, icon: icon || '💤', summary: summary || '', page: page || mockPage() };
}

describe('TimelineWidget', () => {
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    container = document.createElement('div');
  });

  it('renders empty state when no events', () => {
    const timeline = mockTimeline([]);
    const widget = new TimelineWidget({ timeline, i18n });

    widget.render({}, container, '2026-06-09', []);
    expect(container.textContent).toContain('No entries logged');
  });

  it('renders heading and vertical timeline structure', () => {
    const events = [
      timedEvent({ time: '08:30', sortKey: 510, kind: 'dose', label: 'Cannabis', icon: '🌿', summary: 'OG Kush 0.1g' }),
    ];
    const timeline = mockTimeline(events);
    const widget = new TimelineWidget({ timeline, i18n });

    widget.render({}, container, '2026-06-09', [{}]);
    expect(container.textContent).toContain('🌿');
    expect(container.textContent).toContain('OG Kush 0.1g');
    expect(container.textContent).toContain('08:30');
  });

  it('groups events by time-of-day period', () => {
    const events = [
      timedEvent({ time: '08:30', sortKey: 510, kind: 'dose', label: 'Morning Cannabis', icon: '🌿', summary: 'OG Kush' }),
      timedEvent({ time: '14:00', sortKey: 840, kind: 'food', label: 'Lunch', icon: '🍞', summary: 'Salad' }),
      timedEvent({ time: '19:30', sortKey: 1170, kind: 'caffeine', label: 'Tea', icon: '☕', summary: 'Green tea' }),
    ];
    const timeline = mockTimeline(events);
    const widget = new TimelineWidget({ timeline, i18n });

    widget.render({}, container, '2026-06-09', [{}]);
    const text = container.textContent;

    // Should contain period labels
    expect(text).toContain('Morning');
    expect(text).toContain('Afternoon');
    expect(text).toContain('Evening');

    // Should not contain a night label (no night events)
    expect(text).not.toMatch(/Night/);
  });

  it('puts untimed events in a daily section', () => {
    const events = [
      untimedEvent({ kind: 'sleep', label: 'Sleep', icon: '💤', summary: '7.5h good' }),
      timedEvent({ time: '08:30', sortKey: 510, kind: 'dose', label: 'Cannabis', icon: '🌿', summary: 'OG Kush' }),
    ];
    const timeline = mockTimeline(events);
    const widget = new TimelineWidget({ timeline, i18n });

    widget.render({}, container, '2026-06-09', [{}]);
    const text = container.textContent;

    // Should contain timed event
    expect(text).toContain('08:30');
    expect(text).toContain('🌿');
    expect(text).toContain('OG Kush');

    // Should contain daily entry
    expect(text).toContain('💤');
    expect(text).toContain('7.5h good');
  });

  it('renders events in the order provided by gatherEvents (already sorted)', () => {
    // gatherEvents returns events sorted by sortKey. TimelineWidget renders
    // them in that order within period groups.
    const events = [
      timedEvent({ time: '08:30', sortKey: 510, kind: 'dose', label: 'Cannabis', icon: '🌿', summary: 'OG Kush' }),
      timedEvent({ time: '14:00', sortKey: 840, kind: 'food', label: 'Lunch', icon: '🍞', summary: 'Pizza' }),
    ];
    const timeline = mockTimeline(events);
    const widget = new TimelineWidget({ timeline, i18n });

    widget.render({}, container, '2026-06-09', [{}]);
    const html = container.innerHTML;

    // Morning section should appear before Afternoon section
    const morningIdx = html.indexOf('Morning');
    const afternoonIdx = html.indexOf('Afternoon');
    expect(morningIdx).toBeGreaterThan(0);
    expect(afternoonIdx).toBeGreaterThan(0);
    expect(morningIdx).toBeLessThan(afternoonIdx);
  });

  it('renders open links for entries with page paths', () => {
    const page = mockPage({ path: 'tracker/cannabis/dose-2026-06-09-0830.md' });
    const events = [
      timedEvent({ time: '08:30', sortKey: 510, kind: 'dose', label: 'Cannabis', icon: '🌿', summary: 'OG Kush', page }),
    ];
    const timeline = mockTimeline(events);
    const widget = new TimelineWidget({ timeline, i18n });

    widget.render({}, container, '2026-06-09', [{}]);
    expect(container.innerHTML).toContain('open');
  });

  it('does not render open link when page has no path', () => {
    const page = mockPage({ path: null });
    page.file.path = null;
    const events = [
      timedEvent({ time: '08:30', sortKey: 510, kind: 'dose', label: 'Cannabis', icon: '🌿', summary: 'OG Kush', page }),
    ];
    const timeline = mockTimeline(events);
    const widget = new TimelineWidget({ timeline, i18n });

    widget.render({}, container, '2026-06-09', [{}]);
    expect(container.textContent).not.toContain('open');
  });

  it('uses i18n for all user-facing strings', () => {
    const customI18n = createTestI18n();
    // Override t to return a marker
    const tSpy = vi.fn((key) => `[${key}]`);
    const customI18nWithSpy = { t: tSpy };

    const events = [
      timedEvent({ time: '08:30', sortKey: 510, kind: 'dose', label: 'Cannabis', icon: '🌿', summary: 'OG Kush' }),
    ];
    const timeline = mockTimeline(events);
    const widget = new TimelineWidget({ timeline, i18n: customI18nWithSpy });

    widget.render({}, container, '2026-06-09', [{}]);

    // Should have called i18n for period labels and open links
    expect(tSpy).toHaveBeenCalledWith('timeline.period_morning', {});
    expect(tSpy).toHaveBeenCalledWith('timeline.open', {});
    expect(tSpy).toHaveBeenCalledWith('timeline.open_title', {});
  });

  it('handles empty events array gracefully', () => {
    const timeline = mockTimeline([]);
    const widget = new TimelineWidget({ timeline, i18n });

    widget.render({}, container, '2026-06-09', []);
    expect(container.children.length).toBe(1);
  });

  it('passes dv, dateISO and configs to gatherEvents', () => {
    const events = [
      timedEvent({ time: '08:30', sortKey: 510, kind: 'dose', label: 'Cannabis', icon: '🌿', summary: 'OG Kush' }),
    ];
    const mockDv = { pages: vi.fn() };
    const timeline = mockTimeline(events);
    const widget = new TimelineWidget({ timeline, i18n });

    const configs = [{ tag: '#type/cannabis', kind: 'dose' }];
    widget.render(mockDv, container, '2026-06-09', configs);

    expect(timeline.gatherEvents).toHaveBeenCalledWith(mockDv, '2026-06-09', configs);
  });

  it('renders multiple events in the same period', () => {
    const events = [
      timedEvent({ time: '08:30', sortKey: 510, kind: 'dose', label: 'Cannabis', icon: '🌿', summary: 'OG Kush 0.1g' }),
      timedEvent({ time: '09:15', sortKey: 555, kind: 'caffeine', label: 'Coffee', icon: '☕', summary: 'Black coffee 100mg' }),
      timedEvent({ time: '10:00', sortKey: 600, kind: 'supplement', label: 'Supplement', icon: '💊', summary: 'Magnesium 200mg' }),
    ];
    const timeline = mockTimeline(events);
    const widget = new TimelineWidget({ timeline, i18n });

    widget.render({}, container, '2026-06-09', [{}]);
    const text = container.textContent;

    // All three entries should be visible
    expect(text).toContain('OG Kush');
    expect(text).toContain('Black coffee');
    expect(text).toContain('Magnesium');
  });

  it('renders the period "Early" for midnight to 5:59am entries', () => {
    const events = [
      timedEvent({ time: '02:30', sortKey: 150, kind: 'check', label: 'State Check', icon: '📊', summary: 'Woke up' }),
    ];
    const timeline = mockTimeline(events);
    const widget = new TimelineWidget({ timeline, i18n });

    widget.render({}, container, '2026-06-09', [{}]);
    expect(container.textContent).toContain('Early');
    expect(container.textContent).toContain('02:30');
  });
});
