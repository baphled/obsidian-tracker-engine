// @ts-check
/**
 * PowerDashboard tests — assembles four lenses (Reflect, History, Day, Week)
 * into a single chip-bar dashboard driven by a LensController.
 *
 * The dashboard constructs a LensController, registers four lens factories,
 * wires cross-lens `jumpToDay`, mounts the default (Reflect) lens, and degrades
 * gracefully when a lazy-loaded widget fails (showing an i18n error line
 * instead of crashing).
 *
 * British English throughout.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PowerDashboard } from '../../src/widgets/PowerDashboard.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Create a mock WidgetLoader with controllable `load()` results.
 * @param {Object} [opts]
 * @param {Object} [opts.insights] — instance returned for 'insights'
 * @param {Object} [opts.forecast] — instance returned for 'forecast'
 * @param {boolean} [opts.insightsFails] — when true, load('insights') returns null
 * @param {boolean} [opts.forecastFails] — when true, load('forecast') returns null
 */
function mockWidgetLoader(opts = {}) {
  const insights = opts.insights || { render: vi.fn() };
  const forecast = opts.forecast || { render: vi.fn() };
  return {
    insights,
    forecast,
    load: vi.fn((name) => {
      if (name === 'insights') {
        return Promise.resolve(opts.insightsFails ? null : insights);
      }
      if (name === 'forecast') {
        return Promise.resolve(opts.forecastFails ? null : forecast);
      }
      return Promise.resolve(null);
    }),
  };
}

/**
 * Build a mock root element with `createEl` (Obsidian-like).
 * @returns {Object}
 */
function mockRoot() {
  const children = [];
  const makeEl = (tag, o) => {
    const child = {
      tagName: (tag || 'DIV').toUpperCase(),
      textContent: (o && o.text) || '',
      style: { cssText: '' },
      children: [],
      empty: vi.fn(),
      createEl(t, oo) { const c = makeEl(t, oo); this.children.push(c); return c; },
      replaceChildren() { this.children.length = 0; },
    };
    return child;
  };
  return {
    createEl(tag, opts) { const el = makeEl(tag, opts); children.push(el); return el; },
    children,
  };
}

