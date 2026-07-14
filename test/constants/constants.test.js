// @ts-check
import { describe, it, expect } from 'vitest';
import { TAGS } from '../../src/constants/tags.js';
import { THRESHOLDS } from '../../src/constants/thresholds.js';
import { ADAPTER_PREFIXES } from '../../src/constants/messages.js';
import {
  TAGS as TAGS_BARREL,
  THRESHOLDS as THRESHOLDS_BARREL,
  ADAPTER_PREFIXES as ADAPTER_PREFIXES_BARREL,
} from '../../src/constants/index.js';

describe('TAGS', () => {
  it('all tag values are strings', () => {
    for (const value of Object.values(TAGS)) {
      expect(typeof value).toBe('string');
    }
  });

  it('all tag values start with "#"', () => {
    for (const value of Object.values(TAGS)) {
      expect(value).toMatch(/^#/);
    }
  });

  it('has the correct spot-checked values', () => {
    expect(TAGS.SLEEP).toBe('#type/sleep');
    expect(TAGS.CANNABIS).toBe('#type/cannabis-dose-log');
    expect(TAGS.STATE_CHECK).toBe('#type/state-check-log');
    expect(TAGS.SELFCARE).toBe('#type/self-care');
    expect(TAGS.CONFIG).toBe('#type/tracker-config');
  });

  it('is frozen', () => {
    expect(Object.isFrozen(TAGS)).toBe(true);
  });

  it('cannot add new properties', () => {
    expect(() => {
      Object.defineProperty(TAGS, 'NEW_TAG', { value: '#type/new' });
    }).toThrow(TypeError);
  });

  it('cannot mutate existing properties', () => {
    expect(() => {
      // @ts-ignore — intentional mutation attempt to verify freeze
      TAGS.SLEEP = '#type/changed';
    }).toThrow(TypeError);
  });
});

describe('THRESHOLDS', () => {
  it('all top-level values are numbers or known non-number types', () => {
    const NON_NUMBER_KEYS = new Set([
      'HYDRATION_VOLUMES',
      'HYDRATION_KCAL_PER_100ML',
      'WIND_DOWN_RESTFUL_PATTERN',
      'CANNABIS_PRODUCTS',
    ]);
    for (const [key, value] of Object.entries(THRESHOLDS)) {
      if (NON_NUMBER_KEYS.has(key)) {
        // HYDRATION_VOLUMES and CANNABIS_PRODUCTS are frozen objects/arrays,
        // WIND_DOWN_RESTFUL_PATTERN is a regex source string
        expect(typeof value === 'object' || typeof value === 'string', `${key} should be object or string`).toBe(true);
      } else {
        expect(typeof value, `${key} should be a number`).toBe('number');
      }
    }
  });

  it('has the correct sleep threshold values', () => {
    expect(THRESHOLDS.SLEEP_SHORT_H).toBe(6);
    expect(THRESHOLDS.SLEEP_TARGET_H).toBe(7.5);
    expect(THRESHOLDS.MORNING_CUTOFF_MINUTES).toBe(660);
  });

  it('has the correct HYDRATION_VOLUMES values', () => {
    expect(THRESHOLDS.HYDRATION_VOLUMES.sip).toBe(50);
    expect(THRESHOLDS.HYDRATION_VOLUMES.pint).toBe(568);
  });

  it('has the correct regulation and recovery values', () => {
    expect(THRESHOLDS.REGULATION_PER_EVENT).toBe(2);
    expect(THRESHOLDS.REGULATION_TOTAL_CAP).toBe(3);
    expect(THRESHOLDS.SLEEP_DEBT_CLEAR_PER_NIGHT).toBe(1.5);
    expect(THRESHOLDS.HYDRATION_TARGET_ML).toBe(2000);
  });

  it('HYDRATION_VOLUMES is frozen', () => {
    expect(Object.isFrozen(THRESHOLDS.HYDRATION_VOLUMES)).toBe(true);
  });

  it('THRESHOLDS is frozen', () => {
    expect(Object.isFrozen(THRESHOLDS)).toBe(true);
  });

  it('cannot mutate THRESHOLDS', () => {
    expect(() => {
      // @ts-ignore — intentional mutation attempt to verify freeze
      THRESHOLDS.SLEEP_SHORT_H = 8;
    }).toThrow(TypeError);
  });

  it('CANNABIS_PRODUCTS is a frozen array', () => {
    expect(Array.isArray(THRESHOLDS.CANNABIS_PRODUCTS)).toBe(true);
    expect(Object.isFrozen(THRESHOLDS.CANNABIS_PRODUCTS)).toBe(true);
  });

  it('WIND_DOWN_RESTFUL_PATTERN is a string', () => {
    expect(typeof THRESHOLDS.WIND_DOWN_RESTFUL_PATTERN).toBe('string');
  });

  it('cannot mutate HYDRATION_VOLUMES', () => {
    expect(() => {
      // @ts-ignore — intentional mutation attempt to verify freeze
      THRESHOLDS.HYDRATION_VOLUMES.sip = 100;
    }).toThrow(TypeError);
  });
});

describe('ADAPTER_PREFIXES', () => {
  it('all prefix values are strings', () => {
    for (const value of Object.values(ADAPTER_PREFIXES)) {
      expect(typeof value).toBe('string');
    }
  });

  it('all prefix values start with "[" and end with "]"', () => {
    for (const value of Object.values(ADAPTER_PREFIXES)) {
      expect(value).toMatch(/^\[.*\]$/);
    }
  });

  it('has the correct spot-checked values', () => {
    expect(ADAPTER_PREFIXES.OBSIDIAN).toBe('[ObsidianAdapter]');
    expect(ADAPTER_PREFIXES.DATAVIEW).toBe('[DataviewAdapter]');
    expect(ADAPTER_PREFIXES.FILESYSTEM).toBe('[FileSystemAdapter]');
    expect(ADAPTER_PREFIXES.TRACKER_DERIVE).toBe('[tracker-derive]');
  });

  it('is frozen', () => {
    expect(Object.isFrozen(ADAPTER_PREFIXES)).toBe(true);
  });

  it('cannot mutate existing properties', () => {
    expect(() => {
      // @ts-ignore — intentional mutation attempt to verify freeze
      ADAPTER_PREFIXES.OBSIDIAN = '[Changed]';
    }).toThrow(TypeError);
  });
});

describe('constants barrel export (index.js)', () => {
  it('exports TAGS from the barrel', () => {
    expect(TAGS_BARREL).toBeDefined();
  });

  it('exports THRESHOLDS from the barrel', () => {
    expect(THRESHOLDS_BARREL).toBeDefined();
  });

  it('exports ADAPTER_PREFIXES from the barrel', () => {
    expect(ADAPTER_PREFIXES_BARREL).toBeDefined();
  });

  it('barrel TAGS is the same reference as the source TAGS', () => {
    expect(TAGS_BARREL).toBe(TAGS);
  });

  it('barrel THRESHOLDS is the same reference as the source THRESHOLDS', () => {
    expect(THRESHOLDS_BARREL).toBe(THRESHOLDS);
  });

  it('barrel ADAPTER_PREFIXES is the same reference as the source ADAPTER_PREFIXES', () => {
    expect(ADAPTER_PREFIXES_BARREL).toBe(ADAPTER_PREFIXES);
  });
});
