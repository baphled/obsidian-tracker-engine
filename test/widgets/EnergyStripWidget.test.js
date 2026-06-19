// @ts-check
/**
 * EnergyStripWidget tests — 14-day energy dot strip with weekly trend suffix.
 *
 * Verifies the widget classifies each history row into an emoji cell, computes
 * a rising/steady/falling suffix from last-7 vs previous-7 HIGH counts, and
 * handles empty data. All user-facing strings flow through the injected i18n.
 *
 * British English throughout.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { EnergyStripWidget } from '../../src/widgets/EnergyStripWidget.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Build a daily-row object with optional energy-band overrides.
 * Defaults to all pillars met → HIGH.
 *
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

describe('EnergyStripWidget', () => {
  /** @type {EnergyStripWidget} */
  let widget;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;

  beforeEach(() => {
    i18n = createTestI18n();
    widget = new EnergyStripWidget({ i18n });
    container = document.createElement('div');
  });

  // ── Constructor ────────────────────────────────────────────────────────

  it('throws when i18n is not provided', () => {
    expect(() => new EnergyStripWidget({})).toThrow(/i18n/i);
    expect(() => new EnergyStripWidget({})).toThrow();
  });

  // ── Title ──────────────────────────────────────────────────────────────

  it('renders a title via i18n', () => {
    widget.render(container, { historyData: { rows: [] } });
    expect(container.textContent).toContain('Energy');
  });

  // ── Emoji cells ────────────────────────────────────────────────────────

  it('builds one emoji cell per history row (14 rows → 14 cells)', () => {
    const rows = Array.from({ length: 14 }, (_, i) => row({ date: `2026-06-${String(i + 1).padStart(2, '0')}` }));
    widget.render(container, { historyData: { rows } });
    const cells = container.querySelectorAll('[data-energy-cell]');
    expect(cells).toHaveLength(14);
  });

  it('classifies each row through the injected classifier', () => {
    const classifier = vi.fn(() => 'HIGH');
    const rows = [row(), row({ slept7h: false }), row()];
    widget.render(container, { historyData: { rows }, classifier });
    expect(classifier).toHaveBeenCalledTimes(3);
  });

  it('uses the default EnergyClassifier.classify when no classifier given', () => {
    const rows = [row()];
    widget.render(container, { historyData: { rows } });
    const cells = container.querySelectorAll('[data-energy-cell]');
    expect(cells[0].textContent).toContain('🟢');
  });

  it('renders 🟢 for HIGH, 🟡 for MEDIUM, 🔴 for LOW', () => {
    const rows = [
      row({ slept7h: true, daylightOutside: true, restorativeMovement: true, deficit: 200 }), // HIGH
      row({ slept7h: true, daylightOutside: false, restorativeMovement: false, deficit: 0 }), // MEDIUM
      row({ slept7h: false, daylightOutside: false, restorativeMovement: false, deficit: 0 }), // LOW
    ];
    widget.render(container, { historyData: { rows } });
    const cells = container.querySelectorAll('[data-energy-cell]');
    expect(cells[0].textContent).toContain('🟢');
    expect(cells[1].textContent).toContain('🟡');
    expect(cells[2].textContent).toContain('🔴');
  });

  // ── Trend suffix ───────────────────────────────────────────────────────

  it('appends a rising suffix when last-7 HIGH > previous-7 HIGH', () => {
    // previous 7 days: 1 HIGH; last 7 days: 5 HIGH → rising
    const prev = Array.from({ length: 7 }, (_, i) =>
      row({ date: `2026-06-${String(i + 1).padStart(2, '0')}`, slept7h: i === 0, daylightOutside: i === 0, restorativeMovement: i === 0, deficit: i === 0 ? 200 : 0 })
    );
    const last = Array.from({ length: 7 }, (_, i) =>
      row({ date: `2026-06-${String(i + 8).padStart(2, '0')}`, slept7h: i < 5, daylightOutside: i < 5, restorativeMovement: i < 5, deficit: i < 5 ? 200 : 0 })
    );
    widget.render(container, { historyData: { rows: [...prev, ...last] } });
    expect(container.textContent).toContain('↑');
  });

  it('appends a falling suffix when last-7 HIGH < previous-7 HIGH', () => {
    const prev = Array.from({ length: 7 }, (_, i) =>
      row({ date: `2026-06-${String(i + 1).padStart(2, '0')}`, slept7h: i < 5, daylightOutside: i < 5, restorativeMovement: i < 5, deficit: i < 5 ? 200 : 0 })
    );
    const last = Array.from({ length: 7 }, (_, i) =>
      row({ date: `2026-06-${String(i + 8).padStart(2, '0')}`, slept7h: i === 0, daylightOutside: i === 0, restorativeMovement: i === 0, deficit: i === 0 ? 200 : 0 })
    );
    widget.render(container, { historyData: { rows: [...prev, ...last] } });
    expect(container.textContent).toContain('↓');
  });

  it('appends a steady suffix when last-7 HIGH === previous-7 HIGH', () => {
    const prev = Array.from({ length: 7 }, (_, i) =>
      row({ date: `2026-06-${String(i + 1).padStart(2, '0')}`, slept7h: i < 3, daylightOutside: i < 3, restorativeMovement: i < 3, deficit: i < 3 ? 200 : 0 })
    );
    const last = Array.from({ length: 7 }, (_, i) =>
      row({ date: `2026-06-${String(i + 8).padStart(2, '0')}`, slept7h: i < 3, daylightOutside: i < 3, restorativeMovement: i < 3, deficit: i < 3 ? 200 : 0 })
    );
    widget.render(container, { historyData: { rows: [...prev, ...last] } });
    expect(container.textContent).toContain('→');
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

  // ── Return value ───────────────────────────────────────────────────────

  it('returns the rendered DOM fragment', () => {
    const rows = [row()];
    const frag = widget.render(container, { historyData: { rows } });
    expect(frag).toBeInstanceOf(window.HTMLElement);
    expect(frag.querySelectorAll('[data-energy-cell]').length).toBeGreaterThanOrEqual(1);
  });
});
