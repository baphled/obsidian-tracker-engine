// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { createStore } from '../../../src/plugin/capture/reactive.js';
import { attachCannabisDefaults } from '../../../src/plugin/capture/CascadeDefaults.js';
import { CannabisCascade } from '../../../src/templater/wizards/cannabis/cascade-logic.js';

function mockCannabisReader() {
  return {
    options: (fc, field) => {
      if (field === 'product') return ['SOMAÍ T10:C10', 'Blackberry CBG', 'Tangerine Boost', 'Apple Gelato', 'ABV (re-vape)', 'other'];
      if (field === 'device') return ['PAX Mini', 'S&B Craft+', 'S&B Crafty', 'S&B Volcano', 'sublingual'];
      if (field === 'route') return ['flower', 'oil'];
      if (field === 'dose_intent') return ['restorative', 'maintenance', 'acute', 'exploratory'];
      if (field === 'session_role') return ['standalone', 'fresh', 'top-up', 're-vape'];
      if (field === 'pax_mode') return ['Purple ~182°C', 'Green ~193°C', 'Yellow ~204°C', 'Red ~215°C'];
      if (field === 'craft_temp') return ['175°C', '195°C', '205°C', '220°C'];
      if (field === 'crafty_temp') return ['180°C — basic', '195°C — booster', '210°C — super-boost'];
      return [];
    },
    tracker: () => ({
      cannabis: {
        productRoute: {
          'SOMAÍ T10:C10': 'oil',
          'Blackberry CBG': 'flower',
          'Tangerine Boost': 'flower',
          'Apple Gelato': 'flower',
          'ABV (re-vape)': 'flower',
        },
        productDevice: {
          'SOMAÍ T10:C10': 'sublingual',
          'Blackberry CBG': 'PAX Mini',
          'Tangerine Boost': 'PAX Mini',
          'ABV (re-vape)': 'S&B Craft+',
        },
        productSessionRole: {
          'ABV (re-vape)': 're-vape',
        },
        deviceTemp: {
          'PAX Mini': 'Green ~193°C',
          'S&B Craft+': '175°C',
          'S&B Crafty': '180°C — basic',
        },
        deviceTempOptions: {
          'S&B Volcano': ['175°C', '180°C', '185°C', '190°C', '195°C', '200°C', '205°C', '210°C', '215°C', '220°C'],
        },
        autoPuckProducts: ['Blackberry CBG'],
        puckDefaultG: {
          'PAX Mini': 0.15,
        },
      },
    }),
  };
}

