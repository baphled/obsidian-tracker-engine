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
    lineChart: vi.fn(() => {}),
    barChart: vi.fn(() => {}),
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
});
