// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MonthlyBoardWidget } from '../../src/widgets/MonthlyBoardWidget.js';
import { createTestI18n } from '../helpers/i18n.js';

const testI18n = createTestI18n();

function createMockData() {
  return {
    meta: {
      monthLabel: 'June 2026',
      todayISO: '2026-06-10',
      monthEndISO: '2026-06-30',
      realTodayISO: '2026-06-10',
      isCurrentMonth: true,
      daysInMonth: 30,
      weeks: [{ start: '2026-06-01', end: '2026-06-07' }],
    },
    foundations: {
      sleep: {
        monthlyAvg: 7.1,
        monthlyN: 4,
        sleepDays: 4,
        weeklyAvgs: [{ start: '2026-06-01', avg: 7.1, n: 4 }],
        completionStrip: '●●●●···',
        row: Array.from({ length: 30 }, (_, i) => {
          const date = `2026-06-${String(i + 1).padStart(2, '0')}`;
          if (i === 1) return { date, kind: 'actual', value: 7.5 };
          if (i === 4) return { date, kind: 'actual', value: 6.8 };
          if (i < 9) return { date, kind: 'incomplete', value: 7.2, predicted: true };
          return { date, kind: 'future', value: null };
        }),
      },
      energy: {
        monthlyAvg: 6.5,
        monthlyN: 3,
        row: Array.from({ length: 30 }, (_, i) => {
          const date = `2026-06-${String(i + 1).padStart(2, '0')}`;
          if (i === 1) return { date, kind: 'actual', value: 6.5 };
          if (i === 4) return { date, kind: 'actual', value: 7.0 };
          if (i < 9) return { date, kind: 'incomplete', value: 6.8, predicted: true };
          return { date, kind: 'future', value: 6.8, predicted: true };
        }),
      },
    },
    comparison: {
      deltas: {
        energy: { comparable: true, dir: 'up', diff: 0.4, upIsGood: true },
      },
    },
    state: {
      energy: { monthlyAvg: 6.5, monthlyN: 3, arrow: '↗', comparison: 'up 0.4' },
      selfCare: { daysSoFar: 2, daysElapsed: 5 },
      burn: { daysSoFar: 1, daysElapsed: 5 },
      logged: [{ kind: 'actual', score: 1, label: 'calm' }],
      inferred: [{ kind: 'actual', score: 1, label: 'calm' }],
    },
    cannabis: {
      row: [{ kind: 'actual', value: 1.2 }, null, null, null, null, null, null],
      flowerWeekG: 1.2,
      flowerMonthG: 12.5,
      flowerCap: 60,
      monthPct: 20.8,
      projected: 28,
      pace: 'on track',
      perWeek: [{ start: '2026-06-01', flowerG: 1.2, sessions: 2 }],
    },
    events: {
      regulation: { monthlyTotal: 3, weeklyCounts: [0] },
      panic: { monthlyTotal: 0, weeklyCounts: [0] },
    },
    trends: { energy: { slope: 'falling' } },
  };
}

function createMockReview(overrides) {
  const defaultData = createMockData();
  const merged = overrides ? {
    ...defaultData,
    ...overrides,
    meta: { ...defaultData.meta, ...(overrides.meta || {}) },
    cannabis: { ...defaultData.cannabis, ...(overrides.cannabis || {}) },
    foundations: { ...defaultData.foundations, ...(overrides.foundations || {}) },
    state: { ...defaultData.state, ...(overrides.state || {}) },
    events: { ...defaultData.events, ...(overrides.events || {}) },
    trends: { ...defaultData.trends, ...(overrides.trends || {}) },
  } : defaultData;

  return {
    buildData: vi.fn(async () => merged),
  };
}

function createMockViz() {
  return {
    hasCharts: vi.fn(() => true),
    lineChart: vi.fn(),
    barChart: vi.fn(),
    miniBars: vi.fn((values) => {
      const d = document.createElement('div');
      d.textContent = (values || []).map((value) => (value === null ? '·' : '█')).join('');
      return d;
    }),
    meter: vi.fn((_label, _current, _target) => {
      const d = document.createElement('div');
      d.textContent = `${_label}: ${_current}/${_target}`;
      return d;
    }),
    miniBar: vi.fn(() => {
      const d = document.createElement('div');
      d.textContent = '█';
      return d;
    }),
    badge: vi.fn((text) => {
      const d = document.createElement('span');
      d.textContent = text;
      return d;
    }),
    summaryColour: vi.fn(() => 'rgba(74,138,58,0.8)'),
    scoreColour: vi.fn(() => 'rgba(74,138,58,0.8)'),
    intakeColour: vi.fn(() => 'rgba(74,138,58,0.8)'),
  };
}

