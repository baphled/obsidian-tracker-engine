// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { TrackerDashboard } from '../../src/widgets/TrackerDashboard.js';
import { WidgetRegistry } from '../../src/components/WidgetRegistry.js';
import { TodayWidget } from '../../src/widgets/TodayWidget.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { TrackerSchema } from '../../src/atoms/TrackerSchema.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Mock FileClassReader for dashboard testing.
 */
class MockFileClassReader {
  tagFor(fc) { return fc === 'Test Log' ? 'type/test-log' : null; }
  tracker(fc) { return fc === 'Test Log' ? { label: 'Test', icon: '📊' } : {}; }
  fields(fc) { return {}; }
  fieldsOrder(fc) { return []; }
}

/**
 * Mock TrackerQueries for dashboard testing.
 */
class MockTrackerQueries {
  safePagesByTag(tag) {
    return tag === '#type/test-log' ? [
      { file: { path: 'test.md', name: 'test.md', day: { toISODate: () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; } } } },
    ] : [];
  }
}

describe('TrackerDashboard', () => {
  /** @type {TrackerDashboard} */
  let dashboard;
  /** @type {WidgetRegistry} */
  let registry;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;

  beforeEach(() => {
    i18n = createTestI18n();
    registry = new WidgetRegistry();
    // Register TodayWidget so it can be resolved
    registry.register('today', TodayWidget);

    dashboard = new TrackerDashboard({
      widgetRegistry: registry,
      fileClassReader: new MockFileClassReader(),
      trackerSchema: new TrackerSchema(),
      trackerQueries: new MockTrackerQueries(),
      trackerDates: new TrackerDates(),
      i18n,
    });

    container = document.createElement('div');
  });

  it('renders error notice when no fileClass supplied', async () => {
    await dashboard.render(container, {});
    expect(container.textContent).toContain('no fileClass');
  });

  it('throws when i18n is missing', () => {
    expect(() => new TrackerDashboard({
      widgetRegistry: registry,
      fileClassReader: new MockFileClassReader(),
      trackerSchema: new TrackerSchema(),
      trackerQueries: new MockTrackerQueries(),
      trackerDates: new TrackerDates(),
    })).toThrow('TrackerDashboard requires an i18n LocalisationAdapter instance');
  });

  it('renders widgets from string entries', async () => {
    await dashboard.render(container, {
      fileClass: 'Test Log',
      widgets: ['today'],
    });
    // TodayWidget should render
    expect(container.textContent).toContain('Logged');
  });

  it('renders widgets from object entries with params', async () => {
    registry.register('test-widget', class {
      render(c, ctx) {
        const el = document.createElement('div');
        el.textContent = `Param: ${ctx.param || 'none'}`;
        c.appendChild(el);
      }
    });

    await dashboard.render(container, {
      fileClass: 'Test Log',
      widgets: [{ widget: 'test-widget', custom: 'value' }],
    });
    expect(container.textContent).toContain('Param: none');
  });

  it('renders function entries directly', async () => {
    await dashboard.render(container, {
      fileClass: 'Test Log',
      widgets: [
        (c, ctx) => {
          const el = document.createElement('div');
          el.textContent = `Function widget for ${ctx.fileClass}`;
          c.appendChild(el);
        },
      ],
    });
    expect(container.textContent).toContain('Function widget for Test Log');
  });

  it('shows skipped notice for unknown widget names', async () => {
    await dashboard.render(container, {
      fileClass: 'Test Log',
      widgets: ['nonexistent-widget'],
    });
    expect(container.textContent).toContain('not available yet');
  });

  it('renders multiple widgets in order', async () => {
    await dashboard.render(container, {
      fileClass: 'Test Log',
      widgets: ['today', 'today'],
    });
    // Two TodayWidget instances should each append a card div
    expect(container.children.length).toBe(2);
  });

  it('handles null spec gracefully', async () => {
    await dashboard.render(container, null);
    expect(container.textContent).toContain('no fileClass');
  });

  it('handles widget function that throws', async () => {
    await dashboard.render(container, {
      fileClass: 'Test Log',
      widgets: [
        () => { throw new Error('Widget crashed'); },
      ],
    });
    // Should show error but not crash the whole dashboard
    expect(container.textContent).toContain('failed');
  });

  it('builds ctx with pages from queries', async () => {
    await dashboard.render(container, {
      fileClass: 'Test Log',
      widgets: [
        (c, ctx) => {
          const el = document.createElement('div');
          el.textContent = `Pages: ${ctx.pages.length}`;
          c.appendChild(el);
        },
      ],
    });
    expect(container.textContent).toContain('Pages: 1');
  });

  it('builds ctx with todayISO', async () => {
    /** @type {any} */
    let captured = null;
    await dashboard.render(container, {
      fileClass: 'Test Log',
      widgets: [
        (c, ctx) => { captured = ctx; },
      ],
    });
    expect(captured).not.toBeNull();
    expect(captured.todayISO).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(captured.fileClass).toBe('Test Log');
    expect(captured.tag).toBe('type/test-log');
  });

  it('handles missing FileClass gracefully', async () => {
    await dashboard.render(container, {
      fileClass: 'Unknown',
      widgets: ['today'],
    });
    // Should still render without crash (no tag → empty pages)
    expect(container.children.length).toBeGreaterThan(0);
  });
});
