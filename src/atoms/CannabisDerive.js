import { PARAMS } from "../constants/params.js";
import { derivePrescriptionProducts } from "../personal/settings.js";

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

function pagesByTag(dv, sourceTag) {
  if (!dv || !sourceTag || typeof dv.pages !== 'function') return [];
  const tag = String(sourceTag).startsWith('#') ? String(sourceTag) : `#${sourceTag}`;
  try {
    const result = dv.pages(tag);
    return result ? Array.from(result) : [];
  } catch (_) {
    return [];
  }
}

function resolvePageDateISO(pageDateISO, page) {
  if (typeof pageDateISO !== 'function') return null;
  try {
    return pageDateISO(page);
  } catch (_) {
    return null;
  }
}

function normalizeProductName(raw) {
  return raw === null || raw === undefined ? '' : String(raw).trim();
}

function normalizePrescriptionOrderStatus(raw) {
  if (typeof raw !== 'string') return 'delivered';
  const lower = raw.toLowerCase().trim();
  if (!lower) return 'delivered';
  if (['ordered', 'pending'].includes(lower)) return 'ordered';
  if (['delivered', 'received', 'current'].includes(lower)) return 'delivered';
  if (['depleted', 'empty', 'used', 'finished'].includes(lower)) return 'depleted';
  if (['cancelled', 'canceled'].includes(lower)) return 'cancelled';
  return 'delivered';
}

function normalizePrescriptionOrderUnit(raw) {
  const unit = raw === null || raw === undefined ? '' : String(raw).trim().toLowerCase();
  return unit === 'ml' ? 'ml' : unit === 'g' ? 'g' : '';
}

function numericValue(raw) {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
}

function prescriptionOrderDate(page) {
  return normalizeProductName(page?.received_date) || normalizeProductName(page?.order_date) || '';
}

function createUnitStockState() {
  return {
    ordered: 0,
    latestDate: '',
    latestStatus: '',
    latestRelevantDate: '',
    latestRelevantAmountLeft: null,
    latestRelevantStatus: '',
    hasRelevantRecord: false,
  };
}

function createProductStockState() {
  return {
    g: createUnitStockState(),
    ml: createUnitStockState(),
  };
}

export function normalizeSessionRole(raw) {
  if (typeof raw !== 'string') return '';
  const lower = raw.toLowerCase().trim();
  if (['fresh', 'standalone', 'top-up', 're-vape'].includes(lower)) return lower;
  return '';
}

export function normalizeDoseIntent(raw) {
  if (typeof raw !== 'string') return '';
  const lower = raw.toLowerCase().trim();
  if (['restorative', 'maintenance', 'acute', 'exploratory'].includes(lower)) return lower;
  return '';
}

export function isLoadBearingIntent(intent) {
  return intent !== 'maintenance' && intent !== 'restorative';
}

export class CannabisDerive {
  constructor(opts = {}) {
    this._fileClassReader = opts.fileClassReader || null;
    this._pageDateISO = typeof opts.pageDateISO === 'function' ? opts.pageDateISO : null;
    this._cannabisMeta = null;
  }

  _cannabisMetadata() {
    if (this._cannabisMeta) return this._cannabisMeta;
    if (!this._fileClassReader || typeof this._fileClassReader.tracker !== 'function') {
      this._cannabisMeta = {};
      return this._cannabisMeta;
    }
    this._cannabisMeta = cannabisMetaFromTracker(this._fileClassReader.tracker('Cannabis Dose Log'));
    return this._cannabisMeta;
  }

