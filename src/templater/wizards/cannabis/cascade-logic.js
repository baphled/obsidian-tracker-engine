// @ts-check
/**
 * CannabisCascade — wizard cascade logic for the Cannabis Dose Log template.
 *
 * Extracted from `templates/🌿 Cannabis Dose Log.md`. Encapsulates product
 * → device/route/role/temp smart-default delegation and the prompt cascade
 * so templates call class methods instead of inline script.
 *
 * Dependencies are injected via the constructor (FileClassReader for option
 * sourcing, TrackerDerive for smart defaults). Both are optional — when
 * omitted, hardcoded inline maps identical to TrackerDerive's are used.
 *
 * The `suggester` callback pattern decouples from `tp.system.suggester`:
 *   - In templates: `(items, display, prompt) => tp.system.suggester(items, display, false, prompt)`
 *   - In tests: a vi.fn() mock returning a controlled value
 *
 * British English throughout.
 *
 * @module templater/wizards/cannabis/cascade-logic
 */

import { orBlank } from '../../helpers/null-coalesce.js';
import { withDefaultFirst } from '../../helpers/suggester-utils.js';
import { createOptionsReader } from '../../helpers/fc-options.js';

const FC_NAME = 'Cannabis Dose Log';

const PRODUCTS = [
  'SOMAÍ T10:C10',
  'Blackberry CBG',
  'Tangerine Boost',
  'Apple Gelato',
  'ABV (re-vape)',
  'other',
];

const DEVICES = [
  'PAX Mini',
  'S&B Craft+',
  'S&B Crafty',
  'S&B Volcano',
  'sublingual',
];

const ROUTES = ['flower', 'oil'];

const PAX_MODES = [
  'Purple ~182°C',
  'Green ~193°C',
  'Yellow ~204°C',
  'Red ~215°C',
];

const CRAFT_TEMPS = ['175°C', '195°C', '205°C', '220°C'];

const CRAFTY_TEMPS = ['180°C — basic', '195°C — booster', '210°C — super-boost'];

const DOSE_INTENTS = ['restorative', 'maintenance', 'acute', 'exploratory'];

const DOSE_INTENT_LABELS = [
  '🟢 Restorative — correcting a deficit',
  '🔵 Maintenance — scheduled baseline',
  '🔴 Acute — handling an episode',
  '🟡 Exploratory — titrating / dialling in',
];

const PUCK_DEFAULT_G = {
  'PAX Mini': 0.15,
};

const AUTO_PUCK_PRODUCTS = new Set(['Blackberry CBG']);

const INLINE_PRODUCT_ROUTE = {
  'SOMAÍ T10:C10': 'oil',
  'Blackberry CBG': 'flower',
  'Tangerine Boost': 'flower',
  'Apple Gelato': 'flower',
  'ABV (re-vape)': 'flower',
};

const INLINE_PRODUCT_DEVICE = {
  'SOMAÍ T10:C10': 'sublingual',
  'Blackberry CBG': 'PAX Mini',
  'Tangerine Boost': 'PAX Mini',
  'ABV (re-vape)': 'S&B Craft+',
};

const INLINE_DEVICE_TEMP = {
  'PAX Mini': 'Green ~193°C',
  'S&B Craft+': '175°C',
  'S&B Crafty': '180°C — basic',
};

export class CannabisCascade {
  /**
   * @param {object} [deps]
   * @param {object} [deps.fileClassReader] — FileClassReader instance (optional)
   * @param {object} [deps.trackerDerive] — TrackerDerive instance (optional)
   */
  constructor({ fileClassReader, trackerDerive } = {}) {
    /** @type {object|null} */
    this._fileClassReader = fileClassReader || null;
    /** @type {object|null} */
    this._trackerDerive = trackerDerive || null;
    /** @type {(fc: string, field: string, fallback: *[]) => *} */
    this._readOptions = fileClassReader
      ? createOptionsReader(fileClassReader)
      : (_fc, _field, fallback) => fallback;
  }

