// @ts-check
import { describe, it, expect, vi } from 'vitest';
import {
  buildTrackerTypeList,
  createTrackerTypePicker,
  fileClassNameForTag,
  tagForFileClassName,
} from '../../../src/plugin/capture/TrackerTypePicker.js';

describe('TrackerTypePicker', () => {
  // ── buildTrackerTypeList ─────────────────────────────────────────────────

  describe('buildTrackerTypeList', () => {
    it('returns exactly 24 tracker type entries', () => {
      const list = buildTrackerTypeList();
      expect(list).toHaveLength(24);
    });

    it('each entry has { tag, label, icon, folder, fileClassName }', () => {
      const list = buildTrackerTypeList();
      for (const entry of list) {
        expect(entry).toHaveProperty('tag');
        expect(entry).toHaveProperty('label');
        expect(entry).toHaveProperty('icon');
        expect(entry).toHaveProperty('folder');
        expect(entry).toHaveProperty('fileClassName');
        expect(typeof entry.tag).toBe('string');
        expect(typeof entry.label).toBe('string');
        expect(typeof entry.icon).toBe('string');
        expect(typeof entry.folder).toBe('string');
        expect(typeof entry.fileClassName).toBe('string');
      }
    });

    it('includes all 12 expected tags', () => {
      const list = buildTrackerTypeList();
      const tags = list.map((e) => e.tag);
      expect(tags).toContain('type/cannabis-dose-log');
      expect(tags).toContain('type/nicotine-log');
      expect(tags).toContain('type/caffeine-log');
      expect(tags).toContain('type/supplement-log');
      expect(tags).toContain('type/prescription-order');
      expect(tags).toContain('type/observation-log');
      expect(tags).toContain('type/food-log');
      expect(tags).toContain('type/alcohol-log');
      expect(tags).toContain('type/sleep');
      expect(tags).toContain('type/hydration-log');
      expect(tags).toContain('type/exercise-log');
      expect(tags).toContain('type/audhd-log');
    });

    it('derives fileClassName correctly for all tracker types', () => {
      const list = buildTrackerTypeList();
      const map = Object.fromEntries(list.map((e) => [e.tag, e.fileClassName]));

      expect(map['type/cannabis-dose-log']).toBe('Cannabis Dose Log');
      expect(map['type/nicotine-log']).toBe('Nicotine Log');
      expect(map['type/caffeine-log']).toBe('Caffeine Log');
      expect(map['type/supplement-log']).toBe('Supplement Log');
      expect(map['type/prescription-order']).toBe('Prescription Order Log');
      expect(map['type/observation-log']).toBe('Observation Log');
      expect(map['type/food-log']).toBe('Food Log');
      expect(map['type/alcohol-log']).toBe('Alcohol Log');
      expect(map['type/sleep']).toBe('Daily Sleep Tracker');
      expect(map['type/hydration-log']).toBe('Hydration Log');
      expect(map['type/exercise-log']).toBe('Exercise Log');
      expect(map['type/audhd-log']).toBe('AuDHD Log');
    });

    it('carries the correct icon and label from ConfigDefaults', () => {
      const list = buildTrackerTypeList();
      const cannabis = list.find((e) => e.tag === 'type/cannabis-dose-log');
      expect(cannabis.label).toBe('Cannabis');
      expect(cannabis.icon).toBe('🌿');
      expect(cannabis.folder).toContain('Cannabis');

      const sleep = list.find((e) => e.tag === 'type/sleep');
      expect(sleep.label).toBe('Sleep');
      expect(sleep.icon).toBe('💤');
    });

    it('returns entries sorted by category order, then alphabetically by label within category', () => {
      const list = buildTrackerTypeList();
      const labels = list.map((e) => e.label);

      // Expected order: Substances, Health & Vitals, Neurodivergent, Observations, Routines & Self-Care, Quick Regulation, Financial
      const expectedOrder = [
        // Substances
        'Alcohol',
        'Caffeine',
        'Cannabis',
        'Nicotine',
        'Prescription Order',
        'Supplement',
        // Health & Vitals
        'Exercise',
        'Food',
        'Hydration',
        'Sleep',
        'State Check',
        // Neurodivergent
        'AuDHD',
        // Observations
        'Observation',
        // Routines & Self-Care
        'Daily Burn',
        'Energy Restoration',
        'Mental Floss',
        'Morning Routine',
        'Self-Care',
        'Wind-Down',
        // Quick Regulation
        'Panic Debrief',
        'Regulation',
        // Financial
        'Financial Action',
        'Revenue Pipeline',
        'Weekly Review',
      ];
      expect(labels).toEqual(expectedOrder);
    });
  });

  // ── fileClassNameForTag / tagForFileClassName ────────────────────────────

  describe('fileClassNameForTag', () => {
    it('derives "Cannabis Dose Log" from "type/cannabis-dose-log"', () => {
      expect(fileClassNameForTag('type/cannabis-dose-log')).toBe('Cannabis Dose Log');
    });

    it('derives "Daily Sleep Tracker" from "type/sleep" (name override)', () => {
      expect(fileClassNameForTag('type/sleep')).toBe('Daily Sleep Tracker');
    });

    it('derives "AuDHD Log" from "type/audhd-log"', () => {
      expect(fileClassNameForTag('type/audhd-log')).toBe('AuDHD Log');
    });

    it('derives "Prescription Order Log" from "type/prescription-order" (name override)', () => {
      expect(fileClassNameForTag('type/prescription-order')).toBe('Prescription Order Log');
    });
  });

  describe('tagForFileClassName', () => {
    it('reverse-looks-up the tag for "Cannabis Dose Log"', () => {
      expect(tagForFileClassName('Cannabis Dose Log')).toBe('type/cannabis-dose-log');
    });

    it('reverse-looks-up the tag for "Daily Sleep Tracker"', () => {
      expect(tagForFileClassName('Daily Sleep Tracker')).toBe('type/sleep');
    });

    it('reverse-looks-up the tag for "AuDHD Log"', () => {
      expect(tagForFileClassName('AuDHD Log')).toBe('type/audhd-log');
    });

    it('returns null for an unknown fileClassName', () => {
      expect(tagForFileClassName('Nonexistent Type')).toBeNull();
    });
  });

  // ── createTrackerTypePicker ──────────────────────────────────────────────

  describe('createTrackerTypePicker', () => {
    it('returns an element with a destroy function', () => {
      const { el, destroy } = createTrackerTypePicker({
        onSelect: () => {},
      });

      expect(el).toBeInstanceOf(HTMLElement);
      expect(typeof destroy).toBe('function');

      destroy();
    });

    it('renders one button per tracker type (24 buttons)', () => {
      const { el, destroy } = createTrackerTypePicker({
        onSelect: () => {},
      });

      const buttons = el.querySelectorAll('button[data-tracker-tag]');
      expect(buttons.length).toBe(24);

      destroy();
    });

    it('each button contains the icon and label text', () => {
      const { el, destroy } = createTrackerTypePicker({
        onSelect: () => {},
      });

      const cannabisBtn = el.querySelector('button[data-tracker-tag="type/cannabis-dose-log"]');
      expect(cannabisBtn).not.toBeNull();
      expect(cannabisBtn.textContent).toContain('Cannabis');
      expect(cannabisBtn.textContent).toContain('🌿');

      destroy();
    });

    it('each button has an aria-label containing icon and label', () => {
      const { el, destroy } = createTrackerTypePicker({
        onSelect: () => {},
      });

      const buttons = el.querySelectorAll('button[data-tracker-tag]');
      for (const btn of buttons) {
        const ariaLabel = btn.getAttribute('aria-label');
        expect(ariaLabel).toBeTruthy();
        expect(ariaLabel.length).toBeGreaterThan(0);
      }

      // Spot-check cannabis
      const cannabisBtn = el.querySelector('button[data-tracker-tag="type/cannabis-dose-log"]');
      expect(cannabisBtn.getAttribute('aria-label')).toContain('🌿');
      expect(cannabisBtn.getAttribute('aria-label')).toContain('Cannabis');

      destroy();
    });

    it('clicking a button calls onSelect with the tag', () => {
      const onSelect = vi.fn();
      const { el, destroy } = createTrackerTypePicker({ onSelect });

      const cannabisBtn = el.querySelector('button[data-tracker-tag="type/cannabis-dose-log"]');
      cannabisBtn.click();

      expect(onSelect).toHaveBeenCalledOnce();
      expect(onSelect).toHaveBeenCalledWith('type/cannabis-dose-log');

      destroy();
    });

    it('includes a Cancel button that calls onCancel', () => {
      const onCancel = vi.fn();
      const { el, destroy } = createTrackerTypePicker({
        onSelect: () => {},
        onCancel,
      });

      const cancelBtn = el.querySelector('button.tracker-picker-cancel');
      expect(cancelBtn).not.toBeNull();
      cancelBtn.click();

      expect(onCancel).toHaveBeenCalledOnce();

      destroy();
    });

    it('destroy removes all event listeners (clicks no longer fire callbacks)', () => {
      const onSelect = vi.fn();
      const { el, destroy } = createTrackerTypePicker({ onSelect });

      const cannabisBtn = el.querySelector('button[data-tracker-tag="type/cannabis-dose-log"]');
      destroy();

      cannabisBtn.click();
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('works without an onCancel callback (optional)', () => {
      const { el, destroy } = createTrackerTypePicker({
        onSelect: () => {},
      });

      // No cancel button rendered when onCancel is not provided
      const cancelBtn = el.querySelector('button.tracker-picker-cancel');
      expect(cancelBtn).toBeNull();

      destroy();
    });
  });
});
