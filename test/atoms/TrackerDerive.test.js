// @ts-check
import { describe, it, expect, vi } from 'vitest';
import { TrackerDerive, sleepHoursFromPage } from '../../src/atoms/TrackerDerive.js';
import { normalizeSessionRole, normalizeDoseIntent, isLoadBearingIntent } from '../../src/atoms/TrackerDerive.js';

/**
 * Create a minimal Dataview mock.
 * @param {Array<Object>} pages - Mock page objects.
 * @returns {Object} Dataview-compatible mock.
 */
function mockDv(pages = []) {
  return {
    pages: vi.fn((tag) => ({
      values: pages,
      [Symbol.iterator]: function* () { yield* pages; },
    })),
  };
}

function mockCannabisFileClassReader() {
  return {
    tracker: () => ({
      cannabis: {
        prescription: [
          { product: 'Blackberry CBG', type: 'flower', status: 'active' },
          { product: 'Tangerine Boost', type: 'flower', status: 'active' },
          { product: 'SOMAÍ T10:C10', type: 'oil', status: 'active' },
          { product: 'Apple Gelato', type: 'flower', status: 'active' },
        ],
        productRoute: {
          'SOMAÍ T10:C10': 'oil',
          'Blackberry CBG': 'flower',
          'ABV (re-vape)': 'flower',
        },
        productDevice: {
          'Blackberry CBG': 'PAX Mini',
          'ABV (re-vape)': 'S&B Craft+',
        },
        productSessionRole: {
          'ABV (re-vape)': 're-vape',
        },
        deviceTemp: {
          'PAX Mini': 'Green ~193°C',
          'S&B Craft+': '175°C',
        },
      },
    }),
  };
}

