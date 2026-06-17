// @ts-check
import { CapacityReadWidget } from "../../src/widgets/CapacityReadWidget.js";
import { describe, it, expect, beforeEach } from 'vitest';
import { TrackerDates } from '../../src/atoms/TrackerDates.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';

describe('CapacityReadWidget', () => {
  /** @type {CapacityReadWidget} */
  let widget;
  /** @type {MockDataviewAdapter} */
  let dv;
  /** @type {TrackerDates} */
  let dates;
  /** @type {Object} */
  let capacity;
  /** @type {Object} */
  let queries;
  /** @type {HTMLDivElement} */
  let container;

  describe('when capacity is low', () => {

    beforeEach(() => {
      dv = new MockDataviewAdapter();
      dates = new TrackerDates();
      capacity = {
        read: (dv, dateISO) => {
          if (dateISO === "2024-06-01") {
            return {
              level: "low",
              guidance: "Take it easy today.",
              signals: ["Signal 1", "Signal 2"]
            };
          }
          return null;
        }
      };
      queries = {};
      widget = new CapacityReadWidget({ capacity, queries, dates });
      container = document.createElement('div');
    });

    it('renders low-capacity readout correctly', async () => {
      await widget.render(dv, container, { dateISO: "2024-06-01" });

      // Check that the container has the expected text content
      expect(container.textContent).toContain("🪫 Low-capacity day likely");
      expect(container.textContent).toContain("Take it easy today.");
    });

    it('renders nothing for no readout', async () => {
      await widget.render(dv, container, { dateISO: "2024-06-02" });

      // Check that the container is empty
      expect(container.textContent).toBe("");
    });
  });

  describe('when capacity is high', () => {
    beforeEach(() => {
      capacity.read = (dv, dateISO) => {
        if (dateISO === "2024-06-03") {
          return {
            level: "good",
            guidance: "Capacity looks clear.",
            signals: []
          };
        }
        return null;
      };
    });

    it('renders good-capacity readout correctly', async () => {
      await widget.render(dv, container, { dateISO: "2024-06-03" });

      // Check that the container has the expected text content
      expect(container.textContent).toContain("🔋 Capacity looks clear");
      expect(container.textContent).toContain("Capacity looks clear.");
    });
  });

  describe('when capacity is moderate', () => {
    beforeEach(() => {
      capacity.read = (dv, dateISO) => {
        if (dateISO === "2024-06-04") {
          return {
            level: "moderate",
            guidance: "Some strain showing.",
            signals: ["Signal A"]
          };
        }
        return null;
      };
    });

    it('renders moderate-capacity readout correctly', async () => {
      await widget.render(dv, container, { dateISO: "2024-06-04" });

      // Check that the container has the expected text content
      expect(container.textContent).toContain("🟡 Some strain showing");
      expect(container.textContent).toContain("Some strain showing.");
    });
  });

  describe('when capacity is low with levers', () => {
    beforeEach(() => {
      capacity.read = (dv, dateISO) => {
        if (dateISO === "2024-06-05") {
          return {
            level: "low",
            guidance: "Take it easy today.",
            signals: ["Signal X"],
            levers: ["Lever 1", "Lever 2"]
          };
        }
        return null;
      };
    });

    it('renders low-capacity readout with levers correctly', async () => {
      await widget.render(dv, container, { dateISO: "2024-06-05" });

      // Check that the container has the expected text content
      expect(container.textContent).toContain("🪫 Low-capacity day likely");
      expect(container.textContent).toContain("Take it easy today.");
      expect(container.textContent).toContain("Lever 1");
      expect(container.textContent).toContain("Lever 2");
    });
  });
});
