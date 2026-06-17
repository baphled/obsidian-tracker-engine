// @ts-check

/**
 * Repeatable body-map sensation picker loop extracted from the 📊 State Check
 * template's `pickSensations()` function.
 *
 * Each iteration collects one coherent sensation as a structured object
 * `{ location, quality, intensity }` so two simultaneous sensations in
 * different places are kept as distinct list items.
 *
 * The `suggester` callback: async (items, displayItems, prompt) => value
 * In templates: wraps tp.system.suggester(items, displayItems, false, prompt)
 * In tests: a mock returning controlled values.
 *
 * Cancelling at any point (returns null/undefined) stops the loop and returns
 * whatever has been collected so far.
 */
export class SensationLoop {
  /** @readonly */
  LOCATIONS;

  /** @readonly */
  QUALITIES;

  /** @readonly */
  INTENSITIES;

  /**
   * @param {object} [opts]
   * @param {string[]} [opts.locations]
   * @param {string[]} [opts.qualities]
   * @param {string[]} [opts.intensities]
   */
  constructor({ locations, qualities, intensities } = {}) {
    this.LOCATIONS = locations ?? [
      'head', 'neck', 'shoulders', 'chest', 'arms', 'hands',
      'back', 'stomach', 'hips', 'legs', 'feet',
    ];

    this.QUALITIES = qualities ?? [
      'tingling', 'numbness', 'pressure', 'tightness', 'warmth', 'cold',
      'pain', 'buzzing', 'fluttering', 'empty', 'heavy', 'light',
      'twitching', 'cramping',
    ];

    this.INTENSITIES = intensities ?? [
      '1 — mild', '2 — moderate', '3 — strong', '4 — intense', '5 — overwhelming',
    ];
  }

  /**
   * Run the sensation-picking loop.
   *
   * @param {function(string[], string[], string): Promise<string|null|undefined>} suggester
   * @returns {Promise<Array<{location: string, quality: string, intensity: string}>>}
   */
  async pickSensations(suggester) {
    /** @type {Array<{location: string, quality: string, intensity: string}>} */
    const sensations = [];

    while (true) {
      const location = await suggester(
        this.LOCATIONS, this.LOCATIONS,
        `Where? (sensation ${sensations.length + 1})`,
      );
      if (location === null || location === undefined) break;

      const quality = await suggester(
        this.QUALITIES, this.QUALITIES,
        `What does "${location}" feel like?`,
      );
      if (quality === null || quality === undefined) break;

      const intensity = await suggester(
        this.INTENSITIES, this.INTENSITIES,
        `How strong is "${location} · ${quality}"?`,
      );
      if (intensity === null || intensity === undefined) break;

      sensations.push({ location, quality, intensity });

      const more = await suggester(
        ['done', 'more'],
        ['✓ done', '➕ add another'],
        `Added [${sensations.map((s) => `${s.location} · ${s.quality} · ${s.intensity}`).join('; ')}] — another sensation?`,
      );
      if (more !== 'more') break;
    }

    return sensations;
  }
}
