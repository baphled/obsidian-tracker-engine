// @ts-check
/**
 * CascadeDefaults — bridges CannabisCascade smart-default logic to the
 * reactive store. Subscribes to field changes and pushes new option lists,
 * auto-fills derived fields, and toggles field visibility.
 *
 * Pure subscriber — no DOM access. Only reads from CannabisCascade methods
 * and writes to the store. This makes it fully testable in isolation.
 *
 * British English throughout.
 *
 * @module plugin/capture/CascadeDefaults
 */

import { CannabisCascade } from '../../templater/wizards/cannabis/cascade-logic.js';
import { withDefaultFirst } from '../../templater/helpers/suggester-utils.js';

/**
 * Attach Cannabis cascade defaults to a reactive store.
 *
 * @param {Object} store — reactive store (get/set/subscribe)
 * @param {CannabisCascade} [cascade] — optional pre-built cascade instance
 * @returns {() => void} detach function (unsubscribes all listeners)
 */
export function attachCannabisDefaults(store, cascade) {
  const c = cascade || new CannabisCascade();
  const unsubs = [];

  /** @param {string} product */
  const handleProduct = (product) => {
    if (!product) return;

    const deviceDefault = c.productDevice(product);
    const deviceList = withDefaultFirst(c.devices, deviceDefault);
    store.set('device:options', deviceList);

    const route = c.productRoute(product);
    if (route) {
      store.set('route', route);
      store.set('route:visible', false);
    } else {
      store.set('route:visible', true);
    }

    // Session role: ABV (re-vape) forces re-vape; others default to standalone
    const role = c.productRole(product);
    store.set('session_role:options', ['standalone', 'fresh', 'top-up', 're-vape']);
    if (role) {
      store.set('session_role', role);
      store.set('session_role:visible', false);
    } else {
      store.set('session_role', 'standalone');
      store.set('session_role:visible', true);
    }
  };

  /** @param {string} device */
  const handleDevice = (device) => {
    if (!device) return;

    store.set('temp:options', tempOptionsFor(device, c));

    const defaultTemp = c.deviceTemp(device);
    if (defaultTemp) {
      store.set('temp', defaultTemp);
    }

    store.set('temp:visible', device !== 'sublingual');

    syncPuckDefault(store, c);
  };

  /** @param {string} route */
  const handleRoute = (route) => {
    store.set('draws_total:visible', route === 'flower');

    syncPuckDefault(store, c);
  };

  /** @param {string} role */
  const handleSessionRole = (role) => {
    const isReuse = role === 'top-up' || role === 're-vape';
    if (isReuse) {
      store.set('amount_g', 0);
      store.set('amount_ml', 0);
      store.set('draws_total', '');
    }
  };

  // 1. Product → Device options + Route auto-fill + session_role auto-fill
  unsubs.push(store.subscribe('product', handleProduct));

  // 2. Device → Temp options + temp auto-fill + puck sync
  unsubs.push(store.subscribe('device', handleDevice));

  // 3. Route → Draws visibility + puck sync
  unsubs.push(store.subscribe('route', handleRoute));

  // 4. Session role → amount defaults for top-up/re-vape
  unsubs.push(store.subscribe('session_role', handleSessionRole));

  // Seed the cascade from any values that existed before attachment.
  handleProduct(store.get('product'));
  handleDevice(store.get('device'));
  if (store.get('route') !== undefined && store.get('route') !== '') {
    handleRoute(store.get('route'));
  }
  if (store.get('session_role') !== undefined && store.get('session_role') !== '') {
    handleSessionRole(store.get('session_role'));
  }

  return () => unsubs.forEach((fn) => fn());
}

// ── Private helpers ────────────────────────────────────────────────────

/**
 * Sync the puck default from route + product + device when all three are set.
 *
 * @param {Object} store — reactive store
 * @param {CannabisCascade} cascade
 */
function syncPuckDefault(store, cascade) {
  const route = store.get('route');
  const product = store.get('product');
  const device = store.get('device');
  if (route && product && device) {
    const puckG = cascade.puckDefaultG(route, product, device);
    store.set('puck', puckG !== '' ? String(puckG) : '');
  }
}

/**
 * Resolve temp options for a given device.
 *
 * @param {string} device
 * @param {CannabisCascade} cascade
 * @returns {string[]}
 */
function tempOptionsFor(device, cascade) {
  switch (device) {
    case 'PAX Mini':
      return cascade.paxModes;
    case 'S&B Craft+':
      return cascade.craftTemps;
    case 'S&B Crafty':
      return cascade.craftyTemps;
    case 'S&B Volcano':
      return [
        '175°C', '180°C', '185°C', '190°C', '195°C',
        '200°C', '205°C', '210°C', '215°C', '220°C',
      ];
    case 'sublingual':
      return [];
    default:
      return [];
  }
}
