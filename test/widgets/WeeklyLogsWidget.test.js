// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { WeeklyLogsWidget } from '../../src/widgets/WeeklyLogsWidget.js';

/**
 * Build a controllable dates mock. Every method is a vi.fn so each test can
 * pin the exact return values (weekStart, doneThisWeek via countInRange,
 * lastLabel, daysToSunday) without depending on the real calendar.
 *
 * @param {Object} [overrides]
 * @returns {Object}
 */
function makeDates(overrides = {}) {
  return {
    weekStartISO: vi.fn(() => overrides.weekStart || '2026-06-15'),
    countInRange: vi.fn(() => overrides.countInRange ?? 0),
    lastDayInfo: vi.fn(() => overrides.lastDayInfo ?? { days: null }),
    lastLabel: vi.fn(() => overrides.lastLabel ?? 'never'),
    daysUntilSunday: vi.fn(() => overrides.daysUntilSunday ?? 3),
  };
}

function makeQueries(pagesByTag = {}) {
  return {
    safePagesByTag: vi.fn((_dv, tagExpr) => {
      const key = typeof tagExpr === 'string' ? tagExpr.replace(/^#/, '') : '';
      return pagesByTag[key] || [];
    }),
  };
}

function makeCapture() {
  return {
    captureLink(label, template, logged) {
      const span = document.createElement('span');
      span.className = 'capture-link';
      span.textContent = `${label}|${template}|${logged ? 'done' : 'open'}`;
      return span;
    },
  };
}

describe('WeeklyLogsWidget', () => {
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    container = document.createElement('div');
  });

  it('throws when constructed without all deps', () => {
    const dates = makeDates();
    const queries = makeQueries();
    const capture = makeCapture();
    expect(() => new WeeklyLogsWidget(/** @type {any} */ ({ dates, queries }))).toThrow(/capture/);
    expect(() => new WeeklyLogsWidget(/** @type {any} */ ({ dates, capture }))).toThrow(/queries/);
    expect(() => new WeeklyLogsWidget(/** @type {any} */ ({ queries, capture }))).toThrow(/dates/);
  });

  it('renders the "Done this week" status when countInRange > 0', async () => {
    const dates = makeDates({ countInRange: 1, lastLabel: '2d ago' });
    const widget = new WeeklyLogsWidget({ queries: makeQueries(), dates, capture: makeCapture() });
    await widget.render({}, container);

    expect(container.textContent).toContain('🗓 Weekly:');
    expect(container.textContent).toContain('🪞 ✅ Done this week');
    expect(container.textContent).toContain('(last: 2d ago)');
  });

  it('hides the capture link when the week is already done', async () => {
    const dates = makeDates({ countInRange: 1 });
    const widget = new WeeklyLogsWidget({ queries: makeQueries(), dates, capture: makeCapture() });
    await widget.render({}, container);

    expect(container.querySelectorAll('.capture-link').length).toBe(0);
  });

  it('renders "Due today" when daysToSunday is 0 and week not done', async () => {
    const dates = makeDates({ countInRange: 0, daysUntilSunday: 0, lastLabel: 'never' });
    const widget = new WeeklyLogsWidget({ queries: makeQueries(), dates, capture: makeCapture() });
    await widget.render({}, container);

    expect(container.textContent).toContain('🪞 ⚠️ Due today');
    expect(container.textContent).toContain('last: never');
  });

  it('renders "due Sunday (in Nd)" when daysToSunday > 0 and week not done', async () => {
    const dates = makeDates({ countInRange: 0, daysUntilSunday: 4, lastLabel: '5d ago' });
    const widget = new WeeklyLogsWidget({ queries: makeQueries(), dates, capture: makeCapture() });
    await widget.render({}, container);

    expect(container.textContent).toContain('🪞 due Sunday (in 4d)');
    expect(container.textContent).toContain('last: 5d ago');
  });

  it('appends a capture link when the week is not done', async () => {
    const dates = makeDates({ countInRange: 0, daysUntilSunday: 3 });
    const widget = new WeeklyLogsWidget({ queries: makeQueries(), dates, capture: makeCapture() });
    await widget.render({}, container);

    const link = /** @type {HTMLElement} */ (container.querySelector('.capture-link'));
    expect(link).not.toBeNull();
    // logged=false (open) since the week isn't done.
    expect(link.textContent).toContain('|open');
  });

  it('queries the default weekly-checkin tag', async () => {
    const queries = makeQueries();
    const widget = new WeeklyLogsWidget({ queries, dates: makeDates(), capture: makeCapture() });
    await widget.render({}, container);

    expect(queries.safePagesByTag).toHaveBeenCalledWith({}, '#type/weekly-checkin');
  });

  it('honours opts.tag override', async () => {
    const queries = makeQueries();
    const widget = new WeeklyLogsWidget({ queries, dates: makeDates(), capture: makeCapture() });
    await widget.render({}, container, { tag: '#type/custom-weekly' });

    expect(queries.safePagesByTag).toHaveBeenCalledWith({}, '#type/custom-weekly');
  });

  it('honours opts.template + opts.label for the capture link', async () => {
    const dates = makeDates({ countInRange: 0, daysUntilSunday: 2 });
    const widget = new WeeklyLogsWidget({ queries: makeQueries(), dates, capture: makeCapture() });
    await widget.render({}, container, { template: '🪞 Custom Weekly', label: 'Custom label' });

    const link = /** @type {HTMLElement} */ (container.querySelector('.capture-link'));
    expect(link.textContent).toContain('Custom label|🪞 Custom Weekly|open');
  });

  it('handles safePagesByTag returning undefined without crashing', async () => {
    const queries = {
      safePagesByTag: vi.fn(() => undefined),
    };
    const dates = makeDates({ countInRange: 0, daysUntilSunday: 1 });
    const widget = new WeeklyLogsWidget({ queries, dates, capture: makeCapture() });
    // countInRange([]) → 0 in the real impl; here dates.countInRange is a mock
    // that ignores its arg, so the widget still resolves cleanly.
    await expect(widget.render({}, container)).resolves.toBeUndefined();
    expect(container.textContent).toContain('🗓 Weekly:');
  });

  it('renders into dv.container when no container arg is supplied', async () => {
    const dvContainer = document.createElement('div');
    const dv = { container: dvContainer };
    const widget = new WeeklyLogsWidget({ queries: makeQueries(), dates: makeDates(), capture: makeCapture() });
    await widget.render(dv, /** @type {any} */ (undefined));
    expect(dvContainer.textContent).toContain('🗓 Weekly:');
  });

  it('swallows errors from deps without crashing', async () => {
    const originalError = console.error;
    console.error = () => {};
    try {
      const brokenQueries = {
        safePagesByTag: vi.fn(() => { throw new Error('boom'); }),
      };
      const widget = new WeeklyLogsWidget({ queries: brokenQueries, dates: makeDates(), capture: makeCapture() });
      await expect(widget.render({}, container)).resolves.toBeUndefined();
    } finally {
      console.error = originalError;
    }
  });

  it('uses the purple-accent card styling from Home.md section 2', async () => {
    const widget = new WeeklyLogsWidget({ queries: makeQueries(), dates: makeDates(), capture: makeCapture() });
    await widget.render({}, container);
    const card = /** @type {HTMLElement} */ (container.firstElementChild);
    expect(card.style.borderLeft).toContain('3px solid');
    expect(card.style.cssText).toContain('border-radius: 6px');
    expect(card.style.cssText).toContain('flex-wrap');
  });
});
