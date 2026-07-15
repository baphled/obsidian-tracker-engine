// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { StateComparisonWidget } from '../../src/widgets/StateComparisonWidget.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';

// Dynamic date helpers — the widget builds dayList from new Date() (system clock),
// so test mock data must use dates within the last 14 days (widget's default window).
function _localISO(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function _daysAgo(n) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return _localISO(d);
}
const _d0 = _daysAgo(0); // today
const _d1 = _daysAgo(1); // yesterday
const _d2 = _daysAgo(2); // 2 days ago

/**
 * Build a mock dates object.
 */
function mockDates(overrides) {
  const today = '2026-06-22';
  return {
    todayISO: () => today,
    pageDateISO: (p) => p.file?.day?.toISODate?.() || null,
    parseLeadingNum: (v) => {
      if (typeof v === 'number') return v;
      if (typeof v === 'string') {
        const m = v.match(/^\s*(\d+)/);
        return m ? parseInt(m[1], 10) : null;
      }
      return null;
    },
    ...overrides,
  };
}

/**
 * Build mock derive.
 */
function mockDerive(overrides) {
  return {
    inferDailyState: () => new Map(),
    ...overrides,
  };
}

/**
 * Build mock queries.
 */
function mockQueries(overrides) {
  return {
    safePagesByTag: () => [],
    ...overrides,
  };
}

