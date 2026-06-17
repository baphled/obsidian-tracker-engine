// @ts-check
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TrackerCapacity } from '../../src/analytics/TrackerCapacity.js';

/**
 * Fresh mock dependencies for each test. All methods are vi.fn() so we can
 * assert call signatures and control return values.
 */
function createMockQueries() {
  return {
    safePagesByTag: vi.fn(() => []),
    pagesInDateRange: vi.fn(() => []),
    groupByDate: vi.fn(() => new Map()),
    avgField: vi.fn(() => null),
    sumField: vi.fn(() => 0),
  };
}

function createMockDates() {
  return {
    todayISO: vi.fn(() => '2026-06-09'),
    pageDateISO: vi.fn(() => null),
    lastNDays: vi.fn(() => []),
    weekStartISO: vi.fn(() => '2026-06-01'),
    daysUntilSunday: vi.fn(() => 0),
    streakEndingToday: vi.fn(() => 0),
    last7Strip: vi.fn(() => '\u25cb\u25cb\u25cb\u25cb\u25cb\u25cb\u25cb'),
    timeToMinutes: vi.fn(() => 0),
    parseLeadingNum: vi.fn(() => null),
  };
}

describe('TrackerCapacity', () => {
  /** @type {ReturnType<typeof createMockQueries>} */
  let mockQueries;
  /** @type {ReturnType<typeof createMockDates>} */
  let mockDates;

  beforeEach(() => {
    mockQueries = createMockQueries();
    mockDates = createMockDates();
  });

  // ── Constructor ────────────────────────────────────────────────────────────

  describe('constructor', () => {
    it('instantiates with no opts without crashing', () => {
      const cap = new TrackerCapacity();
      expect(cap).toBeDefined();
      expect(cap._queries).toBeUndefined();
      expect(cap._dates).toBeUndefined();
    });

    it('stores injected dependencies from opts', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      expect(cap._queries).toBe(mockQueries);
      expect(cap._dates).toBe(mockDates);
    });

    it('uses correct default threshold values', () => {
      const cap = new TrackerCapacity();
      expect(cap.SHORT_SLEEP_H).toBe(6.5);
      expect(cap.HEAVY_CANNABIS).toBe(12);
      expect(cap.HEAVY_NICOTINE).toBe(6);
      expect(cap.ENERGY_DIP).toBe(2);
    });

    it('throws when opts is null (default parameter only covers undefined)', () => {
      expect(() => new TrackerCapacity(null)).toThrow(TypeError);
    });
  });

  // ── read() ─────────────────────────────────────────────────────────────────

  describe('read()', () => {
    it('returns an object with the expected shape', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      const dv = {};
      const result = cap.read(dv);

      expect(result).toHaveProperty('level');
      expect(result).toHaveProperty('strain');
      expect(result).toHaveProperty('signals');
      expect(result).toHaveProperty('guidance');
      expect(result).toHaveProperty('levers');
    });

    it('returns level "good" when no data exists (no-data day defaults to "good")', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      // safePagesByTag returns [] for all tags → no data at all
      const result = cap.read({});

      expect(result.level).toBe('good');
      expect(result.signals).toEqual([]);
      expect(result.strain).toBe(0);
    });

    it('calls safePagesByTag WITHOUT the dv parameter', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      cap.read({});

      // Every call to safePagesByTag must have received ONLY the tag string
      for (const call of mockQueries.safePagesByTag.mock.calls) {
        expect(call.length).toBe(1);
        expect(call[0]).toMatch(/^#/);
      }
    });

    it('uses todayISO() when called without a dateISO', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      cap.read({});

      expect(mockDates.todayISO).toHaveBeenCalled();
    });
  });

  // ── history() ───────────────────────────────────────────────────────────────

  describe('history()', () => {
    it('returns an array with correct length for the specified days', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      const result = cap.history({}, 5);

      expect(Array.isArray(result)).toBe(true);
      expect(result).toHaveLength(5);
    });

    it('each entry has the expected shape (date, level, strain, signals)', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      const result = cap.history({}, 3);

      for (const entry of result) {
        expect(entry).toHaveProperty('date');
        expect(entry).toHaveProperty('level');
        expect(entry).toHaveProperty('strain');
        expect(entry).toHaveProperty('signals');
      }
    });

    it('calls safePagesByTag WITHOUT the dv parameter', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      cap.history({}, 3);

      for (const call of mockQueries.safePagesByTag.mock.calls) {
        expect(call.length).toBe(1);
        expect(call[0]).toMatch(/^#/);
      }
    });

    it('returns an empty array for 0 days', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      const result = cap.history({}, 0);

      expect(result).toEqual([]);
    });

    it('returns entries newest-first (today at index 0)', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      const result = cap.history({}, 2);

      expect(result[0].date).toBe('2026-06-09');
      expect(result[1].date).toBe('2026-06-08');
    });
  });

  // ── forecast() ────────────────────────────────────────────────────────────

  describe('forecast()', () => {
    it('returns an object with todayLevel, sleepDebtH, scenarios, and note', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      const result = cap.forecast({}, 3);

      expect(result).toHaveProperty('todayLevel');
      expect(result).toHaveProperty('sleepDebtH');
      expect(result).toHaveProperty('scenarios');
      expect(result).toHaveProperty('note');
    });

    it('each scenario has a label and a days array with correct horizon', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      const result = cap.forecast({}, 4);

      for (const scenario of result.scenarios) {
        expect(scenario).toHaveProperty('label');
        expect(scenario).toHaveProperty('days');
        expect(scenario.days).toHaveLength(4);
      }
    });

    it('calls safePagesByTag WITHOUT the dv parameter', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      cap.forecast({}, 2);

      for (const call of mockQueries.safePagesByTag.mock.calls) {
        expect(call.length).toBe(1);
        expect(call[0]).toMatch(/^#/);
      }
    });

    it('returns an empty scenarios array when horizon is 0', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      const result = cap.forecast({}, 0);

      // With horizon 0, the for-loops (i = 1; i <= 0) don't iterate, so days arrays are empty.
      // The short-circuit path fires first (good level, 0 debt), producing one scenario with empty days.
      for (const scenario of result.scenarios) {
        expect(scenario.days).toHaveLength(0);
      }
    });

    it('shows "clear" scenario when level is good and sleep debt is low', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      const result = cap.forecast({}, 3);

      // No data → level "good", sleepDebtH 0 → single "clear" scenario
      expect(result.todayLevel).toBe('good');
      expect(result.sleepDebtH).toBe(0);
      expect(result.scenarios).toHaveLength(1);
      expect(result.scenarios[0].label).toContain('clear');
    });
  });

  // ── recoveryPath() ────────────────────────────────────────────────────────

  describe('recoveryPath()', () => {
    it('returns an object with steps, etaDays, and etaNote', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      const result = cap.recoveryPath({});

      expect(result).toHaveProperty('steps');
      expect(result).toHaveProperty('etaDays');
      expect(result).toHaveProperty('etaNote');
    });

    it('returns empty steps and zero ETA when level is good', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      const result = cap.recoveryPath({});

      expect(result.steps).toEqual([]);
      expect(result.etaDays).toBe(0);
      expect(result.etaNote).toContain('Maintaining');
    });

    it('calls safePagesByTag WITHOUT the dv parameter', () => {
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      cap.recoveryPath({});

      for (const call of mockQueries.safePagesByTag.mock.calls) {
        expect(call.length).toBe(1);
        expect(call[0]).toMatch(/^#/);
      }
    });

    it('returns recovery guidance when strain signals fire', () => {
      // Set up a sleep entry flagged as short to trigger "low" strain
      mockQueries.safePagesByTag.mockImplementation((tag) => {
        if (tag === '#type/sleep') {
          return [{ hours_slept: 4, file: { day: { toISODate: () => '2026-06-09' } } }];
        }
        return [];
      });
      mockDates.pageDateISO.mockImplementation((p) => {
        if (p && p.file && p.file.day) return p.file.day.toISODate();
        return null;
      });

      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates });
      const result = cap.recoveryPath({});

      expect(result.steps.length).toBeGreaterThan(0);
      expect(result.etaDays).toBeGreaterThanOrEqual(1);
      // The sleep step should reference protecting tonight's sleep
      const sleepStep = result.steps.find((s) => s.action.includes('sleep'));
      expect(sleepStep).toBeDefined();
    });
  });
});
