// @ts-check
/**
 * WeeklyOverviewTableWidget — tests.
 *
 * RED phase (M6.5 Wave 3 Phase B, task B4). The widget renders a browse
 * table of the last N Mon-Sun weeks (newest-first) by DELEGATING all
 * computation to WeeklyReview.weeksOverview(dv, n). It does not re-query.
 *
 * British English throughout.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { WeeklyOverviewTableWidget } from '../../src/widgets/WeeklyOverviewTableWidget.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Build a mock WeeklyReview whose weeksOverview resolves to the given rows.
 * @param {Array<Object>} rows
 */
function createMockReview(rows) {
  return {
    weeksOverview: vi.fn(async () => rows),
  };
}

/** A canonical row used across tests (LOCAL-frame ISO week keys). */
function row(overrides = {}) {
  return Object.assign(
    {
      weekStartISO: '2026-06-08',
      weekEndISO: '2026-06-14',
      label: '9–15 Jun 2026',
      isCurrent: false,
      energyAvg: 6.0,
      energyArrow: '→',
      sleepAvg: 7.2,
      flowerG: 0.5,
      regEvents: 3,
      dominantState: 'calm',
    },
    overrides,
  );
}

describe('WeeklyOverviewTableWidget', () => {
  /** @type {HTMLDivElement} */
  let container;
  /** @type {Object} */
  let i18n;

  beforeEach(() => {
    container = document.createElement('div');
    i18n = createTestI18n();
  });

  // ─── Construction ────────────────────────────────────────────────────────

  it('throws when constructed without i18n', () => {
    expect(() => new WeeklyOverviewTableWidget(/** @type {any} */ ({}))).toThrow(/i18n/);
  });

  it('throws when constructed with no args at all', () => {
    expect(() => new WeeklyOverviewTableWidget(/** @type {any} */ (undefined))).toThrow(/i18n/);
  });

  it('accepts an i18n adapter and stores it', () => {
    const w = new WeeklyOverviewTableWidget({ i18n });
    expect(w).toBeInstanceOf(WeeklyOverviewTableWidget);
  });

  // ─── Delegation ──────────────────────────────────────────────────────────

  it('calls weeklyReview.weeksOverview(dv) and awaits the result', async () => {
    const review = createMockReview([row()]);
    const dv = { marker: 'dv' };
    const w = new WeeklyOverviewTableWidget({ i18n });
    await w.render(container, { weeklyReview: review, dv });
    expect(review.weeksOverview).toHaveBeenCalledWith(dv);
  });

  it('passes a week-count override through to weeksOverview', async () => {
    const review = createMockReview([row()]);
    const w = new WeeklyOverviewTableWidget({ i18n });
    await w.render(container, { weeklyReview: review, dv: {}, weekCount: 4 });
    expect(review.weeksOverview).toHaveBeenCalledWith({}, 4);
  });

  // ─── Row rendering (newest-first, all columns) ───────────────────────────

  it('renders one table row per week, newest-first', async () => {
    const oldest = row({ weekStartISO: '2026-06-01', label: 'older week' });
    const newest = row({ weekStartISO: '2026-06-08', label: '9–15 Jun 2026' });
    const review = createMockReview([newest, oldest]); // already newest-first
    const w = new WeeklyOverviewTableWidget({ i18n });
    await w.render(container, { weeklyReview: review, dv: {} });

    const labels = Array.from(container.querySelectorAll('tbody tr td.week-label'))
      .map((td) => td.textContent || '');
    expect(labels[0]).toContain('9–15 Jun 2026');
    expect(labels[1]).toContain('older week');
  });

  it('renders the week label, energy, sleep, flower, events columns', async () => {
    const r = row({
      energyAvg: 6.5, energyArrow: '↗', sleepAvg: 7.0, flowerG: 1.2, regEvents: 5,
    });
    const review = createMockReview([r]);
    const w = new WeeklyOverviewTableWidget({ i18n });
    await w.render(container, { weeklyReview: review, dv: {} });
    const text = container.textContent || '';
    expect(text).toContain('9–15 Jun 2026');
    expect(text).toContain('6.5');
    expect(text).toContain('7.0');
    expect(text).toContain('1.2');
    expect(text).toContain('5');
  });

  it('renders column headers via i18n keys', async () => {
    const review = createMockReview([row()]);
    const w = new WeeklyOverviewTableWidget({ i18n });
    await w.render(container, { weeklyReview: review, dv: {} });
    const headers = Array.from(container.querySelectorAll('thead th'))
      .map((th) => th.textContent || '');
    // At minimum the week-label + energy + sleep columns are headed.
    expect(headers.length).toBeGreaterThanOrEqual(3);
    // The header text comes from widget.weeklyOverview.* keys (not raw codes).
    expect(headers.join(' | ')).not.toContain('undefined');
  });

  // ─── Current-week highlight (LOCAL-frame) ────────────────────────────────

  it('highlights the current week row via the isCurrent flag', async () => {
    const past = row({ weekStartISO: '2026-06-01', label: 'past', isCurrent: false });
    const current = row({ weekStartISO: '2026-06-08', label: 'now', isCurrent: true });
    const review = createMockReview([current, past]);
    const w = new WeeklyOverviewTableWidget({ i18n });
    await w.render(container, { weeklyReview: review, dv: {} });
    const rows = Array.from(container.querySelectorAll('tbody tr'));
    expect(rows.length).toBe(2);
    const currentRow = rows[0];
    expect(currentRow.classList.contains('is-current')).toBe(true);
    expect(rows[1].classList.contains('is-current')).toBe(false);
  });

  it('does not highlight any row when no week is flagged current', async () => {
    const a = row({ label: 'a', isCurrent: false });
    const b = row({ label: 'b', isCurrent: false });
    const review = createMockReview([a, b]);
    const w = new WeeklyOverviewTableWidget({ i18n });
    await w.render(container, { weeklyReview: review, dv: {} });
    expect(container.querySelectorAll('tbody tr.is-current').length).toBe(0);
  });

  // ─── Empty / defensive ───────────────────────────────────────────────────

  it('shows an empty-state message when weeksOverview returns no rows', async () => {
    const review = createMockReview([]);
    const w = new WeeklyOverviewTableWidget({ i18n });
    await w.render(container, { weeklyReview: review, dv: {} });
    expect(container.querySelectorAll('tbody tr').length).toBe(0);
    const text = container.textContent || '';
    expect(text.length).toBeGreaterThan(0); // an empty-state message rendered
  });

  it('does not throw when weeklyReview.weeksOverview rejects', async () => {
    const review = { weeksOverview: vi.fn(async () => { throw new Error('boom'); }) };
    const w = new WeeklyOverviewTableWidget({ i18n });
    await expect(w.render(container, { weeklyReview: review, dv: {} })).resolves.toBeUndefined();
  });

  it('does not throw when weeklyReview is missing', async () => {
    const w = new WeeklyOverviewTableWidget({ i18n });
    await expect(w.render(container, /** @type {any} */ ({ dv: {} }))).resolves.toBeUndefined();
  });

  it('renders defensively when a row is malformed (missing fields)', async () => {
    const malformed = /** @type {any} */ ({
      weekStartISO: '2026-06-08',
      label: 'incomplete',
      // no energyAvg, sleepAvg, flowerG, regEvents, dominantState, isCurrent
    });
    const review = createMockReview([malformed]);
    const w = new WeeklyOverviewTableWidget({ i18n });
    await expect(w.render(container, { weeklyReview: review, dv: {} })).resolves.toBeUndefined();
    expect(container.querySelectorAll('tbody tr').length).toBe(1);
  });

  // ─── Null metric display ─────────────────────────────────────────────────

  it('renders a placeholder for null metrics (no energy/sleep readings)', async () => {
    const r = row({ energyAvg: null, sleepAvg: null });
    const review = createMockReview([r]);
    const w = new WeeklyOverviewTableWidget({ i18n });
    await w.render(container, { weeklyReview: review, dv: {} });
    expect(container.querySelectorAll('tbody tr').length).toBe(1);
    // A null metric cell renders something (the i18n placeholder), not a crash.
    const cellText = (container.querySelector('tbody tr')?.textContent) || '';
    expect(cellText.length).toBeGreaterThan(0);
  });

  it('surfaces the energy arrow column', async () => {
    const up = row({ weekStartISO: '2026-06-08', energyArrow: '↗' });
    const review = createMockReview([up]);
    const w = new WeeklyOverviewTableWidget({ i18n });
    await w.render(container, { weeklyReview: review, dv: {} });
    expect(container.textContent).toContain('↗');
  });
});
