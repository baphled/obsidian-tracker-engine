// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ToLogCompleteWidget } from '../../src/widgets/ToLogCompleteWidget.js';
import { createTestI18n } from '../helpers/i18n.js';

const i18n = createTestI18n();

/**
 * Helper: create a page-like object with file.etags.values.
 */
function mockPage(tag, dateISO) {
  return {
    file: {
      path: `${tag.replace('#type/', '')}-${dateISO}.md`,
      etags: { values: [tag] },
    },
    created: dateISO,
  };
}

/**
 * Helper: build deps with optional overrides.
 */
function buildDeps(overrides = {}) {
  const tagPages = overrides.tagPages || {};
  const mockQueries = {
    safePagesByTag: vi.fn((dv, tag) => tagPages[tag] || []),
  };
  const mockDates = {
    pageDateISO: vi.fn((p) => p.created || null),
  };
  const mockWidgetLoader = {
    load: vi.fn(async (name) => {
      if (name === 'incomplete-logs') {
        return { render: vi.fn(async () => {}) };
      }
      return null;
    }),
  };
  const mockApp = {
    workspace: { openLinkText: vi.fn(async () => {}) },
  };
  return {
    queries: mockQueries,
    dates: mockDates,
    widgetLoader: mockWidgetLoader,
    app: mockApp,
    ...overrides,
  };
}

