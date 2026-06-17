// @ts-check

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StateCheckWizard } from '../../../../src/templater/wizards/state-check/multi-mode.js';
import { SensationLoop } from '../../../../src/templater/wizards/state-check/sensation-loop.js';
import { RecentDosePicker } from '../../../../src/templater/wizards/state-check/recent-dose-picker.js';

/**
 * Creates a mock suggester that always resolves to the given value.
 * @param {string|null|undefined} value
 * @returns {ReturnType<typeof vi.fn>}
 */
function mockSuggester(value) {
  return vi.fn().mockResolvedValue(value);
}

describe('StateCheckWizard', () => {
  describe('constructor', () => {
    it('initialises with default SensationLoop and RecentDosePicker when no deps injected', () => {
      const wizard = new StateCheckWizard();

      expect(wizard._sensationLoop).toBeInstanceOf(SensationLoop);
      expect(wizard._recentDosePicker).toBeInstanceOf(RecentDosePicker);
    });

    it('accepts injected SensationLoop and RecentDosePicker', () => {
      const customLoop = new SensationLoop({ locations: ['custom'] });
      const customPicker = new RecentDosePicker({ dataviewApi: {} });

      const wizard = new StateCheckWizard({
        sensationLoop: customLoop,
        recentDosePicker: customPicker,
      });

      expect(wizard._sensationLoop).toBe(customLoop);
      expect(wizard._recentDosePicker).toBe(customPicker);
    });
  });

  describe('run()', () => {
    describe('mode selection', () => {
      it('defaults to Quick state when suggester returns null for mode', async () => {
        const wizard = new StateCheckWizard();
        const suggester = vi.fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null);

        const result = await wizard.run(suggester);

        expect(result.mode).toBe('Quick state');
      });

      it('defaults to Quick state when suggester returns undefined for mode', async () => {
        const wizard = new StateCheckWizard();
        const suggester = vi.fn()
          .mockResolvedValueOnce(undefined)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null);

        const result = await wizard.run(suggester);

        expect(result.mode).toBe('Quick state');
      });
    });

    describe('Quick state flow', () => {
      it('returns correct result object for a full quick state flow', async () => {
        const wizard = new StateCheckWizard();
        const suggester = vi.fn()
          .mockResolvedValueOnce('Quick state')    // mode
          .mockResolvedValueOnce('2 — uncomfortable') // state
          .mockResolvedValueOnce('5 — baseline')    // energy
          .mockResolvedValueOnce('focus')           // intent
          .mockResolvedValueOnce('post-dose');      // trigger

        const result = await wizard.run(suggester);

        expect(result).toEqual({
          mode: 'Quick state',
          state: '2 — uncomfortable',
          energy: '5',
          energy_source: 'logged',
          intent: 'focus',
          trigger: 'post-dose',
          phase: '',
          linkedDose: '',
          sensations: [],
        });
      });

      it('sets energy_source to empty string when energy is skipped', async () => {
        const wizard = new StateCheckWizard();
        const suggester = vi.fn()
          .mockResolvedValueOnce('Quick state')
          .mockResolvedValueOnce('1 — mild edge')
          .mockResolvedValueOnce('(skip)')
          .mockResolvedValueOnce('chill out')
          .mockResolvedValueOnce('morning');

        const result = await wizard.run(suggester);

        expect(result.energy).toBe('');
        expect(result.energy_source).toBe('');
      });

      it('leaves phase, linkedDose, and sensations as empty defaults', async () => {
        const wizard = new StateCheckWizard();
        const suggester = vi.fn()
          .mockResolvedValueOnce('Quick state')
          .mockResolvedValueOnce('0 — calm')
          .mockResolvedValueOnce('7')
          .mockResolvedValueOnce('just noticing')
          .mockResolvedValueOnce('random');

        const result = await wizard.run(suggester);

        expect(result.phase).toBe('');
        expect(result.linkedDose).toBe('');
        expect(result.sensations).toEqual([]);
      });

      describe('cancellation behaviour', () => {
        it('returns empty state when state prompt is cancelled', async () => {
          const wizard = new StateCheckWizard();
          const suggester = vi.fn()
            .mockResolvedValueOnce('Quick state')
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce('5 — baseline')
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(null);

          const result = await wizard.run(suggester);

          expect(result.state).toBe('');
        });

        it('returns empty energy when energy prompt is cancelled', async () => {
          const wizard = new StateCheckWizard();
          const suggester = vi.fn()
            .mockResolvedValueOnce('Quick state')
            .mockResolvedValueOnce('2 — uncomfortable')
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce('focus')
            .mockResolvedValueOnce('work');

          const result = await wizard.run(suggester);

          expect(result.energy).toBe('');
          expect(result.energy_source).toBe('');
        });

        it('returns empty intent when intent prompt is cancelled', async () => {
          const wizard = new StateCheckWizard();
          const suggester = vi.fn()
            .mockResolvedValueOnce('Quick state')
            .mockResolvedValueOnce('3 — struggling')
            .mockResolvedValueOnce('4')
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce('social');

          const result = await wizard.run(suggester);

          expect(result.intent).toBe('');
        });

        it('returns empty trigger when trigger prompt is cancelled', async () => {
          const wizard = new StateCheckWizard();
          const suggester = vi.fn()
            .mockResolvedValueOnce('Quick state')
            .mockResolvedValueOnce('1 — mild edge')
            .mockResolvedValueOnce('6')
            .mockResolvedValueOnce('wind down')
            .mockResolvedValueOnce(null);

          const result = await wizard.run(suggester);

          expect(result.trigger).toBe('');
        });
      });
    });

    describe('Effect check-in flow', () => {
      it('returns correct result object for a full effect check-in flow', async () => {
        const mockSensationLoop = /** @type {*} */ ({
          pickSensations: vi.fn().mockResolvedValue([
            { location: 'head', quality: 'pressure', intensity: '3 — strong' },
          ]),
        });
        const mockRecentDosePicker = /** @type {*} */ ({
          pickLinkedDose: vi.fn().mockResolvedValue('📅 2025-06-09 ⏰ 19:25 — Blackberry CBG'),
        });
        const wizard = new StateCheckWizard({
          sensationLoop: mockSensationLoop,
          recentDosePicker: mockRecentDosePicker,
        });

        const suggester = vi.fn()
          .mockResolvedValueOnce('Effect check-in')  // mode
          .mockResolvedValueOnce('peak')               // phase
          .mockResolvedValueOnce('2 — uncomfortable')  // state
          .mockResolvedValueOnce('5 — baseline')       // energy
          .mockResolvedValueOnce('post-dose');         // trigger

        const result = await wizard.run(suggester);

        expect(result).toEqual({
          mode: 'Effect check-in',
          state: '2 — uncomfortable',
          energy: '5',
          energy_source: 'logged',
          intent: '',
          trigger: 'post-dose',
          phase: 'peak',
          linkedDose: '📅 2025-06-09 ⏰ 19:25 — Blackberry CBG',
          sensations: [{ location: 'head', quality: 'pressure', intensity: '3 — strong' }],
        });
      });

      it('returns empty intent for effect check-in branch', async () => {
        const mockSensationLoop = /** @type {*} */ ({
          pickSensations: vi.fn().mockResolvedValue([]),
        });
        const mockRecentDosePicker = /** @type {*} */ ({
          pickLinkedDose: vi.fn().mockResolvedValue('(none — no linked dose)'),
        });
        const wizard = new StateCheckWizard({
          sensationLoop: mockSensationLoop,
          recentDosePicker: mockRecentDosePicker,
        });

        const suggester = vi.fn()
          .mockResolvedValueOnce('Effect check-in')
          .mockResolvedValueOnce('onset')
          .mockResolvedValueOnce('0 — calm')
          .mockResolvedValueOnce('(skip)')
          .mockResolvedValueOnce('morning');

        const result = await wizard.run(suggester);

        expect(result.intent).toBe('');
      });

      describe('cancellation behaviour', () => {
        it('returns empty phase when phase prompt is cancelled and continues to sensations', async () => {
          const mockSensationLoop = /** @type {*} */ ({
            pickSensations: vi.fn().mockResolvedValue([]),
          });
          const mockRecentDosePicker = /** @type {*} */ ({
            pickLinkedDose: vi.fn().mockResolvedValue('(none — no linked dose)'),
          });
          const wizard = new StateCheckWizard({
            sensationLoop: mockSensationLoop,
            recentDosePicker: mockRecentDosePicker,
          });

          const suggester = vi.fn()
            .mockResolvedValueOnce('Effect check-in')
            .mockResolvedValueOnce(null)               // phase cancelled
            .mockResolvedValueOnce('1 — mild edge')     // state
            .mockResolvedValueOnce('3')                  // energy
            .mockResolvedValueOnce('work');             // trigger

          const result = await wizard.run(suggester);

          expect(result.phase).toBe('');
        });
      });
    });

    describe('energyValue helper (via run behaviour)', () => {
      it('extracts the leading integer from a labelled energy string', async () => {
        const wizard = new StateCheckWizard();
        const suggester = vi.fn()
          .mockResolvedValueOnce('Quick state')
          .mockResolvedValueOnce('0 — calm')
          .mockResolvedValueOnce('10 — peak')
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null);

        const result = await wizard.run(suggester);

        expect(result.energy).toBe('10');
        expect(result.energy_source).toBe('logged');
      });

      it('returns empty energy for skip token "(skip)"', async () => {
        const wizard = new StateCheckWizard();
        const suggester = vi.fn()
          .mockResolvedValueOnce('Quick state')
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce('(skip)')
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null);

        const result = await wizard.run(suggester);

        expect(result.energy).toBe('');
      });

      it('returns empty energy when suggester returns null', async () => {
        const wizard = new StateCheckWizard();
        const suggester = vi.fn()
          .mockResolvedValueOnce('Quick state')
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null);

        const result = await wizard.run(suggester);

        expect(result.energy).toBe('');
      });

      it('returns empty energy when suggester returns undefined', async () => {
        const wizard = new StateCheckWizard();
        const suggester = vi.fn()
          .mockResolvedValueOnce('Quick state')
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(undefined)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null);

        const result = await wizard.run(suggester);

        expect(result.energy).toBe('');
      });

      it('sets energy_source to "logged" when energy has a value', async () => {
        const wizard = new StateCheckWizard();
        const suggester = vi.fn()
          .mockResolvedValueOnce('Quick state')
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce('8')
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null);

        const result = await wizard.run(suggester);

        expect(result.energy_source).toBe('logged');
      });
    });
  });
});
