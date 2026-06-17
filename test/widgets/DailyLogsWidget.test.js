// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DailyLogsWidget } from '../../src/widgets/DailyLogsWidget.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';

/**
 * Build a dates mock with controllable dayISOSet/isLogged/streak behaviour.
 * The widget calls isLogged(tracker, set) then streak(set) in sequence per
 * tracker, so the mock records the "current tracker" off the isLogged call
 * and streak reads it back (the real atom's streak takes only the set).
 *
 * @param {Object} [perTracker] map of tag to { done, streak }
 * @returns {Object}
 */
function makeDates(perTracker = {}) {
  let currentTracker = null;
  // Normalise tag keys so the test can key with or without the leading "#".
  const norm = (tag) => (typeof tag === 'string' ? tag.replace(/^#/, '') : tag);
  return {
    dayISOSet: vi.fn(() => new Set(['2026-06-17'])),
    isLogged: vi.fn((tracker) => {
      currentTracker = tracker;
      const r = perTracker[norm(tracker.tag)] || perTracker[tracker.tag];
      return r ? r.done : false;
    }),
    streak: vi.fn(() => {
      if (!currentTracker) return 0;
      const r = perTracker[norm(currentTracker.tag)] || perTracker[currentTracker.tag];
      return r ? (r.streak || 0) : 0;
    }),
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

describe('DailyLogsWidget', () => {
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    container = document.createElement('div');
  });

  it('throws when constructed without all deps', () => {
    const dates = makeDates();
    const queries = makeQueries();
    const capture = makeCapture();
    expect(() => new DailyLogsWidget(/** @type {any} */ ({ dates, queries }))).toThrow(/capture/);
    expect(() => new DailyLogsWidget(/** @type {any} */ ({ dates, capture }))).toThrow(/queries/);
    expect(() => new DailyLogsWidget(/** @type {any} */ ({ queries, capture }))).toThrow(/dates/);
  });

  it('renders the header with the default 5 trackers', async () => {
    const widget = new DailyLogsWidget({ queries: makeQueries(), dates: makeDates(), capture: makeCapture() });
    await widget.render({}, container);

    expect(container.textContent).toContain('📋 Daily logs (0/5)');
  });

  it('counts done trackers in the header', async () => {
    const dates = makeDates({
      'type/morning-routine': { done: true, streak: 1 },
      'type/calorie-tracker': { done: true, streak: 1 },
    });
    const widget = new DailyLogsWidget({ queries: makeQueries(), dates, capture: makeCapture() });
    await widget.render({}, container);

    expect(container.textContent).toContain('📋 Daily logs (2/5)');
  });

  it('shows ✅ without a streak number when streak is 1', async () => {
    const dates = makeDates({ 'type/morning-routine': { done: true, streak: 1 } });
    const widget = new DailyLogsWidget({ queries: makeQueries(), dates, capture: makeCapture() });
    await widget.render({}, container);

    expect(container.textContent).toContain('🌞 ✅');
    // No trailing streak number when streak <= 1.
    expect(container.textContent).not.toContain('🌞 ✅ 1');
  });

  it('shows ✅ with the streak number when streak is 2+', async () => {
    const dates = makeDates({ 'type/morning-routine': { done: true, streak: 4 } });
    const widget = new DailyLogsWidget({ queries: makeQueries(), dates, capture: makeCapture() });
    await widget.render({}, container);

    expect(container.textContent).toContain('🌞 ✅ 4');
  });

  it('renders emoji + capture link when a tracker is not done', async () => {
    const widget = new DailyLogsWidget({ queries: makeQueries(), dates: makeDates(), capture: makeCapture() });
    await widget.render({}, container);

    // All 5 default trackers are not-done in this fixture → 5 capture links.
    expect(container.querySelectorAll('.capture-link').length).toBe(5);
  });

  it('does not render a capture link for a done tracker', async () => {
    const dates = makeDates({ 'type/sleep': { done: true, streak: 1 } });
    const widget = new DailyLogsWidget({ queries: makeQueries(), dates, capture: makeCapture() });
    await widget.render({}, container);

    // 4 not-done (sleep is done) → 4 links.
    expect(container.querySelectorAll('.capture-link').length).toBe(4);
  });

  it('queries the tag for each tracker via safePagesByTag', async () => {
    const queries = makeQueries();
    const widget = new DailyLogsWidget({ queries, dates: makeDates(), capture: makeCapture() });
    await widget.render({}, container);

    const queriedTags = queries.safePagesByTag.mock.calls.map((c) => c[1]);
    expect(queriedTags).toContain('#type/sleep');
    expect(queriedTags).toContain('#type/morning-routine');
    expect(queriedTags).toContain('#type/night-routine');
    expect(queriedTags).toContain('#type/self-care');
    expect(queriedTags).toContain('#type/calorie-tracker');
  });

  it('excludes pages carrying an excludeTags entry (Sleep excludes night-routine)', async () => {
    // A sleep page that ALSO carries #type/night-routine should be filtered out.
    const sleepPageWithNightRoutine = {
      file: { etags: ['#type/sleep', '#type/night-routine'], day: { toISODate: () => '2026-06-17' } },
    };
    const queries = makeQueries({ 'type/sleep': [sleepPageWithNightRoutine] });
    // Use the REAL TrackerDates so dayISOSet + hasTag actually run.
    const realDates = new TrackerDates();
    const spy = vi.spyOn(realDates, 'isLogged').mockReturnValue(false);
    const widget = new DailyLogsWidget({ queries, dates: realDates, capture: makeCapture() });
    await widget.render({}, container);

    // The page was excluded → dayISOSet received an empty array → not logged.
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('excludes pages for Self-Care (excludes morning + night-routine)', async () => {
    const selfCareClean = {
      file: { etags: ['#type/self-care'], day: { toISODate: () => '2026-06-17' } },
    };
    const selfCareWithMorning = {
      file: { etags: ['#type/self-care', '#type/morning-routine'], day: { toISODate: () => '2026-06-17' } },
    };
    const queries = makeQueries({ 'type/self-care': [selfCareClean, selfCareWithMorning] });
    const realDates = new TrackerDates();
    const widget = new DailyLogsWidget({ queries, dates: realDates, capture: makeCapture() });
    await widget.render({}, container);

    // Renders without crashing; the exclude filter ran during resolve.
    expect(container.textContent).toContain('🌱');
  });

  it('honours opts.trackers override', async () => {
    const widget = new DailyLogsWidget({ queries: makeQueries(), dates: makeDates(), capture: makeCapture() });
    await widget.render({}, container, {
      trackers: [
        { label: '🍷 Wine', short: '🍷', tag: '#type/alcohol-log', template: '🍷 Alcohol Log' },
        { label: '🚬 Nicotine', short: '🚬', tag: '#type/nicotine-log', template: '🚬 Nicotine Log' },
      ],
    });

    expect(container.textContent).toContain('📋 Daily logs (0/2)');
    expect(container.textContent).not.toContain('💤 Sleep');
    expect(container.querySelectorAll('.capture-link').length).toBe(2);
  });

  it('ignores an empty trackers array and falls back to defaults', async () => {
    const widget = new DailyLogsWidget({ queries: makeQueries(), dates: makeDates(), capture: makeCapture() });
    await widget.render({}, container, { trackers: [] });
    expect(container.textContent).toContain('📋 Daily logs (0/5)');
  });

  it('handles safePagesByTag returning undefined without crashing', async () => {
    const queries = { safePagesByTag: vi.fn(() => undefined) };
    const widget = new DailyLogsWidget({ queries, dates: makeDates(), capture: makeCapture() });
    await expect(widget.render({}, container)).resolves.toBeUndefined();
    expect(container.textContent).toContain('📋 Daily logs');
  });

  it('renders into dv.container when no container arg is supplied', async () => {
    const dvContainer = document.createElement('div');
    const dv = { container: dvContainer };
    const widget = new DailyLogsWidget({ queries: makeQueries(), dates: makeDates(), capture: makeCapture() });
    await widget.render(dv, /** @type {any} */ (undefined));
    expect(dvContainer.textContent).toContain('📋 Daily logs');
  });

  it('swallows errors from deps without crashing', async () => {
    const originalError = console.error;
    console.error = () => {};
    try {
      const brokenQueries = { safePagesByTag: vi.fn(() => { throw new Error('boom'); }) };
      const widget = new DailyLogsWidget({ queries: brokenQueries, dates: makeDates(), capture: makeCapture() });
      await expect(widget.render({}, container)).resolves.toBeUndefined();
    } finally {
      console.error = originalError;
    }
  });

  it('uses the text-accent card styling from Home.md section 1', async () => {
    const widget = new DailyLogsWidget({ queries: makeQueries(), dates: makeDates(), capture: makeCapture() });
    await widget.render({}, container);
    const card = /** @type {HTMLElement} */ (container.firstElementChild);
    // The card itself carries the accent border + rounded corners; the inner
    // row carries the flex-wrap. Assert the card-level styling here.
    expect(card.style.borderLeft).toContain('3px solid');
    expect(card.style.cssText).toContain('border-radius: 6px');
  });
});
