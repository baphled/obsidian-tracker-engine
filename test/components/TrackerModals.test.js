// @ts-check
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { TrackerModals } from '../../src/components/TrackerModals.js';
import { MockObsidianAdapter } from '../mocks/MockObsidianAdapter.js';
import { createTestI18n } from '../helpers/i18n.js';

describe('TrackerModals', () => {
  // Provide global app for mock SuggestModal/Modal (Obsidian global in real env)
  beforeAll(() => { globalThis.app = {}; });
  afterAll(() => { delete globalThis.app; });
  /** @type {TrackerModals} */
  let modals;
  /** @type {MockObsidianAdapter} */
  let obs;
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;

  beforeEach(() => {
    i18n = createTestI18n();
    obs = new MockObsidianAdapter({ i18n });
    modals = new TrackerModals({ obsAdapter: obs, i18n });
  });

  it('returns null from pickFrom when SuggestModal is unavailable', async () => {
    const noModalObs = new MockObsidianAdapter({ i18n });
    /** @type {any} */ (noModalObs).SuggestModal = null;
    const m = new TrackerModals(/** @type {any} */ ({ obsAdapter: noModalObs, i18n }));
    const result = await m.pickFrom(['a', 'b'], 'test');
    expect(result).toBeNull();
  });

  it('returns null from askNumber when Modal is unavailable', async () => {
    const noModalObs = new MockObsidianAdapter({ i18n });
    /** @type {any} */ (noModalObs).Modal = null;
    const m = new TrackerModals(/** @type {any} */ ({ obsAdapter: noModalObs, i18n }));
    const result = await m.askNumber('how many?');
    expect(result).toBeNull();
  });

  it('returns null from askText when Modal is unavailable', async () => {
    const noModalObs = new MockObsidianAdapter({ i18n });
    /** @type {any} */ (noModalObs).Modal = null;
    const m = new TrackerModals(/** @type {any} */ ({ obsAdapter: noModalObs, i18n }));
    const result = await m.askText('what?');
    expect(result).toBeNull();
  });

  it('returns null from askMulti when Modal is unavailable', async () => {
    const noModalObs = new MockObsidianAdapter({ i18n });
    /** @type {any} */ (noModalObs).Modal = null;
    const m = new TrackerModals(/** @type {any} */ ({ obsAdapter: noModalObs, i18n }));
    const result = await m.askMulti(['a', 'b'], 'pick');
    expect(result).toBeNull();
  });

  it('pickFrom resolves when SuggestModal chooses via _simulateChoose', async () => {
    // Set up a mock SuggestModal that auto-chooses on open
    /** @type {any} */
    const MockSuggestModal = obs.SuggestModal;
    MockSuggestModal._nextResult = 'chosen-value';

    const result = await modals.pickFrom(['chosen-value', 'other'], 'test');

    // Should resolve with the pre-set value
    expect(result).toBe('chosen-value');
  });

  it('pickYesNo resolves true for "yes"', async () => {
    /** @type {any} */
    const MockSuggestModal = obs.SuggestModal;
    MockSuggestModal._nextResult = 'yes';
    const result = await modals.pickYesNo('confirm?');
    expect(result).toBe(true);
  });

  it('pickYesNo resolves false for "no"', async () => {
    /** @type {any} */
    const MockSuggestModal = obs.SuggestModal;
    MockSuggestModal._nextResult = 'no';
    const result = await modals.pickYesNo('confirm?');
    expect(result).toBe(false);
  });

  it('pickYesNo resolves null for cancel', async () => {
    /** @type {any} */
    const MockSuggestModal = obs.SuggestModal;
    MockSuggestModal._nextResult = 'not-yes-or-no';
    const result = await modals.pickYesNo('confirm?');
    expect(result).toBeNull();
  });

  it('pickMany returns null when nothing selected', async () => {
    const result = await modals.pickMany([{ label: 'a', value: 'a' }], { placeholder: 'pick' });
    // With no mock result set, MockSuggestModal._nextResult is null
    // So pickFrom returns null immediately (no modal open)
    expect(result).toBeNull();
  });

  it('pickMany with initial selection returns those values', async () => {
    // Test the path where pickMany loops but gets no additional picks
    /** @type {any} */
    const MockSuggestModal = obs.SuggestModal;
    MockSuggestModal._nextResult = '✓ done';
    const result = await modals.pickMany(
      [{ label: 'a', value: 'a' }],
      { initialSelected: ['a'], placeholder: 'pick' }
    );
    expect(result).toEqual(['a']);
  });

  it('handles null obsAdapter gracefully', async () => {
    const m = new TrackerModals(/** @type {any} */ ({ i18n }));
    const r = await m.pickFrom(['a'], 'test');
    expect(r).toBeNull();
    const r2 = await m.askNumber('test');
    expect(r2).toBeNull();
    const r3 = await m.askText('test');
    expect(r3).toBeNull();
    const r4 = await m.askMulti(['a'], 'test');
    expect(r4).toBeNull();
  });
});