  // ── Option list accessors ──────────────────────────────────────────────

  /** @returns {string[]} */
  get products() {
    return this._readOptions(FC_NAME, 'product', PRODUCTS);
  }

  /** @returns {string[]} */
  get devices() {
    return this._readOptions(FC_NAME, 'device', DEVICES);
  }

  /** @returns {string[]} */
  get routes() {
    return this._readOptions(FC_NAME, 'route', ROUTES);
  }

  /** @returns {string[]} */
  get paxModes() {
    return this._readOptions(FC_NAME, 'pax_mode', PAX_MODES);
  }

  /** @returns {string[]} */
  get craftTemps() {
    return this._readOptions(FC_NAME, 'craft_temp', CRAFT_TEMPS);
  }

  /** @returns {string[]} */
  get craftyTemps() {
    return this._readOptions(FC_NAME, 'crafty_temp', CRAFTY_TEMPS);
  }

  // ── Smart-default methods ────────────────────────────────────────────

  /**
   * Product → habitual route ("flower"|"oil"|null).
   * Delegates to trackerDerive when available, falls back to inline map.
   * @param {string} product
   * @returns {("flower"|"oil"|null)}
   */
  productRoute(product) {
    if (this._trackerDerive && this._trackerDerive.cannabisProductRoute) {
      return this._trackerDerive.cannabisProductRoute(product);
    }
    const key = product == null ? '' : String(product).trim();
    return Object.prototype.hasOwnProperty.call(INLINE_PRODUCT_ROUTE, key)
      ? INLINE_PRODUCT_ROUTE[key]
      : null;
  }

  /**
   * Product → habitual device string|null.
   * @param {string} product
   * @returns {string|null}
   */
  productDevice(product) {
    if (this._trackerDerive && this._trackerDerive.cannabisProductDefaultDevice) {
      return this._trackerDerive.cannabisProductDefaultDevice(product);
    }
    const key = product == null ? '' : String(product).trim();
    return Object.prototype.hasOwnProperty.call(INLINE_PRODUCT_DEVICE, key)
      ? INLINE_PRODUCT_DEVICE[key]
      : null;
  }

  /**
   * Product → forced session role ("re-vape"|null).
   * @param {string} product
   * @returns {("re-vape"|null)}
   */
  productRole(product) {
    if (this._trackerDerive && this._trackerDerive.cannabisProductSessionRole) {
      return this._trackerDerive.cannabisProductSessionRole(product);
    }
    const key = product == null ? '' : String(product).trim();
    return key === 'ABV (re-vape)' ? 're-vape' : null;
  }

  /**
   * Device → habitual temperature string|null.
   * @param {string} device
   * @returns {string|null}
   */
  deviceTemp(device) {
    if (this._trackerDerive && this._trackerDerive.cannabisDeviceTempDefault) {
      return this._trackerDerive.cannabisDeviceTempDefault(device);
    }
    const key = device == null ? '' : String(device).trim();
    return Object.prototype.hasOwnProperty.call(INLINE_DEVICE_TEMP, key)
      ? INLINE_DEVICE_TEMP[key]
      : null;
  }

  /**
   * Route + product + device → puck default grams (flower only).
   * Returns the device's full-puck weight when the product is in AUTO_PUCK_PRODUCTS.
   * @param {string} route
   * @param {string} product
   * @param {string} device
   * @returns {number|string} Puck grams or empty string
   */
  puckDefaultG(route, product, device) {
    if (
      route === 'flower' &&
      AUTO_PUCK_PRODUCTS.has(product) &&
      PUCK_DEFAULT_G[device] !== undefined
    ) {
      return PUCK_DEFAULT_G[device];
    }
    return '';
  }

  // ── Wizard prompt methods ──────────────────────────────────────────────