describe('TrackerDerive', () => {
  const td = new TrackerDerive({ fileClassReader: mockCannabisFileClassReader() });

  it('can be instantiated', () => {
    expect(td).toBeInstanceOf(TrackerDerive);
  });

  it('dateMapAny returns empty Map for no pages', () => {
    const dv = mockDv([]);
    const result = td.dateMapAny(dv, 'type/foo');
    expect(result).toBeInstanceOf(Map);
    expect(result.size).toBe(0);
  });

  it('dateMapAny returns dates with entries', () => {
    const pages = [
      { file: { day: { toISODate: () => '2026-06-01' } } },
      { file: { day: { toISODate: () => '2026-06-02' } } },
    ];
    const dv = mockDv(pages);
    const result = td.dateMapAny(dv, 'type/foo');
    expect(result.get('2026-06-01')).toBe(true);
    expect(result.get('2026-06-02')).toBe(true);
    expect(result.size).toBe(2);
  });

  it('countByDate returns entry counts per date', () => {
    const pages = [
      { file: { day: { toISODate: () => '2026-06-01' } } },
      { file: { day: { toISODate: () => '2026-06-01' } } },
      { file: { day: { toISODate: () => '2026-06-02' } } },
    ];
    const dv = mockDv(pages);
    const result = td.countByDate(dv, 'type/foo');
    expect(result.get('2026-06-01')).toBe(2);
    expect(result.get('2026-06-02')).toBe(1);
  });

  it('projectMonthEnd computes projected monthly total', () => {
    const result = td.projectMonthEnd(15, '2026-06-07');
    expect(result).not.toBeNull();
    if (result) {
      expect(result.dayOfMonth).toBe(7);
      expect(result.daysInMonth).toBe(30);
      expect(result.projected).toBeCloseTo(64.29, 1);
    }
  });

  it('projectMonthEnd returns null for invalid inputs', () => {
    expect(td.projectMonthEnd(null, '2026-06-07')).toBeNull();
    expect(td.projectMonthEnd(15, 'not-a-date')).toBeNull();
  });

  it('cannabisCapContribution returns 0 for non-flower', () => {
    expect(td.cannabisCapContribution({ route: 'oil', amount_g: 5 })).toBe(0);
  });

  it('cannabisCapContribution returns amount for flower', () => {
    expect(td.cannabisCapContribution({ route: 'flower', amount_g: 0.3 })).toBe(0.3);
  });

  it('cannabisCapContribution returns 0 for re-vape', () => {
    expect(td.cannabisCapContribution({ route: 'flower', amount_g: 0.3, session_role: 're-vape' })).toBe(0);
  });

  it('cannabisCapContribution returns 0 for top-up regardless of amount_g', () => {
    // The fresh entry for this session is the single source of truth for the
    // gram load; counting the top-up would double-count.
    expect(td.cannabisCapContribution({ route: 'flower', amount_g: 0.3, session_role: 'top-up' })).toBe(0);
  });

  it('cannabisCapContribution returns amount_g unchanged for fresh role', () => {
    expect(td.cannabisCapContribution({ route: 'flower', amount_g: 0.3, session_role: 'fresh' })).toBe(0.3);
  });

  it('cannabisCapContribution returns amount_g for pre-migration entry (no session_role)', () => {
    // Backward-compat: entries without session_role must behave exactly as the
    // pre-migration inline sum did.
    expect(td.cannabisCapContribution({ route: 'flower', amount_g: 0.3 })).toBe(0.3);
  });

  it('delegates Cannabis methods to the injected CannabisDerive seam', () => {
    const seam = {
      cannabisCapContribution: vi.fn(() => 1.25),
      cannabisProductRoute: vi.fn(() => 'flower'),
    };
    const derived = new TrackerDerive({ cannabisDerive: seam });

    expect(derived.cannabisCapContribution({ route: 'flower', amount_g: 0.3 })).toBe(1.25);
    expect(seam.cannabisCapContribution).toHaveBeenCalledWith({ route: 'flower', amount_g: 0.3 });

    expect(derived.cannabisProductRoute('Blackberry CBG')).toBe('flower');
    expect(seam.cannabisProductRoute).toHaveBeenCalledWith('Blackberry CBG');
  });

  it('hydrationVolumeMlMap returns volume mappings', () => {
    const map = td.hydrationVolumeMlMap();
    expect(map.sip).toBe(50);
    expect(map.glass).toBe(250);
    expect(map.bottle).toBe(500);
  });

  it('returns ACTION_LOG_SPECS', () => {
    const specs = td.ACTION_LOG_SPECS;
    expect(Array.isArray(specs)).toBe(true);
    expect(specs.length).toBeGreaterThanOrEqual(8);
    const cannabis = specs.find(s => s.type === 'cannabis');
    expect(cannabis).toBeDefined();
    expect(cannabis?.icon).toBe('🌿');
  });

// ---- dateMapSum --------------------------------------------------------------

it('dateMapSum sums numeric field across pages', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, calories: 300 },
    { file: { day: { toISODate: () => '2026-06-01' } }, calories: 200 },
    { file: { day: { toISODate: () => '2026-06-02' } }, calories: 500 },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapSum(dv, 'type/food-log', 'calories');
  expect(result.get('2026-06-01')).toBe(500);
  expect(result.get('2026-06-02')).toBe(500);
});

it('dateMapSum ignores non-numeric values', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, calories: 'lots' },
    { file: { day: { toISODate: () => '2026-06-01' } }, calories: 100 },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapSum(dv, 'type/food-log', 'calories');
  expect(result.get('2026-06-01')).toBe(100);
});

// ---- dateMapAnyTrue ----------------------------------------------------------

it('dateMapAnyTrue returns true when any field is true', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, grounding: true },
    { file: { day: { toISODate: () => '2026-06-02' } }, grounding: false },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapAnyTrue(dv, 'type/self-care', ['grounding']);
  expect(result.get('2026-06-01')).toBe(true);
  expect(result.get('2026-06-02')).toBe(false);
});

it('dateMapAnyTrue handles multiple fields', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, breathing: false, stretching: true },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapAnyTrue(dv, 'type/self-care', ['breathing', 'stretching']);
  expect(result.get('2026-06-01')).toBe(true);
});

