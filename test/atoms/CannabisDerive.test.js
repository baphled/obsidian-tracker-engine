import { describe, it, expect, vi } from 'vitest';
import { CannabisDerive } from '../../src/atoms/CannabisDerive.js';

function createMockDv(pagesByTag = {}) {
  return {
    pages: vi.fn((tag) => {
      const pages = pagesByTag[tag] || [];
      return {
        values: pages,
        [Symbol.iterator]: function* () { yield* pages; },
      };
    }),
  };
}

function createFileClassReader(productOptions = []) {
  return {
    tracker: () => ({
      cannabis: {
        prescription: [
          { product: 'Blackberry CBG', type: 'flower', status: 'active' },
          { product: 'SOMAÍ T10:C10', type: 'oil', status: 'active' },
        ],
        productRoute: {
          'Blackberry CBG': 'flower',
          'SOMAÍ T10:C10': 'oil',
        },
        productDevice: {
          'Blackberry CBG': 'PAX Mini',
        },
        productSessionRole: {
          'Blackberry CBG': 'fresh',
        },
        deviceTemp: {
          'PAX Mini': 'Green ~193°C',
        },
      },
    }),
    options: (fc, field) => {
      if (fc === 'Cannabis Dose Log' && field === 'product') return productOptions;
      return [];
    },
  };
}

function makePage(dateISO, fields = {}) {
  return {
    ...fields,
    file: { day: { toISODate: () => dateISO } },
  };
}

