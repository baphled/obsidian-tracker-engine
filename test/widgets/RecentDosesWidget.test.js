// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { RecentDosesWidget } from '../../src/widgets/RecentDosesWidget.js';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';
import { CannabisDoseLogReader } from '../../src/components/CannabisDoseLogReader.js';

/**
 * Build a mock Dataview page representing a cannabis dose log.
 * Dates are derived dynamically so tests remain valid regardless of when they run.
 * @param {Object} overrides
 * @returns {Object}
 */
function dosePage(overrides) {
  // Use a real TrackerDates to get a date within the last 7 days.
  const td = new TrackerDates();
  const defaultDate = td.daysAgoISO(1); // yesterday — always within the 7-day window
  const base = {
    file: {
      name: `${defaultDate} Dose Log.md`,
      path: `Tracker/Cannabis/${defaultDate} Dose Log.md`,
      day: { toISODate: () => defaultDate },
    },
  };
  return { ...base, ...overrides };
}

describe('RecentDosesWidget', () => {
  /** @type {RecentDosesWidget} */
  let widget;
  /** @type {MockDataviewAdapter} */
  let dv;
  /** @type {TrackerDates} */
  let dates;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {CannabisDoseLogReader} */
  let reader;

  beforeEach(() => {
    dv = new MockDataviewAdapter();
    dates = new TrackerDates();
    reader = new CannabisDoseLogReader({
      dates,
      queryPages: () => dv.pages('#type/cannabis-dose-log'),
    });
    widget = new RecentDosesWidget({ doseLogReader: reader });
    container = document.createElement('div');
  });

  it('throws if deps are missing', () => {
    expect(() => new RecentDosesWidget({})).toThrow('doseLogReader');
  });

  it('renders empty state when no dose logs exist', async () => {
    dv._setPageResult('#type/cannabis-dose-log', []);

    await widget.render(dv, container);

    expect(container.textContent).toContain('No dose logs in the last 7 days');
  });

  it('renders a table with 2 full rows', async () => {
    const d1 = dates.daysAgoISO(2);
    const d2 = dates.daysAgoISO(1);
    dv._setPageResult('#type/cannabis-dose-log', [
      dosePage({
        file: { name: `${d1} Dose.md`, path: `Tracker/Cannabis/${d1} Dose.md`, day: { toISODate: () => d1 } },
        product: 'SOMAÍ T10:C10',
        amount_g: 2,
        device: 'Volcano',
      }),
      dosePage({
        file: { name: `${d2} Dose.md`, path: `Tracker/Cannabis/${d2} Dose.md`, day: { toISODate: () => d2 } },
        product: 'Blackberry CBG',
        amount_ml: 0.5,
        device: 'Vape Pen',
      }),
    ]);

    await widget.render(dv, container);

    const table = container.querySelector('table');
    expect(table).not.toBeNull();

    const rows = table.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);

    // First row (d2, newest first)
    const firstRow = rows[0];
    const firstCells = firstRow.querySelectorAll('td');
    expect(firstCells[0].textContent).toBe(d2);
    expect(firstCells[1].textContent).toBe('Blackberry CBG');
    expect(firstCells[2].textContent).toBe('0.5ml');
    expect(firstCells[3].textContent).toBe('Vape Pen');

    // Second row (d1)
    const secondRow = rows[1];
    const secondCells = secondRow.querySelectorAll('td');
    expect(secondCells[0].textContent).toBe(d1);
    expect(secondCells[1].textContent).toBe('SOMAÍ T10:C10');
    expect(secondCells[2].textContent).toBe('2.0g');
    expect(secondCells[3].textContent).toBe('Volcano');
  });

  it('shows dashes for missing fields', async () => {
    const d = dates.daysAgoISO(1);
    dv._setPageResult('#type/cannabis-dose-log', [
      dosePage({
        file: { name: `${d} Min.md`, path: `Tracker/Cannabis/${d} Min.md`, day: { toISODate: () => d } },
      }),
    ]);

    await widget.render(dv, container);

    const row = container.querySelector('tbody tr');
    const cells = row.querySelectorAll('td');
    expect(cells[0].textContent).toBe(d);
    expect(cells[1].textContent).toBe('—');
    expect(cells[2].textContent).toBe('—');
    expect(cells[3].textContent).toBe('—');
  });

  it('formats dose amount correctly', async () => {
    const d0 = dates.daysAgoISO(0);
    const d1 = dates.daysAgoISO(1);
    const d2 = dates.daysAgoISO(2);
    const d3 = dates.daysAgoISO(3);
    dv._setPageResult('#type/cannabis-dose-log', [
      dosePage({
        file: { name: `${d0} G.md`, path: 'G', day: { toISODate: () => d0 } },
        amount_g: 2,
      }),
      dosePage({
        file: { name: `${d1} ML.md`, path: 'ML', day: { toISODate: () => d1 } },
        amount_ml: 0.5,
      }),
      dosePage({
        file: { name: `${d2} Both.md`, path: 'Both', day: { toISODate: () => d2 } },
        amount_g: 1,
        amount_ml: 0.3,
      }),
      dosePage({
        file: { name: `${d3} None.md`, path: 'None', day: { toISODate: () => d3 } },
      }),
    ]);

    await widget.render(dv, container);

    const rows = container.querySelectorAll('tbody tr');
    const cells = (idx) => rows[idx].querySelectorAll('td');

    // amount_g: 2 → "2.0g"
    expect(cells(0)[2].textContent).toBe('2.0g');
    // amount_ml: 0.5 → "0.5ml"
    expect(cells(1)[2].textContent).toBe('0.5ml');
    // Both present → prefer grams
    expect(cells(2)[2].textContent).toBe('1.0g');
    // Neither → "—"
    expect(cells(3)[2].textContent).toBe('—');
  });

  it('sorts rows newest-first by ISO date', async () => {
    const dA = dates.daysAgoISO(4);
    const dB = dates.daysAgoISO(2);
    const dC = dates.daysAgoISO(1);
    dv._setPageResult('#type/cannabis-dose-log', [
      dosePage({
        file: { name: `${dA} A.md`, path: 'A', day: { toISODate: () => dA } },
        product: 'A',
      }),
      dosePage({
        file: { name: `${dC} C.md`, path: 'C', day: { toISODate: () => dC } },
        product: 'C',
      }),
      dosePage({
        file: { name: `${dB} B.md`, path: 'B', day: { toISODate: () => dB } },
        product: 'B',
      }),
    ]);

    await widget.render(dv, container);

    const rows = container.querySelectorAll('tbody tr');
    const products = Array.from(rows).map((r) => r.querySelectorAll('td')[1].textContent);
    expect(products).toEqual(['C', 'B', 'A']);
  });

  it('excludes pages older than the lookback window', async () => {
    const oldDate = dates.daysAgoISO(10);
    const recentDate = dates.daysAgoISO(1);
    dv._setPageResult('#type/cannabis-dose-log', [
      dosePage({
        file: { name: `${oldDate} Old.md`, path: 'Old', day: { toISODate: () => oldDate } },
        product: 'Old Product',
        amount_g: 5,
        device: 'Old Device',
      }),
      dosePage({
        file: { name: `${recentDate} Recent.md`, path: 'Recent', day: { toISODate: () => recentDate } },
        product: 'Recent Product',
        amount_g: 1,
        device: 'Recent Device',
      }),
    ]);

    await widget.render(dv, container, { days: 7 });

    const rows = container.querySelectorAll('tbody tr');
    expect(rows.length).toBe(1);
    expect(rows[0].querySelectorAll('td')[1].textContent).toBe('Recent Product');
  });

  it('renders compact mode with single summary line', async () => {
    const d1 = dates.daysAgoISO(1);
    const d2 = dates.daysAgoISO(2);
    dv._setPageResult('#type/cannabis-dose-log', [
      dosePage({
        file: { name: `${d1} Dose.md`, path: 'D', day: { toISODate: () => d1 } },
        product: 'Test Product',
        amount_g: 1,
      }),
      dosePage({
        file: { name: `${d2} Dose.md`, path: 'D', day: { toISODate: () => d2 } },
        product: 'Test Product 2',
        amount_g: 2,
      }),
    ]);

    await widget.render(dv, container, { mode: 'compact' });

    // No table in compact mode
    expect(container.querySelector('table')).toBeNull();
    // Summary line with count
    expect(container.textContent).toContain('2 doses in last 7 days');
    // Should mention the last dose label
    expect(container.textContent).toMatch(/last:/);
  });

  it('renders compact mode with zero doses', async () => {
    dv._setPageResult('#type/cannabis-dose-log', []);

    await widget.render(dv, container, { mode: 'compact' });

    expect(container.querySelector('table')).toBeNull();
    expect(container.textContent).toContain('0 doses in last 7 days');
  });

  it('does not crash on render error (error resilience)', async () => {
    const brokenReader = new CannabisDoseLogReader({
      dates,
      queryPages: () => { throw new Error('query explosion'); },
    });
    const brokenWidget = new RecentDosesWidget({ doseLogReader: brokenReader });

    // Should not throw
    await brokenWidget.render(dv, container);

    // Container should remain empty (error swallowed)
    expect(container.innerHTML).toBe('');
  });

  it('uses fallback container from dv.container', async () => {
    dv._setPageResult('#type/cannabis-dose-log', []);
    const dvWithContainer = new MockDataviewAdapter();
    dvWithContainer._setPageResult('#type/cannabis-dose-log', []);
    dvWithContainer.container = document.createElement('div');

    await widget.render(dvWithContainer, null);

    // Should render into dv.container as fallback
    expect(dvWithContainer.container.textContent).toContain('No dose logs in the last 7 days');
  });

  it('header includes actual dose count', async () => {
    const d1 = dates.daysAgoISO(1);
    const d2 = dates.daysAgoISO(2);
    const d3 = dates.daysAgoISO(3);
    dv._setPageResult('#type/cannabis-dose-log', [
      dosePage({
        file: { name: `${d1} A.md`, path: 'A', day: { toISODate: () => d1 } },
        product: 'A',
        amount_g: 1,
      }),
      dosePage({
        file: { name: `${d2} B.md`, path: 'B', day: { toISODate: () => d2 } },
        product: 'B',
        amount_g: 1,
      }),
      dosePage({
        file: { name: `${d3} C.md`, path: 'C', day: { toISODate: () => d3 } },
        product: 'C',
        amount_g: 1,
      }),
    ]);

    await widget.render(dv, container);

    const header = container.querySelector('h4');
    expect(header).not.toBeNull();
    expect(header.textContent).toContain('3 in last 7 days');
  });

  it('respects custom days option', async () => {
    const oldDate = dates.daysAgoISO(3);
    dv._setPageResult('#type/cannabis-dose-log', [
      dosePage({
        file: { name: `${oldDate} Old.md`, path: 'Old', day: { toISODate: () => oldDate } },
        product: 'Old',
        amount_g: 1,
      }),
    ]);

    // With days: 2, a 3-day-old entry should be excluded
    await widget.render(dv, container, { days: 2 });

    expect(container.textContent).toContain('No dose logs');
  });
});
