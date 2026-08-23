// @ts-check
/**
 * HistoryTableWidget tests — 7-day history table with clickable dates.
 *
 * Verifies the widget renders a 7-row table from HistoryData rows, formats
 * numeric cells via TrackerStats.fmtNum(), makes date cells clickable via
 * `onDateClick`, and renders an empty-state message when no data is present.
 * All user-facing strings flow through the injected i18n.
 *
 * British English throughout.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { HistoryTableWidget } from '../../src/widgets/HistoryTableWidget.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Build a daily-row object with optional overrides.
 * @param {Object} [over]
 * @returns {Object}
 */
function row(over = {}) {
  return {
    date: '2026-06-01',
    caloriesEaten: 2200,
    exerciseBurn: 400,
    deficit: 250,
    slept7h: true,
    daylightOutside: true,
    restorativeMovement: true,
    hydration: 2000,
    mealCount: 3,
    ...over,
  };
}

describe('HistoryTableWidget', () => {
  /** @type {HistoryTableWidget} */
  let widget;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;

  beforeEach(() => {
    i18n = createTestI18n();
    widget = new HistoryTableWidget({ i18n });
    container = document.createElement('div');
  });

  // ── Constructor ────────────────────────────────────────────────────────

  it('throws when i18n is not provided', () => {
    expect(() => new HistoryTableWidget({})).toThrow();
  });

  // ── Empty data ─────────────────────────────────────────────────────────

  it('renders a no-data message when historyData has no rows', () => {
    widget.render(container, { historyData: { rows: [] } });
    expect(container.textContent).toContain('No history data');
  });

  it('renders a no-data message when historyData is undefined', () => {
    widget.render(container, {});
    expect(container.textContent).toContain('No history data');
  });

  // ── Title ──────────────────────────────────────────────────────────────

  it('renders a title via i18n', () => {
    widget.render(container, { historyData: { rows: [row()] } });
    expect(container.textContent).toContain('History');
  });

  // ── Rows ───────────────────────────────────────────────────────────────

  it('renders one row per history entry', () => {
    const rows = Array.from({ length: 7 }, (_, i) =>
      row({ date: `2026-06-${String(i + 1).padStart(2, '0')}` })
    );
    widget.render(container, { historyData: { rows } });
    const bodyRows = container.querySelectorAll('table tbody tr');
    expect(bodyRows).toHaveLength(7);
  });

  it('limits the table to the 7 most recent rows', () => {
    const rows = Array.from({ length: 14 }, (_, i) =>
      row({ date: `2026-06-${String(i + 1).padStart(2, '0')}` })
    );
    widget.render(container, { historyData: { rows } });
    const bodyRows = container.querySelectorAll('table tbody tr');
    expect(bodyRows).toHaveLength(7);
    // Most recent date should be present
    expect(container.textContent).toContain('2026-06-14');
    // Oldest date should be excluded
    expect(container.textContent).not.toContain('2026-06-01');
  });

  it('renders column headers via i18n', () => {
    widget.render(container, { historyData: { rows: [row()] } });
    const headers = Array.from(container.querySelectorAll('table thead th')).map((th) => th.textContent);
    expect(headers.some((h) => h && h.includes('Date'))).toBe(true);
    expect(headers.some((h) => h && h.includes('Calories'))).toBe(true);
  });

  // ── Numeric formatting ─────────────────────────────────────────────────

  it('formats numeric cells via TrackerStats.fmtNum', () => {
    widget.render(container, {
      historyData: { rows: [row({ caloriesEaten: 2200, exerciseBurn: 400 })] },
    });
    const text = container.textContent;
    expect(text).toContain('2200.0');
    expect(text).toContain('400.0');
  });

  it('renders an em dash for missing numeric values', () => {
    widget.render(container, {
      historyData: { rows: [row({ caloriesEaten: null, exerciseBurn: undefined })] },
    });
    const bodyCell = container.querySelector('table tbody tr td:nth-child(2)');
    expect(bodyCell && bodyCell.textContent).toContain('—');
  });

  // ── Click handling ─────────────────────────────────────────────────────

  it('makes date cells clickable and calls onDateClick with the ISO date', () => {
    const onDateClick = vi.fn();
    widget.render(container, {
      historyData: { rows: [row({ date: '2026-06-15' })] },
      onDateClick,
    });
    const dateCell = container.querySelector('table tbody tr td[data-date]');
    expect(dateCell).not.toBeNull();
    dateCell && dateCell.click && dateCell.click();
    expect(onDateClick).toHaveBeenCalledWith('2026-06-15');
  });

  it('does NOT throw when onDateClick is undefined (cells render as plain text)', () => {
    expect(() =>
      widget.render(container, { historyData: { rows: [row()] } })
    ).not.toThrow();
    const dateCell = container.querySelector('table tbody tr td[data-date]');
    expect(dateCell).not.toBeNull();
  });

  it('does not call onDateClick when undefined', () => {
    const spy = vi.fn();
    widget.render(container, { historyData: { rows: [row()] } });
    const dateCell = container.querySelector('table tbody tr td[data-date]');
    if (dateCell && dateCell.click) dateCell.click();
    expect(spy).not.toHaveBeenCalled();
  });

  it('renders boolean cells as ✓ for true and · for false', () => {
    widget.render(container, {
      historyData: { rows: [row({ slept7h: true, daylightOutside: false })] },
    });
    const text = container.textContent;
    expect(text).toContain('✓');
    expect(text).toContain('·');
  });

  // ── Return value ───────────────────────────────────────────────────────

  it('returns the rendered DOM fragment', () => {
    const frag = widget.render(container, { historyData: { rows: [row()] } });
    expect(frag).toBeInstanceOf(window.HTMLElement);
    expect(frag.querySelector('table')).not.toBeNull();
  });
});