describe('CannabisDerive', () => {
  it('normalises session roles and intents, and keeps load-bearing rules pure', () => {
    const derive = new CannabisDerive();

    expect(derive.normalizeSessionRole(' Fresh ')).toBe('fresh');
    expect(derive.normalizeSessionRole('top-up')).toBe('top-up');
    expect(derive.normalizeSessionRole('nope')).toBe('');

    expect(derive.normalizeDoseIntent(' restorative ')).toBe('restorative');
    expect(derive.normalizeDoseIntent('unknown')).toBe('');

    expect(derive.isLoadBearingIntent('acute')).toBe(true);
    expect(derive.isLoadBearingIntent('maintenance')).toBe(false);
  });

  it('keeps Cannabis cap contribution behaviour unchanged', () => {
    const derive = new CannabisDerive();

    expect(derive.cannabisCapContribution({ route: 'oil', amount_g: 5 })).toBe(0);
    expect(derive.cannabisCapContribution({ route: 'flower', amount_g: 0.3 })).toBe(0.3);
    expect(derive.cannabisCapContribution({ route: 'flower', amount_g: 0.3, session_role: 'top-up' })).toBe(0);
    expect(derive.cannabisCapContribution({ route: 'flower', amount_g: 0.3, session_role: 're-vape' })).toBe(0);
  });

  it('derives daily Cannabis load without leaking into TrackerCapacity', () => {
    const derive = new CannabisDerive();
    const pages = [
      makePage('2026-06-08', { amount_g: 0.3, session_role: 'fresh', dose_intent: 'acute' }),
      makePage('2026-06-08', { amount_g: 0.2, session_role: 'top-up', dose_intent: 'maintenance' }),
      makePage('2026-06-08', { amount_g: 0.1, session_role: 're-vape', dose_intent: 'restorative' }),
    ];

    const map = derive.cannabisDailyLoadByDate(pages, (page) => page.file.day.toISODate());
    const day = map.get('2026-06-08');

    expect(day).toMatchObject({
      grams: 0.3,
      sessions: 1,
      entries: 3,
      loadBearingGrams: 0.3,
    });
    expect(day.byIntent).toMatchObject({ acute: 1, maintenance: 1, restorative: 1, exploratory: 0, unset: 0 });
  });

  it('keeps ordered, consumed, and remaining inventory calculations on the Cannabis seam', () => {
    const derive = new CannabisDerive({
      fileClassReader: createFileClassReader(),
      pageDateISO: (page) => page.file.day.toISODate(),
    });
    const dv = createMockDv({
      '#type/prescription-order': [
        makePage('2026-06-01', { product: 'Blackberry CBG', amount: 3, unit: 'g' }),
        makePage('2026-06-01', { product: 'SOMAÍ T10:C10', amount: 10, unit: 'ml' }),
      ],
      '#type/cannabis-dose-log': [
        makePage('2026-06-08', { product: 'Blackberry CBG', route: 'flower', amount_g: 0.3, session_role: 'fresh' }),
        makePage('2026-06-08', { product: 'SOMAÍ T10:C10', route: 'oil', amount_ml: 2 }),
      ],
    });

    const ordered = derive.cannabisOrderedByProduct(dv);
    const consumed = derive.cannabisConsumedByProduct(dv);
    const remaining = derive.cannabisRemainingByProduct(dv, '2026-06-09');

    expect(ordered.get('Blackberry CBG')).toMatchObject({ g: 3, ml: 0 });
    expect(consumed.get('Blackberry CBG')).toMatchObject({ g: 0.3, ml: 0 });
    expect(remaining.get('Blackberry CBG')).toMatchObject({ remaining: 2.7, unit: 'g', status: 'active' });
    expect(remaining.get('SOMAÍ T10:C10')).toMatchObject({ remaining: 8, unit: 'ml', status: 'active' });
  });

  it('counts only delivered prescription orders and prefers amount_left on the latest delivered record', () => {
    const derive = new CannabisDerive({
      fileClassReader: createFileClassReader(),
      pageDateISO: (page) => page.file.day.toISODate(),
    });
    const dv = createMockDv({
      '#type/prescription-order': [
        makePage('2026-06-01', { product: 'Blackberry CBG', amount: 5, unit: 'g', status: 'ordered', order_date: '2026-06-01' }),
        makePage('2026-06-02', { product: 'Blackberry CBG', amount: 10, unit: 'g', status: 'delivered', received_date: '2026-06-02' }),
        makePage('2026-06-03', { product: 'Blackberry CBG', amount: 2, unit: 'g', status: 'cancelled', order_date: '2026-06-03' }),
        makePage('2026-06-04', { product: 'Blackberry CBG', amount: 4, unit: 'g', status: 'depleted', received_date: '2026-06-04' }),
        makePage('2026-06-05', { product: 'Blackberry CBG', amount: 8, unit: 'g', status: 'delivered', received_date: '2026-06-05', amount_left: 3.25 }),
      ],
      '#type/cannabis-dose-log': [],
    });

    const ordered = derive.cannabisOrderedByProduct(dv);
    const remaining = derive.cannabisRemainingByProduct(dv, '2026-06-06');
    const snapshot = remaining.get('Blackberry CBG');

    expect(ordered.get('Blackberry CBG')).toMatchObject({ g: 18, ml: 0 });
    expect(snapshot).toMatchObject({
      unit: 'g',
      ordered: true,
      orderedG: 18,
      consumedG: 0,
      derivedRemainingG: 18,
      remainingG: 3.25,
      remaining: 3.25,
      amountLeft: 3.25,
      stockSource: 'manual',
      latestRelevantStatus: 'delivered',
    });
  });

  it('uses valuesList as primary source and explicit prescription as overrides', () => {
    const derive = new CannabisDerive({
      fileClassReader: createFileClassReader([
        'Blackberry CBG',
        'Lemon Diesel',
        'CBG Isolate',
      ]),
      pageDateISO: (page) => page.file.day.toISODate(),
    });
    const dv = createMockDv({
      '#type/prescription-order': [
        makePage('2026-06-01', { product: 'Blackberry CBG', amount: 3, unit: 'g' }),
        makePage('2026-06-05', { product: 'Lemon Diesel', amount: 5, unit: 'g' }),
        makePage('2026-06-05', { product: 'CBG Isolate', amount: 3, unit: 'g' }),
      ],
      '#type/cannabis-dose-log': [],
    });

    const remaining = derive.cannabisRemainingByProduct(dv, '2026-06-09');

    // Blackberry CBG: explicit prescription entry → its type/status from there
    expect(remaining.get('Blackberry CBG')).toMatchObject({ unit: 'g', status: 'active' });

    // Lemon Diesel: from valuesList only → defaults flower/active
    expect(remaining.get('Lemon Diesel')).toMatchObject({ unit: 'g', status: 'active' });

    // CBG Isolate: from valuesList only → defaults flower/active
    expect(remaining.get('CBG Isolate')).toMatchObject({ unit: 'g', status: 'active' });

    // SOMAÍ T10:C10: explicit prescription but NOT in valuesList → still included (migration safety)
    expect(remaining.get('SOMAÍ T10:C10')).toMatchObject({ unit: 'ml', status: 'active' });

    // 4 products total (3 from valuesList + 1 explicit-only)
    expect(remaining.size).toBe(4);
  });
  describe('_productMetadata', () => {
    it('returns empty object when dv is null or missing', () => {
      const derive = new CannabisDerive();
      expect(derive._productMetadata(null, 'Lemon Diesel')).toEqual({});
      expect(derive._productMetadata({}, 'Lemon Diesel')).toEqual({});
    });

    it('returns empty object when productName is null or empty', () => {
      const derive = new CannabisDerive();
      const dv = { pages: () => [] };
      expect(derive._productMetadata(dv, '')).toEqual({});
      expect(derive._productMetadata(dv, null)).toEqual({});
    });

    it('finds a product note by matching filename', () => {
      const derive = new CannabisDerive();
      const dv = {
        pages: () => ({
          values: [],
          [Symbol.iterator]: function* () {
            yield {
              file: { name: 'Lemon Diesel.md' , frontmatter: {} },
              type: 'flower',
              strain: 'sativa',
              thc: 22,
              cbd: 0,
              cbg: 0,
              producer: 'Grow Pharma',
              legacy_route_product_route: undefined,
            };
          },
        }),
      };

      const meta = derive._productMetadata(dv, 'Lemon Diesel');
      expect(meta).toMatchObject({
        type: 'flower',
        strain: 'sativa',
        thc: 22,
        cbd: 0,
        cbg: 0,
        producer: 'Grow Pharma',
      });
    });

    it('returns empty object when no product note matches', () => {
      const derive = new CannabisDerive();
      const dv = {
        pages: () => ({
          values: [],
          [Symbol.iterator]: function* () {
            yield {
              file: { name: 'Lemon Diesel.md' , frontmatter: {} },
              type: 'flower',
            };
          },
        }),
      };

      expect(derive._productMetadata(dv, 'Non Existent Product')).toEqual({});
    });

    it('handles filenames without .md extension', () => {
      const derive = new CannabisDerive();
      const dv = {
        pages: () => ({
          values: [],
          [Symbol.iterator]: function* () {
            yield {
              file: { name: 'CBG Isolate' },
              type: 'flower',
              strain: 'CBG-dominant',
              cbg: 99,
            };
          },
        }),
      };

      const meta = derive._productMetadata(dv, 'CBG Isolate');
      expect(meta).toMatchObject({
        type: 'flower',
        strain: 'CBG-dominant',
        cbg: 99,
      });
    });
  });

  it('enriches cannabisRemainingByProduct with product note metadata when product notes are available', () => {
    const derive = new CannabisDerive({
      fileClassReader: {
        tracker: () => ({
          cannabis: {
            prescription: [],
            productRoute: { 'Lemon Diesel': 'flower' },
          },
        }),
        options: (fc, field) => {
          if (fc === 'Cannabis Dose Log' && field === 'product') return ['Lemon Diesel', 'SOMAÍ T10:C10'];
          return [];
        },
      },
      pageDateISO: (page) => page.file.day.toISODate(),
    });

    const dv = {
      pages: (tag) => {
        if (tag === '#type/prescription-order') {
          return {
            values: [],
            [Symbol.iterator]: function* () {},
          };
        }
        if (tag === '#type/cannabis-dose-log') {
          return {
            values: [],
            [Symbol.iterator]: function* () {},
          };
        }
        if (tag === '#class/cannabis-product') {
          return {
            values: [],
            [Symbol.iterator]: function* () {
              yield {
                file: { name: 'Lemon Diesel.md' , frontmatter: {} },
                type: 'flower',
                strain: 'sativa',
                thc: 22,
                cbd: 0,
                cbg: 0,
                producer: 'Grow Pharma',
                legacy_route_product_route: undefined,
              };
              yield {
                file: { name: 'SOMAÍ T10:C10.md' , frontmatter: {} },
                type: 'oil',
                strain: 'CBD-dominant',
                thc: 10,
                cbd: 10,
                cbg: 0,
                producer: 'Grow Pharma',
                legacy_route_product_route: undefined,
              };
            },
          };
        }
        return { values: [], [Symbol.iterator]: function* () {} };
      },
    };

    const remaining = derive.cannabisRemainingByProduct(dv, '2026-07-30');

    expect(remaining.get('Lemon Diesel')).toMatchObject({
      productStrain: 'sativa',
      productThc: 22,
      productCbd: 0,
      productCbg: 0,
      productProducer: 'Grow Pharma',
    });

    expect(remaining.get('SOMAÍ T10:C10')).toMatchObject({
      productStrain: 'CBD-dominant',
      productThc: 10,
      productCbd: 10,
      productCbg: 0,
      productProducer: 'Grow Pharma',
    });
  });

  it('skips metadata enrichment for ABV and other catch-all values', () => {
    const derive = new CannabisDerive({
      fileClassReader: {
        tracker: () => ({
          cannabis: {
            prescription: [],
            productRoute: {},
          },
        }),
        options: (fc, field) => {
          if (fc === 'Cannabis Dose Log' && field === 'product') return ['ABV (re-vape)', 'other'];
          return [];
        },
      },
    });

    const dv = {
      pages: () => ({
        values: [],
        [Symbol.iterator]: function* () {},
      }),
    };

    const remaining = derive.cannabisRemainingByProduct(dv, '2026-07-30');
    // ABV and other should exist but have null metadata fields
    expect(remaining.get('ABV (re-vape)')).toBeDefined();
    expect(remaining.get('other')).toBeDefined();
  });

  it('applies stock_override from product notes — overrides derived/manual remaining', () => {
    const derive = new CannabisDerive({
      fileClassReader: {
        tracker: () => ({
          cannabis: {
            prescription: [],
            productRoute: { 'Lemon Diesel': 'flower' },
          },
        }),
        options: (fc, field) => {
          if (fc === 'Cannabis Dose Log' && field === 'product') return ['Lemon Diesel', 'CBG Isolate'];
          return [];
        },
      },
      pageDateISO: (page) => page.file.day.toISODate(),
    });

    const dv = {
      pages: (tag) => {
        if (tag === '#type/prescription-order' || tag === '#type/cannabis-dose-log') {
          return { values: [], [Symbol.iterator]: function* () {} };
        }
        if (tag === '#class/cannabis-product') {
          return {
            values: [],
            [Symbol.iterator]: function* () {
              yield {
                file: { name: 'Lemon Diesel.md', frontmatter: { stock_override_g: 2.5 } },
                type: 'flower',
                strain: 'sativa',
                stock_override_g: 2.5,
                stock_override_ml: undefined,
              };
              yield {
                file: { name: 'CBG Isolate.md', frontmatter: {} },
                type: 'flower',
                strain: 'CBG-dominant',
                stock_override_g: undefined,
                stock_override_ml: undefined,
              };
            },
          };
        }
        return { values: [], [Symbol.iterator]: function* () {} };
      },
    };

    const remaining = derive.cannabisRemainingByProduct(dv, '2026-07-30');

    // Lemon Diesel: stock_override_g = 2.5 overrides derived (no orders → 0)
    const ld = remaining.get('Lemon Diesel');
    expect(ld.stockOverrideG).toBe(2.5);
    expect(ld.remainingG).toBe(2.5);
    expect(ld.remaining).toBe(2.5);
    expect(ld.stockSource).toBe('override');

    // CBG Isolate: no stock override → derived (no orders → 0 remaining)
    const cbg = remaining.get('CBG Isolate');
    expect(cbg.stockOverrideG).toBeNull();
    expect(cbg.remainingG).toBe(0);
    expect(cbg.stockSource).toBe('derived');
  });

});


  it('applies date-stamped stock_override — deducts only doses after the override date', () => {
    const derive = new CannabisDerive({
      fileClassReader: {
        tracker: () => ({
          cannabis: {
            prescription: [],
            productRoute: { 'Lemon Diesel': 'flower' },
          },
        }),
        options: (fc, field) => {
          if (fc === 'Cannabis Dose Log' && field === 'product') return ['Lemon Diesel'];
          return [];
        },
      },
      pageDateISO: (page) => page.file.day.toISODate(),
    });

    const dv = {
      pages: (tag) => {
        if (tag === '#type/prescription-order') {
          return { values: [], [Symbol.iterator]: function* () {} };
        }
        if (tag === '#type/cannabis-dose-log') {
          // Dos before override date (should NOT deduct), dose after (SHOULD deduct)
          return {
            values: [],
            [Symbol.iterator]: function* () {
              yield makePage('2026-06-28', { product: 'Lemon Diesel', route: 'flower', amount_g: 0.3, session_role: 'fresh' });
              yield makePage('2026-07-05', { product: 'Lemon Diesel', route: 'flower', amount_g: 0.2, session_role: 'fresh' });
            },
          };
        }
        if (tag === '#class/cannabis-product') {
          return {
            values: [],
            [Symbol.iterator]: function* () {
              yield {
                file: { name: 'Lemon Diesel.md', frontmatter: { stock_override_g: 2.5, stock_override_date: '2026-07-01' } },
                type: 'flower',
                stock_override_g: 2.5,
                stock_override_ml: undefined,
                stock_override_date: '2026-07-01',
              };
            },
          };
        }
        return { values: [], [Symbol.iterator]: function* () {} };
      },
    };

    const remaining = derive.cannabisRemainingByProduct(dv, '2026-07-30');
    const ld = remaining.get('Lemon Diesel');
    expect(ld.stockOverrideG).toBe(2.5);
    expect(ld.stockOverrideDate).toBe('2026-07-01');
    expect(ld.remainingG).toBe(2.3);  // 2.5 - 0.2 (only the post-2026-07-01 dose)
    expect(ld.consumedG).toBe(0.2);   // only post-date consumed
    expect(ld.stockSource).toBe('override');
  });

  it('date-stamped override without override_date preserves static behaviour', () => {
    const derive = new CannabisDerive({
      fileClassReader: {
        tracker: () => ({
          cannabis: {
            prescription: [],
            productRoute: { 'Lemon Diesel': 'flower' },
          },
        }),
        options: (fc, field) => {
          if (fc === 'Cannabis Dose Log' && field === 'product') return ['Lemon Diesel'];
          return [];
        },
      },
      pageDateISO: (page) => page.file.day.toISODate(),
    });

    const dv = {
      pages: (tag) => {
        if (tag === '#type/prescription-order') {
          return { values: [], [Symbol.iterator]: function* () {} };
        }
        if (tag === '#type/cannabis-dose-log') {
          return {
            values: [],
            [Symbol.iterator]: function* () {
              yield makePage('2026-07-05', { product: 'Lemon Diesel', route: 'flower', amount_g: 0.2, session_role: 'fresh' });
            },
          };
        }
        if (tag === '#class/cannabis-product') {
          return {
            values: [],
            [Symbol.iterator]: function* () {
              yield {
                file: { name: 'Lemon Diesel.md', frontmatter: { stock_override_g: 2.5 } },
                type: 'flower',
                stock_override_g: 2.5,
                stock_override_ml: undefined,
                stock_override_date: undefined,
              };
            },
          };
        }
        return { values: [], [Symbol.iterator]: function* () {} };
      },
    };

    const remaining = derive.cannabisRemainingByProduct(dv, '2026-07-30');
    const ld = remaining.get('Lemon Diesel');
    // No override_date → static: override value used directly, doses ignored
    expect(ld.stockOverrideG).toBe(2.5);
    expect(ld.remainingG).toBe(2.5);
    expect(ld.stockOverrideDate).toBeUndefined();
  });

  it('date-stamped override works for oil products', () => {
    const derive = new CannabisDerive({
      fileClassReader: {
        tracker: () => ({
          cannabis: {
            prescription: [],
            productRoute: { 'SOMAÍ T10:C10': 'oil' },
          },
        }),
        options: (fc, field) => {
          if (fc === 'Cannabis Dose Log' && field === 'product') return ['SOMAÍ T10:C10'];
          return [];
        },
      },
      pageDateISO: (page) => page.file.day.toISODate(),
    });

    const dv = {
      pages: (tag) => {
        if (tag === '#type/prescription-order') {
          return { values: [], [Symbol.iterator]: function* () {} };
        }
        if (tag === '#type/cannabis-dose-log') {
          return {
            values: [],
            [Symbol.iterator]: function* () {
              // Before override (should NOT deduct)
              yield makePage('2026-07-10', { product: 'SOMAÍ T10:C10', route: 'oil', amount_ml: 1 });
              // After override (SHOULD deduct)
              yield makePage('2026-07-20', { product: 'SOMAÍ T10:C10', route: 'oil', amount_ml: 1.5 });
            },
          };
        }
        if (tag === '#class/cannabis-product') {
          return {
            values: [],
            [Symbol.iterator]: function* () {
              yield {
                file: { name: 'SOMAÍ T10:C10.md', frontmatter: { stock_override_ml: 8, stock_override_date: '2026-07-15' } },
                type: 'oil',
                stock_override_g: undefined,
                stock_override_ml: 8,
                stock_override_date: '2026-07-15',
              };
            },
          };
        }
        return { values: [], [Symbol.iterator]: function* () {} };
      },
    };

    const remaining = derive.cannabisRemainingByProduct(dv, '2026-07-30');
    const soma = remaining.get('SOMAÍ T10:C10');
    expect(soma.stockOverrideMl).toBe(8);
    expect(soma.stockOverrideDate).toBe('2026-07-15');
    expect(soma.remainingMl).toBe(6.5);   // 8 - 1.5 (only post-2026-07-15 dose)
    expect(soma.consumedMl).toBe(1.5);
    expect(soma.unit).toBe('ml');
  });

  it('date-stamped override clamps to 0 when consumed exceeds override', () => {
    const derive = new CannabisDerive({
      fileClassReader: {
        tracker: () => ({
          cannabis: {
            prescription: [],
            productRoute: { 'Lemon Diesel': 'flower' },
          },
        }),
        options: (fc, field) => {
          if (fc === 'Cannabis Dose Log' && field === 'product') return ['Lemon Diesel'];
          return [];
        },
      },
      pageDateISO: (page) => page.file.day.toISODate(),
    });

    const dv = {
      pages: (tag) => {
        if (tag === '#type/prescription-order') {
          return { values: [], [Symbol.iterator]: function* () {} };
        }
        if (tag === '#type/cannabis-dose-log') {
          return {
            values: [],
            [Symbol.iterator]: function* () {
              yield makePage('2026-07-05', { product: 'Lemon Diesel', route: 'flower', amount_g: 3.0, session_role: 'fresh' });
            },
          };
        }
        if (tag === '#class/cannabis-product') {
          return {
            values: [],
            [Symbol.iterator]: function* () {
              yield {
                file: { name: 'Lemon Diesel.md', frontmatter: { stock_override_g: 2.5, stock_override_date: '2026-07-01' } },
                type: 'flower',
                stock_override_g: 2.5,
                stock_override_date: '2026-07-01',
              };
            },
          };
        }
        return { values: [], [Symbol.iterator]: function* () {} };
      },
    };

    const remaining = derive.cannabisRemainingByProduct(dv, '2026-07-30');
    const ld = remaining.get('Lemon Diesel');
    expect(ld.remainingG).toBe(0);   // clamped to 0, not -0.5
    expect(ld.consumedG).toBe(3.0);  // all post-date doses counted
  });