  _productOptions() {
    if (!this._fileClassReader || typeof this._fileClassReader.options !== 'function') return [];
    const opts = this._fileClassReader.options('Cannabis Dose Log', 'product');
    if (opts.length) return opts;
    // Vault-derived fallback: scan prescription order notes for dosing options
    const fs = this._fileClassReader._fs;
    if (fs) return derivePrescriptionProducts(fs);
    return [];
  }
  _productMetadata(dv, productName) {
    if (!dv || typeof dv.pages !== 'function' || !productName) return {};
    const pages = dv.pages('#class/cannabis-product');
    if (!pages) return {};
    for (const page of Array.from(pages)) {
      const name = page.file?.name;
      if (!name) continue;
      const cleanName = typeof name === 'string' ? name.replace(/\.md$/i, '') : String(name);
      if (cleanName === productName) {
        return {
          type: page.type,
          strain: page.strain,
          thc: page.thc,
          cbd: page.cbd,
          cbg: page.cbg,
          producer: page.producer,
          legacy_route_product_route: page.legacy_route_product_route,
          stock_override_g: (page.file?.frontmatter && typeof page.file.frontmatter === 'object' && 'stock_override_g' in page.file.frontmatter)
            ? page.stock_override_g : undefined,
          stock_override_ml: (page.file?.frontmatter && typeof page.file.frontmatter === 'object' && 'stock_override_ml' in page.file.frontmatter)
            ? page.stock_override_ml : undefined,
          stock_override_date: (page.file?.frontmatter && typeof page.file.frontmatter === 'object' && 'stock_override_date' in page.file.frontmatter)
            ? page.stock_override_date : undefined,
        };
      }
    }
    return {};
  }



  get CANNABIS_PRESCRIPTION() {
    const meta = this._cannabisMetadata();
    const explicit = Array.isArray(meta.prescription) ? meta.prescription
      : (Array.isArray(meta.prescriptionProducts) ? meta.prescriptionProducts : []);
    const valuesList = this._productOptions();

    // If no valuesList available (no FileClassReader), fall back to explicit only
    if (!valuesList.length) return explicit;

    // Build override lookup from explicit prescription
    const overrideByProduct = new Map();
    for (const entry of explicit) {
      if (entry && entry.product) overrideByProduct.set(entry.product, entry);
    }

    // Merge: valuesList products with defaults, overridden by explicit entries
    const merged = [];
    const seen = new Set();
    for (const product of valuesList) {
      seen.add(product);
      const override = overrideByProduct.get(product);
      if (override) {
        merged.push(override);
      } else {
        const route = this.cannabisProductRoute(product);
        merged.push({
          product,
          type: route === 'oil' ? 'oil' : 'flower',
          status: 'active',
        });
      }
    }

    // Include any explicit entries not in valuesList (graceful migration)
    for (const entry of explicit) {
      if (entry && entry.product && !seen.has(entry.product)) {
        merged.push(entry);
      }
    }

    return merged;
  }

  normalizeSessionRole(raw) {
    return normalizeSessionRole(raw);
  }

  normalizeDoseIntent(raw) {
    return normalizeDoseIntent(raw);
  }

  isLoadBearingIntent(intent) {
    return isLoadBearingIntent(intent);
  }

  cannabisCapContribution(page) {
    if (!page) return 0;
    if (page.route !== 'flower') return 0;
    if (typeof page.amount_g !== 'number' || !Number.isFinite(page.amount_g)) return 0;

    const roleRaw = page.session_role;
    const role = typeof roleRaw === 'string' ? roleRaw.trim().toLowerCase() : '';
    if (role === 're-vape' || role === 'top-up') return 0;
    return page.amount_g;
  }

  cannabisDailyLoadByDate(pages, pageDateISO = this._pageDateISO) {
    const out = new Map();
    for (const page of Array.isArray(pages) ? pages : []) {
      const day = resolvePageDateISO(pageDateISO, page);
      if (!day) continue;
      if (!out.has(day)) {
        out.set(day, {
          grams: 0,
          sessions: 0,
          entries: 0,
          loadBearingGrams: 0,
          byIntent: { restorative: 0, maintenance: 0, acute: 0, exploratory: 0, unset: 0 },
        });
      }
      const entry = out.get(day);
      entry.entries += 1;

      const role = normalizeSessionRole(page.session_role);
      const intent = normalizeDoseIntent(page.dose_intent);
      const intentKey = intent || 'unset';
      entry.byIntent[intentKey] = (entry.byIntent[intentKey] || 0) + 1;

      const contributesGrams = role === 'fresh' || role === 'standalone' || role === '';
      if (contributesGrams) {
        if (typeof page.amount_g === 'number') {
          entry.grams += page.amount_g;
          if (isLoadBearingIntent(intent)) entry.loadBearingGrams += page.amount_g;
        }
        entry.sessions += 1;
      }
    }
    return out;
  }

