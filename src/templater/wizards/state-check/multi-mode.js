// @ts-check
/**
 * StateCheckWizard — multi-mode wizard for the 📊 State Check template.
 *
 * Dispatches between "Quick state" (state → energy → intent → trigger) and
 * "Effect check-in" (linked dose → phase → sensations → state → energy → trigger)
 * based on the user's mode selection. Dependencies (SensationLoop, RecentDosePicker)
 * are injected via the constructor so tests can provide mocks.
 *
 * The `suggester` callback decouples from `tp.system.suggester`:
 *   - In templates: `(items, display, prompt) => tp.system.suggester(items, display, false, prompt)`
 *   - In tests: a vi.fn() mock returning controlled values.
 *
 * British English throughout.
 *
 * @module templater/wizards/state-check/multi-mode
 */

import { SensationLoop } from './sensation-loop.js';
import { RecentDosePicker } from './recent-dose-picker.js';

// ── Pure helper functions ──────────────────────────────────────────────

/**
 * Returns empty string when value is null or undefined.
 * @param {*} v
 * @returns {string}
 */
function orBlank(v) {
  return (v === null || v === undefined) ? '' : v;
}

/**
 * Returns empty string when value matches the skip token.
 * @param {*} v
 * @param {string} [skipToken]
 * @returns {string}
 */
function pickOrBlank(v, skipToken) {
  const r = orBlank(v);
  return (skipToken && r === skipToken) ? '' : r;
}

/**
 * Extracts the leading integer from a labelled energy string.
 * Returns empty string for the skip token, null, undefined, or non-numeric input.
 * @param {*} label
 * @returns {string}
 */
function energyValue(label) {
  const v = pickOrBlank(label, '(skip)');
  if (v === '') return '';
  const m = String(v).match(/^(\d+)/);
  return m ? m[1] : '';
}

// ── StateCheckWizard class ─────────────────────────────────────────────

export class StateCheckWizard {
  /** @readonly */
  MODE_QUICK = 'Quick state';

  /** @readonly */
  MODE_EFFECT = 'Effect check-in';

  /** @readonly */
  MODES = ['Quick state', 'Effect check-in'];

  /** @readonly */
  STATES = [
    '(skip)', '0 — calm', '1 — mild edge', '2 — uncomfortable',
    '3 — struggling', '4 — urgent', '5 — crisis',
  ];

  /** @readonly */
  INTENTS = [
    '(skip)', 'chill out', 'wind down', 'settle / ground', 'focus',
    'get moving / activate', 'ease overwhelm', 'just noticing',
  ];

  /** @readonly */
  TRIGGERS = ['morning', 'post-dose', 'post-meal', 'social', 'work', 'random', 'other'];

  /** @readonly */
  PHASES = ['onset', 'peak', 'tail'];

  /** @readonly */
  ENERGIES = [
    '(skip)', '0 — depleted', '1', '2', '3', '4', '5 — baseline',
    '6', '7', '8', '9', '10 — peak',
  ];

  /** @readonly */
  SOMATIC_LOCATIONS = [
    'head', 'neck', 'shoulders', 'chest', 'arms', 'hands',
    'back', 'stomach', 'hips', 'legs', 'feet',
  ];

  /** @readonly */
  SOMATIC_QUALITIES = [
    'tingling', 'numbness', 'pressure', 'tightness', 'warmth', 'cold',
    'pain', 'buzzing', 'fluttering', 'empty', 'heavy', 'light',
    'twitching', 'cramping',
  ];

  /** @readonly */
  SOMATIC_INTENSITIES = [
    '1 — mild', '2 — moderate', '3 — strong', '4 — intense', '5 — overwhelming',
  ];

  /**
   * @param {object} [deps]
   * @param {object} [deps.sensationLoop] - SensationLoop instance (optional)
   * @param {object} [deps.recentDosePicker] - RecentDosePicker instance (optional)
   */
  constructor({ sensationLoop, recentDosePicker } = {}) {
    /** @type {object} */
    this._sensationLoop = sensationLoop || new SensationLoop({
      locations: this.SOMATIC_LOCATIONS,
      qualities: this.SOMATIC_QUALITIES,
      intensities: this.SOMATIC_INTENSITIES,
    });
    /** @type {object} */
    this._recentDosePicker = recentDosePicker || new RecentDosePicker();
  }

  /**
   * Run the multi-mode wizard.
   *
   * @param {function(string[], string[], string): Promise<string|null|undefined>} suggester
   * @returns {Promise<{mode: string, state: string, energy: string, energy_source: string, intent: string, trigger: string, phase: string, linkedDose: string, sensations: Array<{location: string, quality: string, intensity: string}>}>}
   */
  async run(suggester) {
    let mode = orBlank(await suggester(this.MODES, this.MODES, 'Mode? (Quick state / Effect check-in)'));
    if (!mode) mode = this.MODE_QUICK;

    let state = '';
    let energy = '';
    let intent = '';
    let trigger = '';
    let phase = '';
    let linkedDose = '';
    /** @type {Array<{location: string, quality: string, intensity: string}>} */
    let sensations = [];

    if (mode === this.MODE_QUICK) {
      state = pickOrBlank(await suggester(this.STATES, this.STATES, 'State? (or skip)'), '(skip)');
      energy = energyValue(await suggester(this.ENERGIES, this.ENERGIES, 'Energy? (0=depleted → 5=baseline → 10=peak, or skip)'));
      intent = pickOrBlank(await suggester(this.INTENTS, this.INTENTS, 'What do you want from this moment? (or skip)'), '(skip)');
    } else {
      linkedDose = await this._recentDosePicker.pickLinkedDose(suggester);
      phase = pickOrBlank(await suggester(this.PHASES, this.PHASES, 'Phase? (onset / peak / tail)'));
      sensations = await this._sensationLoop.pickSensations(suggester);
      state = pickOrBlank(await suggester(this.STATES, this.STATES, 'State? (or skip)'), '(skip)');
      energy = energyValue(await suggester(this.ENERGIES, this.ENERGIES, 'Energy? (0=depleted → 5=baseline → 10=peak, or skip)'));
    }

    trigger = pickOrBlank(await suggester(this.TRIGGERS, this.TRIGGERS, 'Trigger?'));

    const energy_source = (energy === '') ? '' : 'logged';

    return { mode, state, energy, energy_source, intent, trigger, phase, linkedDose, sensations };
  }
}