// ---- mergeAnyTrue ------------------------------------------------------------

it('mergeAnyTrue OR-merges across multiple sources', () => {
  const src1Pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, walk: true },
    { file: { day: { toISODate: () => '2026-06-02' } }, walk: false },
  ];
  const src2Pages = [
    { file: { day: { toISODate: () => '2026-06-02' } }, stretch: true },
    { file: { day: { toISODate: () => '2026-06-03' } }, stretch: false },
  ];
  const dv = {
    pages: vi.fn((tag) => {
      if (tag === '#type/movement') return { values: src1Pages, [Symbol.iterator]: function* () { yield* src1Pages; } };
      if (tag === '#type/flex') return { values: src2Pages, [Symbol.iterator]: function* () { yield* src2Pages; } };
      return { values: [], [Symbol.iterator]: function* () {} };
    }),
  };
  const result = td.mergeAnyTrue(dv, [
    ['type/movement', ['walk']],
    ['type/flex', ['stretch']],
  ]);
  expect(result.get('2026-06-01')).toBe(true);
  expect(result.get('2026-06-02')).toBe(true);
  expect(result.get('2026-06-03')).toBe(false);
});

// ---- dateMapNumber -----------------------------------------------------------

it('dateMapNumber aggregates with default "first"', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, hours: 7 },
    { file: { day: { toISODate: () => '2026-06-01' } }, hours: 8 },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapNumber(dv, 'type/sleep', 'hours');
  expect(result.get('2026-06-01')).toBe(7);
});

it('dateMapNumber aggregates with "max"', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, hours: 6 },
    { file: { day: { toISODate: () => '2026-06-01' } }, hours: 9 },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapNumber(dv, 'type/sleep', 'hours', 'max');
  expect(result.get('2026-06-01')).toBe(9);
});

it('dateMapNumber aggregates with "mean"', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, hours: 6 },
    { file: { day: { toISODate: () => '2026-06-01' } }, hours: 8 },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapNumber(dv, 'type/sleep', 'hours', 'mean');
  expect(result.get('2026-06-01')).toBe(7);
});

// ---- dateMapNumber: sleep fallback (bedtime → wake_time) ---------------------

it('dateMapNumber derives sleep hours from bedtime→wake_time when hours_slept absent', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, bedtime: '23:00', wake_time: '07:00' },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapNumber(dv, 'type/sleep', 'hours_slept');
  expect(result.get('2026-06-01')).toBe(8);
});

it('dateMapNumber sleep fallback handles midnight wrap', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, bedtime: '01:00', wake_time: '09:30' },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapNumber(dv, 'type/sleep', 'hours_slept');
  expect(result.get('2026-06-01')).toBe(8.5);
});

it('dateMapNumber prefers hours_slept when both exist', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, hours_slept: 7, bedtime: '23:00', wake_time: '05:00' },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapNumber(dv, 'type/sleep', 'hours_slept');
  expect(result.get('2026-06-01')).toBe(7);
});

it('dateMapNumber bounds derived sleep hours to 0.5–16h (below)', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, bedtime: '07:00', wake_time: '07:15' },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapNumber(dv, 'type/sleep', 'hours_slept');
  expect(result.has('2026-06-01')).toBe(false);
});

it('dateMapNumber bounds derived sleep hours to 0.5–16h (above)', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, bedtime: '18:00', wake_time: '13:00' },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapNumber(dv, 'type/sleep', 'hours_slept');
  expect(result.has('2026-06-01')).toBe(false);
});

it('dateMapNumber skips invalid bedtime/wake_time', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, bedtime: 'banana', wake_time: '07:00' },
    { file: { day: { toISODate: () => '2026-06-02' } }, bedtime: '23:00' },
    { file: { day: { toISODate: () => '2026-06-03' } }, wake_time: '07:00' },
    { file: { day: { toISODate: () => '2026-06-04' } }, bedtime: '25:00', wake_time: '07:00' },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapNumber(dv, 'type/sleep', 'hours_slept');
  expect(result.size).toBe(0);
});

