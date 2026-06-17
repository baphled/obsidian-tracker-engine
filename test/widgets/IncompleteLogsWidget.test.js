// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { IncompleteLogsWidget } from '../../src/widgets/IncompleteLogsWidget.js';

/**
 * Create mock schema with three trackers: cannabis (required: onset_outcome),
 * nicotine (required: amount), hydration (required: []).
 */
function createMockSchema(overrides = {}) {
  return {
    config: vi.fn(() => ({
      "type/cannabis-dose-log": {
        folder: "trackers/cannabis",
        label: "Cannabis",
        icon: "🌿",
        required: ["onset_outcome"],
      },
      "type/nicotine-log": {
        folder: "trackers/nicotine",
        label: "Nicotine",
        icon: "🚬",
        required: ["amount"],
      },
      "type/hydration-log": {
        folder: "trackers/hydration",
        label: "Hydration",
        icon: "💧",
        required: [],
      },
      ...overrides.config,
    })),
    missingFor: overrides.missingFor || vi.fn((tag, page) => {
      if (tag === "type/cannabis-dose-log" && page.onset_outcome === undefined) return ["onset_outcome"];
      if (tag === "type/nicotine-log" && page.amount === undefined) return ["amount"];
      return [];
    }),
  };
}

/**
 * Create mock queries. pagesByTag is a map from tag string to page arrays.
 * safePagesByFolder always returns [] (simulating folder miss → tag fallback).
 */
