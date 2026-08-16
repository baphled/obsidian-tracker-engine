// @ts-check

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RecentDosePicker } from '../../../../src/templater/wizards/state-check/recent-dose-picker';

describe('RecentDosePicker', () => {
  let picker;

  beforeEach(() => {
    picker = new RecentDosePicker();
  });

  describe('constants', () => {
    it('exposes DOSE_FOLDER resolved from trackerConfigs with a trailing slash', () => {
      const configured = new RecentDosePicker({
        trackerConfigs: { 'type/cannabis-dose-log': { folder: 'Trackers/Health/Cannabis Dose' } },
      });
      expect(configured.DOSE_FOLDER).toBe('Trackers/Health/Cannabis Dose/');
    });

    it('collapses repeated trailing slashes when resolving DOSE_FOLDER', () => {
      const configured = new RecentDosePicker({
        trackerConfigs: { 'type/cannabis-dose-log': { folder: 'Trackers/Health/Cannabis Dose///' } },
      });
      expect(configured.DOSE_FOLDER).toBe('Trackers/Health/Cannabis Dose/');
    });

    it('prefers an explicit doseFolder override over trackerConfigs', () => {
      const configured = new RecentDosePicker({
        doseFolder: 'Trackers/Override',
        trackerConfigs: { 'type/cannabis-dose-log': { folder: 'Trackers/Health/Cannabis Dose' } },
      });
      expect(configured.DOSE_FOLDER).toBe('Trackers/Override/');
    });

    it('resolves DOSE_FOLDER to an empty string when no folder is configured', () => {
      expect(picker.DOSE_FOLDER).toBe('');
    });

    it('exposes DOSE_TAG matching the State Check template', () => {
      expect(picker.DOSE_TAG).toBe('#type/cannabis-dose-log');
    });

    it('exposes DOSE_NONE as the no-link sentinel', () => {
      expect(picker.DOSE_NONE).toBe('(none — no linked dose)');
    });

    it('exposes MAX_DOSES as 10', () => {
      expect(picker.MAX_DOSES).toBe(10);
    });
  });

  describe('doseLabelFrom', () => {
    it('formats a complete label with all 3 params', () => {
      const label = picker.doseLabelFrom('2025-05-29', '19:25', 'Blackberry CBG');
      expect(label).toBe('📅 2025-05-29 ⏰ 19:25 — Blackberry CBG');
    });

    it('handles missing dayISO via orBlank', () => {
      const label = picker.doseLabelFrom(null, '10:00', 'Test Product');
      expect(label).toBe('📅  ⏰ 10:00 — Test Product');
    });

    it('handles missing doseTime via orBlank', () => {
      const label = picker.doseLabelFrom('2025-06-09', undefined, 'Some Strain');
      expect(label).toBe('📅 2025-06-09 ⏰  — Some Strain');
    });

    it('handles missing product via orBlank', () => {
      const label = picker.doseLabelFrom('2025-06-09', '08:30', null);
      expect(label).toBe('📅 2025-06-09 ⏰ 08:30 — ');
    });
  });

  describe('minutesFromTime (via sorting behaviour)', () => {
    it('sorts by time descending within same date', () => {
      const pages = [
        makePage({ name: 'morning', dayISO: '2025-05-29', doseTime: '08:00', product: 'Morning Strain' }),
        makePage({ name: 'evening', dayISO: '2025-05-29', doseTime: '20:00', product: 'Evening Strain' }),
        makePage({ name: 'noon', dayISO: '2025-05-29', doseTime: '12:30', product: 'Noon Strain' }),
      ];
      picker = new RecentDosePicker({ dataviewApi: mockDataviewApi(pages) });

      const result = picker.recentDoses();

      expect(result[0].doseTime).toBe('20:00');
      expect(result[1].doseTime).toBe('12:30');
      expect(result[2].doseTime).toBe('08:00');
    });

    it('treats unparseable times as lowest priority', () => {
      const pages = [
        makePage({ name: 'good-time', dayISO: '2025-05-29', doseTime: '14:00', product: 'Timed Strain' }),
        makePage({ name: 'bad-time', dayISO: '2025-05-29', doseTime: 'invalid', product: 'Untimed Strain' }),
      ];
      picker = new RecentDosePicker({ dataviewApi: mockDataviewApi(pages) });

      const result = picker.recentDoses();

      expect(result[0].doseTime).toBe('14:00');
      expect(result[1].doseTime).toBe('invalid');
    });
  });

  describe('recentDoses', () => {
    it('returns empty array when no dataviewApi or vault provided', () => {
      picker = new RecentDosePicker();

      const result = picker.recentDoses();

      expect(result).toEqual([]);
    });

    it('uses dataviewApi when provided', () => {
      const pages = [
        makePage({ name: '2025-05-29 19-25 Blackberry CBG', dayISO: '2025-05-29', doseTime: '19:25', product: 'Blackberry CBG' }),
        makePage({ name: '2025-05-28 10-00 Sour Diesel', dayISO: '2025-05-28', doseTime: '10:00', product: 'Sour Diesel' }),
      ];
      picker = new RecentDosePicker({ dataviewApi: mockDataviewApi(pages) });

      const result = picker.recentDoses();

      expect(result).toHaveLength(2);
      expect(result[0].dayISO).toBe('2025-05-29');
      expect(result[0].doseTime).toBe('19:25');
      expect(result[0].product).toBe('Blackberry CBG');
      expect(result[1].dayISO).toBe('2025-05-28');
    });

    it('sorts by date desc then time desc', () => {
      const pages = [
        makePage({ name: 'old', dayISO: '2025-01-01', doseTime: '09:00', product: 'A' }),
        makePage({ name: 'mid', dayISO: '2025-03-15', doseTime: '12:00', product: 'B' }),
        makePage({ name: 'new', dayISO: '2025-06-01', doseTime: '18:00', product: 'C' }),
      ];
      picker = new RecentDosePicker({ dataviewApi: mockDataviewApi(pages) });

      const result = picker.recentDoses();

      expect(result[0].dayISO).toBe('2025-06-01');
      expect(result[1].dayISO).toBe('2025-03-15');
      expect(result[2].dayISO).toBe('2025-01-01');
    });

    it('catches errors and returns empty array', () => {
      const badApi = {
        pages: vi.fn(() => { throw new Error('Dataview not ready'); }),
      };
      picker = new RecentDosePicker({ dataviewApi: badApi });

      const result = picker.recentDoses();

      expect(result).toEqual([]);
    });

    it('returns dose objects with label, dayISO, doseTime, and product', () => {
      const pages = [
        makePage({ name: 'test-dose', dayISO: '2025-05-29', doseTime: '19:25', product: 'Blackberry CBG' }),
      ];
      picker = new RecentDosePicker({ dataviewApi: mockDataviewApi(pages) });

      const result = picker.recentDoses();

      expect(result).toHaveLength(1);
      expect(result[0]).toHaveProperty('label');
      expect(result[0]).toHaveProperty('dayISO', '2025-05-29');
      expect(result[0]).toHaveProperty('doseTime', '19:25');
      expect(result[0]).toHaveProperty('product', 'Blackberry CBG');
    });

    it('limits results to MAX_DOSES (10)', () => {
      const pages = Array.from({ length: 20 }, (_, i) =>
        makePage({
          name: `dose-${i}`,
          dayISO: '2025-05-01',
          doseTime: `${String(i).padStart(2, '0')}:00`,
          product: `Strain ${i}`,
        })
      );
      picker = new RecentDosePicker({ dataviewApi: mockDataviewApi(pages) });

      const result = picker.recentDoses();

      expect(result).toHaveLength(10);
    });

    it('extracts ISO date from filename when file.day is missing', () => {
      const pages = [
        {
          file: { name: '2025-04-10 Test Note', day: undefined },
          dose_time: '14:00',
          product: 'White Widow',
        },
      ];
      picker = new RecentDosePicker({ dataviewApi: mockDataviewApi(pages) });

      const result = picker.recentDoses();

      expect(result).toHaveLength(1);
      expect(result[0].dayISO).toBe('2025-04-10');
    });

    it('falls back to vault when Dataview is unavailable', () => {
      const files = [
        { path: '1. Projects/Personal Development/Trackers/Health/Cannabis/2025-05-29 1925 My Note.md', basename: '2025-05-29 1925 My Note' },
        { path: '1. Projects/Personal Development/Trackers/Health/Cannabis/2025-05-28 1000 Another.md', basename: '2025-05-28 1000 Another' },
      ];
      const mockVault = { getFiles: vi.fn(() => files) };
      picker = new RecentDosePicker({ vault: mockVault, doseFolder: '1. Projects/Personal Development/Trackers/Health/Cannabis/' });

      const result = picker.recentDoses();

      expect(result).toHaveLength(2);
      expect(result[0].dayISO).toBe('2025-05-29');
      expect(result[0].doseTime).toBe('19:25');
    });

    it('extracts time from vault filename via regex', () => {
      const files = [
        { path: '1. Projects/Personal Development/Trackers/Health/Cannabis/2025-06-09 1430.md', basename: '2025-06-09 1430' },
      ];
      const mockVault = { getFiles: vi.fn(() => files) };
      picker = new RecentDosePicker({ vault: mockVault, doseFolder: '1. Projects/Personal Development/Trackers/Health/Cannabis/' });

      const result = picker.recentDoses();

      expect(result).toHaveLength(1);
      expect(result[0].doseTime).toBe('14:30');
    });
  });

  describe('pickLinkedDose', () => {
    it('returns DOSE_NONE when suggester is cancelled', async () => {
      const pages = [
        makePage({ name: '2025-05-29 dose', dayISO: '2025-05-29', doseTime: '19:00', product: 'Test' }),
      ];
      picker = new RecentDosePicker({
        dataviewApi: mockDataviewApi(pages),
      });
      const suggester = mockSuggester([{ value: null }]);

      const result = await picker.pickLinkedDose(suggester);

      expect(result).toBe('(none — no linked dose)');
    });

    it('returns selected dose label when user picks one', async () => {
      const pages = [
        makePage({ name: '2025-05-29 dose', dayISO: '2025-05-29', doseTime: '19:00', product: 'Chosen Strain' }),
      ];
      picker = new RecentDosePicker({
        dataviewApi: mockDataviewApi(pages),
      });
      const selectedLabel = '📅 2025-05-29 ⏰ 19:00 — Chosen Strain';
      const suggester = mockSuggester([{ value: selectedLabel }]);

      const result = await picker.pickLinkedDose(suggester);

      expect(result).toBe(selectedLabel);
    });

    it('returns DOSE_NONE when no doses available', async () => {
      picker = new RecentDosePicker();
      const suggester = mockSuggester([]);

      const result = await picker.pickLinkedDose(suggester);

      expect(result).toBe('(none — no linked dose)');
      expect(suggester).not.toHaveBeenCalled();
    });

    it('returns DOSE_NONE when user selects the none option', async () => {
      const pages = [
        makePage({ name: '2025-05-29 dose', dayISO: '2025-05-29', doseTime: '19:00', product: 'Test' }),
      ];
      picker = new RecentDosePicker({
        dataviewApi: mockDataviewApi(pages),
      });
      const suggester = mockSuggester([{ value: '(none — no linked dose)' }]);

      const result = await picker.pickLinkedDose(suggester);

      expect(result).toBe('(none — no linked dose)');
    });

    it('prepends DOSE_NONE as first option in the suggester', async () => {
      const pages = [
        makePage({ name: '2025-05-29 dose', dayISO: '2025-05-29', doseTime: '19:00', product: 'Strain' }),
      ];
      picker = new RecentDosePicker({
        dataviewApi: mockDataviewApi(pages),
      });
      const suggester = /** @type {vi.Mock} */ (vi.fn(async () => null));

      await picker.pickLinkedDose(suggester);

      const items = /** @type {string[]} */ (/** @type {unknown} */ (suggester.mock.calls[0][0]));
      expect(items[0]).toBe('(none — no linked dose)');
      expect(items[1]).toContain('2025-05-29');
    });
  });
});

// --- Helper factories (module-private, outside describe) ---

/**
 * Creates a mock Dataview API returning controlled pages.
 * @param {Array} pages
 * @returns {{pages: Function}}
 */
function mockDataviewApi(pages) {
  return { pages: vi.fn(() => pages) };
}

/**
 * Creates a mock Dataview page object.
 * @param {{name?: string, dayISO?: string, doseTime?: string, product?: string}} [opts]
 * @returns {object}
 */
function makePage({ name, dayISO, doseTime, product } = {}) {
  return {
    file: {
      name,
      day: dayISO ? { toISODate: () => dayISO } : undefined,
    },
    dose_time: doseTime,
    product,
  };
}

/**
 * Creates a mock suggester returning controlled values in sequence.
 * @param {Array<{value: *}>} responses
 * @returns {Function}
 */
function mockSuggester(responses) {
  let index = 0;
  return vi.fn(async () => {
    const entry = responses[index++];
    if (!entry) return null;
    return entry.value;
  });
}
