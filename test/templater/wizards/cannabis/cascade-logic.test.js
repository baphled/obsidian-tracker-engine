// @ts-check
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CannabisCascade } from '../../../../src/templater/wizards/cannabis/cascade-logic.js';

// ── Test factories ──────────────────────────────────────────────────────

/**
 * Creates a suggester mock that resolves to a given value.
 * @param {*} value - Value to return from suggester
 * @returns {Function}
 */
function mockSuggester(value) {
  return vi.fn().mockResolvedValue(value);
}

/**
 * Creates a prompter mock that resolves to a given value (free-text).
 * @param {string} value
 * @returns {Function}
 */
function mockPrompter(value) {
  return vi.fn().mockResolvedValue(value);
}

/**
 * Creates a mock FileClassReader that returns given options per field.
 * @param {Object<string, string[]>} fieldOptions
 * @returns {Object}
 */
function mockFileClassReader(fieldOptions = {}) {
  const defaults = {
    product: ['SOMAÍ T10:C10', 'Blackberry CBG', 'Tangerine Boost', 'Apple Gelato', 'ABV (re-vape)', 'other'],
    device: ['PAX Mini', 'S&B Craft+', 'S&B Crafty', 'S&B Volcano', 'sublingual'],
    route: ['flower', 'oil'],
    dose_intent: ['restorative', 'maintenance', 'acute', 'exploratory'],
    session_role: ['standalone', 'fresh', 'top-up', 're-vape'],
    pax_mode: ['Purple ~182°C', 'Green ~193°C', 'Yellow ~204°C', 'Red ~215°C'],
    craft_temp: ['175°C', '195°C', '205°C', '220°C'],
    crafty_temp: ['180°C — basic', '195°C — booster', '210°C — super-boost'],
  };
  const options = { ...defaults, ...fieldOptions };
  return {
    options: vi.fn((fc, field) => options[field] || []),
    tracker: vi.fn(() => ({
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
    })),
  };
}

function createCascade(deps = {}) {
  return new CannabisCascade({
    fileClassReader: mockFileClassReader(),
    ...deps,
  });
}

/**
 * Creates a mock TrackerDerive with cannabis methods.
 * @param {Object} overrides - Method overrides
 * @returns {Object}
 */
function mockTrackerDerive(overrides = {}) {
  return {
    cannabisProductRoute: vi.fn(overrides.cannabisProductRoute),
    cannabisProductDefaultDevice: vi.fn(overrides.cannabisProductDefaultDevice),
    cannabisProductSessionRole: vi.fn(overrides.cannabisProductSessionRole),
    cannabisDeviceTempDefault: vi.fn(overrides.cannabisDeviceTempDefault),
  };
}

// ── Smart-default methods (no deps) ───────────────────────────────────────

