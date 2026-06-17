// @ts-check
/**
 * CrossTrackerTimeline tests — cross-tracker event timeline data gathering.
 *
 * Verifies that events from multiple tracker types are gathered, sorted by
 * time, and that errors in individual configs are handled gracefully.
 *
 * British English throughout.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CrossTrackerTimeline } from '../../src/components/CrossTrackerTimeline.js';

// ─── Mock factories ───────────────────────────────────────────────────────

/**
 * Create a mock TrackerQueries instance.
 * @param {Record<string, Array<Object>>} tagPages — tag → pages mapping
 * @returns {{ safePagesByTag: ReturnType<typeof vi.fn>, _tagPages: Record<string, Array<Object>> }}
 */
function mockQueries(tagPages = {}) {
  return {
    safePagesByTag: vi.fn((dv, tag) => tagPages[tag] || []),
    _tagPages: tagPages,
  };
}

/**
 * Create a mock TrackerDates instance.
 * @returns {{ pageDateISO: ReturnType<typeof vi.fn>, timeToMinutes: ReturnType<typeof vi.fn>, entryTime: ReturnType<typeof vi.fn> }}
 */
function mockDates() {
  return {
    pageDateISO: vi.fn((page) => {
      if (!page || !page.file || !page.file.day) return null;
      return page.file.day.toISODate();
    }),
    timeToMinutes: vi.fn((hhmm) => {
      if (!hhmm) return Number.POSITIVE_INFINITY;
      const m = String(hhmm).match(/^(\d{1,2}):(\d{2})/);
      if (!m) return Number.POSITIVE_INFINITY;
      return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    }),
    entryTime: vi.fn((page) => {
      if (!page) return null;
      if (page.dose_time && /^\d{1,2}:\d{2}/.test(page.dose_time)) return page.dose_time.slice(0, 5);
      if (page.consumed_time && /^\d{1,2}:\d{2}/.test(page.consumed_time)) return page.consumed_time.slice(0, 5);
      if (page.check_time && /^\d{1,2}:\d{2}/.test(page.check_time)) return page.check_time.slice(0, 5);
      return null;
    }),
  };
}

/**
 * Create a mock Dataview page.
 * @param {string} dateISO
 * @param {Object} overrides
 * @returns {Object}
 */
function mockPage(dateISO, overrides = {}) {
  return {
    file: {
      day: dateISO ? { toISODate: () => dateISO } : null,
      path: `path/${dateISO || 'unknown'}.md`,
      name: `${dateISO || 'unknown'}.md`,
    },
    ...overrides,
  };
}

// ─── Tests ─────────────────────────────────────────────────────────────────