it('dateMapNumber applies sleep fallback per-entry and still aggregates', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, bedtime: '23:00', wake_time: '05:00' }, // 6h
    { file: { day: { toISODate: () => '2026-06-01' } }, hours_slept: 4 }, // lower → min picks 4
  ];
  const dv = mockDv(pages);
  expect(td.dateMapNumber(dv, 'type/sleep', 'hours_slept', 'min').get('2026-06-01')).toBe(4);
  expect(td.dateMapNumber(dv, 'type/sleep', 'hours_slept', 'max').get('2026-06-01')).toBe(6);
});

it('dateMapNumber does NOT apply sleep fallback for other fields', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, bedtime: '23:00', wake_time: '07:00' },
  ];
  const dv = mockDv(pages);
  const result = td.dateMapNumber(dv, 'type/sleep', 'energy');
  expect(result.size).toBe(0);
});

// ---- dateMapThreshold --------------------------------------------------------

it('dateMapThreshold compares with default >=', () => {
  const map = new Map([['2026-06-01', 7], ['2026-06-02', 5]]);
  const result = td.dateMapThreshold(map, 6);
  expect(result.get('2026-06-01')).toBe(true);
  expect(result.get('2026-06-02')).toBe(false);
});

it('dateMapThreshold supports all comparison operators', () => {
  const map = new Map([['2026-06-01', 5]]);
  expect(td.dateMapThreshold(map, 5, '==').get('2026-06-01')).toBe(true);
  expect(td.dateMapThreshold(map, 5, '>').get('2026-06-01')).toBe(false);
  expect(td.dateMapThreshold(map, 5, '<=').get('2026-06-01')).toBe(true);
  expect(td.dateMapThreshold(map, 4, '>').get('2026-06-01')).toBe(true);
});

it('dateMapThreshold returns empty map for non-Map input', () => {
  const result = td.dateMapThreshold(null, 6);
  expect(result).toBeInstanceOf(Map);
  expect(result.size).toBe(0);
});

// ---- windowMeanFromMap -------------------------------------------------------

it('windowMeanFromMap computes mean over window', () => {
  const map = new Map([
    ['2026-06-01', 7], ['2026-06-02', 8], ['2026-06-03', 6],
    ['2026-06-10', 9],
  ]);
  const result = td.windowMeanFromMap(map, '2026-06-01', '2026-06-07');
  expect(result.avg).toBeCloseTo(7, 1);
  expect(result.n).toBe(3);
});

it('windowMeanFromMap returns null avg for empty window', () => {
  const map = new Map([['2026-06-01', 7]]);
  const result = td.windowMeanFromMap(map, '2026-06-10', '2026-06-15');
  expect(result.avg).toBeNull();
  expect(result.n).toBe(0);
});

it('windowMeanFromMap handles non-Map input', () => {
  const result = td.windowMeanFromMap(null, '2026-06-01', '2026-06-07');
  expect(result.avg).toBeNull();
  expect(result.n).toBe(0);
});

// ---- hydrationMlByDate -------------------------------------------------------

it('hydrationMlByDate sums volume labels to ml', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, volume: 'glass' },
    { file: { day: { toISODate: () => '2026-06-01' } }, volume: 'bottle' },
  ];
  const dv = mockDv(pages);
  const result = td.hydrationMlByDate(dv, 'type/hydration-log');
  expect(result.get('2026-06-01')).toBe(750);
});

it('hydrationMlByDate treats unknown labels as 0', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, volume: 'unknown-size' },
  ];
  const dv = mockDv(pages);
  const result = td.hydrationMlByDate(dv, 'type/hydration-log');
  expect(result.get('2026-06-01')).toBe(0);
});

// ---- caffeineMgForSource -----------------------------------------------------

it('caffeineMgForSource returns mg for known sources', () => {
  expect(td.caffeineMgForSource('coffee')).toBe(95);
  expect(td.caffeineMgForSource('tea')).toBe(47);
  expect(td.caffeineMgForSource('cola')).toBe(34);
  expect(td.caffeineMgForSource('energy drink')).toBe(80);
  expect(td.caffeineMgForSource('supplement')).toBe(100);
});

