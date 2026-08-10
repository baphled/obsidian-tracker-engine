// @ts-check
/**
 * Tests for the vitals → health-vitals category key fix (Phase 6, Step 1).
 *
 * The trackerConfigs group field uses "health-vitals" but DEFAULT_CATEGORIES
 * and deriveCategoryFromFolder both used the stale key "vitals", causing
 * trackers to fall into an unmapped category. After the fix every reference
 * must use "health-vitals".
 *
 * British English throughout.
 *
 * @module plugin/capture/tracker-type-picker-vitals-fix.test
 */

import { describe, it, expect } from 'vitest';
import {
  buildTrackerTypeList,
} from '../../../src/plugin/capture/TrackerTypePicker.js';

const SLEEP_CONFIG = {
  label: 'Sleep',
  icon: '💤',
  folder: 'Trackers/Health/Sleep',
  required: ['restedness'],
  active: true,
  template: '',
  group: 'health-vitals',
};

describe('TrackerTypePicker — vitals → health-vitals category key fix', () => {
  it('resolves a health-vitals group tracker into the health-vitals category', () => {
    const list = buildTrackerTypeList({
      'type/sleep': SLEEP_CONFIG,
    });
    const sleep = list.find((e) => e.tag === 'type/sleep');
    expect(sleep).toBeDefined();
    expect(sleep.category).toBe('health-vitals');
  });

  it('never produces a stale "vitals" category for group: health-vitals configs', () => {
    const list = buildTrackerTypeList({
      'type/sleep': SLEEP_CONFIG,
      'type/food-log': {
        label: 'Food',
        icon: '🍞',
        folder: 'Trackers/Health/Food',
        required: [],
        active: true,
        template: '',
        group: 'health-vitals',
      },
    });
    for (const entry of list) {
      expect(entry.category).not.toBe('vitals');
    }
  });
});
