// @ts-check
import { describe, it, expect, vi } from 'vitest';
import { DailySnapshot } from '../../src/components/DailySnapshot.js';
import { TrackerDerive } from '../../src/atoms/TrackerDerive.js';
import { ThresholdStore } from '../../src/components/ThresholdStore.js';

/**
 * Create a minimal Dataview mock whose pages() filters by tag.
 * @param {Record<string, Array<Object>>} pagesByTag - Tag → mock pages.
 * @returns {Object} Dataview-compatible mock.
 */
function mockDv(pagesByTag = {}) {
  return {
    pages: vi.fn((tag) => {
      const pages = pagesByTag[tag] || [];
      return {
        values: pages,
        [Symbol.iterator]: function* () { yield* pages; },
      };
    }),
  };
}

/**
 * Build a mock page with an ISO date.
 * @param {string} iso - ISO date.
 * @param {Object} [fields] - Frontmatter fields.
 * @returns {Object} Mock Dataview page.
 */
function page(iso, fields = {}) {
  return { file: { day: { toISODate: () => iso } }, ...fields };
}

describe('integration: DailySnapshot and ThresholdStore with absent optional series', () => {
  it('returns an empty Map when the vault has no tracker data at all', () => {
    const snapshot = new DailySnapshot({ derive: new TrackerDerive() });
    const result = snapshot.lookup(mockDv({}));
    expect(result).toBeInstanceOf(Map);
    expect(result.size).toBe(0);
  });

  it('degrades gracefully when exercise-log series is absent', () => {
    const pagesByTag = {
      '#type/food-log': [
        page('2026-06-01', { calories_estimated: 1800 }),
        page('2026-06-01', { calories_estimated: 400 }),
      ],
      '#type/sleep': [page('2026-06-01', { hours_slept: 7.5 })],
    };
    const snapshot = new DailySnapshot({ derive: new TrackerDerive() });
    const result = snapshot.lookup(mockDv(pagesByTag), { tdee: 2650 });

    expect(result.size).toBe(1);
    const row = result.get('2026-06-01');
    expect(row.exerciseBurn).toBeNull();
    expect(row.caloriesEaten).toBe(2200);
    expect(row.deficit).toBe(2650 - 2200);
    expect(row.slept7h).toBe(true);
  });

  it('derives slept7h from hours_slept without legacy slept_7h booleans', () => {
    const pagesByTag = {
      '#type/sleep': [
        page('2026-06-01', { hours_slept: 8 }),
        page('2026-06-02', { hours_slept: 5 }),
      ],
    };
    const snapshot = new DailySnapshot({ derive: new TrackerDerive() });
    const result = snapshot.lookup(mockDv(pagesByTag), { tdee: 2650 });

    expect(result.get('2026-06-01').slept7h).toBe(true);
    expect(result.get('2026-06-02').slept7h).toBe(false);
  });

  it('reports slept7h as null for dates with no sleep entry', () => {
    const pagesByTag = {
      '#type/food-log': [page('2026-06-01', { calories_estimated: 900 })],
    };
    const snapshot = new DailySnapshot({ derive: new TrackerDerive() });
    const result = snapshot.lookup(mockDv(pagesByTag), { tdee: 2650 });

    expect(result.get('2026-06-01').slept7h).toBeNull();
  });

  it('excludes no-data series rather than emitting zero-value noise', () => {
    const pagesByTag = {
      '#type/sleep': [page('2026-06-03', { hours_slept: 6 })],
    };
    const snapshot = new DailySnapshot({ derive: new TrackerDerive() });
    const result = snapshot.lookup(mockDv(pagesByTag), { tdee: 2650 });

    expect(result.size).toBe(1);
    const row = result.get('2026-06-03');
    expect(row.caloriesEaten).toBeNull();
    expect(row.exerciseBurn).toBeNull();
    expect(row.deficit).toBeNull();
    expect(row.hydration).toBeNull();
    expect(row.mealCount).toBe(0);
    expect(row.restorativeMovement).toBeNull();
    expect(row.daylightOutside).toBeNull();
  });

  it('applies documented defaults when no threshold store is injected', () => {
    const pagesByTag = {
      '#type/food-log': [page('2026-06-01', { calories_estimated: 2200 })],
      '#type/sleep': [page('2026-06-01', { hours_slept: 6.5 })],
    };
    const snapshot = new DailySnapshot({ derive: new TrackerDerive() });
    const result = snapshot.lookup(mockDv(pagesByTag));

    const row = result.get('2026-06-01');
    expect(row.deficit).toBe(2650 - 2200);
    expect(row.slept7h).toBe(false);
  });

  it('resolves snapshot thresholds from ThresholdStore when present', () => {
    const pagesByTag = {
      '#type/food-log': [page('2026-06-01', { calories_estimated: 2200 })],
      '#type/sleep': [page('2026-06-01', { hours_slept: 6.5 })],
    };
    const thresholdStore = new ThresholdStore({
      pluginSettings: {
        snapshot_tdee: 2400,
        snapshot_sleepThreshold: 6,
      },
    });
    const snapshot = new DailySnapshot({ derive: new TrackerDerive(), thresholdStore });
    const result = snapshot.lookup(mockDv(pagesByTag));

    const row = result.get('2026-06-01');
    expect(row.deficit).toBe(2400 - 2200);
    expect(row.slept7h).toBe(true);
  });
});

describe('integration: ThresholdStore with absent optional series thresholds', () => {
  it('returns undefined without throwing for absent exercise MET keys', () => {
    const store = new ThresholdStore();
    expect(() => store.get('EXERCISE_MET_LOW')).not.toThrow();
    expect(store.get('EXERCISE_MET_LOW')).toBeUndefined();
    expect(store.get('EXERCISE_MET_MODERATE')).toBeUndefined();
    expect(store.get('EXERCISE_MET_HIGH')).toBeUndefined();
  });

  it('falls back to global get() when a tracker has no thresholds block', () => {
    const fileClassReader = { tracker: () => ({}) };
    const store = new ThresholdStore({
      fileClassReader,
      pluginSettings: { exerciseMetLow: 3.0 },
    });
    expect(store.getForTracker('Exercise Log', 'EXERCISE_MET_LOW')).toBe(3.0);
  });

  it('tolerates a fileClassReader that knows nothing about the tracker', () => {
    const fileClassReader = { tracker: () => undefined };
    const store = new ThresholdStore({ fileClassReader, defaults: { EXERCISE_MET_LOW: 2.8 } });
    expect(store.getForTracker('Exercise Log', 'EXERCISE_MET_LOW')).toBe(2.8);
  });

  it('all() omits absent keys instead of emitting zero-value noise', () => {
    const store = new ThresholdStore({ pluginSettings: { snapshot_tdee: 2400 } });
    const merged = store.all();
    expect(merged.DEFAULT_TDEE_KCAL).toBe(2400);
    expect(merged.EXERCISE_MET_LOW).toBeUndefined();
    expect(merged.HYDRATION_TARGET_ML).toBeUndefined();
  });
});
