// @ts-check

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SensationLoop } from '../../../../src/templater/wizards/state-check/sensation-loop.js';

/**
 * Creates a mock suggester that always resolves to the given value.
 * @param {string|null|undefined} value
 * @returns {ReturnType<typeof vi.fn>}
 */
function mockSuggester(value) {
  return vi.fn().mockResolvedValue(value);
}

describe('SensationLoop', () => {
  describe('constructor', () => {
    it('initialises with default lists when no overrides provided', () => {
      const loop = new SensationLoop();
      expect(loop.LOCATIONS).toEqual([
        'head', 'neck', 'shoulders', 'chest', 'arms', 'hands',
        'back', 'stomach', 'hips', 'legs', 'feet',
      ]);
      expect(loop.QUALITIES).toEqual([
        'tingling', 'numbness', 'pressure', 'tightness', 'warmth', 'cold',
        'pain', 'buzzing', 'fluttering', 'empty', 'heavy', 'light',
        'twitching', 'cramping',
      ]);
      expect(loop.INTENSITIES).toEqual([
        '1 — mild', '2 — moderate', '3 — strong', '4 — intense', '5 — overwhelming',
      ]);
    });

    it('accepts custom overrides for locations, qualities, and intensities', () => {
      const customLocations = ['left arm', 'right arm'];
      const customQualities = ['aching'];
      const customIntensities = ['low', 'high'];

      const loop = new SensationLoop({
        locations: customLocations,
        qualities: customQualities,
        intensities: customIntensities,
      });

      expect(loop.LOCATIONS).toEqual(customLocations);
      expect(loop.QUALITIES).toEqual(customQualities);
      expect(loop.INTENSITIES).toEqual(customIntensities);
    });
  });

  describe('pickSensations', () => {
    it('returns an empty array when the first suggester call is cancelled (null)', async () => {
      const loop = new SensationLoop();
      const suggester = mockSuggester(null);

      const result = await loop.pickSensations(suggester);

      expect(result).toEqual([]);
      expect(suggester).toHaveBeenCalledTimes(1);
    });

    it('returns a single sensation object when "done" is chosen after one set', async () => {
      const loop = new SensationLoop();
      const suggester = vi.fn()
        .mockResolvedValueOnce('head')
        .mockResolvedValueOnce('pressure')
        .mockResolvedValueOnce('3 — strong')
        .mockResolvedValueOnce('done');

      const result = await loop.pickSensations(suggester);

      expect(result).toEqual([{ location: 'head', quality: 'pressure', intensity: '3 — strong' }]);
      expect(suggester).toHaveBeenCalledTimes(4);
    });

    it('accumulates multiple sensation objects when "more" is chosen', async () => {
      const loop = new SensationLoop();
      const suggester = vi.fn()
        .mockResolvedValueOnce('chest')
        .mockResolvedValueOnce('warmth')
        .mockResolvedValueOnce('2 — moderate')
        .mockResolvedValueOnce('more')
        .mockResolvedValueOnce('shoulders')
        .mockResolvedValueOnce('tightness')
        .mockResolvedValueOnce('4 — intense')
        .mockResolvedValueOnce('done');

      const result = await loop.pickSensations(suggester);

      expect(result).toEqual([
        { location: 'chest', quality: 'warmth', intensity: '2 — moderate' },
        { location: 'shoulders', quality: 'tightness', intensity: '4 — intense' },
      ]);
      expect(suggester).toHaveBeenCalledTimes(8);
    });

    it('breaks the loop and returns collected entries when a later suggester is cancelled', async () => {
      const loop = new SensationLoop();
      const suggester = vi.fn()
        .mockResolvedValueOnce('stomach')
        .mockResolvedValueOnce(null);

      const result = await loop.pickSensations(suggester);

      expect(result).toEqual([]);
      expect(suggester).toHaveBeenCalledTimes(2);
    });

    it('breaks the loop at intensity cancellation and returns collected entries', async () => {
      const loop = new SensationLoop();
      const suggester = vi.fn()
        .mockResolvedValueOnce('back')
        .mockResolvedValueOnce('pain')
        .mockResolvedValueOnce(undefined);

      const result = await loop.pickSensations(suggester);

      expect(result).toEqual([]);
      expect(suggester).toHaveBeenCalledTimes(3);
    });

    it('returns a partially-collected entry when cancellation happens after completing one', async () => {
      const loop = new SensationLoop();
      const suggester = vi.fn()
        .mockResolvedValueOnce('head')
        .mockResolvedValueOnce('tingling')
        .mockResolvedValueOnce('1 — mild')
        .mockResolvedValueOnce('more')
        .mockResolvedValueOnce(null);

      const result = await loop.pickSensations(suggester);

      expect(result).toEqual([{ location: 'head', quality: 'tingling', intensity: '1 — mild' }]);
      expect(suggester).toHaveBeenCalledTimes(5);
    });

    it('uses INTENSITIES values matching the FileClass format "N — label"', async () => {
      const loop = new SensationLoop();
      expect(loop.INTENSITIES).toEqual(
        expect.arrayContaining(['1 — mild', '5 — overwhelming']),
      );
    });

    it('passes locations and display items correctly to the suggester', async () => {
      const loop = new SensationLoop();
      const suggester = vi.fn()
        .mockResolvedValueOnce('head')
        .mockResolvedValueOnce(null);

      await loop.pickSensations(suggester);

      expect(suggester).toHaveBeenCalledWith(
        loop.LOCATIONS,
        loop.LOCATIONS,
        'Where? (sensation 1)',
      );
    });

    it('passes "done/more" values and display labels to the "another?" suggester call', async () => {
      const loop = new SensationLoop();
      const suggester = vi.fn()
        .mockResolvedValueOnce('neck')
        .mockResolvedValueOnce('numbness')
        .mockResolvedValueOnce('2 — moderate')
        .mockResolvedValueOnce('done');

      await loop.pickSensations(suggester);

      const anotherCall = suggester.mock.calls[3];
      expect(anotherCall[0]).toEqual(['done', 'more']);
      expect(anotherCall[1]).toEqual(['✓ done', '➕ add another']);
    });

    it('increments the sensation number in the prompt for subsequent iterations', async () => {
      const loop = new SensationLoop();
      const suggester = vi.fn()
        .mockResolvedValueOnce('arms')
        .mockResolvedValueOnce('buzzing')
        .mockResolvedValueOnce('1 — mild')
        .mockResolvedValueOnce('more')
        .mockResolvedValueOnce(null);

      await loop.pickSensations(suggester);

      const secondPlaceCall = suggester.mock.calls[4];
      expect(secondPlaceCall[2]).toBe('Where? (sensation 2)');
    });
  });
});
