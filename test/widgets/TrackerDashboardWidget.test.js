// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { TrackerDashboardWidget } from '../../src/widgets/TrackerDashboardWidget.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { createTestI18n } from '../helpers/i18n.js';

function mockPage(dateISO, fileName) {
  return {
    file: {
      day: dateISO ? { toISODate: () => dateISO } : null,
      path: `path/to/${fileName}`,
      name: fileName,
    },
  };
}

function mockPageWithData(dateISO, fileName, extra) {
  return { ...mockPage(dateISO, fileName), ...extra };
}

function createConfigStore() {
  const configs = {
    'type/caffeine-log': {
      tag: 'type/caffeine-log',
      label: 'Caffeine',
      icon: '☕',
      required: ['dose', 'time'],
      active: true,
    },
    'type/sleep-log': {
      tag: 'type/sleep-log',
      label: 'Sleep',
      icon: '💤',
      required: [],
      active: true,
    },
    'type/sleep': {
      tag: 'type/sleep',
      label: 'Daily Sleep',
      icon: '💤',
      required: ['restedness'],
      active: true,
    },
    'type/state-check-log': {
      tag: 'type/state-check-log',
      label: 'State Check',
      icon: '⚡',
      required: ['energy'],
      active: true,
    },
  };

  return {
    tags: () => Object.keys(configs),
    config: (tag) => configs[tag] || null,
    allConfigs: () => new Map(Object.entries(configs)),
  };
}

function createDvAdapter(pageMap) {
  return {
    pages(query) {
      return pageMap[query] ? [...pageMap[query]] : [];
    },
    fileLink(path) {
      return `[[${path}]]`;
    },
  };
}

