// @ts-check
import { describe, it, expect, vi } from 'vitest';
import { ThresholdStore } from '../../src/components/ThresholdStore.js';

describe('ThresholdStore', () => {
  it('resolves from pluginSettings when a mapped key is present', () => {
    const store = new ThresholdStore({
      pluginSettings: {
        capacity_shortSleepH: 6.25,
      },
    });

    expect(store.get('SLEEP_SHORT_H')).toBe(6.25);
  });

  it('resolves from SettingsStore when a mapped key is present', () => {
    const settingsStore = {
      get: vi.fn((key) => (key === 'capacity_shortSleepH' ? 5.75 : undefined)),
    };
    const store = new ThresholdStore({ settingsStore });

    expect(store.get('SLEEP_SHORT_H')).toBe(5.75);
    expect(settingsStore.get).toHaveBeenCalledWith('SLEEP_SHORT_H');
    expect(settingsStore.get).toHaveBeenCalledWith('capacity_shortSleepH');
  });

  it('resolves cannabis allowance settings from SettingsStore', () => {
    const settingsStore = {
      get: vi.fn((key) => {
        if (key === 'cannabis_flower_cap_g') return 66;
        if (key === 'cannabis_allowance_cycle_end_day') return 23;
        return undefined;
      }),
    };
    const store = new ThresholdStore({ settingsStore });

    expect(store.get('CANNABIS_FLOWER_CAP_G')).toBe(66);
    expect(store.get('CANNABIS_ALLOWANCE_CYCLE_END_DAY')).toBe(23);
  });

  it('resolves tracker-specific thresholds from FileClassReader', () => {
    const fileClassReader = {
      tracker: vi.fn(() => ({
        thresholds: {
          SLEEP_SHORT_H: 4.5,
        },
      })),
    };
    const store = new ThresholdStore({ fileClassReader });

    expect(store.getForTracker('Cannabis Dose Log', 'SLEEP_SHORT_H')).toBe(4.5);
  });

  it('applies priority order SettingsStore > pluginSettings > defaults', () => {
    const settingsStore = {
      get: vi.fn((key) => (key === 'capacity_shortSleepH' ? 7 : undefined)),
    };
    const store = new ThresholdStore({
      settingsStore,
      pluginSettings: { capacity_shortSleepH: 6 },
    });

    expect(store.get('SLEEP_SHORT_H')).toBe(7);
  });

  it('returns undefined for unknown keys', () => {
    const store = new ThresholdStore();

    expect(store.get('NOT_A_THRESHOLD')).toBeUndefined();
  });

  it('returns a merged object from all()', () => {
    const store = new ThresholdStore({
      pluginSettings: {
        capacity_shortSleepH: 6.25,
      },
    });

    const all = store.all();
    const allAny = /** @type {any} */ (all);

    expect(all.SLEEP_SHORT_H).toBe(6.25);
    expect(all.DEFAULT_TDEE_KCAL).toBeUndefined();
    expect(allAny.HYDRATION_VOLUMES?.sip).toBeUndefined();
  });

  it('supports dot-path resolution for nested threshold values', () => {
    const store = new ThresholdStore();

    expect(store.get('HYDRATION_VOLUMES.sip')).toBeUndefined();
  });
});