it('caffeineMgForSource returns null for unknown source', () => {
  expect(td.caffeineMgForSource('other')).toBeNull();
  expect(td.caffeineMgForSource(null)).toBeNull();
});

// ---- alcoholUnits ------------------------------------------------------------

it('alcoholUnits computes UK units', () => {
  expect(td.alcoholUnits(175, 12)).toBe(2.1);
  expect(td.alcoholUnits(250, 5)).toBe(1.3);
});

it('alcoholUnits returns null when inputs missing', () => {
  expect(td.alcoholUnits(null, 12)).toBeNull();
  expect(td.alcoholUnits(175, null)).toBeNull();
});

// ---- exerciseMet -------------------------------------------------------------

it('exerciseMet returns base MET for moderate intensity', () => {
  expect(td.exerciseMet('walk', 'moderate')).toBe(3.5);
  expect(td.exerciseMet('run', 'moderate')).toBe(9);
});

it('exerciseMet scales MET by intensity', () => {
  expect(td.exerciseMet('run', 'low')).toBe(6.75);
  expect(td.exerciseMet('run', 'high')).toBe(11.25);
});

it('exerciseMet returns null for unknown type', () => {
  expect(td.exerciseMet('skateboarding', 'moderate')).toBeNull();
});

// ---- exerciseCaloriesBurned --------------------------------------------------

it('exerciseCaloriesBurned estimates kcal', () => {
  const kcal = td.exerciseCaloriesBurned({ type: 'run', duration_min: 30, intensity: 'moderate' });
  expect(kcal).toBe(315);
});

it('exerciseCaloriesBurned returns null when type/duration missing', () => {
  expect(td.exerciseCaloriesBurned({})).toBeNull();
  expect(td.exerciseCaloriesBurned({ type: 'run' })).toBeNull();
});

it('DEFAULT_WEIGHT_KG falls back to generic 70 and honours personal defaultWeightKg override', () => {
  expect(td.DEFAULT_WEIGHT_KG).toBe(70);
  const personal = new TrackerDerive({ defaultWeightKg: 89 });
  expect(personal.DEFAULT_WEIGHT_KG).toBe(89);
  // Personal weight flows into calorie estimates (9 MET × 89 kg × 0.5 h ≈ 401)
  expect(personal.exerciseCaloriesBurned({ type: 'run', duration_min: 30, intensity: 'moderate' })).toBe(401);
});

// ---- hydrationCaloriesForType ------------------------------------------------

it('hydrationCaloriesForType estimates kcal for known type x volume', () => {
  expect(td.hydrationCaloriesForType('water', 'glass')).toBe(0);
  expect(td.hydrationCaloriesForType('water', 'bottle')).toBe(0);
  expect(td.hydrationCaloriesForType('juice', 'glass')).toBe(113);   // 250ml * 45/100
  expect(td.hydrationCaloriesForType('milk', 'mug')).toBe(150);      // 300ml * 50/100
  expect(td.hydrationCaloriesForType('soft drink', 'bottle')).toBe(200); // 500ml * 40/100
  expect(td.hydrationCaloriesForType('dilute', 'glass')).toBe(5);    // 250ml * 2/100
  expect(td.hydrationCaloriesForType('tea', 'glass')).toBe(3);       // 250ml * 1/100 rounded
});

it('hydrationCaloriesForType returns null for unknown type or volume', () => {
  expect(td.hydrationCaloriesForType('other', 'glass')).toBeNull();
  expect(td.hydrationCaloriesForType('beer', 'glass')).toBeNull();
  expect(td.hydrationCaloriesForType('water', 'keg')).toBeNull();
  expect(td.hydrationCaloriesForType(null, 'glass')).toBeNull();
  expect(td.hydrationCaloriesForType('water', null)).toBeNull();
});

// ---- _asFiniteNumber ---------------------------------------------------------