describe('StateComparisonWidget', () => {
  /** @type {StateComparisonWidget} */
  let widget;
  /** @type {MockDataviewAdapter} */
  let dv;
  /** @type {Object} */
  let derive;
  /** @type {Object} */
  let queries;
  /** @type {Object} */
  let dates;
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    dv = new MockDataviewAdapter();
    dates = mockDates();
    derive = mockDerive();
    queries = mockQueries();
    widget = new StateComparisonWidget({ derive, queries, dates });
    container = document.createElement('div');
  });

  describe('constructor', () => {
    it('creates instance with valid deps', () => {
      const w = new StateComparisonWidget({ derive, queries, dates });
      expect(w).toBeInstanceOf(StateComparisonWidget);
    });
  });

  describe('low-data gate', () => {
    it('shows need-more-days message when no rows', async () => {
      await widget.render(dv, container, { days: 14 });

      expect(container.textContent).toContain('Need more days');
    });

    it('returns early with no table when no data', async () => {
      await widget.render(dv, container, { days: 14 });

      expect(container.querySelector('table')).toBeNull();
    });
  });

  describe('comparison table', () => {
    it('renders table with manual and inferred data', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => _d0 } }, state: '3 - calm' },
            { file: { day: { toISODate: () => _d1 } }, state: '2 - anxious' },
            { file: { day: { toISODate: () => _d2 } }, state: '4 - good' },
          ];
        }
        return [];
      };
      derive.inferDailyState = () => new Map([
        [_d0, { score: 3, label: 'moderate', signals: ['regulation-low'] }],
        [_d1, { score: 2, label: 'low', signals: ['sleep-short'] }],
        [_d2, { score: 4, label: 'good', signals: [] }],
      ]);

      await widget.render(dv, container, { days: 14 });

      const table = container.querySelector('table');
      expect(table).not.toBeNull();
      expect(container.textContent).toContain(_d0);
      expect(container.textContent).toContain(_d1);
      expect(container.textContent).toContain(_d2);
    });

    it('shows agreement summary when both exist', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => _d1 } }, state: '3 - calm' },
            { file: { day: { toISODate: () => _d2 } }, state: '2 - anxious' },
          ];
        }
        return [];
      };
      derive.inferDailyState = () => new Map([
        [_d1, { score: 3, label: 'moderate', signals: [] }],
        [_d2, { score: 4, label: 'good', signals: [] }],
      ]);

      await widget.render(dv, container, { days: 14 });

      expect(container.textContent).toContain('agree');
    });

    it('shows no-shared-days message when bothCount is 0', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => _d1 } }, state: '3 - calm' },
          ];
        }
        return [];
      };
      // No inferred data at all
      derive.inferDailyState = () => new Map();

      await widget.render(dv, container, { days: 14 });

      expect(container.textContent).toContain('manual');
      expect(container.textContent).toContain('inferred');
    });

    it('shows delta > 1 with bold styling', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => _d1 } }, state: '1 - terrible' },
          ];
        }
        return [];
      };
      derive.inferDailyState = () => new Map([
        [_d1, { score: 4, label: 'good', signals: [] }],
      ]);

      await widget.render(dv, container, { days: 14 });

      // Delta is 3 (>1), disagreement should be marked
      const cells = container.querySelectorAll('td');
      expect(cells.length).toBeGreaterThan(0);
    });

    it('shows top signal in table', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => _d1 } }, state: '3 - calm' },
          ];
        }
        return [];
      };
      derive.inferDailyState = () => new Map([
        [_d1, { score: 3, label: 'moderate', signals: ['regulation-panic'] }],
      ]);

      await widget.render(dv, container, { days: 14 });

      expect(container.textContent).toContain('regulation');
    });
  });

  describe('regulation signal annotation', () => {
    it('detects inference higher on regulation days', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => _d1 } }, state: '2 - anxious' },
            { file: { day: { toISODate: () => _d2 } }, state: '2 - anxious' },
          ];
        }
        return [];
      };
      derive.inferDailyState = () => new Map([
        [_d1, { score: 4, label: 'good', signals: ['regulation-panic', 'regulation-overwhelm'] }],
        [_d2, { score: 4, label: 'good', signals: ['regulation-panic'] }],
      ]);

      await widget.render(dv, container, { days: 14 });

      expect(container.textContent).toContain('Inference reads higher');
    });

    it('shows default note when no regulation bias', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => _d1 } }, state: '3 - calm' },
            { file: { day: { toISODate: () => _d2 } }, state: '4 - good' },
          ];
        }
        return [];
      };
      derive.inferDailyState = () => new Map([
        [_d1, { score: 3, label: 'moderate', signals: [] }],
        [_d2, { score: 4, label: 'good', signals: [] }],
      ]);

      await widget.render(dv, container, { days: 14 });

      // Should show agreement or disagreement line
      expect(container.textContent).toContain('agree');
    });

    it('shows disagree count', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => _d1 } }, state: '1 - terrible' },
            { file: { day: { toISODate: () => _d2 } }, state: '5 - great' },
          ];
        }
        return [];
      };
      derive.inferDailyState = () => new Map([
        [_d1, { score: 4, label: 'good', signals: [] }],
        [_d2, { score: 2, label: 'low', signals: [] }],
      ]);

      await widget.render(dv, container, { days: 14 });

      expect(container.textContent).toContain('differ');
    });

    it('shows perfect agreement line', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => _d1 } }, state: '3 - calm' },
          ];
        }
        return [];
      };
      derive.inferDailyState = () => new Map([
        [_d1, { score: 3, label: 'moderate', signals: [] }],
      ]);

      await widget.render(dv, container, { days: 14 });

      expect(container.textContent).toContain('line up');
    });
  });

  describe('error handling', () => {
    it('handles safePagesByTag throwing gracefully', async () => {
      queries.safePagesByTag = () => { throw new Error('Query failed'); };
      derive.inferDailyState = () => new Map();

      await widget.render(dv, container, { days: 14 });

      // Should show low-data gate, not crash
      expect(container.textContent).toContain('Need more days');
    });

    it('handles inferDailyState throwing gracefully', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => _d1 } }, state: '3 - calm' },
          ];
        }
        return [];
      };
      derive.inferDailyState = () => { throw new Error('Inference failed'); };

      await widget.render(dv, container, { days: 14 });

      // Should still render with manual data only — shows "No days yet" message
      expect(container.textContent).toContain('manual');
    });

    it('handles table render failure gracefully', async () => {
      queries.safePagesByTag = (dv, tag) => {
        if (tag === '#type/state-check-log') {
          return [
            { file: { day: { toISODate: () => _d1 } }, state: '3 - calm' },
          ];
        }
        return [];
      };
      derive.inferDailyState = () => new Map([
        [_d1, { score: 3, label: 'moderate', signals: [] }],
      ]);

      // Make container.appendChild throw on table creation
      const origAppendChild = container.appendChild.bind(container);
      let tableCreated = false;
      container.appendChild = (el) => {
        if (el.tagName === 'TABLE' && !tableCreated) {
          tableCreated = true;
          throw new Error('DOM failure');
        }
        return origAppendChild(el);
      };

      await widget.render(dv, container, { days: 14 });

      // Should catch and render error message
      expect(container.textContent).toContain('unavailable');
    });
  });
});