describe('MonthlyBoardWidget', () => {
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    container = document.createElement('div');
  });

  it('falls back to grams when cannabis pace is undefined', async () => {
    const widget = new MonthlyBoardWidget({
      monthlyReview: createMockReview({ cannabis: { pace: undefined } }),
      viz: createMockViz(),
      i18n: testI18n,
    });

    await widget.render({}, container, { i18n: testI18n });

    expect(container.textContent).not.toContain('undefined');
    expect(container.textContent).toContain('Projected allowance end ≈ 28 g — n/a');
  });

  it('never renders an undefined cannabis cap subtitle', async () => {
    const widget = new MonthlyBoardWidget({
      monthlyReview: createMockReview({ cannabis: { flowerCap: undefined } }),
      viz: createMockViz(),
      i18n: testI18n,
    });

    await widget.render({}, container, { i18n: testI18n });

    expect(container.textContent).not.toContain('undefined g cap');
    expect(container.textContent).toContain('Allowance-period flower vs cap unavailable');
  });

  it('renders the day-by-day sleep chart as one continuous line when charts are available', async () => {
    const viz = createMockViz();
    const widget = new MonthlyBoardWidget({
      monthlyReview: createMockReview(),
      viz,
      i18n: testI18n,
    });

    await widget.render({}, container, { i18n: testI18n });

    const sleepCall = /** @type {any} */ (viz.lineChart.mock.calls.find((c) => c[2] && c[2].tag === 'sleepChart'));
    expect(sleepCall).toBeDefined();
    expect(sleepCall[1].type).toBe('line');
    const { labels, datasets } = sleepCall[1].data;
    expect(labels[0]).toBe('01');
    expect(labels[29]).toBe('30');

    const sleepDs = datasets.find((ds) => ds.label === 'Sleep h');
    expect(sleepDs).toBeDefined();
    expect(sleepDs.data).toHaveLength(30);
    expect(sleepDs.data[1]).toBe(7.5);
    expect(sleepDs.data[4]).toBe(6.8);
    expect(sleepDs.data[0]).toBe(7.2);
    expect(sleepDs.data[9]).toBeNull();
    expect(sleepDs.spanGaps).toBe(true);
    expect(typeof sleepDs.segment.borderDash).toBe('function');

    const dash = sleepDs.segment.borderDash;
    expect(dash({ p0: { index: 1 }, p1: { index: 4 } })).toBeUndefined();
    expect(dash({ p0: { index: 1 }, p1: { index: 2 } })).toEqual([5, 5]);
    expect(dash({ p0: { index: 0 }, p1: { index: 1 } })).toEqual([5, 5]);

    expect(datasets.find((ds) => ds.label === 'Sleep predicted')).toBeUndefined();
    expect(datasets.some((ds) => ds.label === '7 h target')).toBe(true);
  });

  it('renders the foundations energy chart with actual + predicted datasets and caption', async () => {
    const viz = createMockViz();
    const widget = new MonthlyBoardWidget({
      monthlyReview: createMockReview(),
      viz,
      i18n: testI18n,
    });

    await widget.render({}, container, { i18n: testI18n });

    const energyCall = /** @type {any} */ (viz.lineChart.mock.calls.find((c) => c[2] && c[2].tag === 'foundationsEnergyChart'));
    expect(energyCall).toBeDefined();
    expect(energyCall[1].type).toBe('line');
    const { labels, datasets } = energyCall[1].data;
    expect(labels).toHaveLength(30);
    expect(labels[0]).toBe('01');
    expect(labels[29]).toBe('30');

    const actualDs = datasets.find((ds) => ds.label === 'Energy actual');
    expect(actualDs).toBeDefined();
    expect(actualDs.data).toHaveLength(30);
    expect(actualDs.data[1]).toBe(6.5);
    expect(actualDs.data[4]).toBe(7.0);
    expect(actualDs.data[0]).toBeNull();
    expect(actualDs.data[9]).toBeNull();
    expect(actualDs.spanGaps).toBe(false);
    expect(actualDs.pointRadius).toBe(2);

    const predictedDs = datasets.find((ds) => ds.label === 'Energy predicted');
    expect(predictedDs).toBeDefined();
    expect(predictedDs.data[0]).toBe(6.8);
    expect(predictedDs.data[9]).toBe(6.8);
    expect(predictedDs.data[29]).toBe(6.8);
    expect(predictedDs.borderDash).toEqual([5, 5]);
    expect(predictedDs.spanGaps).toBe(true);
    expect(predictedDs.pointRadius).toBe(1);

    const y = energyCall[1].options.scales.y;
    expect(y.min).toBe(0);
    expect(y.max).toBe(10);
    expect(y.ticks.stepSize).toBe(2);

    expect(container.textContent).toContain('🔋 Energy 6.5/10');
    expect(container.textContent).toContain('↗');
    expect(container.textContent).toContain('vs last month');
  });
});