it('_asFiniteNumber coerces values to finite number or null', () => {
  expect(td._asFiniteNumber(42)).toBe(42);
  expect(td._asFiniteNumber('12')).toBe(12);
  expect(td._asFiniteNumber('2.5')).toBe(2.5);
  expect(td._asFiniteNumber(null)).toBeNull();
  expect(td._asFiniteNumber('')).toBeNull();
  expect(td._asFiniteNumber('abc')).toBeNull();
});

// ---- cannabis defaults (pure, no dv needed) ----------------------------------

it('cannabisProductRoute returns route for known products', () => {
  expect(td.cannabisProductRoute('SOMA\u00cd T10:C10')).toBe('oil');
  expect(td.cannabisProductRoute('Blackberry CBG')).toBe('flower');
  expect(td.cannabisProductRoute('ABV (re-vape)')).toBe('flower');
});

it('cannabisProductRoute returns null for unknown product', () => {
  expect(td.cannabisProductRoute('Unknown Strain')).toBeNull();
  expect(td.cannabisProductRoute(null)).toBeNull();
});

it('cannabisProductDefaultDevice returns device for known products', () => {
  expect(td.cannabisProductDefaultDevice('Blackberry CBG')).toBe('PAX Mini');
  expect(td.cannabisProductDefaultDevice('ABV (re-vape)')).toBe('S&B Craft+');
});

it('cannabisProductDefaultDevice returns null for unknown product', () => {
  expect(td.cannabisProductDefaultDevice('Apple Gelato')).toBeNull();
});

it('cannabisProductSessionRole returns re-vape for ABV', () => {
  expect(td.cannabisProductSessionRole('ABV (re-vape)')).toBe('re-vape');
});

it('cannabisProductSessionRole returns null for other products', () => {
  expect(td.cannabisProductSessionRole('Blackberry CBG')).toBeNull();
});

it('cannabisDeviceTempDefault returns temp for known devices', () => {
  expect(td.cannabisDeviceTempDefault('PAX Mini')).toBe('Green ~193\u00b0C');
  expect(td.cannabisDeviceTempDefault('S&B Craft+')).toBe('175\u00b0C');
});

it('cannabisDeviceTempDefault returns null for unknown device', () => {
  expect(td.cannabisDeviceTempDefault('Volcano')).toBeNull();
  expect(td.cannabisDeviceTempDefault(null)).toBeNull();
});

// ---- presentWithinHours ------------------------------------------------------

it('presentWithinHours returns false when no entries match', () => {
  const dv = mockDv([]);
  expect(td.presentWithinHours(dv, 'type/caffeine-log', '2026-06-01T12:00', 2)).toBe(false);
});

// ---- _pagesByTag -------------------------------------------------------------

it('_pagesByTag normalises tag with and without #', () => {
  const page = { file: { day: { toISODate: () => '2026-06-01' } } };
  const dv = {
    pages: vi.fn(() => ({ values: [page], [Symbol.iterator]: function* () { yield* [page]; } })),
  };
  const withHash = td._pagesByTag(dv, '#type/foo');
  expect(withHash).toHaveLength(1);
  expect(dv.pages).toHaveBeenCalledWith('#type/foo');
});

it('_pagesByTag returns empty array for null dv', () => {
  expect(td._pagesByTag(null, 'type/foo')).toEqual([]);
});

// ---- _refToMs ----------------------------------------------------------------

it('_refToMs parses date-only to midnight ms', () => {
  const ms = td._refToMs('2026-06-01');
  expect(Number.isFinite(ms)).toBe(true);
});

it('_refToMs parses datetime ISO', () => {
  const ms = td._refToMs('2026-06-01T14:30');
  expect(Number.isFinite(ms)).toBe(true);
});

it('_refToMs returns null for unparseable input', () => {
  expect(td._refToMs(null)).toBeNull();
  expect(td._refToMs('not-a-date')).toBeNull();
});

// ---- projectMonthEnd edge case -----------------------------------------------