  /**
   * Full product suggester with fallback options from FileClassReader.
   * @param {Function} suggester — async (items, displayItems, prompt) => value
   * @returns {Promise<string>}
   */
  async pickProduct(suggester) {
    const opts = this.products;
    const value = await suggester(opts, opts, 'Product?');
    return orBlank(value);
  }

  /**
   * Dose intent suggester — classifies the dose's purpose for capacity analysis.
   * Nullable: returns "" when cancelled/skipped (field unset = pre-migration
   * conservative default, treated as load-bearing by the capacity read).
   * @param {Function} suggester — async (items, displayItems, prompt) => value
   * @returns {Promise<string>}
   */
  async pickDoseIntent(suggester) {
    const value = await suggester(
      DOSE_INTENTS,
      DOSE_INTENT_LABELS,
      'Dose intent? (skip if unsure)',
    );
    return orBlank(value);
  }

  /**
   * Device with smart-default from product, fronted via withDefaultFirst.
   * @param {string} product
   * @param {Function} suggester — async (items, displayItems, prompt) => value
   * @returns {Promise<string>}
   */
  async pickDevice(product, suggester) {
    const deviceDefault = this.productDevice(product);
    const list = withDefaultFirst(this.devices, deviceDefault);
    const value = await suggester(list, list, 'Device?');
    return orBlank(value);
  }

  /**
   * Route — skipped if derivable from product, otherwise suggest.
   * @param {string} product
   * @param {Function} suggester — async (items, displayItems, prompt) => value
   * @returns {Promise<string>}
   */
  async pickRoute(product, suggester) {
    const routeFromProduct = this.productRoute(product);
    if (routeFromProduct) return routeFromProduct;
    const opts = this.routes;
    const value = await suggester(opts, opts, 'Route?');
    return orBlank(value);
  }

  /**
   * Free-text amount prompt.
   * @param {Function} prompter — async (caption, defaultVal) => string|null
   * @returns {Promise<string>}
   */
  async pickAmount(prompter) {
    const value = await prompter(
      'Amount? (g for flower, ml for oil) — leave blank if 0 or shared load',
      '',
    );
    return orBlank(value);
  }

  /**
   * Device-specific temperature. PAX/Craft+/Crafty use suggester lists with
   * smart-default fronted; Volcano uses free-text prompter.
   * @param {string} device
   * @param {Function} suggester — async (items, displayItems, prompt) => value
   * @param {Function} [prompter] — async (caption, defaultVal) => string|null (for Volcano)
   * @returns {Promise<string>}
   */
  async pickTemp(device, suggester, prompter) {
    if (device === 'PAX Mini') {
      const list = withDefaultFirst(this.paxModes, this.deviceTemp(device));
      const value = await suggester(list, list, 'PAX mode?');
      return orBlank(value);
    }
    if (device === 'S&B Craft+') {
      const list = withDefaultFirst(this.craftTemps, this.deviceTemp(device));
      const value = await suggester(list, list, 'Craft+ preset?');
      return orBlank(value);
    }
    if (device === 'S&B Crafty') {
      const list = withDefaultFirst(this.craftyTemps, this.deviceTemp(device));
      const value = await suggester(list, list, 'Crafty level?');
      return orBlank(value);
    }
    if (device === 'S&B Volcano') {
      const value = prompter
        ? await prompter('Volcano temp (\u00B0C, 40-230):', '')
        : null;
      return orBlank(value);
    }
    return '';
  }

  /**
   * Draws (puffs) — flower only. Parses numeric input, blanks out non-numeric.
   * @param {string} route
   * @param {Function} prompter — async (caption, defaultVal) => string|null
   * @returns {Promise<string>}
   */
  async pickDraws(route, prompter) {
    if (route !== 'flower') return '';
    const raw = await prompter('Draws (puffs)? \u2014 blank to fill later', '');
    const blanked = orBlank(raw);
    if (blanked === '') return '';
    const num = parseInt(blanked, 10);
    return Number.isFinite(num) ? String(num) : '';
  }
}
