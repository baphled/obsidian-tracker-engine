// @ts-check
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TrackerDashboardWidget } from '../../src/widgets/TrackerDashboardWidget.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { createTestI18n } from '../helpers/i18n.js';

/** @typedef {any} ChartWindow */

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
  /** @type {ChartWindow} */
  let chartWindow;

  beforeEach(() => {
    widget = new TrackerDashboardWidget();
    container = document.createElement('div');
    trackerDates = new TrackerDates();
    i18n = createTestI18n();
    chartWindow = /** @type {ChartWindow} */ (window);
    chartWindow.renderChart = vi.fn();
  });

  afterEach(() => {
    delete chartWindow.renderChart;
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
    expect(container.querySelector('[style*="min-height: 200px"]')).not.toBeNull();

    expect(chartWindow.renderChart).toHaveBeenCalledTimes(1);
    const [chartConfig, chartContainer] = chartWindow.renderChart.mock.calls[0];
    expect(chartContainer).toBeInstanceOf(HTMLElement);
    expect(chartConfig.type).toBe('bar');
    expect(chartConfig.data.labels).toEqual(['06-01', '06-02', '06-03', '06-04', '06-05', '06-06', '06-07']);
    expect(chartConfig.data.datasets[0].data).toEqual([0, 175, 250, 100, 300, 150, 200]);
    expect(chartConfig.data.datasets[0].backgroundColor).toBe('#8B4513');
    expect(chartConfig.options.plugins.legend.display).toBe(false);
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
    expect(container.querySelector('[style*="min-height: 200px"]')).not.toBeNull();
    expect(chartWindow.renderChart).toHaveBeenCalledTimes(1);
    expect(chartWindow.renderChart.mock.calls[0][0].data.datasets[0].data).toEqual([0, 0, 0, 0, 0, 0, 0]);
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

    chartWindow.renderChart.mockClear();

    const select = container.querySelector('select');
    expect(select).not.toBeNull();
    if (!select) throw new Error('Expected select element');

    select.value = 'type/sleep';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(container.textContent).toContain('Sleep & rest');
    expect(container.querySelector('[style*="min-height: 200px"]')).not.toBeNull();
    expect(chartWindow.renderChart).toHaveBeenCalledTimes(1);

    const [chartConfig, chartContainer] = chartWindow.renderChart.mock.calls[0];
    expect(chartContainer).toBeInstanceOf(HTMLElement);
    expect(chartConfig.type).toBe('bar');
    expect(chartConfig.data.labels).toEqual(['06-01', '06-02', '06-03', '06-04', '06-05', '06-06', '06-07']);
    expect(chartConfig.data.datasets[0].label).toBe('Hours');
    expect(chartConfig.data.datasets[0].data).toEqual([0, 0, 0, 0, 8, 6.2, 7.5]);
    expect(chartConfig.data.datasets[1].label).toBe('Rested');
    expect(chartConfig.data.datasets[1].data).toEqual([0, 0, 0, 0, 9, 5, 8]);
    expect(chartConfig.options.plugins.legend.display).toBe(true);
    expect(chartConfig.options.plugins.legend.position).toBe('bottom');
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

    chartWindow.renderChart.mockClear();

    const select = container.querySelector('select');
    expect(select).not.toBeNull();
    if (!select) throw new Error('Expected select element');

    select.value = 'type/state-check-log';
    select.dispatchEvent(new Event('change'));

    expect(container.textContent).toContain('Energy');
    expect(container.querySelector('[style*="min-height: 200px"]')).not.toBeNull();
    expect(chartWindow.renderChart).toHaveBeenCalledTimes(1);

    const [chartConfig, chartContainer] = chartWindow.renderChart.mock.calls[0];
    expect(chartContainer).toBeInstanceOf(HTMLElement);
    expect(chartConfig.type).toBe('bar');
    expect(chartConfig.data.labels).toEqual(['06-01', '06-02', '06-03', '06-04', '06-05', '06-06', '06-07']);
    expect(chartConfig.data.datasets[0].data).toEqual([0, 0, 0, 0, 5, 2, 4]);
    expect(chartConfig.data.datasets[0].backgroundColor).toHaveLength(7);
    expect(new Set(chartConfig.data.datasets[0].backgroundColor).size).toBeGreaterThan(1);
    expect(chartConfig.options.plugins.legend.display).toBe(false);
  });
});