describe('CannabisCascade — smart defaults (no deps)', () => {
  let cascade;

  beforeEach(() => {
    cascade = new CannabisCascade({ fileClassReader: mockFileClassReader() });
  });

  describe('productRoute', () => {
    it('returns "oil" for SOMAÍ T10:C10', () => {
      expect(cascade.productRoute('SOMAÍ T10:C10')).toBe('oil');
    });

    it('returns "flower" for Blackberry CBG', () => {
      expect(cascade.productRoute('Blackberry CBG')).toBe('flower');
    });

    it('returns "flower" for Tangerine Boost', () => {
      expect(cascade.productRoute('Tangerine Boost')).toBe('flower');
    });

    it('returns "flower" for Apple Gelato', () => {
      expect(cascade.productRoute('Apple Gelato')).toBe('flower');
    });

    it('returns "flower" for ABV (re-vape)', () => {
      expect(cascade.productRoute('ABV (re-vape)')).toBe('flower');
    });

    it('returns null for unknown product', () => {
      expect(cascade.productRoute('unknown')).toBeNull();
    });

    it('returns null for empty string', () => {
      expect(cascade.productRoute('')).toBeNull();
    });

    it('returns null for null', () => {
      expect(cascade.productRoute(null)).toBeNull();
    });
  });

  describe('productDevice', () => {
    it('returns "sublingual" for SOMAÍ T10:C10', () => {
      expect(cascade.productDevice('SOMAÍ T10:C10')).toBe('sublingual');
    });

    it('returns "PAX Mini" for Blackberry CBG', () => {
      expect(cascade.productDevice('Blackberry CBG')).toBe('PAX Mini');
    });

    it('returns "PAX Mini" for Tangerine Boost', () => {
      expect(cascade.productDevice('Tangerine Boost')).toBe('PAX Mini');
    });

    it('returns "S&B Craft+" for ABV (re-vape)', () => {
      expect(cascade.productDevice('ABV (re-vape)')).toBe('S&B Craft+');
    });

    it('returns null for Apple Gelato (intentionally absent)', () => {
      expect(cascade.productDevice('Apple Gelato')).toBeNull();
    });

    it('returns null for unknown product', () => {
      expect(cascade.productDevice('unknown')).toBeNull();
    });
  });

  describe('productRole', () => {
    it('returns "re-vape" for ABV (re-vape)', () => {
      expect(cascade.productRole('ABV (re-vape)')).toBe('re-vape');
    });

    it('returns null for other products', () => {
      expect(cascade.productRole('Blackberry CBG')).toBeNull();
      expect(cascade.productRole('SOMAÍ T10:C10')).toBeNull();
    });

    it('returns null for empty string', () => {
      expect(cascade.productRole('')).toBeNull();
    });
  });

  describe('deviceTemp', () => {
    it('returns "Green ~193°C" for PAX Mini', () => {
      expect(cascade.deviceTemp('PAX Mini')).toBe('Green ~193°C');
    });

    it('returns "175°C" for S&B Craft+', () => {
      expect(cascade.deviceTemp('S&B Craft+')).toBe('175°C');
    });

    it('returns "180°C — basic" for S&B Crafty', () => {
      expect(cascade.deviceTemp('S&B Crafty')).toBe('180°C — basic');
    });

    it('returns null for Volcano (free-text, no default)', () => {
      expect(cascade.deviceTemp('S&B Volcano')).toBeNull();
    });

    it('returns null for unknown device', () => {
      expect(cascade.deviceTemp('unknown')).toBeNull();
    });
  });

  describe('puckDefaultG', () => {
    it('returns 0.15 for PAX Mini when flower route', () => {
      expect(cascade.puckDefaultG('flower', 'Blackberry CBG', 'PAX Mini')).toBe(0.15);
    });

    it('returns empty string for non-auto-puck product', () => {
      expect(cascade.puckDefaultG('flower', 'Apple Gelato', 'PAX Mini')).toBe('');
    });

    it('returns empty string for oil route', () => {
      expect(cascade.puckDefaultG('oil', 'Blackberry CBG', 'PAX Mini')).toBe('');
    });

    it('returns empty string for unknown device', () => {
      expect(cascade.puckDefaultG('flower', 'Blackberry CBG', 'Volcano')).toBe('');
    });
  });
});

// ── Smart-default methods (with trackerDerive) ───────────────────────────

describe('CannabisCascade — smart defaults (with trackerDerive)', () => {
  it('delegates productRoute to trackerDerive', () => {
    const derive = mockTrackerDerive({
      cannabisProductRoute: () => 'delegated-oil',
    });
    const cascade = new CannabisCascade({ trackerDerive: derive });
    expect(cascade.productRoute('SOMAÍ T10:C10')).toBe('delegated-oil');
    expect(derive.cannabisProductRoute).toHaveBeenCalledWith('SOMAÍ T10:C10');
  });

  it('delegates productDevice to trackerDerive', () => {
    const derive = mockTrackerDerive({
      cannabisProductDefaultDevice: () => 'delegated-device',
    });
    const cascade = new CannabisCascade({ trackerDerive: derive });
    expect(cascade.productDevice('Blackberry CBG')).toBe('delegated-device');
    expect(derive.cannabisProductDefaultDevice).toHaveBeenCalledWith('Blackberry CBG');
  });

  it('delegates productRole to trackerDerive', () => {
    const derive = mockTrackerDerive({
      cannabisProductSessionRole: () => 'delegated-role',
    });
    const cascade = new CannabisCascade({ trackerDerive: derive });
    expect(cascade.productRole('ABV (re-vape)')).toBe('delegated-role');
  });

  it('delegates deviceTemp to trackerDerive', () => {
    const derive = mockTrackerDerive({
      cannabisDeviceTempDefault: () => 'delegated-temp',
    });
    const cascade = new CannabisCascade({ trackerDerive: derive });
    expect(cascade.deviceTemp('PAX Mini')).toBe('delegated-temp');
  });
});

