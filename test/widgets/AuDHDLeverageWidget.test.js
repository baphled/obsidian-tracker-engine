// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { AuDHDLeverageWidget } from '../../src/widgets/AuDHDLeverageWidget';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';

describe('AuDHDLeverageWidget', () => {
  /** @type {AuDHDLeverageWidget} */
  let widget;
  /** @type {MockDataviewAdapter} */
  let dv;
  /** @type {TrackerDates} */
  let dates;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {Array} */
  let queries;
  /** @type {String} */
  let format

  beforeEach(() => {
    dv = new MockDataviewAdapter();
    dates = new TrackerDates();
    queries = []
    format = ""

    widget = new AuDHDLeverageWidget({ queries, format });

    container = document.createElement('div');
  });

  it('renders leverage readout correctly', async () => {
    // Mock the query result for leverage data
    queries.push(() => Promise.resolve([{ leverage: 0.75 }]));
    format = "Leverage: {leverage}%";

    await widget.render(dv, container);

    // Check that the container has the expected text content
    expect(container.textContent).toBe("Leverage: 75%");
  });

});
