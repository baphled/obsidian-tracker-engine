// @ts-nocheck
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

    it('sets threshold fields to undefined when no thresholdStore provided', () => {
      const cap = new TrackerCapacity();
      expect(cap.SHORT_SLEEP_H).toBeUndefined();
      expect(cap.HEAVY_CANNABIS).toBeUndefined();
      expect(cap.HEAVY_NICOTINE).toBeUndefined();
      expect(cap.ENERGY_DIP).toBeUndefined();
    });

    it('throws when opts is null (default parameter only covers undefined)', () => {
      expect(() => new TrackerCapacity(null)).toThrow(TypeError);
    });

    it('accepts an injected CannabisDerive seam', () => {
      const seam = { cannabisDailyLoadByDate: vi.fn(() => new Map()) };
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates, cannabisDerive: seam });

      expect(cap._cannabisDerive).toBe(seam);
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

  // ── _loadStrainFromIndex — session-aware cannabis load (Chunk A) ───────────

  describe('_loadStrainFromIndex — session-aware cannabis load', () => {
    const CANNABIS_TAG = '#type/cannabis-dose-log';
    const YDAY = '2026-06-08';

    /**
     * Build a mock cannabis-dose-log page.
     * @param {string} dateISO - Calendar date.
     * @param {string|null} role - session_role value (null = absent).
     * @param {number} grams - amount_g value.
     * @returns {Object} Mock page.
     */
    function makeCannabisPage(dateISO, role, grams) {
      const page = { amount_g: grams, file: { day: { toISODate: () => dateISO } } };
      if (role !== null) page.session_role = role;
      return page;
    }

    /**
     * Build a TrackerCapacity whose queries return ONLY the supplied cannabis
     * pages (all other tags return []).
     * @param {Array<Object>} cannabisPages
     * @returns {TrackerCapacity}
     */
    function buildCapForCannabis(cannabisPages) {
      mockQueries.safePagesByTag.mockImplementation((tag) => {
        if (tag === CANNABIS_TAG) return cannabisPages;
        return [];
      });
      mockDates.pageDateISO.mockImplementation((p) => {
        if (p && p.file && p.file.day) return p.file.day.toISODate();
        return null;
      });
      return new TrackerCapacity({ queries: mockQueries, dates: mockDates });
    }

    it('builds the cannabis index through the injected seam', () => {
      const dailyLoad = new Map([
        ['2026-06-08', {
          grams: 0.3,
          sessions: 1,
          entries: 1,
          loadBearingGrams: 0.3,
          byIntent: { restorative: 0, maintenance: 0, acute: 1, exploratory: 0, unset: 0 },
        }],
      ]);
      const seam = { cannabisDailyLoadByDate: vi.fn(() => dailyLoad) };
      const cap = new TrackerCapacity({ queries: mockQueries, dates: mockDates, cannabisDerive: seam });

      const idx = cap._buildIndex();

      expect(seam.cannabisDailyLoadByDate).toHaveBeenCalled();
      expect(idx.cannabisByDate).toBe(dailyLoad);
    });

    it('A1: single 5-draw session (1 fresh + 4 top-up, total 0.3g) → NOT flagged heavy', () => {
      const pages = [
        makeCannabisPage(YDAY, 'fresh', 0.3),
        makeCannabisPage(YDAY, 'top-up', 0),
        makeCannabisPage(YDAY, 'top-up', 0),
        makeCannabisPage(YDAY, 'top-up', 0),
        makeCannabisPage(YDAY, 'top-up', 0),
      ];
      const cap = buildCapForCannabis(pages);
      const idx = cap._buildIndex();
      const result = cap._loadStrainFromIndex(idx, YDAY);

      expect(result.flag).toBe(false);
      expect(result.can.sessions).toBe(1);
      expect(result.can.grams).toBeCloseTo(0.3, 5);
    });

    it('A2: 3 separate fresh sessions, total 2.5g → no heavy flag without thresholdStore', () => {
      const pages = [
        makeCannabisPage(YDAY, 'fresh', 1.0),
        makeCannabisPage(YDAY, 'fresh', 0.8),
        makeCannabisPage(YDAY, 'fresh', 0.7),
      ];
      const cap = buildCapForCannabis(pages);
      const idx = cap._buildIndex();
      const result = cap._loadStrainFromIndex(idx, YDAY);

      expect(result.flag).toBe(false);
      expect(result.can.sessions).toBe(3);
      expect(result.can.grams).toBeCloseTo(2.5, 5);
    });

    it('A3: 15 micro-sessions (15 standalone, total 0.5g) → no heavy flag without thresholdStore', () => {
      const pages = [];
      for (let i = 0; i < 15; i++) {
        pages.push(makeCannabisPage(YDAY, 'standalone', 0.5 / 15));
      }
      const cap = buildCapForCannabis(pages);
      const idx = cap._buildIndex();
      const result = cap._loadStrainFromIndex(idx, YDAY);

      expect(result.flag).toBe(false);
      expect(result.can.sessions).toBe(15);
      expect(result.can.grams).toBeCloseTo(0.5, 5);
    });

    it('A4: re-vape entries excluded from session and gram counts', () => {
      const pages = [
        makeCannabisPage(YDAY, 'fresh', 0.3),
        makeCannabisPage(YDAY, 're-vape', 0.2),
        makeCannabisPage(YDAY, 're-vape', 0.2),
      ];
      const cap = buildCapForCannabis(pages);
      const idx = cap._buildIndex();
      const result = cap._loadStrainFromIndex(idx, YDAY);

      expect(result.flag).toBe(false);
      expect(result.can.sessions).toBe(1);
      expect(result.can.grams).toBeCloseTo(0.3, 5);
    });
  });

  // ── Dose intent classification (Chunk B) ────────────────────────────────────

  describe('Dose intent — _buildIndex byIntent + loadBearingGrams', () => {
    const CANNABIS_TAG = '#type/cannabis-dose-log';
    const YDAY = '2026-06-08';

    /**
     * Build a mock cannabis-dose-log page with a dose_intent.
     * @param {string} dateISO
     * @param {number} grams
     * @param {string} intent - dose_intent value
     * @returns {Object}
     */
    function makeIntentPage(dateISO, grams, intent) {
      return {
        amount_g: grams,
        dose_intent: intent,
        file: { day: { toISODate: () => dateISO } },
      };
    }

    function buildCapForCannabis(cannabisPages) {
      mockQueries.safePagesByTag.mockImplementation((tag) => {
        if (tag === CANNABIS_TAG) return cannabisPages;
        return [];
      });
      mockDates.pageDateISO.mockImplementation((p) => {
        if (p && p.file && p.file.day) return p.file.day.toISODate();
        return null;
      });
      return new TrackerCapacity({ queries: mockQueries, dates: mockDates });
    }

    it('B1: 2g all maintenance → NOT flagged heavy (loadBearingGrams = 0)', () => {
      const pages = [
        makeIntentPage(YDAY, 1.0, 'maintenance'),
        makeIntentPage(YDAY, 1.0, 'maintenance'),
      ];
      const cap = buildCapForCannabis(pages);
      const idx = cap._buildIndex();
      const entry = idx.cannabisByDate.get(YDAY);
      expect(entry.loadBearingGrams).toBeCloseTo(0, 5);
      expect(entry.byIntent.maintenance).toBe(2);
      const result = cap._loadStrainFromIndex(idx, YDAY);
      expect(result.flag).toBe(false);
    });

    it('B2: 2g all acute → no heavy flag without thresholdStore', () => {
      const pages = [
        makeIntentPage(YDAY, 1.0, 'acute'),
        makeIntentPage(YDAY, 1.0, 'acute'),
      ];
      const cap = buildCapForCannabis(pages);
      const idx = cap._buildIndex();
      const entry = idx.cannabisByDate.get(YDAY);
      expect(entry.loadBearingGrams).toBeCloseTo(2.0, 5);
      expect(entry.byIntent.acute).toBe(2);
      const result = cap._loadStrainFromIndex(idx, YDAY);
      expect(result.flag).toBe(false);
    });

    it('B3: 1g restorative + 1g acute → loadBearingGrams = 1.0, NOT heavy by grams', () => {
      const pages = [
        makeIntentPage(YDAY, 1.0, 'restorative'),
        makeIntentPage(YDAY, 1.0, 'acute'),
      ];
      const cap = buildCapForCannabis(pages);
      const idx = cap._buildIndex();
      const entry = idx.cannabisByDate.get(YDAY);
      expect(entry.loadBearingGrams).toBeCloseTo(1.0, 5);
      expect(entry.byIntent.restorative).toBe(1);
      expect(entry.byIntent.acute).toBe(1);
      const result = cap._loadStrainFromIndex(idx, YDAY);
      expect(result.flag).toBe(false);
    });

    it('byIntent tracks "unset" for pre-migration entries (no dose_intent)', () => {
      const pages = [
        { amount_g: 0.5, file: { day: { toISODate: () => YDAY } } },
      ];
      const cap = buildCapForCannabis(pages);
      const idx = cap._buildIndex();
      const entry = idx.cannabisByDate.get(YDAY);
      expect(entry.byIntent.unset).toBe(1);
      expect(entry.loadBearingGrams).toBeCloseTo(0.5, 5);
    });
  });

  // ── Restorative frequency signal (Chunk B) ──────────────────────────────────

  describe('_restorativeFrequencySignal', () => {
    const CANNABIS_TAG = '#type/cannabis-dose-log';
    const TODAY = '2026-06-09';

    function makeRestorativePage(dateISO) {
      return {
        amount_g: 0.1,
        dose_intent: 'restorative',
        file: { day: { toISODate: () => dateISO } },
      };
    }

    function buildCap(cannabisPages) {
      mockQueries.safePagesByTag.mockImplementation((tag) => {
        if (tag === CANNABIS_TAG) return cannabisPages;
        return [];
      });
      mockDates.pageDateISO.mockImplementation((p) => {
        if (p && p.file && p.file.day) return p.file.day.toISODate();
        return null;
      });
      // lastNDays(5, endISO) returns 5 days ending at endISO (inclusive), oldest first.
      // We want the 5 days BEFORE today, so end at yesterday.
      mockDates.lastNDays.mockImplementation((n, endISO) => {
        const end = endISO || TODAY;
        const baseMs = Date.parse(end + 'T00:00:00');
        const out = [];
        const DAY = 86400000;
        for (let i = n - 1; i >= 0; i--) {
          const d = new Date(baseMs - i * DAY);
          const y = d.getFullYear();
          const m = String(d.getMonth() + 1).padStart(2, '0');
          const dd = String(d.getDate()).padStart(2, '0');
          out.push(`${y}-${m}-${dd}`);
        }
        return out;
      });
      return new TrackerCapacity({ queries: mockQueries, dates: mockDates });
    }

    it('B4: 5-day window with 3+ restorative doses → signal fires', () => {
      // 3 restorative doses on 3 separate prior days (yesterday and 2 days before)
      const pages = [
        makeRestorativePage('2026-06-08'), // yesterday
        makeRestorativePage('2026-06-07'),
        makeRestorativePage('2026-06-06'),
      ];
      const cap = buildCap(pages);
      const idx = cap._buildIndex();
      const result = cap._restorativeFrequencySignal(idx.cannabisByDate, TODAY);
      expect(result.flag).toBe(true);
      expect(result.weight).toBe(0.5);
      expect(result.detail).toContain('3 restorative');
    });

    it('B5: 5-day window with only 2 restorative doses → signal does NOT fire', () => {
      const pages = [
        makeRestorativePage('2026-06-08'),
        makeRestorativePage('2026-06-07'),
      ];
      const cap = buildCap(pages);
      const idx = cap._buildIndex();
      const result = cap._restorativeFrequencySignal(idx.cannabisByDate, TODAY);
      expect(result.flag).toBe(false);
    });
  });
});