it('projectMonthEnd returns null for dayOfMonth <= 0', () => {
  expect(td.projectMonthEnd(15, '2026-06-00')).toBeNull();
});

// ---- cannabisAvailableProducts -----------------------------------------------

it('CANNABIS_PRESCRIPTION is metadata-backed', () => {
  expect(td.CANNABIS_PRESCRIPTION).toEqual([
    { product: 'Blackberry CBG', type: 'flower', status: 'active' },
    { product: 'Tangerine Boost', type: 'flower', status: 'active' },
    { product: 'SOMAÍ T10:C10', type: 'oil', status: 'active' },
    { product: 'Apple Gelato', type: 'flower', status: 'active' },
  ]);
});

it('cannabisAvailableProducts returns products with stock', () => {
  const seam = { cannabisAvailableProducts: vi.fn(() => ['Blackberry CBG', 'SOMA\u00cd T10:C10']) };
  const derived = new TrackerDerive({ cannabisDerive: seam });

  expect(derived.cannabisAvailableProducts({})).toEqual(['Blackberry CBG', 'SOMA\u00cd T10:C10']);
  expect(seam.cannabisAvailableProducts).toHaveBeenCalledWith({});
});

it('cannabisAvailableProducts returns empty when no stock', () => {
  const seam = { cannabisAvailableProducts: vi.fn(() => []) };
  const derived = new TrackerDerive({ cannabisDerive: seam });

  expect(derived.cannabisAvailableProducts({})).toEqual([]);
  expect(seam.cannabisAvailableProducts).toHaveBeenCalledWith({});
});

// ---- weeklyEnergyTrend -------------------------------------------------------

it('weeklyEnergyTrend returns no-data for invalid date', () => {
  const result = td.weeklyEnergyTrend({}, null);
  expect(result.arrow).toBe('\u2192');
  expect(result.comparison).toBe('no data');
  expect(result.daysThisWeek).toBe(0);
});

it('weeklyEnergyTrend returns no-data for non-string date', () => {
  const result = td.weeklyEnergyTrend({}, 123);
  expect(result.arrow).toBe('\u2192');
  expect(result.comparison).toBe('no data');
  expect(result.daysThisWeek).toBe(0);
});

it('weeklyEnergyTrend calculates averages from state-check pages', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-06-01' } }, energy: 3 },
    { file: { day: { toISODate: () => '2026-06-02' } }, energy: 4 },
    { file: { day: { toISODate: () => '2026-06-03' } }, energy: 2 },
  ];
  const dv = mockDv(pages);
  const result = td.weeklyEnergyTrend(dv, '2026-06-03');
  expect(result.thisAvg).toBeCloseTo(3, 1);
  expect(typeof result.daysThisWeek).toBe('number');
});

it('weeklyEnergyTrend returns trend direction with prior data', () => {
  const pages = [
    { file: { day: { toISODate: () => '2026-05-25' } }, energy: 1 },
    { file: { day: { toISODate: () => '2026-05-26' } }, energy: 2 },
    { file: { day: { toISODate: () => '2026-06-01' } }, energy: 3 },
    { file: { day: { toISODate: () => '2026-06-02' } }, energy: 4 },
  ];
  const dv = mockDv(pages);
  const result = td.weeklyEnergyTrend(dv, '2026-06-03');
  expect(typeof result.arrow).toBe('string');
  expect(['\u2197', '\u2198', '\u2192']).toContain(result.arrow);
  expect(result.comparison).toContain('last wk');
});

// ── normalizeSessionRole ─────────────────────────────────────────────────────

describe('normalizeSessionRole', () => {
  it('normalises a canonical lowercase value unchanged', () => {
    expect(normalizeSessionRole('fresh')).toBe('fresh');
  });

  it('normalises case-insensitively ("Top-Up" → "top-up")', () => {
    expect(normalizeSessionRole('Top-Up')).toBe('top-up');
  });

  it('returns "" for null', () => {
    expect(normalizeSessionRole(null)).toBe('');
  });

  it('returns "" for an unrecognised value', () => {
    expect(normalizeSessionRole('unknown')).toBe('');
  });
});