// ── Wizard prompt methods ────────────────────────────────────────────────

describe('CannabisCascade — pickProduct', () => {
  it('returns selected product from suggester', async () => {
    const suggester = mockSuggester('Blackberry CBG');
    const cascade = createCascade();
    expect(await cascade.pickProduct(suggester)).toBe('Blackberry CBG');
    expect(suggester).toHaveBeenCalledTimes(1);
  });

  it('returns blank string when suggester is cancelled', async () => {
    const suggester = mockSuggester(null);
    const cascade = createCascade();
    expect(await cascade.pickProduct(suggester)).toBe('');
  });
});

describe('CannabisCascade — pickDevice', () => {
  it('returns selected device with smart default fronted', async () => {
    const suggester = mockSuggester('PAX Mini');
    const cascade = createCascade();
    const result = await cascade.pickDevice('Blackberry CBG', suggester);
    expect(result).toBe('PAX Mini');
  });

  it('passes withDefaultFirst items to suggester for Blackberry CBG', async () => {
    const suggester = mockSuggester('PAX Mini');
    const cascade = createCascade();
    await cascade.pickDevice('Blackberry CBG', suggester);
    const calledItems = suggester.mock.calls[0][0];
    expect(calledItems[0]).toBe('PAX Mini'); // fronted
  });

  it('returns blank when cancelled', async () => {
    const suggester = mockSuggester(null);
    const cascade = createCascade();
    expect(await cascade.pickDevice('Blackberry CBG', suggester)).toBe('');
  });
});

describe('CannabisCascade — pickRoute', () => {
  it('returns route directly when derivable from product (no prompt)', async () => {
    const suggester = mockSuggester('should not be called');
    const cascade = createCascade();
    expect(await cascade.pickRoute('SOMAÍ T10:C10', suggester)).toBe('oil');
    expect(suggester).not.toHaveBeenCalled();
  });

  it('prompts when product has no route opinion', async () => {
    const suggester = mockSuggester('flower');
    const cascade = createCascade();
    expect(await cascade.pickRoute('other', suggester)).toBe('flower');
    expect(suggester).toHaveBeenCalledTimes(1);
  });
});

describe('CannabisCascade — pickAmount', () => {
  it('returns amount from prompter', async () => {
    const prompter = mockPrompter('0.25');
    const cascade = createCascade();
    expect(await cascade.pickAmount(prompter)).toBe('0.25');
  });

  it('returns blank when prompter is cancelled', async () => {
    const prompter = mockPrompter(null);
    const cascade = createCascade();
    expect(await cascade.pickAmount(prompter)).toBe('');
  });
});