describe('attachCannabisDefaults', () => {
  /** @type {ReturnType<typeof createStore>} */
  let store;
  /** @type {CannabisCascade} */
  let cascade;

  beforeEach(() => {
    store = createStore();
    cascade = new CannabisCascade({ fileClassReader: mockCannabisReader() });
  });

  // ── Product → Device options + Route auto-fill ──────────────────────────

  it('updates device options with smart default first when product changes', () => {
    attachCannabisDefaults(store, cascade);

    store.set('product', 'Blackberry CBG');

    const deviceOptions = store.get('device:options');
    expect(Array.isArray(deviceOptions)).toBe(true);
    // Blackberry CBG → PAX Mini should be first
    expect(deviceOptions[0]).toBe('PAX Mini');
    // All devices should be present
    expect(deviceOptions.length).toBe(cascade.devices.length);
  });

  it('pushes device options without a default first when product has no device mapping', () => {
    attachCannabisDefaults(store, cascade);

    store.set('product', 'Apple Gelato');

    const deviceOptions = store.get('device:options');
    // Apple Gelato has no device default → list unchanged
    expect(deviceOptions[0]).toBe('PAX Mini');
    expect(deviceOptions).toEqual(cascade.devices);
  });

  it('auto-fills route when derivable from product (SOMAÍ → oil)', () => {
    attachCannabisDefaults(store, cascade);

    store.set('product', 'SOMAÍ T10:C10');

    expect(store.get('route')).toBe('oil');
  });

  it('auto-fills route when derivable from product (Blackberry CBG → flower)', () => {
    attachCannabisDefaults(store, cascade);

    store.set('product', 'Blackberry CBG');

    expect(store.get('route')).toBe('flower');
  });

  it('hides route field when route is derivable from product', () => {
    attachCannabisDefaults(store, cascade);

    store.set('product', 'Tangerine Boost');

    expect(store.get('route:visible')).toBe(false);
  });

  it('shows route field when route is not derivable from product (e.g. other)', () => {
    attachCannabisDefaults(store, cascade);

    store.set('product', 'other');

    expect(store.get('route:visible')).toBe(true);
    // Route should not be auto-filled
    expect(store.get('route')).toBeUndefined();
  });

  // ── Device → Temp options + temp auto-fill ──────────────────────────────

  it('updates temp options for PAX Mini', () => {
    attachCannabisDefaults(store, cascade);

    store.set('device', 'PAX Mini');

    expect(store.get('temp:options')).toEqual(cascade.paxModes);
  });

  it('updates temp options for S&B Craft+', () => {
    attachCannabisDefaults(store, cascade);

    store.set('device', 'S&B Craft+');

    expect(store.get('temp:options')).toEqual(cascade.craftTemps);
  });

  it('updates temp options for S&B Crafty', () => {
    attachCannabisDefaults(store, cascade);

    store.set('device', 'S&B Crafty');

    expect(store.get('temp:options')).toEqual(cascade.craftyTemps);
  });

  it('updates temp options for S&B Volcano', () => {
    attachCannabisDefaults(store, cascade);

    store.set('device', 'S&B Volcano');

    const tempOpts = store.get('temp:options');
    expect(Array.isArray(tempOpts)).toBe(true);
    expect(tempOpts.length).toBeGreaterThan(0);
    expect(tempOpts).toContain('180°C');
  });

  it('auto-fills temp default when derivable from device', () => {
    attachCannabisDefaults(store, cascade);

    store.set('device', 'PAX Mini');

    expect(store.get('temp')).toBe('Green ~193°C');
  });

  it('auto-fills temp default for S&B Craft+', () => {
    attachCannabisDefaults(store, cascade);

    store.set('device', 'S&B Craft+');

    expect(store.get('temp')).toBe('175°C');
  });

  it('hides temp for sublingual (no temp needed)', () => {
    attachCannabisDefaults(store, cascade);

    store.set('device', 'sublingual');

    expect(store.get('temp:visible')).toBe(false);
    expect(store.get('temp:options')).toEqual([]);
  });

  it('shows temp for non-sublingual devices', () => {
    attachCannabisDefaults(store, cascade);

    store.set('device', 'PAX Mini');

    expect(store.get('temp:visible')).toBe(true);
  });

  it('hydrates existing product and device values when attached after the store is seeded', () => {
    store = createStore({ product: 'Blackberry CBG', device: 'PAX Mini' });

    attachCannabisDefaults(store, cascade);

    expect(store.get('route')).toBe('flower');
    expect(store.get('route:visible')).toBe(false);
    expect(store.get('device:options')).toEqual(cascade.devices);
    expect(store.get('temp:options')).toEqual(cascade.paxModes);
    expect(store.get('temp:visible')).toBe(true);
  });

  // ── Route → Draws visibility + puck default ─────────────────────────────

  it('shows draws field for flower route', () => {
    attachCannabisDefaults(store, cascade);

    store.set('route', 'flower');

    expect(store.get('draws_total:visible')).toBe(true);
  });

  it('hides draws field for oil route', () => {
    attachCannabisDefaults(store, cascade);

    store.set('route', 'oil');

    expect(store.get('draws_total:visible')).toBe(false);
  });

  it('hydrates existing route visibility when attached after route is already set', () => {
    store = createStore({ route: 'flower' });

    attachCannabisDefaults(store, cascade);

    expect(store.get('draws_total:visible')).toBe(true);
  });

  it('updates puck default when route, product, and device are all set (flower + Blackberry CBG + PAX)', () => {
    attachCannabisDefaults(store, cascade);

    // Set up all three inputs
    store.set('product', 'Blackberry CBG');
    store.set('device', 'PAX Mini');
    // Route subscriber needs route to change after product+device are set
    store.set('route', 'flower');

    expect(store.get('puck')).toBe('0.15');
  });

  it('does not set puck default for oil route (SOMAÍ path)', () => {
    attachCannabisDefaults(store, cascade);

    store.set('product', 'SOMAÍ T10:C10');
    store.set('device', 'sublingual');

    // Oil route — no puck default applies
    expect(store.get('puck')).toBe('');
  });

  it('clears puck default when route changes from flower to oil', () => {
    attachCannabisDefaults(store, cascade);

    store.set('product', 'Blackberry CBG');
    store.set('device', 'PAX Mini');
    expect(store.get('puck')).toBe('0.15');

    store.set('route', 'oil');
    expect(store.get('puck')).toBe('');
  });

  // ── Detach ───────────────────────────────────────────────────────────────

  it('returns a detach function that unsubscribes all listeners', () => {
    const detach = attachCannabisDefaults(store, cascade);

    detach();

    // After detach, setting product should not trigger cascade
    store.set('product', 'Blackberry CBG');
    expect(store.get('device:options')).toBeUndefined();
    expect(store.get('route:visible')).toBeUndefined();
  });

  it('no cascade fires after detach (device)', () => {
    const detach = attachCannabisDefaults(store, cascade);

    detach();

    store.set('device', 'PAX Mini');
    expect(store.get('temp:options')).toBeUndefined();
  });

  it('no cascade fires after detach (route)', () => {
    const detach = attachCannabisDefaults(store, cascade);

    detach();

    store.set('route', 'flower');
    expect(store.get('draws_total:visible')).toBeUndefined();
  });

  // ── Empty / blank values are ignored ─────────────────────────────────────

  it('ignores empty product (no cascade on blank)', () => {
    attachCannabisDefaults(store, cascade);

    store.set('product', '');

    expect(store.get('device:options')).toBeUndefined();
    expect(store.get('route:visible')).toBeUndefined();
  });

  it('ignores empty device (no cascade on blank)', () => {
    attachCannabisDefaults(store, cascade);

    store.set('device', '');

    expect(store.get('temp:options')).toBeUndefined();
    expect(store.get('temp:visible')).toBeUndefined();
  });

  // ── Default cascade (no instance passed) ─────────────────────────────────

  it('creates a metadata-backed CannabisCascade when none is passed', () => {
    attachCannabisDefaults(store, new CannabisCascade({ fileClassReader: mockCannabisReader() }));

    store.set('product', 'SOMAÍ T10:C10');

    expect(store.get('route')).toBe('oil');
  });
});