describe('ToLogCompleteWidget', () => {
  /** @type {ToLogCompleteWidget} */
  let widget;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {ReturnType<typeof buildDeps>} */
  let deps;
  /** @type {Object} */
  let dv;

  beforeEach(() => {
    deps = buildDeps();
    widget = new ToLogCompleteWidget(deps);
    container = document.createElement('div');
    dv = {};
  });

  // ─── Phase detection ───────────────────────────────────────────────────

  it('detects morning phase (5:00–11:59)', async () => {
    vi.setSystemTime(new Date('2026-06-10T08:00:00'));
    widget = new ToLogCompleteWidget(buildDeps());
    await widget.render(dv, container, { i18n });
    expect(container.textContent).toContain('☀️ Morning');
    vi.useRealTimers();
  });

  it('detects day phase (12:00–17:59)', async () => {
    vi.setSystemTime(new Date('2026-06-10T14:00:00'));
    widget = new ToLogCompleteWidget(buildDeps());
    await widget.render(dv, container, { i18n });
    expect(container.textContent).toContain('🌤 Day');
    vi.useRealTimers();
  });

  it('detects evening phase (18:00–22:29)', async () => {
    vi.setSystemTime(new Date('2026-06-10T20:00:00'));
    widget = new ToLogCompleteWidget(buildDeps());
    await widget.render(dv, container, { i18n });
    expect(container.textContent).toContain('🌆 Evening');
    vi.useRealTimers();
  });

  it('detects night phase (22:30–04:59)', async () => {
    vi.setSystemTime(new Date('2026-06-10T23:00:00'));
    widget = new ToLogCompleteWidget(buildDeps());
    await widget.render(dv, container, { i18n });
    expect(container.textContent).toContain('🌙 Night');
    vi.useRealTimers();
  });

  // ─── Due now section ───────────────────────────────────────────────────

  it('renders "Due now" card with phase label', async () => {
    vi.setSystemTime(new Date('2026-06-10T08:00:00'));
    widget = new ToLogCompleteWidget(buildDeps());
    await widget.render(dv, container, { i18n });
    expect(container.textContent).toContain('⏰ Due now');
    vi.useRealTimers();
  });

  it('shows "Nothing due right now" when all expected trackers are logged', async () => {
    // Morning phase expects sleep, morning, stateCheck
    vi.setSystemTime(new Date('2026-06-10T08:00:00'));
    const todayISO = '2026-06-10';
    const yesterdayISO = '2026-06-09';

    deps = buildDeps({
      tagPages: {
        '#type/sleep': [mockPage('#type/sleep', yesterdayISO)],
        '#type/morning-routine': [mockPage('#type/morning-routine', todayISO)],
        '#type/state-check-log': [mockPage('#type/state-check-log', todayISO)],
      },
    });
    widget = new ToLogCompleteWidget(deps);
    await widget.render(dv, container, { i18n });
    expect(container.textContent).toContain('✅ Nothing due right now');
    vi.useRealTimers();
  });

  it('shows due tracker rows when not logged', async () => {
    // Morning phase expects sleep (nightBefore), morning, stateCheck
    vi.setSystemTime(new Date('2026-06-10T08:00:00'));
    deps = buildDeps({
      tagPages: {
        '#type/sleep': [],
        '#type/morning-routine': [],
        '#type/state-check-log': [],
      },
    });
    widget = new ToLogCompleteWidget(deps);
    await widget.render(dv, container, { i18n });
    expect(container.textContent).toContain('💤 Sleep');
    expect(container.textContent).toContain('🌞 Morning Routine');
    expect(container.textContent).toContain('📊 State Check');
  });

  it('shows "log now →" link for today trackers', async () => {
    vi.setSystemTime(new Date('2026-06-10T08:00:00'));
    deps = buildDeps({
      tagPages: {
        '#type/sleep': [mockPage('#type/sleep', '2026-06-09')], // logged yesterday ✓
        '#type/morning-routine': [], // not logged → due
        '#type/state-check-log': [mockPage('#type/state-check-log', '2026-06-10')], // logged ✓
      },
    });
    widget = new ToLogCompleteWidget(deps);
    await widget.render(dv, container, { i18n });
    const links = container.querySelectorAll('a');
    const logNowLinks = Array.from(links).filter((l) => l.textContent === 'log now →');
    expect(logNowLinks.length).toBeGreaterThanOrEqual(1);
  });

  it('shows "log last night →" link for nightBefore trackers (sleep)', async () => {
    vi.setSystemTime(new Date('2026-06-10T08:00:00'));
    deps = buildDeps({
      tagPages: {
        '#type/sleep': [], // not logged → due, nightBefore
        '#type/morning-routine': [mockPage('#type/morning-routine', '2026-06-10')],
        '#type/state-check-log': [mockPage('#type/state-check-log', '2026-06-10')],
      },
    });
    widget = new ToLogCompleteWidget(deps);
    await widget.render(dv, container, { i18n });
    const links = container.querySelectorAll('a');
    const logLastNightLinks = Array.from(links).filter((l) => l.textContent === 'log last night →');
    expect(logLastNightLinks.length).toBeGreaterThanOrEqual(1);
  });

  // ─── Incomplete section ────────────────────────────────────────────────

  it('renders "Incomplete" section header', async () => {
    await widget.render(dv, container, { i18n });
    expect(container.textContent).toContain('📝 Incomplete entries');
  });

  it('loads and delegates to incomplete-logs widget', async () => {
    await widget.render(dv, container, { i18n });
    expect(deps.widgetLoader.load).toHaveBeenCalledWith('incomplete-logs');
  });

  it('shows "⚠ unavailable" when incomplete-logs fails to load', async () => {
    deps = buildDeps({
      widgetLoader: {
        load: vi.fn(async () => {
          throw new Error('load failed');
        }),
      },
    });
    widget = new ToLogCompleteWidget(deps);
    await widget.render(dv, container, { i18n });
    expect(container.textContent).toContain('⚠ Incomplete section unavailable');
  });

  // ─── Edge cases ────────────────────────────────────────────────────────

  it('handles missing pages gracefully', async () => {
    vi.setSystemTime(new Date('2026-06-10T14:00:00'));
    // Day phase only expects stateCheck
    deps = buildDeps({
      tagPages: {
        '#type/state-check-log': null, // null instead of array
      },
    });
    // safePagesByTag returns null — the widget should still render
    deps.queries.safePagesByTag = vi.fn(() => null);
    widget = new ToLogCompleteWidget(deps);
    // This should not throw — section try/catch handles it
    await widget.render(dv, container, { i18n });
    // Should still render something (either the card or a section fail)
    expect(container.children.length).toBeGreaterThan(0);
  });
});