describe('TrackerDashboardWidget', () => {
  /** @type {TrackerDashboardWidget} */
  let widget;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {TrackerDates} */
  let trackerDates;
  /** @type {*} */
  let i18n;

  beforeEach(() => {
    widget = new TrackerDashboardWidget();
    container = document.createElement('div');
    trackerDates = new TrackerDates();
    i18n = createTestI18n();
  });

  it('renders a tracker selector and dashboard for the first tracker', () => {
    widget.render(container, {
      configStore: createConfigStore(),
      dvAdapter: createDvAdapter({
        '#type/caffeine-log': [
          mockPageWithData('2026-06-07', '2026-06-07 Caffeine.md', { mg_estimated: 200 }),
          mockPageWithData('2026-06-06', '2026-06-06 Caffeine.md', { mg_estimated: 150 }),
          mockPageWithData('2026-06-05', '2026-06-05 Caffeine.md', { mg_estimated: 300 }),
          mockPageWithData('2026-06-04', '2026-06-04 Caffeine.md', { mg_estimated: 100 }),
          mockPageWithData('2026-06-03', '2026-06-03 Caffeine.md', { mg_estimated: 250 }),
          mockPageWithData('2026-06-02', '2026-06-02 Caffeine.md', { mg_estimated: 175 }),
        ],
      }),
      trackerDates,
      todayISO: '2026-06-07',
      i18n,
    });

    expect(container.querySelector('select')).not.toBeNull();
    expect(container.textContent).toContain('Select a tracker');
    expect(container.textContent).toContain('☕');
    expect(container.textContent).toContain('Caffeine');
    expect(container.textContent).toContain('type/caffeine-log');
    expect(container.textContent).toContain('6 entries');
    expect(container.textContent).toContain('6 this week');
    expect(container.textContent).toContain('6 this month');
    expect(container.textContent).toContain('Last: today');
    expect(container.textContent).toContain('Required: dose, time');
    expect(container.textContent).toContain('Recent entries');
    expect(container.textContent).toContain('2026-06-07 Caffeine.md');
    expect(container.textContent).toContain('Caffeine per day');
    expect(container.querySelectorAll('[style*="height: 100%"]').length).toBeGreaterThanOrEqual(6);
    expect(container.textContent).toContain('200mg');
  });

  it('re-renders the dashboard when a new tracker is selected', () => {
    widget.render(container, {
      configStore: createConfigStore(),
      dvAdapter: createDvAdapter({
        '#type/caffeine-log': [mockPage('2026-06-07', 'Caffeine.md')],
        '#type/sleep-log': [mockPage('2026-06-06', 'Sleep.md')],
      }),
      trackerDates,
      todayISO: '2026-06-07',
      i18n,
    });

    const select = container.querySelector('select');
    expect(select).not.toBeNull();
    if (!select) throw new Error('Expected select element');

    select.value = 'type/sleep-log';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(container.textContent).toContain('Sleep');
    expect(container.textContent).toContain('Sleep.md');
    expect(container.textContent).not.toContain('Required: dose, time');
    expect(container.textContent).not.toContain('Sleep hours');
  });

  it('shows a graceful empty state when configStore is missing', () => {
    widget.render(container, {
      dvAdapter: createDvAdapter({}),
      trackerDates,
      i18n,
    });

    expect(container.textContent).toContain('No trackers configured');
  });

  it('renders chart section with zero data gracefully', () => {
    widget.render(container, {
      configStore: createConfigStore(),
      dvAdapter: createDvAdapter({
        '#type/caffeine-log': [
          mockPage('2026-06-07', '2026-06-07 Caffeine.md'),
          mockPage('2026-06-06', '2026-06-06 Caffeine.md'),
        ],
      }),
      trackerDates,
      todayISO: '2026-06-07',
      i18n,
    });

    expect(container.textContent).toContain('Caffeine per day');
    const allText = container.textContent;
    const dashCount = (allText.match(/—/g) || []).length;
    expect(dashCount).toBeGreaterThanOrEqual(2);
  });

  it('renders dual-bars chart for sleep tracker', () => {
    widget.render(container, {
      configStore: createConfigStore(),
      dvAdapter: createDvAdapter({
        '#type/caffeine-log': [mockPage('2026-06-07', 'Caffeine.md')],
        '#type/sleep-log': [mockPage('2026-06-06', 'Sleep.md')],
        '#type/sleep': [
          mockPageWithData('2026-06-07', '2026-06-07 Sleep.md', { hours_slept: 7.5, restedness: 8 }),
          mockPageWithData('2026-06-06', '2026-06-06 Sleep.md', { hours_slept: 6.2, restedness: 5 }),
          mockPageWithData('2026-06-05', '2026-06-05 Sleep.md', { hours_slept: 8.0, restedness: 9 }),
        ],
      }),
      trackerDates,
      todayISO: '2026-06-07',
      i18n,
    });

    const select = container.querySelector('select');
    expect(select).not.toBeNull();
    if (!select) throw new Error('Expected select element');

    select.value = 'type/sleep';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(container.textContent).toContain('Sleep & rest');
    expect(container.textContent).toContain('Hours');
    expect(container.textContent).toContain('Rested');
    expect(container.textContent).toContain('7.5h');
    expect(container.textContent).toContain('8/10');
    expect(container.querySelectorAll('[style*="height: 14px"]').length).toBeGreaterThanOrEqual(7);
  });

  it('renders heatmap chart for state check tracker', () => {
    widget.render(container, {
      configStore: createConfigStore(),
      dvAdapter: createDvAdapter({
        '#type/caffeine-log': [mockPage('2026-06-07', 'Caffeine.md')],
        '#type/sleep-log': [mockPage('2026-06-06', 'Sleep.md')],
        '#type/state-check-log': [
          mockPageWithData('2026-06-07', '2026-06-07 State Check.md', { energy: 4 }),
          mockPageWithData('2026-06-06', '2026-06-06 State Check.md', { energy: 2 }),
          mockPageWithData('2026-06-05', '2026-06-05 State Check.md', { energy: 5 }),
        ],
      }),
      trackerDates,
      todayISO: '2026-06-07',
      i18n,
    });

    const select = container.querySelector('select');
    expect(select).not.toBeNull();
    if (!select) throw new Error('Expected select element');

    select.value = 'type/state-check-log';
    select.dispatchEvent(new Event('change'));

    expect(container.textContent).toContain('Energy');
    expect(container.querySelectorAll('[style*="width: 28px"]').length).toBe(7);
    expect(container.querySelectorAll('[style*="border-radius: 6px"]').length).toBeGreaterThanOrEqual(7);
  });
});
