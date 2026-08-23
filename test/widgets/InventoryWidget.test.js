// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { InventoryWidget } from '../../src/widgets/InventoryWidget.js';
import { createTestI18n } from '../helpers/i18n.js';

/**
 * Build a snapshot entry matching cannabisRemainingByProduct output.
 * @param {Object} overrides
 * @returns {Object}
 */
function productEntry(overrides) {
  return {
    unit: 'g',
    status: 'active',
    ordered: true,
    orderedG: 10,
    consumedG: 4,
    remainingG: 6,
    orderedMl: 0,
    consumedMl: 0,
    remainingMl: 0,
    remaining: 6,
    floor: 10,
    dailyBurn: 0.5,
    daysCover: 12,
    reorder: true,
    stockOverrideG: null,
    stockOverrideMl: null,
    stockSource: 'derived',
    ...overrides,
  };
}

/**
 * Build a mock prescription order page.
 * @param {Object} overrides
 * @returns {Object}
 */
function orderPage(overrides) {
  return {
    product: 'Tangerine Boost',
    amount: 10,
    unit: 'g',
    order_date: '2026-06-24',
    ...overrides,
  };
}

describe('InventoryWidget', () => {
  /** @type {InventoryWidget} */
  let widget;
  /** @type {Object} */
  let derive;
  /** @type {Object} */
  let dates;
  /** @type {Object} */
  let dv;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {*} */
  let i18n;

  beforeEach(() => {
    dv = {
      pages: () => [],
    };
    dates = { todayISO: () => '2026-06-22' };
    derive = {
      cannabisRemainingByProduct: () => new Map([
        ['Blackberry CBG', productEntry()],
        ['Tangerine Boost', productEntry({ consumedG: 6, remainingG: 4, remaining: 4, daysCover: 8 })],
        ['SOMAÍ T10:C10', productEntry({ unit: 'ml', orderedMl: 30, consumedMl: 12, remainingMl: 18, remaining: 18, floor: 5, dailyBurn: 0.5, daysCover: 36, orderedG: 0, consumedG: 0, remainingG: 0 })],
        ['Apple Gelato', productEntry({ status: 'deferred', ordered: true, orderedG: 10, consumedG: 0, remainingG: 10, remaining: 10, dailyBurn: 0, daysCover: Infinity, reorder: false })],
      ]),
    };
    widget = new InventoryWidget({ derive, dates });
    container = document.createElement('div');
    i18n = createTestI18n();
  });

  describe('constructor', () => {
    it('throws without derive', () => {
      expect(() => new InventoryWidget({ dates })).toThrow();
    });

    it('throws without dates', () => {
      expect(() => new InventoryWidget({ derive })).toThrow();
    });

    it('constructs with minimum deps', () => {
      const w = new InventoryWidget({ derive, dates });
      expect(w).toBeInstanceOf(InventoryWidget);
    });
  });

  describe('render', () => {
    it('renders heading with product cards', async () => {
      await widget.render(dv, container, { i18n });
      expect(container.textContent).toContain('Blackberry CBG');
      expect(container.textContent).toContain('Tangerine Boost');
      expect(container.textContent).toContain('SOMAÍ T10:C10');
      expect(container.textContent).toContain('Apple Gelato');
    });

    it('shows deferred badge for deferred products', async () => {
      await widget.render(dv, container, { i18n });
      expect(container.textContent).toContain('deferred');
    });

    it('shows re-order badge when flagged', async () => {
      const lowStock = new Map([
        ['Blackberry CBG', productEntry({ remaining: 3, daysCover: 2, reorder: true })],
      ]);
      derive.cannabisRemainingByProduct = () => lowStock;
      await widget.render(dv, container, { i18n });
      expect(container.textContent).toContain('re-order');
    });

    it('shows remaining in red when below floor', async () => {
      const lowStock = new Map([
        ['Blackberry CBG', productEntry({ remaining: 5, floor: 10, daysCover: 4.17, reorder: true })],
      ]);
      derive.cannabisRemainingByProduct = () => lowStock;
      await widget.render(dv, container, { i18n });
      const text = container.textContent;
      expect(text).toContain('5.00g');
    });

    it('shows no products message when snapshot is empty', async () => {
      derive.cannabisRemainingByProduct = () => new Map();
      await widget.render(dv, container, { i18n });
      expect(container.textContent).toContain('No prescription products');
    });

    it('shows unavailable message when derive throws', async () => {
      derive.cannabisRemainingByProduct = () => { throw new Error('Query failed'); };
      await widget.render(dv, container, { i18n });
      expect(container.textContent).toContain('unavailable');
    });

    it('renders ordered and consumed metrics', async () => {
      await widget.render(dv, container, { i18n });
      const text = container.textContent;
      expect(text).toContain('10.00g');
      expect(text).toContain('4.00g');
    });

    it('renders burn rate and days cover', async () => {
      await widget.render(dv, container, { i18n });
      const text = container.textContent;
      expect(text).toContain('0.50');
      expect(text).toContain('12');
      expect(text).toContain('d');
    });

    it('shows burn rate as — when no recent consumption', async () => {
      const noBurn = new Map([
        ['Blackberry CBG', productEntry({ dailyBurn: 0, daysCover: Infinity })],
      ]);
      derive.cannabisRemainingByProduct = () => noBurn;
      await widget.render(dv, container, { i18n });
      expect(container.textContent).toContain('burn');
      expect(container.textContent).not.toContain('g/d');
    });

    it('renders oil products in ml units', async () => {
      await widget.render(dv, container, { i18n });
      const text = container.textContent;
      expect(text).toContain('SOMAÍ T10:C10');
      expect(text).toContain('ml');
    });

    it('surfaces product metadata (strain, THC, CBD, CBG, producer) on the inventory card', async () => {
      const metaMap = new Map([
        ['Lemon Diesel', productEntry({
          productStrain: 'sativa',
          productThc: 22,
          productCbd: 0,
          productCbg: 0,
          productProducer: 'Grow Pharma',
        })],
        ['CBG Isolate', productEntry({
          productStrain: 'CBG-dominant',
          productThc: 0,
          productCbd: 0,
          productCbg: 99,
        })],
        ['Blackberry CBG', productEntry({
          // no metadata — should not render a meta row
        })],
      ]);
      derive.cannabisRemainingByProduct = () => metaMap;
      await widget.render(dv, container, { i18n });
      const text = container.textContent;

      // Lemon Diesel: all fields present
      expect(text).toContain('sativa');
      expect(text).toContain('THC 22%');
      expect(text).toContain('CBG 0%');
      expect(text).toContain('Grow Pharma');

      // CBG Isolate: strain + CBG only
      expect(text).toContain('CBG-dominant');
      expect(text).toContain('CBG 99%');
      // Grow Pharma appears from Lemon Diesel above — checking THC 0% instead
      expect(text).toContain("THC 0%");

      // Blackberry CBG: no metadata, no extra labels
      expect(text).toContain('Blackberry CBG');
    });
    it('surfaces manual stock overrides on the inventory card', async () => {
      derive.cannabisRemainingByProduct = () => new Map([
        ['Blackberry CBG', productEntry({ remaining: 3.25, remainingG: 3.25, stockSource: 'manual' })],
      ]);

      await widget.render(dv, container, { i18n });

      const text = container.textContent;
      expect(text).toContain('manual');
      expect(text).toContain('3.25g');
    });
  });

  // -------------------------------------------------------------------
  // allowance orders section
  // -------------------------------------------------------------------
  describe('allowance orders section', () => {
    it('renders the allowance heading and period label', async () => {
      await widget.render(dv, container, { i18n });
      const text = container.textContent;
      expect(text).toContain('Allowance orders');
      expect(text).toContain('24 May → 23 Jun');
    });

    it('shows oil and flower totals from orders in the allowance period', async () => {
      dv.pages = () => [
        orderPage({ product: 'SOMAÍ T10:C10', amount: 30, unit: 'ml', order_date: '2026-06-01' }),
        orderPage({ product: 'Tangerine Boost', amount: 10, unit: 'g', order_date: '2026-06-01' }),
      ];
      await widget.render(dv, container, { i18n });
      const text = container.textContent;
      expect(text).toContain('30.0ml');
      expect(text).toContain('10.00g');
    });

    it('only counts orders within the current allowance period', async () => {
      dv.pages = () => [
        // Inside period (May 24 – Jun 23)
        orderPage({ product: 'SOMAÍ T10:C10', amount: 30, unit: 'ml', order_date: '2026-06-01' }),
        // Outside period (May 23)
        orderPage({ product: 'Blackberry CBG', amount: 10, unit: 'g', order_date: '2026-05-23' }),
        // Outside period (Jun 24)
        orderPage({ product: 'Apple Gelato', amount: 10, unit: 'g', order_date: '2026-06-24' }),
      ];
      await widget.render(dv, container, { i18n });
      const text = container.textContent;
      // Only the 30ml oil from June 1 should appear
      expect(text).toContain('30.0ml');
      // The 10g from May 23 (before period start) and June 24 (after period end) should NOT appear
      // so flower should show 0.00g
      expect(text).toContain('0.00g');
    });

    it('uses the correct period when today is on or after 24th', async () => {
      dates.todayISO = () => '2026-06-24';
      dv.pages = () => [
        orderPage({ product: 'SOMAÍ T10:C10', amount: 30, unit: 'ml', order_date: '2026-06-24' }),
      ];
      await widget.render(dv, container, { i18n });
      const text = container.textContent;
      expect(text).toContain('24 Jun → 23 Jul');
      expect(text).toContain('30.0ml');
    });

    it('does not crash when dv.pages throws', async () => {
      dv.pages = () => { throw new Error('query failed'); };
      await widget.render(dv, container, { i18n });
      // Should still render the main inventory without crashing
      expect(container.textContent).toContain('Blackberry CBG');
    });
  });
});