  cannabisOrderedByProduct(dv) {
    const out = new Map();
    for (const page of pagesByTag(dv, 'type/prescription-order')) {
      const product = normalizeProductName(page && page.product);
      if (!product) continue;

      const amount = numericValue(page.amount);
      if (amount === null) continue;

      const unit = normalizePrescriptionOrderUnit(page.unit);
      if (!unit) continue;

      const status = normalizePrescriptionOrderStatus(page.status);
      if (status !== 'delivered') continue;

      if (!out.has(product)) out.set(product, { g: 0, ml: 0 });
      const rec = out.get(product);
      rec[unit] += amount;
    }
    return out;
  }

  _cannabisPrescriptionStockByProduct(dv) {
    const out = new Map();
    for (const page of pagesByTag(dv, 'type/prescription-order')) {
      const product = normalizeProductName(page && page.product);
      if (!product) continue;

      const amount = numericValue(page.amount);
      if (amount === null) continue;

      const unit = normalizePrescriptionOrderUnit(page.unit);
      if (!unit) continue;

      const status = normalizePrescriptionOrderStatus(page.status);
      if (!out.has(product)) out.set(product, createProductStockState());
      const rec = out.get(product);
      const unitState = rec[unit];

      const recordDate = prescriptionOrderDate(page);
      if (recordDate && recordDate >= unitState.latestDate) {
        unitState.latestDate = recordDate;
        unitState.latestStatus = status;
      }

      if (status === 'delivered') {
        unitState.hasRelevantRecord = true;
        unitState.ordered += amount;

        if (recordDate && recordDate >= unitState.latestRelevantDate) {
          unitState.latestRelevantDate = recordDate;
          unitState.latestRelevantAmountLeft = numericValue(page.amount_left);
          unitState.latestRelevantStatus = status;
        }
      }
    }

    for (const rec of out.values()) {
      for (const unit of [rec.g, rec.ml]) {
        if (!unit.latestRelevantStatus && unit.latestStatus) {
          unit.latestRelevantStatus = unit.latestStatus;
          unit.latestRelevantDate = unit.latestDate;
        }
      }
    }

    return out;
  }

  cannabisConsumedByProduct(dv) {
    const out = new Map();
    for (const page of pagesByTag(dv, 'type/cannabis-dose-log')) {
      const product = page && page.product !== null && page.product !== undefined ? String(page.product).trim() : '';
      if (!product) continue;
      if (!out.has(product)) out.set(product, { g: 0, ml: 0 });
      const rec = out.get(product);
      rec.g += this.cannabisCapContribution(page);
      if (page.route === 'oil') {
        const ml = typeof page.amount_ml === 'number' && Number.isFinite(page.amount_ml) ? page.amount_ml : null;
        if (ml !== null) rec.ml += ml;
      }
    }
    return out;
  }

