// @ts-check
/**
 * DayLensWidget — tests.
 *
 * RED phase (M6.5 Wave 3 Phase B, task B5). The lens renders prev/next/today
 * navigation buttons and a day-overview body that is DELEGATED to an injected
 * `dayWidget`. The lens tracks a LOCAL-frame current date and publishes every
 * change through an injectable `setDayHook` (defaulting to a global write).
 *
 * British English throughout.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DayLensWidget } from '../../src/widgets/DayLensWidget.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Build a mock dayWidget whose render tracks its calls.
 * Each call appends `{ dv, container, dateISO }` to `mock.render.calls`.
 * @param {string} [renderMarker]
 */
function createMockDayWidget(renderMarker) {
  const calls = [];
  const mock = {
    render: vi.fn(async (dv, container, dateISO) => {
      calls.push({ dv, container, dateISO });
      const span = document.createElement('span');
      span.className = 'mock-day-body';
      span.textContent = renderMarker ? `${renderMarker}:${dateISO}` : `body:${dateISO}`;
      container.appendChild(span);
    }),
    calls,
  };
  return mock;
}

describe('DayLensWidget', () => {
  /** @type {HTMLDivElement} */
  let container;
  /** @type {Object} */
  let i18n;

  beforeEach(() => {
    container = document.createElement('div');
    i18n = createTestI18n();
    delete window.__powerSetDay;
  });

  // ─── Construction ────────────────────────────────────────────────────────

  it('throws when constructed without i18n', () => {
    expect(() => new DayLensWidget(/** @type {any} */ ({}))).toThrow(/i18n/);
  });

  it('throws when constructed with no args at all', () => {
    expect(() => new DayLensWidget(/** @type {any} */ (undefined))).toThrow(/i18n/);
  });

  it('accepts { i18n } and defaults setDayHook to writing window.__powerSetDay', () => {
    const w = new DayLensWidget({ i18n });
    expect(w).toBeInstanceOf(DayLensWidget);
    w._setDayHook('2026-06-18');
    expect(window.__powerSetDay).toBe('2026-06-18');
  });

  it('accepts an injectable setDayHook overriding the global default', () => {
    const seen = [];
    const w = new DayLensWidget({ i18n, setDayHook: (d) => seen.push(d) });
    w._setDayHook('2026-06-17');
    expect(seen).toEqual(['2026-06-17']);
    expect(window.__powerSetDay).toBeUndefined();
  });

  // ─── Initial render & delegation ─────────────────────────────────────────

  it('renders prev/next/today buttons + body on render', async () => {
    const dayWidget = createMockDayWidget();
    const w = new DayLensWidget({ i18n });
    await w.render(container, { dv: {}, initialDate: '2026-06-18', dayWidget });
    const btns = Array.from(container.querySelectorAll('button')).map((b) => b.dataset.action);
    expect(btns).toContain('prev');
    expect(btns).toContain('next');
    expect(btns).toContain('today');
    expect(container.querySelector('.mock-day-body')).toBeTruthy();
  });

  it('delegates the body to dayWidget.render(dv, body, dateISO)', async () => {
    const dayWidget = createMockDayWidget();
    const dv = { marker: 'dv' };
    const w = new DayLensWidget({ i18n });
    await w.render(container, { dv, initialDate: '2026-06-18', dayWidget });
    expect(dayWidget.calls.length).toBe(1);
    expect(dayWidget.calls[0].dv).toBe(dv);
    expect(dayWidget.calls[0].dateISO).toBe('2026-06-18');
  });

  it('does NOT hardcode DayOverviewWidget when dayWidget is injected', async () => {
    const dayWidget = createMockDayWidget('INJECTED');
    const w = new DayLensWidget({ i18n });
    await w.render(container, { dv: {}, initialDate: '2026-06-18', dayWidget });
    expect(container.textContent).toContain('INJECTED');
  });

  it('tracks the LOCAL-frame current date via _currentDate', async () => {
    const dayWidget = createMockDayWidget();
    const w = new DayLensWidget({ i18n });
    await w.render(container, { dv: {}, initialDate: '2026-06-18', dayWidget });
    expect(w._currentDate).toBe('2026-06-18');
  });

  // ─── Navigation ──────────────────────────────────────────────────────────

  it('prev shifts the date back one day and re-renders the body', async () => {
    const dayWidget = createMockDayWidget();
    const w = new DayLensWidget({ i18n });
    await w.render(container, { dv: {}, initialDate: '2026-06-18', dayWidget });
    const prevBtn = /** @type {HTMLButtonElement} */ (
      container.querySelector('button[data-action="prev"]')
    );
    prevBtn.click();
    await Promise.resolve();
    expect(w._currentDate).toBe('2026-06-17');
    expect(dayWidget.calls.map((c) => c.dateISO)).toContain('2026-06-17');
  });

  it('next shifts the date forward one day and re-renders the body', async () => {
    const dayWidget = createMockDayWidget();
    const w = new DayLensWidget({ i18n });
    await w.render(container, { dv: {}, initialDate: '2026-06-18', dayWidget });
    const nextBtn = /** @type {HTMLButtonElement} */ (
      container.querySelector('button[data-action="next"]')
    );
    nextBtn.click();
    await Promise.resolve();
    expect(w._currentDate).toBe('2026-06-19');
    expect(dayWidget.calls.map((c) => c.dateISO)).toContain('2026-06-19');
  });

  it('today jumps to today (LOCAL-frame) and re-renders the body', async () => {
    const dayWidget = createMockDayWidget();
    const w = new DayLensWidget({ i18n });
    await w.render(container, { dv: {}, initialDate: '2020-01-01', dayWidget });
    const todayBtn = /** @type {HTMLButtonElement} */ (
      container.querySelector('button[data-action="today"]')
    );
    todayBtn.click();
    await Promise.resolve();
    expect(w._currentDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Today equals TrackerDates.todayISO(): a 10-char YYYY-MM-DD string.
    expect(w._currentDate.length).toBe(10);
  });

  it('calls setDayHook on every change (prev, next, today)', async () => {
    const seen = [];
    const dayWidget = createMockDayWidget();
    const w = new DayLensWidget({ i18n, setDayHook: (d) => seen.push(d) });
    await w.render(container, { dv: {}, initialDate: '2026-06-18', dayWidget });
    const prev = /** @type {HTMLButtonElement} */ (
      container.querySelector('button[data-action="prev"]')
    );
    prev.click();
    const next = /** @type {HTMLButtonElement} */ (
      container.querySelector('button[data-action="next"]')
    );
    next.click();
    next.click();
    const today = /** @type {HTMLButtonElement} */ (
      container.querySelector('button[data-action="today"]')
    );
    today.click();
    expect(seen.length).toBe(4);
    expect(seen[0]).toBe('2026-06-17');
    expect(seen[1]).toBe('2026-06-18');
    expect(seen[2]).toBe('2026-06-19');
  });

  // ─── Re-render discipline (Pattern E: area.empty() before re-render) ─────

  it('clears the body before re-rendering on navigation (Pattern E)', async () => {
    const dayWidget = createMockDayWidget();
    const w = new DayLensWidget({ i18n });
    await w.render(container, { dv: {}, initialDate: '2026-06-18', dayWidget });
    const body = container.querySelector('.day-lens-body');
    expect(body).toBeTruthy();
    const prev = /** @type {HTMLButtonElement} */ (
      container.querySelector('button[data-action="prev"]')
    );
    prev.click();
    await Promise.resolve();
    const bodies = container.querySelectorAll('.day-lens-body .mock-day-body');
    expect(bodies.length).toBe(1);
  });
});