function createMockQueries(pagesByTag = {}) {
  return {
    safePagesByFolder: vi.fn(() => []),
    safePagesByTag: vi.fn((_dv, tagExpr) => {
      const tag = typeof tagExpr === 'string' ? tagExpr.replace(/^#/, "") : "";
      return pagesByTag[tag] || [];
    }),
    pagesForLast: vi.fn((pages) => pages),
  };
}

function createMockDates() {
  return {
    pageDateISO: vi.fn((p) => p.created),
  };
}

function makePage(path, name, size, created, extra = {}) {
  return {
    file: { path, name, size },
    created,
    ...extra,
  };
}

describe('IncompleteLogsWidget', () => {
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    container = document.createElement('div');
  });

  it('renders empty state when no incomplete logs found', async () => {
    const schema = createMockSchema();
    const queries = createMockQueries();
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container);
    expect(container.textContent).toContain('No incomplete logs');
  });

  it('renders compact mode by default (summary line)', async () => {
    const page = makePage("trackers/cannabis/entry1.md", "entry1.md", 100, "2026-06-09", { onset_outcome: undefined });
    const schema = createMockSchema();
    const queries = createMockQueries({
      "type/cannabis-dose-log": [page],
    });
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container);
    expect(container.textContent).toContain('⚠️');
    expect(container.textContent).toContain('1 log');
    expect(container.textContent).toContain('need completing');
    expect(container.textContent).toContain('last 14d');
    expect(container.querySelector('a')).not.toBeNull();
  });

  it('renders full mode table when mode="full"', async () => {
    const page = makePage("trackers/cannabis/entry1.md", "entry1.md", 100, "2026-06-09", { onset_outcome: undefined });
    const schema = createMockSchema();
    const queries = createMockQueries({
      "type/cannabis-dose-log": [page],
    });
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container, { mode: 'full' });
    expect(container.querySelector('table')).not.toBeNull();
    expect(container.textContent).toContain('Tracker');
    expect(container.textContent).toContain('Entry');
    expect(container.textContent).toContain('Missing fields');
  });

  it('skips trackers with no required fields', async () => {
    const hydrationPage = makePage("trackers/hydration/h1.md", "h1.md", 100, "2026-06-09");
    const schema = createMockSchema();
    const queries = createMockQueries({
      "type/hydration-log": [hydrationPage],
    });
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container);
    expect(container.textContent).toContain('No incomplete logs');
  });

  it('skips entries with no file/size/created (empty stubs)', async () => {
    const stubNoFile = { created: "2026-06-09" };
    const stubNoSize = { file: { path: "x.md", name: "x.md", size: 0 }, created: "2026-06-09" };
    const stubNoCreated = { file: { path: "x.md", name: "x.md", size: 100 } };
    const schema = createMockSchema();
    const queries = createMockQueries({
      "type/cannabis-dose-log": [stubNoFile],
      "type/nicotine-log": [stubNoSize],
      "type/hydration-log": [stubNoCreated],
    });
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container);
    expect(container.textContent).toContain('No incomplete logs');
  });

  it('groups entries by tracker', async () => {
    const cannabisPage = makePage("trackers/cannabis/c1.md", "c1.md", 100, "2026-06-09", { onset_outcome: undefined });
    const nicotinePage = makePage("trackers/nicotine/n1.md", "n1.md", 100, "2026-06-09", { amount: undefined });
    const schema = createMockSchema();
    const queries = createMockQueries({
      "type/cannabis-dose-log": [cannabisPage],
      "type/nicotine-log": [nicotinePage],
    });
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container, { mode: 'full' });
    const text = container.textContent;
    expect(text).toContain('🌿 Cannabis');
    expect(text).toContain('🚬 Nicotine');
  });

  it('shows missing fields in full mode rows', async () => {
    const page = makePage("trackers/cannabis/entry1.md", "entry1.md", 100, "2026-06-09", { onset_outcome: undefined });
    const schema = createMockSchema();
    const queries = createMockQueries({
      "type/cannabis-dose-log": [page],
    });
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container, { mode: 'full' });
    expect(container.textContent).toContain('onset_outcome');
  });

  it('sorts entries newest-first within each tracker', async () => {
    const pageA = makePage("trackers/cannabis/a-entry.md", "a-entry.md", 100, "2026-06-08", { onset_outcome: undefined });
    const pageB = makePage("trackers/cannabis/b-entry.md", "b-entry.md", 100, "2026-06-09", { onset_outcome: undefined });
    const schema = createMockSchema();
    const queries = createMockQueries({
      "type/cannabis-dose-log": [pageA, pageB],
    });
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container, { mode: 'full' });
    const rows = container.querySelectorAll('tbody tr');
    expect(rows[0].textContent).toContain('b-entry.md');
    expect(rows[1].textContent).toContain('a-entry.md');
  });

  it('shows correct count in compact mode', async () => {
    const page1 = makePage("trackers/cannabis/entry1.md", "entry1.md", 100, "2026-06-09", { onset_outcome: undefined });
    const page2 = makePage("trackers/cannabis/entry2.md", "entry2.md", 100, "2026-06-08", { onset_outcome: undefined });
    const schema = createMockSchema();
    const queries = createMockQueries({
      "type/cannabis-dose-log": [page1, page2],
    });
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container);
    expect(container.textContent).toContain('2 logs need completing');
  });

  it('handles zero trackers gracefully', async () => {
    const schema = {
      config: vi.fn(() => ({})),
      missingFor: vi.fn(),
    };
    const queries = createMockQueries();
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container);
    expect(container.textContent).toContain('No incomplete logs');
  });

  it('uses singular "log" for a single incomplete entry', async () => {
    const page = makePage("trackers/cannabis/entry1.md", "entry1.md", 100, "2026-06-09", { onset_outcome: undefined });
    const schema = createMockSchema();
    const queries = createMockQueries({
      "type/cannabis-dose-log": [page],
    });
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container);
    expect(container.textContent).toContain('1 log need completing');
  });

  it('uses custom days option in summary text', async () => {
    const page = makePage("trackers/cannabis/entry1.md", "entry1.md", 100, "2026-06-09", { onset_outcome: undefined });
    const schema = createMockSchema();
    const queries = createMockQueries({
      "type/cannabis-dose-log": [page],
    });
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container, { days: 7 });
    expect(container.textContent).toContain('last 7d');
  });

  it('swallows errors gracefully without crashing', async () => {
    const schema = {
      config: vi.fn(() => { throw new Error('boom'); }),
    };
    const queries = createMockQueries();
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await expect(widget.render({}, container)).resolves.toBeUndefined();
    expect(container.children.length).toBe(0);
  });

  it('falls back to tag query when folder query returns empty', async () => {
    const page = makePage("trackers/cannabis/entry1.md", "entry1.md", 100, "2026-06-09", { onset_outcome: undefined });
    const schema = createMockSchema();
    const queries = createMockQueries({
      "type/cannabis-dose-log": [page],
    });
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container);
    expect(queries.safePagesByTag).toHaveBeenCalled();
    expect(container.textContent).toContain('1 log');
  });

  it('shows count and days in full mode header', async () => {
    const page = makePage("trackers/cannabis/entry1.md", "entry1.md", 100, "2026-06-09", { onset_outcome: undefined });
    const schema = createMockSchema();
    const queries = createMockQueries({
      "type/cannabis-dose-log": [page],
    });
    const dates = createMockDates();
    const widget = new IncompleteLogsWidget({ schema, queries, dates });

    await widget.render({}, container, { mode: 'full', days: 30 });
    expect(container.textContent).toContain('Incomplete logs (1, last 30d)');
  });
});