  cannabisDailyBurnByProduct(dv, todayISO, windowDays) {
    const days = Number.isFinite(windowDays) && windowDays > 0 ? windowDays : PARAMS.INVENTORY_BURN_WINDOW_DAYS;
    const out = new Map();
    const endMs = Date.parse(`${todayISO}T00:00:00`);
    if (!Number.isFinite(endMs) || days <= 0) return out;
    const startMs = endMs - (days - 1) * 86400000;
    for (const page of pagesByTag(dv, 'type/cannabis-dose-log')) {
      const day = resolvePageDateISO(this._pageDateISO, page);
      if (!day) continue;
      const ms = Date.parse(`${day}T00:00:00`);
      if (!Number.isFinite(ms) || ms < startMs || ms > endMs) continue;
      const product = page && page.product !== null && page.product !== undefined ? String(page.product).trim() : '';
      if (!product) continue;
      if (!out.has(product)) out.set(product, { gPerDay: 0, mlPerDay: 0 });
      const rec = out.get(product);
      rec.gPerDay += this.cannabisCapContribution(page);
      if (page.route === 'oil') {
        const ml = typeof page.amount_ml === 'number' && Number.isFinite(page.amount_ml) ? page.amount_ml : null;
        if (ml !== null) rec.mlPerDay += ml;
      }
    }
    for (const rec of out.values()) {
      rec.gPerDay = rec.gPerDay / days;
      rec.mlPerDay = rec.mlPerDay / days;
    }
    return out;
  }