describe('CannabisCascade — pickTemp', () => {
  it('returns PAX mode from suggester with default fronted', async () => {
    const suggester = mockSuggester('Green ~193°C');
    const cascade = createCascade();
    const result = await cascade.pickTemp('PAX Mini', suggester);
    expect(result).toBe('Green ~193°C');
    const calledItems = suggester.mock.calls[0][0];
    expect(calledItems[0]).toBe('Green ~193°C');
  });

  it('returns Craft+ temp from suggester with default fronted', async () => {
    const suggester = mockSuggester('175°C');
    const cascade = createCascade();
    const result = await cascade.pickTemp('S&B Craft+', suggester);
    expect(result).toBe('175°C');
    const calledItems = suggester.mock.calls[0][0];
    expect(calledItems[0]).toBe('175°C');
  });

  it('returns Crafty temp from suggester with default fronted', async () => {
    const suggester = mockSuggester('180°C — basic');
    const cascade = createCascade();
    const result = await cascade.pickTemp('S&B Crafty', suggester);
    expect(result).toBe('180°C — basic');
    const calledItems = suggester.mock.calls[0][0];
    expect(calledItems[0]).toBe('180°C — basic');
  });

  it('uses metadata-backed suggester options for Volcano when defined', async () => {
    const suggester = mockSuggester('190°C');
    const cascade = createCascade();
    const result = await cascade.pickTemp('S&B Volcano', suggester);
    expect(result).toBe('190°C');
    const calledItems = suggester.mock.calls[0][0];
    expect(calledItems).toContain('190°C');
  });

  it('returns blank string for unknown device', async () => {
    const suggester = mockSuggester(null);
    const cascade = createCascade();
    expect(await cascade.pickTemp('unknown', suggester)).toBe('');
  });
});

describe('CannabisCascade — pickDraws', () => {
  it('returns draws from prompter for flower route', async () => {
    const prompter = mockPrompter('5');
    const cascade = createCascade();
    expect(await cascade.pickDraws('flower', prompter)).toBe('5');
  });

  it('skips prompt for oil route and returns empty string', async () => {
    const prompter = mockPrompter('should not be called');
    const cascade = createCascade();
    expect(await cascade.pickDraws('oil', prompter)).toBe('');
    expect(prompter).not.toHaveBeenCalled();
  });

  it('returns blank when prompter is cancelled', async () => {
    const prompter = mockPrompter(null);
    const cascade = createCascade();
    expect(await cascade.pickDraws('flower', prompter)).toBe('');
  });

  it('returns blank for non-numeric input', async () => {
    const prompter = mockPrompter('abc');
    const cascade = createCascade();
    expect(await cascade.pickDraws('flower', prompter)).toBe('');
  });
});

// ── Option sourcing via FileClassReader ──────────────────────────────────

describe('CannabisCascade — option sourcing with FileClassReader', () => {
  it('uses FileClassReader options when available', async () => {
    const reader = mockFileClassReader({
      product: ['Custom Product A', 'Custom Product B'],
    });
    const suggester = mockSuggester('Custom Product A');
    const cascade = new CannabisCascade({ fileClassReader: reader });
    const result = await cascade.pickProduct(suggester);
    expect(result).toBe('Custom Product A');
    // Verify FileClassReader was consulted
    expect(reader.options).toHaveBeenCalledWith('Cannabis Dose Log', 'product');
  });

  it('uses FileClassReader route options when available', () => {
    const reader = mockFileClassReader({
      route: ['edible', 'flower', 'oil'],
    });
    const cascade = new CannabisCascade({ fileClassReader: reader });

    expect(cascade.routes).toEqual(['edible', 'flower', 'oil']);
    expect(reader.options).toHaveBeenCalledWith('Cannabis Dose Log', 'route');
  });

  it('passes an empty product list through when FileClassReader returns empty', async () => {
    const reader = mockFileClassReader({ product: [] });
    const suggester = mockSuggester('Blackberry CBG');
    const cascade = new CannabisCascade({ fileClassReader: reader });
    const result = await cascade.pickProduct(suggester);
    expect(result).toBe('Blackberry CBG');
    expect(suggester.mock.calls[0][0]).toEqual([]);
  });
});

// ── pickDoseIntent (Chunk B) ──────────────────────────────────────────────