describe('CrossTrackerTimeline', () => {
  /** @type {ReturnType<typeof mockQueries>} */
  let queries;
  /** @type {ReturnType<typeof mockDates>} */
  let dates;
  /** @type {CrossTrackerTimeline} */
  let timeline;
  /** @type {{ pages: ReturnType<typeof vi.fn> }} */
  let dv;

  beforeEach(() => {
    queries = mockQueries();
    dates = mockDates();
    timeline = new CrossTrackerTimeline({ queries, dates });
    dv = { pages: vi.fn() };
  });

  // ── Constructor ────────────────────────────────────────────────────────

  it('stores queries and dates as instance properties', () => {
    expect(timeline._queries).toBe(queries);
    expect(timeline._dates).toBe(dates);
  });

  // ── gatherEvents — single tracker config ───────────────────────────────

  it('gathers events from a single tracker config', () => {
    const pages = [
      mockPage('2026-06-09', { dose_time: '08:30' }),
      mockPage('2026-06-09', { dose_time: '14:00' }),
      mockPage('2026-06-08', { dose_time: '09:00' }), // different date
    ];
    queries = mockQueries({ '#type/cannabis': pages });
    timeline = new CrossTrackerTimeline({ queries, dates });

    const configs = [
      { tag: '#type/cannabis', kind: 'dose', label: 'Cannabis', icon: '🌿', summaryFn: () => '10mg' },
    ];

    const events = timeline.gatherEvents(dv, '2026-06-09', configs);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ time: '08:30', kind: 'dose', label: 'Cannabis', icon: '🌿', summary: '10mg' });
    expect(events[1]).toMatchObject({ time: '14:00', kind: 'dose', label: 'Cannabis', icon: '🌿', summary: '10mg' });
  });

  // ── gatherEvents — multiple tracker configs (cross-tracker) ────────────

  it('gathers events from multiple tracker configs', () => {
    const cannabisPages = [mockPage('2026-06-09', { dose_time: '08:30' })];
    const caffeinePages = [mockPage('2026-06-09', { consumed_time: '10:15' })];
    queries = mockQueries({
      '#type/cannabis': cannabisPages,
      '#type/caffeine': caffeinePages,
    });
    timeline = new CrossTrackerTimeline({ queries, dates });

    const configs = [
      { tag: '#type/cannabis', kind: 'dose', label: 'Cannabis', icon: '🌿', summaryFn: () => '10mg' },
      { tag: '#type/caffeine', kind: 'caffeine', label: 'Caffeine', icon: '☕', summaryFn: () => '100mg' },
    ];

    const events = timeline.gatherEvents(dv, '2026-06-09', configs);
    expect(events).toHaveLength(2);
    const kinds = events.map((e) => e.kind);
    expect(kinds).toContain('dose');
    expect(kinds).toContain('caffeine');
  });

  // ── gatherEvents — events sorted by time ascending ─────────────────────

  it('sorts events by time ascending (earliest first)', () => {
    const caffeinePages = [mockPage('2026-06-09', { consumed_time: '14:00' })];
    const cannabisPages = [mockPage('2026-06-09', { dose_time: '08:30' })];
    const checkPages = [mockPage('2026-06-09', { check_time: '11:45' })];

    queries = mockQueries({
      '#type/caffeine': caffeinePages,
      '#type/cannabis': cannabisPages,
      '#type/check': checkPages,
    });
    timeline = new CrossTrackerTimeline({ queries, dates });

    const configs = [
      { tag: '#type/caffeine', kind: 'caffeine', label: 'Caffeine', icon: '☕', summaryFn: () => '' },
      { tag: '#type/cannabis', kind: 'dose', label: 'Cannabis', icon: '🌿', summaryFn: () => '' },
      { tag: '#type/check', kind: 'check', label: 'Check', icon: '✅', summaryFn: () => '' },
    ];

    const events = timeline.gatherEvents(dv, '2026-06-09', configs);
    expect(events).toHaveLength(3);
    expect(events[0].time).toBe('08:30');
    expect(events[1].time).toBe('11:45');
    expect(events[2].time).toBe('14:00');
  });

  // ── gatherEvents — empty results when no pages match ───────────────────

  it('returns empty array when no pages match today', () => {
    const pages = [mockPage('2026-06-08', { dose_time: '09:00' })];
    queries = mockQueries({ '#type/cannabis': pages });
    timeline = new CrossTrackerTimeline({ queries, dates });

    const configs = [
      { tag: '#type/cannabis', kind: 'dose', label: 'Cannabis', icon: '🌿', summaryFn: () => '' },
    ];

    const events = timeline.gatherEvents(dv, '2026-06-09', configs);
    expect(events).toEqual([]);
  });

  // ── gatherEvents — empty results with no configs ───────────────────────

  it('returns empty array when configs array is empty', () => {
    const events = timeline.gatherEvents(dv, '2026-06-09', []);
    expect(events).toEqual([]);
  });

  // ── gatherEvents — error handling: one config fails, others still work ─

  it('continues processing when one config throws an error', () => {
    const cannabisPages = [mockPage('2026-06-09', { dose_time: '08:30' })];
    queries = mockQueries({
      '#type/cannabis': cannabisPages,
      '#type/broken': null, // will cause error downstream
    });
    timeline = new CrossTrackerTimeline({ queries, dates });

    // Make safePagesByTag throw for the broken tag
    const originalFn = queries.safePagesByTag;
    queries.safePagesByTag = vi.fn((dvArg, tag) => {
      if (tag === '#type/broken') throw new Error('Simulated failure');
      return originalFn(dvArg, tag);
    });

    const configs = [
      { tag: '#type/broken', kind: 'broken', label: 'Broken', icon: '💥', summaryFn: () => '' },
      { tag: '#type/cannabis', kind: 'dose', label: 'Cannabis', icon: '🌿', summaryFn: () => 'ok' },
    ];

    const events = timeline.gatherEvents(dv, '2026-06-09', configs);
    // The broken config should be skipped, but the working one still produces events
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe('dose');
  });

  // ── gatherEvents — summaryFn defaults to empty string ──────────────────

  it('uses empty string as default summary when no summaryFn provided', () => {
    const pages = [mockPage('2026-06-09', { dose_time: '08:30' })];
    queries = mockQueries({ '#type/cannabis': pages });
    timeline = new CrossTrackerTimeline({ queries, dates });

    const configs = [
      { tag: '#type/cannabis', kind: 'dose', label: 'Cannabis', icon: '🌿' },
    ];

    const events = timeline.gatherEvents(dv, '2026-06-09', configs);
    expect(events).toHaveLength(1);
    expect(events[0].summary).toBe('');
  });

  // ── gatherEvents — event object has correct shape ──────────────────────

  it('creates events with all expected properties', () => {
    const page = mockPage('2026-06-09', { dose_time: '08:30' });
    queries = mockQueries({ '#type/cannabis': [page] });
    timeline = new CrossTrackerTimeline({ queries, dates });

    const configs = [
      { tag: '#type/cannabis', kind: 'dose', label: 'Cannabis', icon: '🌿', summaryFn: (p) => '10mg' },
    ];

    const events = timeline.gatherEvents(dv, '2026-06-09', configs);
    expect(events).toHaveLength(1);
    const event = events[0];
    expect(event).toHaveProperty('time', '08:30');
    expect(event).toHaveProperty('sortKey');
    expect(event.sortKey).toBe(8 * 60 + 30);
    expect(event).toHaveProperty('kind', 'dose');
    expect(event).toHaveProperty('label', 'Cannabis');
    expect(event).toHaveProperty('icon', '🌿');
    expect(event).toHaveProperty('summary', '10mg');
    expect(event).toHaveProperty('page', page);
  });

  // ── gatherByDate ───────────────────────────────────────────────────────

  it('gatherByDate returns filtered pages for a specific date', () => {
    const pages = [
      mockPage('2026-06-09', { dose_time: '08:30' }),
      mockPage('2026-06-09', { dose_time: '14:00' }),
      mockPage('2026-06-08', { dose_time: '09:00' }),
    ];
    queries = mockQueries({ '#type/cannabis': pages });
    timeline = new CrossTrackerTimeline({ queries, dates });

    const result = timeline.gatherByDate(dv, '#type/cannabis', '2026-06-09');
    expect(result).toHaveLength(2);
    expect(result.every((p) => dates.pageDateISO(p) === '2026-06-09')).toBe(true);
  });

  it('gatherByDate returns empty when no pages match', () => {
    const pages = [mockPage('2026-06-08', { dose_time: '09:00' })];
    queries = mockQueries({ '#type/cannabis': pages });
    timeline = new CrossTrackerTimeline({ queries, dates });

    const result = timeline.gatherByDate(dv, '#type/cannabis', '2026-06-09');
    expect(result).toEqual([]);
  });

  // ── gatherByDateRange ──────────────────────────────────────────────────

  it('gatherByDateRange returns pages within the date window', () => {
    const pages = [
      mockPage('2026-06-07', {}),
      mockPage('2026-06-08', {}),
      mockPage('2026-06-09', {}),
      mockPage('2026-06-10', {}),
      mockPage('2026-06-11', {}),
    ];
    queries = mockQueries({ '#type/cannabis': pages });
    timeline = new CrossTrackerTimeline({ queries, dates });

    const result = timeline.gatherByDateRange(dv, '#type/cannabis', '2026-06-08', '2026-06-10');
    expect(result).toHaveLength(3);
    const dateISOs = result.map((p) => dates.pageDateISO(p));
    expect(dateISOs).toEqual(['2026-06-08', '2026-06-09', '2026-06-10']);
  });

  it('gatherByDateRange returns empty when no pages fall in range', () => {
    const pages = [mockPage('2026-06-01', {}), mockPage('2026-06-15', {})];
    queries = mockQueries({ '#type/cannabis': pages });
    timeline = new CrossTrackerTimeline({ queries, dates });

    const result = timeline.gatherByDateRange(dv, '#type/cannabis', '2026-06-08', '2026-06-10');
    expect(result).toEqual([]);
  });

  it('gatherByDateRange returns empty for empty query results', () => {
    queries = mockQueries({ '#type/empty': [] });
    timeline = new CrossTrackerTimeline({ queries, dates });

    const result = timeline.gatherByDateRange(dv, '#type/empty', '2026-06-01', '2026-06-30');
    expect(result).toEqual([]);
  });
});
