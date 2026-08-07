// @ts-check
import { describe, it, expect } from 'vitest';
import { TAGS } from '../../src/constants/tags.js';
import { PARAMS } from '../../src/constants/params.js';
import { ADAPTER_PREFIXES } from '../../src/constants/messages.js';
import {
  TAGS as TAGS_BARREL,
  PARAMS as PARAMS_BARREL,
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

describe('PARAMS', () => {
  it('all top-level values are numbers or known non-number types', () => {
    const NON_NUMBER_KEYS = new Set([
      'HYDRATION_VOLUMES',
      'HYDRATION_KCAL_PER_100ML',
      'WIND_DOWN_RESTFUL_PATTERN',
    ]);
    for (const [key, value] of Object.entries(PARAMS)) {
      if (NON_NUMBER_KEYS.has(key)) {
        // HYDRATION_VOLUMES is a frozen object,
        // WIND_DOWN_RESTFUL_PATTERN is a regex source string
        expect(typeof value === 'object' || typeof value === 'string', `${key} should be object or string`).toBe(true);
      } else {
        expect(typeof value, `${key} should be a number`).toBe('number');
      }
    }
  });

  it('has the correct HYDRATION_VOLUMES values', () => {
    expect(PARAMS.HYDRATION_VOLUMES.sip).toBe(50);
    expect(PARAMS.HYDRATION_VOLUMES.pint).toBe(568);
  });

  it('has the correct regulation and recovery values', () => {
    expect(PARAMS.REGULATION_PER_EVENT).toBe(2);
    expect(PARAMS.REGULATION_TOTAL_CAP).toBe(3);
    expect(PARAMS.SLEEP_DEBT_CLEAR_PER_NIGHT).toBe(1.5);
  });

  it('HYDRATION_VOLUMES is frozen', () => {
    expect(Object.isFrozen(PARAMS.HYDRATION_VOLUMES)).toBe(true);
  });

  it('PARAMS is frozen', () => {
    expect(Object.isFrozen(PARAMS)).toBe(true);
  });

  it('cannot mutate PARAMS', () => {
    expect(() => {
      // @ts-ignore — intentional mutation attempt to verify freeze
      PARAMS.REGULATION_PER_EVENT = 8;
    }).toThrow(TypeError);
  });

  it('WIND_DOWN_RESTFUL_PATTERN is a string', () => {
    expect(typeof PARAMS.WIND_DOWN_RESTFUL_PATTERN).toBe('string');
  });

  it('cannot mutate HYDRATION_VOLUMES', () => {
    expect(() => {
      // @ts-ignore — intentional mutation attempt to verify freeze
      PARAMS.HYDRATION_VOLUMES.sip = 100;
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

  it('exports PARAMS from the barrel', () => {
    expect(PARAMS_BARREL).toBeDefined();
  });

  it('exports ADAPTER_PREFIXES from the barrel', () => {
    expect(ADAPTER_PREFIXES_BARREL).toBeDefined();
  });

  it('barrel TAGS is the same reference as the source TAGS', () => {
    expect(TAGS_BARREL).toBe(TAGS);
  });

  it('barrel PARAMS is the same reference as the source PARAMS', () => {
    expect(PARAMS_BARREL).toBe(PARAMS);
  });

  it('barrel ADAPTER_PREFIXES is the same reference as the source ADAPTER_PREFIXES', () => {
    expect(ADAPTER_PREFIXES_BARREL).toBe(ADAPTER_PREFIXES);
  });
});