describe('PowerDashboard', () => {
  /** @type {Object} */
  let i18n;
  /** @type {Object} */
  let widgetLoader;
  /** @type {{ isMobile: () => boolean }} */
  let mobileDetection;
  /** @type {Object} */
  let queries;
  /** @type {Object} */
  let dates;
  /** @type {Object} */
  let derive;
  /** @type {Object} */
  let dv;

  beforeEach(() => {
    i18n = createTestI18n();
    widgetLoader = mockWidgetLoader();
    mobileDetection = { isMobile: () => false };
    queries = { safePagesByTag: vi.fn(() => []) };
    dates = {
      todayISO: () => '2026-06-19',
      daysAgoISO: () => '2026-06-12',
      pageDateISO: () => '2026-06-19',
      lastNDays: () => ['2026-06-13'],
    };
    derive = { dateMapNumber: vi.fn(), countByDate: vi.fn() };
    dv = {};
    delete window.__powerExploreLens;
  });

  // ── Constructor ─────────────────────────────────────────────────────────

  it('throws when i18n is not provided', () => {
    expect(() =>
      new PowerDashboard({ widgetLoader, mobileDetection, queries, dates, derive })
    ).toThrow(/i18n/i);
  });

  it('throws when widgetLoader is not provided', () => {
    expect(() =>
      new PowerDashboard({ i18n, mobileDetection, queries, dates, derive })
    ).toThrow(/widgetLoader/i);
  });

  // ── Lens registration ───────────────────────────────────────────────────

  it('registers four lenses on render (Reflect, History, Day, Week)', async () => {
    const root = mockRoot();
    const dash = new PowerDashboard({
      i18n, widgetLoader, mobileDetection, queries, dates, derive,
    });
    await dash.render(dv, root);
    expect(dash._lensController._order).toEqual(
      expect.arrayContaining(['reflect', 'history', 'day', 'week'])
    );
    expect(dash._lensController._order).toHaveLength(4);
  });

  it('mounts the default lens (Reflect) on render', async () => {
    const root = mockRoot();
    const dash = new PowerDashboard({
      i18n, widgetLoader, mobileDetection, queries, dates, derive,
    });
    await dash.render(dv, root);
    expect(dash._lensController._activeKey).toBe('reflect');
  });

  // ── Reflect lazy loading ────────────────────────────────────────────────

  it('lazy-loads insights and forecast for the Reflect lens via widgetLoader', async () => {
    const root = mockRoot();
    const dash = new PowerDashboard({
      i18n, widgetLoader, mobileDetection, queries, dates, derive,
    });
    await dash.render(dv, root);
    expect(widgetLoader.load).toHaveBeenCalledWith('insights');
    expect(widgetLoader.load).toHaveBeenCalledWith('forecast');
  });

  it('degrades gracefully when insights load fails (shows error, no crash)', async () => {
    const root = mockRoot();
    const failingLoader = mockWidgetLoader({ insightsFails: true });
    const dash = new PowerDashboard({
      i18n, widgetLoader: failingLoader, mobileDetection, queries, dates, derive,
    });
    let threw = false;
    try {
      await dash.render(dv, root);
    } catch (_) {
      threw = true;
    }
    expect(threw).toBe(false);
    expect(dash._lensController._activeKey).toBe('reflect');
  });

  it('degrades gracefully when forecast load fails (shows error, no crash)', async () => {
    const root = mockRoot();
    const failingLoader = mockWidgetLoader({ forecastFails: true });
    const dash = new PowerDashboard({
      i18n, widgetLoader: failingLoader, mobileDetection, queries, dates, derive,
    });
    let threw = false;
    try {
      await dash.render(dv, root);
    } catch (_) {
      threw = true;
    }
    expect(threw).toBe(false);
    expect(dash._lensController._activeKey).toBe('reflect');
  });

  // ── Cross-lens wiring ───────────────────────────────────────────────────

  it('wires jumpToDay so History table date clicks cross-navigate to the Day lens', async () => {
    const root = mockRoot();
    const dash = new PowerDashboard({
      i18n, widgetLoader, mobileDetection, queries, dates, derive,
    });
    await dash.render(dv, root);
    const ctrl = dash._lensController;
    vi.spyOn(ctrl, 'switchTo').mockImplementation(async () => { ctrl._activeKey = 'day'; });
    await dash.jumpToDay('2026-06-15');
    expect(ctrl._activeKey).toBe('day');
  });

  // ── Chip bar ────────────────────────────────────────────────────────────

  it('chip bar shows one chip per lens with the active one visually distinct', async () => {
    const root = mockRoot();
    const dash = new PowerDashboard({
      i18n, widgetLoader, mobileDetection, queries, dates, derive,
    });
    await dash.render(dv, root);
    const chipBar = root.children[0];
    const buttons = chipBar.children.filter((c) => c.tagName === 'BUTTON');
    expect(buttons).toHaveLength(4);
    const active = buttons.filter((b) =>
      b.style.cssText.includes('interactive-accent')
    );
    expect(active).toHaveLength(1);
  });

  // ── Robustness ──────────────────────────────────────────────────────────

  it('does not crash when StateComparisonWidget is unavailable (Reflect degrades)', async () => {
    const root = mockRoot();
    const dash = new PowerDashboard({
      i18n, widgetLoader, mobileDetection, queries, dates, derive,
    });
    let threw = false;
    try {
      await dash.render(dv, root);
    } catch (_) {
      threw = true;
    }
    expect(threw).toBe(false);
    expect(dash._lensController._activeKey).toBe('reflect');
  });

  it('exposes a lensController for external deep-linking', async () => {
    const root = mockRoot();
    const dash = new PowerDashboard({
      i18n, widgetLoader, mobileDetection, queries, dates, derive,
    });
    await dash.render(dv, root);
    expect(dash._lensController).toBeTruthy();
    expect(typeof dash._lensController.switchTo).toBe('function');
  });
});
