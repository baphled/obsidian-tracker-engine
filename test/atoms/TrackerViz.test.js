// @ts-check
/**
 * @jest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import { TrackerViz } from '../../src/atoms/TrackerViz.js';

describe('TrackerViz', () => {
  const v = new TrackerViz();

  it('can be instantiated', () => {
    expect(v).toBeInstanceOf(TrackerViz);
  });

  it('INFERRED_MARK returns ~', () => {
    expect(v.INFERRED_MARK).toBe('~');
  });

  it('FORECAST_MARK returns \u203a', () => {
    expect(v.FORECAST_MARK).toBe('\u203a');
  });

  it('isInferred detects inferred values', () => {
    expect(v.isInferred({ predicted: true })).toBe(true);
    expect(v.isInferred({ inferred: true })).toBe(true);
    expect(v.isInferred({ kind: 'predicted' })).toBe(true);
    expect(v.isInferred({ kind: 'inferred' })).toBe(true);
    expect(v.isInferred(null)).toBe(false);
    expect(v.isInferred({})).toBe(false);
  });

  it('isForecast detects forecast values', () => {
    expect(v.isForecast({ forecast: true })).toBe(true);
    expect(v.isForecast({ source: 'forecast' })).toBe(true);
    expect(v.isForecast({ kind: 'forecast' })).toBe(true);
  });

  it('inferredFill returns a CSS background string', () => {
    const fill = v.inferredFill('red');
    expect(fill).toContain('repeating-linear-gradient');
    expect(fill).toContain('red');
  });

  it('forecastFill returns a CSS background string', () => {
    const fill = v.forecastFill('blue');
    expect(fill).toContain('linear-gradient');
  });

  it('miniBar creates a DOM element', () => {
    const bar = v.miniBar(10, { color: 'red', max: 20 });
    expect(bar).toBeInstanceOf(HTMLDivElement);
    expect(bar.style.height).toBe('21px');
  });

  it('miniBar returns baseline stub for null value', () => {
    const bar = v.miniBar(null, { color: 'red', max: 20 });
    expect(bar).toBeInstanceOf(HTMLDivElement);
    expect(bar.style.height).toBe('0px');
  });

  it('badge creates a chip element', () => {
    const chip = v.badge('Test', 'green');
    expect(chip).toBeInstanceOf(HTMLSpanElement);
    expect(chip.textContent).toBe('Test');
  });

  it('meter creates a progress element', () => {
    const meter = v.meter('Test', 5, 10);
    expect(meter).toBeInstanceOf(HTMLDivElement);
  });

  it('scoreColour returns appropriate colours', () => {
    expect(v.scoreColour(0)).toContain('rgba(74,138,58');
    expect(v.scoreColour(4)).toContain('rgba(200,74,74');
  });

  it('summaryColour returns colour map', () => {
    const colours = v.summaryColour();
    expect(colours).toHaveProperty('energy');
    expect(colours).toHaveProperty('sleep');
    expect(colours).toHaveProperty('cannabis');
  });

  it('intakeColour maps known trackers', () => {
    const caffeine = v.intakeColour({ key: 'caffeine' });
    expect(caffeine).toContain('rgba(150,');
    expect(caffeine).toContain('100, 60');
    const unknown = v.intakeColour({ key: 'unknown' });
    expect(unknown).toContain('var(--text-accent)');
  });

  it('hasCharts returns false in test environment', () => {
    expect(v.hasCharts()).toBe(false);
  });

  it('legend creates a legend element', () => {
    const legend = v.legend({});
    expect(legend).toBeInstanceOf(HTMLDivElement);
  });

// ---- applyInferred -----------------------------------------------------------

it('applyInferred sets inferred styling on element', () => {
  const el = document.createElement('div');
  v.applyInferred(el, 'red');
  expect(el.style.background).toContain('repeating-linear-gradient');
  expect(el.style.background).toContain('red');
  expect(el.style.border).toBe('1px dashed red');
  expect(el.style.opacity).toBe('0.9');
  expect(el.dataset.inferred).toBe('1');
});

it('applyInferred returns element', () => {
  const el = document.createElement('div');
  const result = v.applyInferred(el, 'red');
  expect(result).toBe(el);
});

it('applyInferred returns null for null element', () => {
  expect(v.applyInferred(null, 'red')).toBeNull();
});

// ---- applyForecast -----------------------------------------------------------

it('applyForecast sets forecast styling on element', () => {
  const el = document.createElement('div');
  v.applyForecast(el, 'blue');
  expect(el.style.background).toContain('linear-gradient');
  expect(el.style.border).toBe('1px dotted blue');
  expect(el.style.opacity).toBe('0.62');
  expect(el.dataset.forecast).toBe('1');
});

it('applyForecast returns null for null element', () => {
  expect(v.applyForecast(null, 'blue')).toBeNull();
});

// ---- miniBar with inferred ---------------------------------------------------

it('miniBar with inferred=true applies inferred styling', () => {
  const bar = v.miniBar(10, { color: 'red', max: 20, inferred: true });
  expect(bar).toBeInstanceOf(HTMLDivElement);
  expect(bar.dataset.inferred).toBe('1');
  expect(bar.style.background).toContain('repeating-linear-gradient');
});

// ---- miniBars ----------------------------------------------------------------

it('miniBars creates a 7-cell grid', () => {
  const series = [5, 3, null, 8, 0, 2, 7];
  const row = v.miniBars(series, { color: 'red', max: 10 });
  expect(row).toBeInstanceOf(HTMLDivElement);
  expect(row.style.display).toBe('grid');
  expect(row.children.length).toBe(7);
});

it('miniBars handles all-null series', () => {
  const row = v.miniBars([null, null, null, null, null, null, null], {});
  expect(row.children.length).toBe(7);
});

it('miniBars with custom dayLabels and inferred array', () => {
  const series = [1, 2, 3, 4, 5, 6, 7];
  const inferred = [true, false, true, false, true, false, false];
  const row = v.miniBars(series, {
    color: 'red', max: 10, dayLabels: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], inferred,
  });
  expect(row.children.length).toBe(7);
  const firstCell = row.children[0];
  const firstBar = firstCell.firstChild;
  expect(firstBar.dataset.inferred).toBe('1');
});

it('miniBars handles empty series', () => {
  const row = v.miniBars([], {});
  expect(row.children.length).toBe(7);
  for (let i = 0; i < 7; i++) {
    const bar = row.children[i].firstChild;
    expect(bar.style.height).toBe('0px');
  }
});

// ---- legend with forecast ----------------------------------------------------

it('legend includes forecast swatch when opts.forecast is true', () => {
  const leg = v.legend({ forecast: true, colour: 'red' });
  expect(leg).toBeInstanceOf(HTMLDivElement);
  expect(leg.textContent).toContain('forecast');
  expect(leg.textContent).toContain(v.FORECAST_MARK);
});

it('legend omits forecast swatch by default', () => {
  const leg = v.legend({});
  expect(leg).toBeInstanceOf(HTMLDivElement);
  expect(leg.textContent).not.toContain('forecast');
});

it('legend includes inferred swatch', () => {
  const leg = v.legend({});
  expect(leg.textContent).toContain('inferred');
  expect(leg.textContent).toContain(v.INFERRED_MARK);
});

// ---- intakeColour extra cases -------------------------------------------------

it('intakeColour resolves by label', () => {
  const colour = v.intakeColour({ label: 'coffee' });
  expect(colour).toContain('rgba(150, 100, 60');
});

it('intakeColour defaults to var(--text-accent) for unknown', () => {
  const colour = v.intakeColour({ key: 'unknown' });
  expect(colour).toBe('var(--text-accent)');
});

it('intakeColour returns default for empty object', () => {
  const colour = v.intakeColour({});
  expect(colour).toBe('var(--text-accent)');
});

// ---- _round ------------------------------------------------------------------

it('_round formats to fixed decimal places', () => {
  expect(v._round(3.456, 2)).toBe('3.46');
  expect(v._round(1, 2)).toBe('1.00');
  expect(v._round(0.1, 3)).toBe('0.100');
});

it('_round returns em-dash for non-finite values', () => {
  expect(v._round(null, 2)).toBe('\u2014');
  expect(v._round(Number.NaN, 2)).toBe('\u2014');
  expect(v._round('abc', 2)).toBe('\u2014');
});

// ---- stateHeatmap ------------------------------------------------------------

it('stateHeatmap creates a heatmap element', () => {
  const labels = {
    dow: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    dom: ['1', '2', '3', '4', '5', '6', '7'],
  };
  const rows = [
    { kind: 'actual', score: 1, label: 'calm' },
    { kind: 'actual', score: 4, label: 'urgent', signals: ['panic'] },
    { kind: 'future' },
    {},
    {},
    {},
    {},
  ];
  const block = v.stateHeatmap(labels, rows, { todayIdx: 0 });
  expect(block).toBeInstanceOf(HTMLDivElement);
  expect(block.textContent).toContain('calm');
  expect(block.textContent).toContain('urgent');
  const children = block.querySelectorAll('[title*="panic"]');
  expect(children.length).toBe(1);
});

// ---- lineChart / barChart (no-charts fallback) -------------------------------

it('lineChart returns false in test environment', () => {
  expect(v.lineChart(null, {})).toBe(false);
});

it('barChart returns false in test environment', () => {
  expect(v.barChart(null, {})).toBe(false);
});

// ---- scoreColour boundary cases -----------------------------------------------

it('scoreColour covers all bands', () => {
  expect(v.scoreColour(0)).toContain('rgba(74,138,58');
  expect(v.scoreColour(1)).toContain('rgba(74,138,58');
  expect(v.scoreColour(2)).toContain('rgba(214,178,58');
  expect(v.scoreColour(3)).toContain('rgba(214,132,58');
  expect(v.scoreColour(4)).toContain('rgba(200,74,74');
  expect(v.scoreColour(5)).toContain('rgba(200,74,74');
});

// ---- _chart (try-catch paths) -------------------------------------------------

it('_chart calls fallback when no renderChart', () => {
  const fallback = vi.fn();
  const result = v._chart(null, {}, { fallback }, 'test');
  expect(result).toBe(false);
  expect(fallback).toHaveBeenCalledWith('no-charts');
});

it('_chart success path calls renderChart and returns true', () => {
  window.renderChart = vi.fn();
  try {
    const result = v._chart(document.createElement('div'), {}, {}, 'test');
    expect(result).toBe(true);
        expect(window.renderChart).toHaveBeenCalled();
  } finally {
    delete window.renderChart;
  }
});

it('_chart handles renderChart throwing', () => {
  window.renderChart = vi.fn(() => { throw new Error('chart error'); });
  const fallback = vi.fn();
  try {
    const result = v._chart(document.createElement('div'), {}, { fallback }, 'test');
    expect(result).toBe(false);
    expect(fallback).toHaveBeenCalledWith('error', expect.any(Error));
  } finally {
    delete window.renderChart;
  }
});

it('lineChart with fallback calls fallback when no renderChart', () => {
  const fallback = vi.fn();
  v.lineChart(null, {}, { fallback });
  expect(fallback).toHaveBeenCalledWith('no-charts');
});

it('barChart with fallback calls fallback when no renderChart', () => {
  const fallback = vi.fn();
  v.barChart(null, {}, { fallback });
  expect(fallback).toHaveBeenCalledWith('no-charts');
});

});