describe('CannabisCascade — pickDoseIntent', () => {
  it('W1: wizard includes a dose_intent step (pickDoseIntent method exists)', () => {
    const cascade = createCascade();
    expect(typeof cascade.pickDoseIntent).toBe('function');
  });

  it('W2: returns "restorative" when restorative is selected', async () => {
    const suggester = mockSuggester('restorative');
    const cascade = createCascade();
    const result = await cascade.pickDoseIntent(suggester);
    expect(result).toBe('restorative');
    expect(suggester).toHaveBeenCalledTimes(1);
  });

  it('W3: returns "" when cancelled (backward-compat, nullable)', async () => {
    const suggester = mockSuggester(null);
    const cascade = createCascade();
    const result = await cascade.pickDoseIntent(suggester);
    expect(result).toBe('');
  });

  it('passes the four intent options with display labels to suggester', async () => {
    const suggester = mockSuggester('acute');
    const cascade = createCascade();
    await cascade.pickDoseIntent(suggester);
    const call = suggester.mock.calls[0];
    const items = call[0];
    const display = call[1];
    expect(items).toEqual(['restorative', 'maintenance', 'acute', 'exploratory']);
    expect(display).toHaveLength(4);
    expect(display[0]).toContain('Restorative');
    expect(display[2]).toContain('Acute');
  });
});

// ── Edge cases ──────────────────────────────────────────────────────────

describe('CannabisCascade — edge cases', () => {
  it('constructs with no deps (all defaults)', () => {
    const cascade = createCascade();
    expect(cascade).toBeDefined();
  });

  it('constructs with empty deps', () => {
    const cascade = new CannabisCascade({});
    expect(cascade).toBeDefined();
  });

  it('constructs with only fileClassReader', () => {
    const reader = mockFileClassReader();
    const cascade = new CannabisCascade({ fileClassReader: reader });
    expect(cascade).toBeDefined();
  });

  it('constructs with only trackerDerive', () => {
    const derive = mockTrackerDerive();
    const cascade = new CannabisCascade({ trackerDerive: derive });
    expect(cascade).toBeDefined();
  });
});

// ── Full cascade flow ───────────────────────────────────────────────────

describe('CannabisCascade — full cascade flow', () => {
  it('flows through all steps for Blackberry CBG on PAX Mini', async () => {
    const suggester = vi.fn()
      .mockResolvedValueOnce('Blackberry CBG')       // pickProduct
      .mockResolvedValueOnce('PAX Mini')             // pickDevice
      .mockResolvedValueOnce('Green ~193°C');        // pickTemp
    const prompter = vi.fn()
      .mockResolvedValueOnce('0.25')                 // pickAmount
      .mockResolvedValueOnce('3');                    // pickDraws

    const cascade = createCascade();

    const product = await cascade.pickProduct(suggester);
    const device = await cascade.pickDevice(product, suggester);
    // route derived automatically for Blackberry CBG
    const route = await cascade.pickRoute(product, suggester);
    const amount = await cascade.pickAmount(prompter);
    const temp = await cascade.pickTemp(device, suggester, prompter);
    const draws = await cascade.pickDraws(route, prompter);
    const role = cascade.productRole(product);

    expect(product).toBe('Blackberry CBG');
    expect(device).toBe('PAX Mini');
    expect(route).toBe('flower');
    expect(amount).toBe('0.25');
    expect(temp).toBe('Green ~193°C');
    expect(draws).toBe('3');
    expect(role).toBeNull();

    // route should NOT have been prompted (derived from product)
    // suggester called for: product, device, temp = 3 times
    expect(suggester).toHaveBeenCalledTimes(3);
  });

  it('flows through all steps for SOMAÍ T10:C10 (oil)', async () => {
    const suggester = vi.fn()
      .mockResolvedValueOnce('SOMAÍ T10:C10')        // pickProduct
      .mockResolvedValueOnce('sublingual');           // pickDevice
    const prompter = vi.fn()
      .mockResolvedValueOnce('1.0');                  // pickAmount

    const cascade = createCascade();

    const product = await cascade.pickProduct(suggester);
    const device = await cascade.pickDevice(product, suggester);
    const route = await cascade.pickRoute(product, suggester);
    const amount = await cascade.pickAmount(prompter);
    const temp = await cascade.pickTemp(device, suggester, prompter);
    const draws = await cascade.pickDraws(route, prompter);

    expect(product).toBe('SOMAÍ T10:C10');
    expect(device).toBe('sublingual');
    expect(route).toBe('oil');
    expect(amount).toBe('1.0');
    expect(temp).toBe('');        // sublingual = no temp
    expect(draws).toBe('');      // oil = no draws
  });
});
