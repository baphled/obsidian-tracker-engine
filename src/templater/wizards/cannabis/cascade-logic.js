// @ts-check
/**
 * CannabisCascade — wizard cascade logic for the Cannabis Dose Log template.
 *
 * Extracted from the original per-tracker template. Encapsulates product
 * → device/route/role/temp smart-default delegation and the prompt cascade
 * so templates call class methods instead of inline script.
 *
 * Dependencies are injected via the constructor (FileClassReader for option
 * sourcing, TrackerDerive for smart defaults). Both are optional — when
 * omitted, metadata-backed lookups return empty/blank values instead of
 * reintroducing local cannabis ownership.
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

const DOSE_INTENT_LABELS = {
  restorative: '🟢 Restorative — correcting a deficit',
  maintenance: '🔵 Maintenance — scheduled baseline',
  acute: '🔴 Acute — handling an episode',
  exploratory: '🟡 Exploratory — titrating / dialling in',
};

function cannabisMetaFromTracker(tracker) {
  if (!tracker || typeof tracker !== 'object') return {};
  const cannabis = tracker.cannabis;
  return cannabis && typeof cannabis === 'object' ? cannabis : {};
}

function mapLookup(map, key) {
  if (!map || typeof map !== 'object') return null;
  const lookupKey = key == null ? '' : String(key).trim();
  return Object.prototype.hasOwnProperty.call(map, lookupKey) ? map[lookupKey] : null;
}

function listLookup(map, key) {
  const value = mapLookup(map, key);
  return Array.isArray(value) ? value : [];
}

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
    /** @type {Object|null} */
    this._cannabisMeta = null;
    /** @type {(fc: string, field: string, fallback: *[]) => *} */
    this._readOptions = fileClassReader
      ? createOptionsReader(fileClassReader)
      : (_fc, _field, fallback) => fallback;
  }

  _cannabisMetadata() {
    if (this._cannabisMeta) return this._cannabisMeta;
    if (!this._fileClassReader || typeof this._fileClassReader.tracker !== 'function') {
      this._cannabisMeta = {};
      return this._cannabisMeta;
    }
    this._cannabisMeta = cannabisMetaFromTracker(this._fileClassReader.tracker(FC_NAME));
    return this._cannabisMeta;
  }

  // ── Option list accessors ──────────────────────────────────────────────

  /** @returns {string[]} */
  get products() {
    return this._readOptions(FC_NAME, 'product', []);
  }

  /** @returns {string[]} */
  get devices() {
    return this._readOptions(FC_NAME, 'device', []);
  }

  /** @returns {string[]} */
  get routes() {
    return this._readOptions(FC_NAME, 'route', []);
  }

  /** @returns {string[]} */
  get paxModes() {
    return this._readOptions(FC_NAME, 'pax_mode', []);
  }

  /** @returns {string[]} */
  get craftTemps() {
    return this._readOptions(FC_NAME, 'craft_temp', []);
  }

  /** @returns {string[]} */
  get craftyTemps() {
    return this._readOptions(FC_NAME, 'crafty_temp', []);
  }

  /** @returns {string[]} */
  get doseIntents() {
    return this._readOptions(FC_NAME, 'dose_intent', []);
  }

  /** @returns {string[]} */
  get sessionRoles() {
    return this._readOptions(FC_NAME, 'session_role', []);
  }

  /**
   * @param {string} device
   * @returns {string[]}
   */
  tempOptions(device) {
    const configured = listLookup(this._cannabisMetadata().deviceTempOptions, device);
    if (configured.length) return configured;
    switch (device) {
      case 'PAX Mini':
        return this.paxModes;
      case 'S&B Craft+':
        return this.craftTemps;
      case 'S&B Crafty':
        return this.craftyTemps;
      default:
        return [];
    }
  }

  // ── Smart-default methods ────────────────────────────────────────────

  /**
   * Product → habitual route ("flower"|"oil"|null).
   * Delegates to trackerDerive when available, otherwise reads metadata.
   * @param {string} product
   * @returns {("flower"|"oil"|null)}
   */
  productRoute(product) {
    if (this._trackerDerive && this._trackerDerive.cannabisProductRoute) {
      return this._trackerDerive.cannabisProductRoute(product);
    }
    return mapLookup(this._cannabisMetadata().productRoute, product);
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
    return mapLookup(this._cannabisMetadata().productDevice, product);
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
    return mapLookup(this._cannabisMetadata().productSessionRole, product);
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
    return mapLookup(this._cannabisMetadata().deviceTemp, device);
  }

  /**
   * Route + product + device → puck default grams (flower only).
   * Returns the device's full-puck weight when metadata marks the product as auto-puck.
   * @param {string} route
   * @param {string} product
   * @param {string} device
   * @returns {number|string} Puck grams or empty string
   */
  puckDefaultG(route, product, device) {
    if (route !== 'flower') return '';
    const meta = this._cannabisMetadata();
    const autoPuckProducts = Array.isArray(meta.autoPuckProducts) ? meta.autoPuckProducts : [];
    if (!autoPuckProducts.includes(product)) return '';
    const value = mapLookup(meta.puckDefaultG, device);
    return typeof value === 'number' || typeof value === 'string' ? value : '';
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
    const opts = this.doseIntents;
    const display = opts.map((opt) => DOSE_INTENT_LABELS[opt] || opt);
    const value = await suggester(
      opts,
      display,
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
    const list = this.tempOptions(device);
    if (list.length) {
      const fronted = withDefaultFirst(list, this.deviceTemp(device));
      const prompt = device === 'PAX Mini'
        ? 'PAX mode?'
        : device === 'S&B Craft+'
          ? 'Craft+ preset?'
          : device === 'S&B Crafty'
            ? 'Crafty level?'
            : 'Temp?';
      const value = await suggester(fronted, fronted, prompt);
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
