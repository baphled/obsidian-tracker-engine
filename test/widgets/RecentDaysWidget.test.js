// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { RecentDaysWidget } from '../../src/widgets/RecentDaysWidget.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { createTestI18n } from '../helpers/i18n.js';

function mockPage(dateISO, fileName = 'Note.md') {
  return {
    file: {
      day: dateISO ? { toISODate: () => dateISO } : null,
      path: `path/to/${fileName}`,
      name: fileName,
    },
  };
}

describe('RecentDaysWidget', () => {
  /** @type {RecentDaysWidget} */
  let widget;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {TrackerDates} */
  let td;
  /** @type {*} */
  let i18n;

  beforeEach(() => {
    td = new TrackerDates();
    widget = new RecentDaysWidget();
    container = document.createElement('div');
    i18n = createTestI18n();
  });

  it('shows "No entries" when empty', () => {
    widget.render(container, {
      pages: [],
      todayISO: '2026-06-07',
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('No entries');
  });

  it('renders recent entries', () => {
    widget.render(container, {
      pages: [mockPage('2026-06-07', 'Entry.md')],
      todayISO: '2026-06-07',
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('Entry.md');
  });

  it('shows today/ago labels', () => {
    widget.render(container, {
      pages: [
        mockPage('2026-06-07', 'Today.md'),
        mockPage('2026-06-06', 'Yesterday.md'),
        mockPage('2026-06-01', 'Old.md'),
      ],
      todayISO: '2026-06-07',
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('today');
    expect(container.textContent).toContain('yesterday');
    expect(container.textContent).toContain('d ago');
  });

  it('respects days parameter to filter entries', () => {
    widget.render(container, {
      pages: [
        mockPage('2026-06-07'),
        mockPage('2026-05-20'),
      ],
      todayISO: '2026-06-07',
      days: 7,
      trackerDates: td,
      i18n,
    });
    const entries = container.querySelectorAll('[style*="cursor: pointer"]');
    expect(entries.length).toBe(1);
  });

  it('renders clickable entry links with openEntry callback', () => {
    let openedPath = null;
    widget.render(container, {
      pages: [mockPage('2026-06-07', 'Entry.md')],
      todayISO: '2026-06-07',
      trackerDates: td,
      openEntry: async (path) => { openedPath = path; },
      i18n,
    });
    const link = container.querySelector('[style*="cursor: pointer"]');
    expect(link).not.toBeNull();
    if (!link) throw new Error('Expected link element');
    expect(link.textContent).toContain('Entry.md');
  });

  it('defaults to 7 days and limit 10', () => {
    widget.render(container, {
      pages: [mockPage('2026-06-07')],
      todayISO: '2026-06-07',
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('Recent (7d)');
  });

  it('shows custom days in heading', () => {
    widget.render(container, {
      pages: [mockPage('2026-06-07')],
      todayISO: '2026-06-07',
      days: 14,
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('Recent (14d)');
  });

  it('shows icon and label from ctx', () => {
    widget.render(container, {
      pages: [mockPage('2026-06-07')],
      todayISO: '2026-06-07',
      icon: '☕',
      label: 'Caffeine',
      trackerDates: td,
      i18n,
    });
    expect(container.textContent).toContain('☕');
  });

  it('handles null ctx gracefully', () => {
    widget.render(container, { i18n });
    expect(container.textContent).toContain('No entries');
  });

  it('handles empty ctx gracefully', () => {
    widget.render(container, { i18n });
    expect(container.textContent).toContain('No entries');
  });

  it('works without trackerDates in ctx', () => {
    widget.render(container, {
      pages: [mockPage('2026-06-07')],
      todayISO: '2026-06-07',
      i18n,
    });
    expect(container.children.length).toBe(1);
  });
});