  cannabisRemainingByProduct(dv, todayISO) {
    const consumed = this.cannabisConsumedByProduct(dv);
    const burn = this.cannabisDailyBurnByProduct(dv, todayISO);
    const stockByProduct = this._cannabisPrescriptionStockByProduct(dv);
    const out = new Map();
    for (const rx of this.CANNABIS_PRESCRIPTION) {
      const product = rx.product;
      const stock = stockByProduct.get(product) || createProductStockState();
      const c = consumed.get(product) || { g: 0, ml: 0 };
      const b = burn.get(product) || { gPerDay: 0, mlPerDay: 0 };
      const isOil = rx.type === 'oil';
      const unit = isOil ? 'ml' : 'g';
      const orderedG = stock.g.ordered;
      const orderedMl = stock.ml.ordered;
      const derivedRemainingG = orderedG - c.g;
      const derivedRemainingMl = orderedMl - c.ml;
      const manualRemainingG = stock.g.latestRelevantAmountLeft;
      const manualRemainingMl = stock.ml.latestRelevantAmountLeft;
      const remainingG = manualRemainingG === null ? derivedRemainingG : manualRemainingG;
      const remainingMl = manualRemainingMl === null ? derivedRemainingMl : manualRemainingMl;
      const remaining = isOil ? remainingMl : remainingG;
      const derivedRemaining = isOil ? derivedRemainingMl : derivedRemainingG;
      const amountLeft = isOil ? manualRemainingMl : manualRemainingG;
      const stockSource = amountLeft === null ? 'derived' : 'manual';
      const latestRelevantDate = isOil ? stock.ml.latestRelevantDate : stock.g.latestRelevantDate;
      const latestRelevantStatus = isOil ? stock.ml.latestRelevantStatus : stock.g.latestRelevantStatus;
      const dailyBurn = isOil ? b.mlPerDay : b.gPerDay;
      const floor = isOil ? PARAMS.INVENTORY_FLOOR_OIL_ML : PARAMS.INVENTORY_FLOOR_FLOWER_G;
      const hasOrders = orderedG > 0 || orderedMl > 0;
      let daysCover;
      if (!(dailyBurn > 0)) daysCover = Infinity;
      else if (remaining <= 0) daysCover = 0;
      else daysCover = remaining / dailyBurn;
      const reorder = rx.status === 'active' && hasOrders && (remaining <= floor || daysCover < PARAMS.INVENTORY_DAYS_COVER_MIN);

      out.set(product, {
        type: rx.type,
        unit,
        status: rx.status,
        orderLifecycleStatus: latestRelevantStatus,
        ordered: hasOrders,
        orderedG,
        consumedG: c.g,
        derivedRemainingG,
        remainingG,
        orderedMl,
        consumedMl: c.ml,
        derivedRemainingMl,
        remainingMl,
        remaining,
        currentStock: remaining,
        derivedRemaining,
        amountLeft,
        stockSource,
        latestRelevantDate,
        latestRelevantStatus,
        floor,
        dailyBurn,
        daysCover,
        reorder,
        physicalVarianceG: PARAMS.INVENTORY_PHYSICAL_VARIANCE_G,
        productType: rx.type,
        productStrain: null,
        productThc: null,
        productCbd: null,
        productCbg: null,
        productProducer: null,
        stockOverrideG: null,
        stockOverrideMl: null,
      });
    }

    // Enrich with product note metadata (#class/cannabis-product)
    for (const [productName, snapshot] of out) {
      if (productName === 'ABV (re-vape)' || productName === 'other') continue;
      const meta = this._productMetadata(dv, productName);
      if (meta && Object.keys(meta).length > 0) {
        snapshot.productStrain = meta.strain || null;
        snapshot.productThc = meta.thc ?? null;
        snapshot.productCbd = meta.cbd ?? null;
        snapshot.productCbg = meta.cbg ?? null;
        snapshot.productProducer = meta.producer || null;

        // Stock override from product note — highest priority
        const og = meta.stock_override_g;
        const om = meta.stock_override_ml;
        const overrideDate = meta.stock_override_date;
        if (og != null && Number.isFinite(og)) {
          snapshot.stockOverrideG = og;
          snapshot.stockSource = 'override';
          if (snapshot.unit === 'g') {
            snapshot.remainingG = og;
            snapshot.remaining = og;
            snapshot.amountLeft = og;
          }
        }
        if (om != null && Number.isFinite(om)) {
          snapshot.stockOverrideMl = om;
          snapshot.stockSource = 'override';
          if (snapshot.unit === 'ml') {
            snapshot.remainingMl = om;
            snapshot.remaining = om;
            snapshot.amountLeft = om;
          }
        }

        // Date-stamped override: deduct only doses after the override date
        // This acts as a physical stock correction — resets the baseline then
        // tracks subsequent consumption from that point onward.
        if ((og != null && Number.isFinite(og) || om != null && Number.isFinite(om)) && overrideDate && typeof overrideDate === 'string') {
          const isOil = snapshot.type === 'oil';
          const overrideVal = isOil ? om : og;
          let consumedSince = 0;
          for (const page of pagesByTag(dv, 'type/cannabis-dose-log')) {
            const doseProduct = page && page.product !== null && page.product !== undefined ? String(page.product).trim() : '';
            if (doseProduct !== productName) continue;
            const doseDate = resolvePageDateISO(this._pageDateISO, page);
            if (!doseDate || doseDate <= overrideDate) continue;
            if (isOil) {
              if (page.route === 'oil') {
                const ml = typeof page.amount_ml === 'number' && Number.isFinite(page.amount_ml) ? page.amount_ml : null;
                if (ml !== null) consumedSince += ml;
              }
            } else {
              consumedSince += this.cannabisCapContribution(page);
            }
          }
          const corrected = Math.max(0, overrideVal - consumedSince);
          if (isOil) {
            snapshot.remainingMl = corrected;
            snapshot.remaining = corrected;
            snapshot.amountLeft = corrected;
            snapshot.consumedMl = consumedSince;
          } else {
            snapshot.remainingG = corrected;
            snapshot.remaining = corrected;
            snapshot.amountLeft = corrected;
            snapshot.consumedG = consumedSince;
          }
          snapshot.stockSource = 'override';
          snapshot.stockOverrideDate = overrideDate;
        }
      }
    }

    return out;
  }

  cannabisAvailableProducts(dv) {
    const ordered = this.cannabisOrderedByProduct(dv);
    const products = [];
    for (const [product, rec] of ordered.entries()) {
      if (rec.g > 0 || rec.ml > 0) products.push(product);
    }
    return products.sort();
  }

  cannabisProductRoute(product) {
    return mapLookup(this._cannabisMetadata().productRoute, product);
  }

  cannabisProductDefaultDevice(product) {
    return mapLookup(this._cannabisMetadata().productDevice, product);
  }

  cannabisProductSessionRole(product) {
    return mapLookup(this._cannabisMetadata().productSessionRole, product);
  }

  cannabisDeviceTempDefault(device) {
    return mapLookup(this._cannabisMetadata().deviceTemp, device);
  }
}
