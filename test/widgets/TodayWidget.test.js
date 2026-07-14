// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { TodayWidget } from '../../src/widgets/TodayWidget.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Build a mock page-like object for testing.
 */
function mockPage(dateISO, data = {}) {
  return {
    file: {
      day: dateISO ? { toISODate: () => dateISO } : null,
      path: "path/to/note.md",
      name: "Note.md",
    },
    ...data,
  };
}

describe('TodayWidget', () => {
  /** @type {TodayWidget} */
  let widget;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {TrackerDates} */
  let td;
  /** @type {*} */
  let i18n;

  beforeEach(() => {
    td = new TrackerDates();
    widget = new TodayWidget();
    container = document.createElement('div');
    i18n = createTestI18n();
  });

  it('renders "Not logged yet today" when no pages', () => {
    widget.render(container, {
      pages: [],
      todayISO: '2026-06-07',
      label: 'Test',
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('Not logged yet today');
  });

  it('renders "Logged today ✓" when pages exist for today', () => {
    widget.render(container, {
      pages: [mockPage('2026-06-07')],
      todayISO: '2026-06-07',
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('Logged today');
  });

  it('shows streak count', () => {
    const pages = [
      mockPage('2026-06-07'),
      mockPage('2026-06-06'),
      mockPage('2026-06-05'),
    ];
    widget.render(container, {
      pages,
      todayISO: '2026-06-07',
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('Streak');
    expect(container.textContent).toContain('3d');
  });

  it('shows 7-day strip', () => {
    widget.render(container, {
      pages: [mockPage('2026-06-07'), mockPage('2026-06-05')],
      todayISO: '2026-06-07',
      trackerDates: td,
      i18n,
    });
    const text = container.textContent;
    expect(text).toMatch(/[○●]/);
  });

  it('shows this week / this month counts', () => {
    widget.render(container, {
      pages: [mockPage('2026-06-07'), mockPage('2026-06-06')],
      todayISO: '2026-06-07',
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('This week');
    expect(container.textContent).toContain('this month');
  });

  it('shows label and icon from ctx', () => {
    widget.render(container, {
      pages: [],
      todayISO: '2026-06-07',
      label: 'Caffeine',
      icon: '☕',
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('☕');
    expect(container.textContent).toContain('Caffeine');
  });

  it('handles null ctx gracefully', () => {
    widget.render(container, { i18n });
    expect(container.textContent).toContain('Not logged yet today');
  });

  it('handles empty ctx gracefully', () => {
    widget.render(container, { i18n });
    expect(container.textContent).toContain('Not logged yet today');
  });

  it('falls back to tag when no label', () => {
    widget.render(container, {
      pages: [],
      todayISO: '2026-06-07',
      tag: 'type/test-log',
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('type/test-log');
  });

  it('shows streak 0 when no pages logged', () => {
    widget.render(container, {
      pages: [],
      todayISO: '2026-06-07',
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('Streak 0d');
  });

  it('works without trackerDates in ctx (falls back to new instance)', () => {
    widget.render(container, {
      pages: [mockPage('2026-06-07')],
      todayISO: '2026-06-07',
      i18n,
    });
    expect(container.children.length).toBe(1);
  });
});