// ── normalizeDoseIntent (Chunk B) ────────────────────────────────────────────

describe('normalizeDoseIntent', () => {
  it('normalises a canonical lowercase value unchanged ("restorative")', () => {
    expect(normalizeDoseIntent('restorative')).toBe('restorative');
  });

  it('normalises case-insensitively ("Maintenance" → "maintenance")', () => {
    expect(normalizeDoseIntent('Maintenance')).toBe('maintenance');
  });

  it('normalises "acute" unchanged', () => {
    expect(normalizeDoseIntent('acute')).toBe('acute');
  });

  it('normalises "exploratory" unchanged', () => {
    expect(normalizeDoseIntent('exploratory')).toBe('exploratory');
  });

  it('returns "" for null', () => {
    expect(normalizeDoseIntent(null)).toBe('');
  });

  it('returns "" for an unrecognised value', () => {
    expect(normalizeDoseIntent('unknown_value')).toBe('');
  });
});

// ── sleepHoursFromPage (absent hours_slept fallback) ────────────────────────

describe('sleepHoursFromPage fallback (hours_slept key entirely absent)', () => {
  it('derives duration from bedtime → wake_time when hours_slept key is missing', () => {
    // hours_slept key entirely absent from frontmatter — not empty string
    const page = { bedtime: '23:00', wake_time: '07:00' };
    expect(sleepHoursFromPage(page)).toBe(8);
  });

  it('handles midnight-wrap: 23:30 → 06:15', () => {
    const page = { bedtime: '23:30', wake_time: '06:15' };
    expect(sleepHoursFromPage(page)).toBeCloseTo(6.75);
  });

  it('handles same-day (no wrap): 01:00 → 09:00', () => {
    const page = { bedtime: '01:00', wake_time: '09:00' };
    expect(sleepHoursFromPage(page)).toBe(8);
  });

  it('falls back even when hours_slept is empty string', () => {
    const page = { hours_slept: '', bedtime: '22:00', wake_time: '06:00' };
    expect(sleepHoursFromPage(page)).toBe(8);
  });

  it('prefers hours_slept when present', () => {
    const page = { hours_slept: 7.5, bedtime: '23:00', wake_time: '07:00' };
    expect(sleepHoursFromPage(page)).toBe(7.5);
  });

  it('returns null when both hours_slept and bedtime/wake_time are absent', () => {
    expect(sleepHoursFromPage({})).toBeNull();
  });

  it('returns null when derived duration is below the 0.5h plausibility floor', () => {
    // 0.25h < 0.5h minimum → null
    expect(sleepHoursFromPage({ bedtime: '18:00', wake_time: '18:15' })).toBeNull();
  });

  it('returns null when derived duration exceeds the 16h plausibility ceiling', () => {
    // bedtime 05:00 → wake 22:00 same-day clock = 17h > 16h maximum
    expect(sleepHoursFromPage({ bedtime: '05:00', wake_time: '22:00' })).toBeNull();
  });
});

// ── isLoadBearingIntent (Chunk B) ────────────────────────────────────────────

describe('isLoadBearingIntent', () => {
  it('returns false for "maintenance" (diagnostic, no load)', () => {
    expect(isLoadBearingIntent('maintenance')).toBe(false);
  });

  it('returns false for "restorative" (diagnostic, no load)', () => {
    expect(isLoadBearingIntent('restorative')).toBe(false);
  });

  it('returns true for "acute" (full load)', () => {
    expect(isLoadBearingIntent('acute')).toBe(true);
  });

  it('returns true for "exploratory" (full load)', () => {
    expect(isLoadBearingIntent('exploratory')).toBe(true);
  });

  it('returns true for "" (unset / pre-migration conservative default)', () => {
    expect(isLoadBearingIntent('')).toBe(true);
  });

  it('returns true for null (conservative default)', () => {
    expect(isLoadBearingIntent(null)).toBe(true);
  });
});

});
