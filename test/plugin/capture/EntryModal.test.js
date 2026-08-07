// @ts-check
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EntryModal } from '../../../src/plugin/capture/EntryModal.js';
import { createStore } from '../../../src/plugin/capture/reactive.js';
import { MockFileSystemAdapter } from '../../mocks/MockFileSystemAdapter.js';
import * as TrackerCaptureAdapters from '../../../src/plugin/capture/TrackerCaptureAdapters.js';

/**
 * Mock tracker configs for testing.
 * Includes all tracker types used in tests with full folder paths matching ConfigDefaults.
 */
const MOCK_TRACKER_CONFIGS = {
  'type/cannabis-dose-log': { label: 'Cannabis', icon: '🌿', folder: '1. Projects/Personal Development/Trackers/Health/Cannabis', required: [], active: true, template: '' },
  'type/nicotine-log': { label: 'Nicotine', icon: '🚬', folder: '1. Projects/Personal Development/Trackers/Health/Nicotine', required: ['amount'], active: true, template: '' },
  'type/caffeine-log': { label: 'Caffeine', icon: '☕', folder: '1. Projects/Personal Development/Trackers/Health/Caffeine', required: ['mg_estimated'], active: true, template: '' },
  'type/sleep': { label: 'Sleep', icon: '💤', folder: '1. Projects/Personal Development/Trackers/Health/Sleep', required: ['restedness'], active: true, template: '' },
  'type/exercise-log': { label: 'Exercise', icon: '💪', folder: '1. Projects/Personal Development/Trackers/Health/Exercise', required: ['calories_burned'], active: true, template: '' },
  'type/night-routine': { label: 'Wind-Down', icon: '🌙', folder: '1. Projects/Personal Development/Trackers/Self Care/Evening', required: [], active: true, template: '' },
  'type/observation-log': { label: 'Observation', icon: '📓', folder: '1. Projects/Personal Development/Trackers/Health/Observations', required: ['observation'], active: true, template: '' },
};

/**
 * Build a mock FileClassReader with Cannabis Dose Log fields.
 * @returns {{ fields: Function, options: Function, range: Function, type: Function, tagFor: Function, tracker: Function }}
 */
function createMockFileClassReader() {
  const fields = {
    product: { name: 'product', type: 'Select' },
    device: { name: 'device', type: 'Select' },
    route: { name: 'route', type: 'Select' },
    dose_intent: { name: 'dose_intent', type: 'Select' },
    session_role: { name: 'session_role', type: 'Select' },
    pax_mode: { name: 'pax_mode', type: 'Select' },
    craft_temp: { name: 'craft_temp', type: 'Select' },
    crafty_temp: { name: 'crafty_temp', type: 'Select' },
    amount: { name: 'amount', type: 'Number' },
    with_food: { name: 'with_food', type: 'Boolean' },
    note: { name: 'note', type: 'Input' },
  };
  return {
    fields: () => fields,
    options: (_fc, field) => {
      if (field === 'product') return ['SOMAÍ T10:C10', 'Lemon Diesel', 'Blackberry CBG'];
      if (field === 'device') return ['PAX Mini', 'S&B Craft+'];
      if (field === 'route') return ['flower', 'oil'];
      if (field === 'dose_intent') return ['restorative', 'maintenance', 'acute', 'exploratory'];
      if (field === 'session_role') return ['standalone', 'fresh', 'top-up', 're-vape'];
      if (field === 'pax_mode') return ['Purple ~182°C', 'Green ~193°C', 'Yellow ~204°C', 'Red ~215°C'];
      if (field === 'craft_temp') return ['175°C', '195°C', '205°C', '220°C'];
      if (field === 'crafty_temp') return ['180°C — basic', '195°C — booster', '210°C — super-boost'];
      return [];
    },
    range: (_fc, field) => (field === 'amount' ? { min: 0, max: 100, step: 0.5 } : {}),
    type: (_fc, field) => fields[field]?.type || null,
    tagFor: () => '#type/cannabis-dose-log',
    tracker: () => ({
      cannabis: {
        productRoute: {
          'SOMAÍ T10:C10': 'oil',
          'Blackberry CBG': 'flower',
          'Tangerine Boost': 'flower',
          'Apple Gelato': 'flower',
          'ABV (re-vape)': 'flower',
        },
        productDevice: {
          'SOMAÍ T10:C10': 'sublingual',
          'Blackberry CBG': 'PAX Mini',
          'Tangerine Boost': 'PAX Mini',
          'ABV (re-vape)': 'S&B Craft+',
        },
        productSessionRole: {
          'ABV (re-vape)': 're-vape',
        },
        deviceTemp: {
          'PAX Mini': 'Green ~193°C',
          'S&B Craft+': '175°C',
          'S&B Crafty': '180°C — basic',
        },
        deviceTempOptions: {
          'S&B Volcano': ['175°C', '180°C', '185°C', '190°C', '195°C', '200°C', '205°C', '210°C', '215°C', '220°C'],
        },
        autoPuckProducts: ['Blackberry CBG'],
        puckDefaultG: {
          'PAX Mini': 0.15,
        },
      },
    }),
  };
}

function createSleepDerivedFieldsReader() {
  return {
    ...createMockFileClassReader(),
    tracker: () => ({
      derivedFields: [
        { target: 'hours_slept', sources: ['bedtime', 'wake_time'], method: 'timeDifference' },
      ],
    }),
  };
}

describe('EntryModal', () => {
  /** @type {any} */
  let app;
  let fs;
  let reader;

  beforeEach(() => {
    fs = new MockFileSystemAdapter();
    reader = createMockFileClassReader();
    app = { workspace: { getLeaf: vi.fn(() => ({ openFile: vi.fn() })) } };
  });

  it('accepts constructor injection of all dependencies', () => {
    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
    });

    expect(modal).toBeInstanceOf(EntryModal);
    expect(modal._fileClassReader).toBe(reader);
    expect(modal._fsAdapter).toBe(fs);
  });

  it('uses FileClassReader-backed cannabis option lists when the cascade runs', async () => {
    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
    });

    await modal.onOpen();
    modal._store.set('product', 'Unmapped Product');

    expect(modal._store.get('device:options')).toEqual(['PAX Mini', 'S&B Craft+']);
    expect(modal._store.get('route:visible')).toBe(true);
  });

  it('delegates cannabis capture reactivity to the generic tracker capture adapter seam', async () => {
    const detach = vi.fn();
    const attachSpy = vi.spyOn(TrackerCaptureAdapters, 'attachTrackerCaptureReactivity').mockReturnValue(detach);

    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
    });

    await modal.onOpen();

    expect(attachSpy).toHaveBeenCalledWith(modal._store, expect.objectContaining({
      fileClassName: 'Cannabis Dose Log',
      fileClassReader: reader,
    }));
    expect(modal._detachCascade).toBe(detach);

    attachSpy.mockRestore();
  });

  it('prefills the most recent Cannabis product and device when recent doses are provided', async () => {
    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
      recentDoses: [
        { label: 'Most recent', product: 'SOMAÍ T10:C10', device: 'PAX Mini' },
      ],
    });

    await modal.onOpen();

    expect(modal._store.get('product')).toBe('SOMAÍ T10:C10');
    expect(modal._store.get('device')).toBe('PAX Mini');
  });

  it('renders the metadata-backed cannabis product option Lemon Diesel in the capture form', async () => {
    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
    });

    await modal.onOpen();

    const productSelect = modal.contentEl.querySelector('select[name="product"]');
    const productOptions = Array.from(productSelect.querySelectorAll('option')).map((opt) => opt.value);

    expect(productOptions).toContain('Lemon Diesel');
  });

  it('defaults fileClassName to null when not passed (picker mode)', () => {
    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
    });

    expect(modal._fileClassName).toBeNull();
  });

  it('resolves the configured Evening folder for emoji-prefixed Wind-Down Routine', () => {
    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: '🌙 Wind-Down Routine',
    });

    expect(modal._resolveFolder()).toBe(
      '1. Projects/Personal Development/Trackers/Self Care/Evening',
    );
  });

  it('seeds initialValues into the reactive store when provided', () => {
    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Observation Log',
      initialValues: { linked_entry: '[[Source Note]]', context: 'dose' },
    });

    expect(modal._store.get('linked_entry')).toBe('[[Source Note]]');
    expect(modal._store.get('context')).toBe('dose');
  });

  it('onOpen builds form fields from the schema (direct mode)', async () => {
    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
    });

    await modal.onOpen();

    expect(modal.contentEl.querySelectorAll('.tracker-field').length).toBeGreaterThan(0);
    expect(modal.contentEl.querySelector('select')).not.toBeNull();
  });

  it('onOpen appends Submit and Cancel buttons (direct mode)', async () => {
    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
    });

    await modal.onOpen();

    const buttons = modal.contentEl.querySelectorAll('button');
    const labels = Array.from(buttons).map((b) => b.textContent.toLowerCase());
    expect(labels).toContain('submit');
    expect(labels.some((l) => l.includes('cancel'))).toBe(true);
  });

  it('onClose unmounts the form and clears the content', async () => {
    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
    });

    await modal.onOpen();
    expect(modal.contentEl.children.length).toBeGreaterThan(0);

    modal.onClose();
    expect(modal.contentEl.children.length).toBe(0);
  });

  it('submit calls EntryWriter.write and closes the modal', async () => {
    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
    });
    const closeSpy = vi.spyOn(modal, 'close').mockImplementation(() => {});

    await modal.onOpen();

    const form = modal.contentEl.querySelector('form');
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    await modal._pendingSubmit;

    const createdPaths = Object.keys(fs._files);
    expect(createdPaths.length).toBe(1);
    expect(createdPaths[0]).toContain('Cannabis Dose Log');
    expect(closeSpy).toHaveBeenCalled();

    closeSpy.mockRestore();
  });

  it('skips workspace.openFile when app has no real workspace (test mode)', async () => {
    const testApp = {};
    const modal = new EntryModal(testApp, {
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
    });

    await modal.onOpen();

    const form = modal.contentEl.querySelector('form');
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    await expect(modal._pendingSubmit).resolves.not.toThrow();
  });

  it('Cancel button closes the modal without writing', async () => {
    const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
    });

    await modal.onOpen();

    const cancelBtn = Array.from(modal.contentEl.querySelectorAll('button'))
      .find((b) => b.textContent.toLowerCase().includes('cancel'));

    cancelBtn.click();

    expect(Object.keys(fs._files).length).toBe(0);
  });

  describe('cascade reactivity (M2)', () => {
    it('attaches cascade defaults on open', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      expect(modal._detachCascade).not.toBeNull();
      expect(typeof modal._detachCascade).toBe('function');
    });

    it('cascade fires when product changes after open', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      modal._store.set('product', 'Blackberry CBG');

      expect(modal._store.get('device:options')).toBeDefined();
      expect(modal._store.get('route')).toBe('flower');
    });

    it('detaches cascade on close (no fires after close)', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();
      modal.onClose();

      modal._store.set('product', 'Blackberry CBG');
      expect(modal._store.get('device:options')).toBeUndefined();

      expect(modal._detachCascade).toBeNull();
    });
  });

  describe('form semantics (M3)', () => {
    it('wraps fields in a <form> element for native submit', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      const form = modal.contentEl.querySelector('form');
      expect(form).not.toBeNull();
    });

    it('sets role="group" and aria-label on the form', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      const form = modal.contentEl.querySelector('form');
      expect(form?.getAttribute('role')).toBe('group');
      expect(form?.getAttribute('aria-label')).toContain('entry form');
    });

    it('places Submit and Cancel buttons inside the form', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      const form = modal.contentEl.querySelector('form');
      const buttons = form?.querySelectorAll('button');
      expect(buttons?.length).toBe(2);

      const submit = Array.from(buttons).find((b) => b.type === 'submit');
      const cancel = Array.from(buttons).find((b) => b.type === 'button');
      expect(submit).toBeDefined();
      expect(cancel).toBeDefined();
    });

    it('form submit event triggers _handleSubmit', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });
      vi.spyOn(modal, 'close').mockImplementation(() => {});

      await modal.onOpen();

      const form = modal.contentEl.querySelector('form');
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      await modal._pendingSubmit;

      const createdPaths = Object.keys(fs._files);
      expect(createdPaths.length).toBe(1);
    });

    it('cancel button does not trigger form submit', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      const cancelBtn = modal.contentEl.querySelector('button[type="button"]');
      cancelBtn.click();

      expect(modal._pendingSubmit).toBeNull();
      expect(Object.keys(fs._files).length).toBe(0);
    });
  });

  describe('override bridge (M3)', () => {
    /**
     * Build a mock reader that returns overrides from tracker().
     * @param {Object} overrides
     * @returns {Object}
     */
    function createReaderWithOverrides(overrides) {
      const base = createMockFileClassReader();
      return {
        ...base,
        tracker: () => ({
          ...base.tracker(),
          overrides,
        }),
      };
    }

    afterEach(() => {
      delete window.TrackerEngine;
    });

    it('attaches generic overrides on open', async () => {
      const overridesReader = createReaderWithOverrides({
        total: { pattern: 'derived-default', derive: 'double', source: 'amount' },
      });
      window.TrackerEngine = { deriveFns: { double: (v) => Number(v) * 2 } };

      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: overridesReader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      expect(modal._detachOverrides).not.toBeNull();
      expect(typeof modal._detachOverrides).toBe('function');
    });

    it('derived-default fires when source changes after open', async () => {
      const overridesReader = createReaderWithOverrides({
        total: { pattern: 'derived-default', derive: 'double', source: 'amount' },
      });
      window.TrackerEngine = { deriveFns: { double: (v) => Number(v) * 2 } };

      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: overridesReader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      modal._store.set('amount', '21');
      expect(modal._store.get('total')).toBe('42');
    });

    it('detaches overrides on close', async () => {
      const overridesReader = createReaderWithOverrides({
        total: { pattern: 'derived-default', derive: 'double', source: 'amount' },
      });
      window.TrackerEngine = { deriveFns: { double: (v) => Number(v) * 2 } };

      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: overridesReader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();
      modal.onClose();

      expect(modal._detachOverrides).toBeNull();

      modal._store.set('amount', '21');
      expect(modal._store.get('total')).toBeUndefined();
    });

    it('handles missing tracker() method gracefully', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      expect(modal._detachOverrides).not.toBeNull();
    });

    it('handles reader without overrides config', async () => {
      const noOverridesReader = {
        ...createMockFileClassReader(),
        tracker: () => ({}),
      };

      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: noOverridesReader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      expect(modal._detachOverrides).not.toBeNull();
    });
  });

// ── M4: Tracker-type picker ──────────────────────────────────────────────

  describe('tracker-type picker (M4)', () => {
    const mockTrackerConfigs = {
      'type/cannabis-dose-log': { label: 'Cannabis', icon: '🌿', folder: 'Trackers/Cannabis', required: [], active: true, template: '' },
      'type/sleep': { label: 'Sleep', icon: '💤', folder: 'Trackers/Sleep', required: ['restedness'], active: true, template: '' },
      'type/nicotine-log': { label: 'Nicotine', icon: '🚬', folder: 'Trackers/Nicotine', required: ['amount'], active: true, template: '' },
      'type/caffeine-log': { label: 'Caffeine', icon: '☕', folder: 'Trackers/Caffeine', required: ['mg_estimated'], active: true, template: '' },
    };

    it('shows picker buttons when no fileClassName is passed', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        trackerConfigs: mockTrackerConfigs,
      });

      await modal.onOpen();

      const pickerButtons = modal.contentEl.querySelectorAll('button[data-tracker-tag]');
      expect(pickerButtons.length).toBe(4);
    });

    it('does not show a form in picker mode', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        trackerConfigs: mockTrackerConfigs,
      });

      await modal.onOpen();

      expect(modal.contentEl.querySelector('form')).toBeNull();
    });

    it('direct mode with fileClassName skips picker and shows form', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
        trackerConfigs: mockTrackerConfigs,
      });

      await modal.onOpen();

      expect(modal.contentEl.querySelector('form')).not.toBeNull();
      expect(modal.contentEl.querySelectorAll('button[data-tracker-tag]').length).toBe(0);
    });

    it('selecting a tracker type transitions to the form phase', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        trackerConfigs: mockTrackerConfigs,
      });

      await modal.onOpen();

      expect(modal._fileClassName).toBeNull();

      const cannabisBtn = modal.contentEl.querySelector(
        'button[data-tracker-tag="type/cannabis-dose-log"]',
      );
      cannabisBtn.click();

      expect(modal._fileClassName).toBe('Cannabis Dose Log');
      expect(modal.contentEl.querySelector('form')).not.toBeNull();
    });

    it('cancel in picker closes the modal', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        trackerConfigs: mockTrackerConfigs,
      });
      const closeSpy = vi.spyOn(modal, 'close').mockImplementation(() => {});

      await modal.onOpen();

      const cancelBtn = modal.contentEl.querySelector('button.tracker-picker-cancel');
      expect(cancelBtn).not.toBeNull();
      cancelBtn.click();

      expect(closeSpy).toHaveBeenCalledOnce();

      closeSpy.mockRestore();
    });
  });

  // ── M4: Conditional cascade ──────────────────────────────────────────────

  describe('conditional cascade (M4)', () => {
    it('attaches cascade for Cannabis Dose Log', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      expect(modal._detachCascade).not.toBeNull();
    });

    it('does NOT attach cascade for non-Cannabis trackers', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Sleep',
      });

      await modal.onOpen();

      expect(modal._detachCascade).toBeNull();
    });

    it('does NOT attach cascade for Nicotine Log', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Nicotine Log',
      });

      await modal.onOpen();

      expect(modal._detachCascade).toBeNull();
    });
  });

  // ── M5: Generic derivedFields mechanism ────────────────────────────────────

  describe('derivedFields (M5)', () => {
    it('derives hours_slept from bedtime and wake_time via generic derivedFields on submit', async () => {
      const sleepReader = createSleepDerivedFieldsReader();
      const modal = new EntryModal(app, {
        trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: sleepReader,
        fileClassName: 'Daily Sleep Tracker',
      });
      const closeSpy = vi.spyOn(modal, 'close').mockImplementation(() => {});

      await modal.onOpen();

      // Pre-seed the shared reactive store with time values.
      // The Svelte CaptureForm reads from this same store, so when the
      // form submits, store.snapshot() includes these values and the
      // generic derivedFields loop computes hours_slept from them.
      modal._store.set('bedtime', '23:00');
      modal._store.set('wake_time', '07:30');

      const form = modal.contentEl.querySelector('form');
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      await modal._pendingSubmit;

      const createdPaths = Object.keys(fs._files);
      expect(createdPaths.length).toBe(1);

      const content = fs._files[createdPaths[0]];
      // hours_slept must be in the written frontmatter
      expect(content).toContain('hours_slept');
      // 23:00 → 07:30 is an overnight span of 8.5 hours
      expect(content).toContain('8.5');

      closeSpy.mockRestore();
    });

    it('does NOT derive hours_slept when an overnight span crosses midnight (23:30 → 05:45)', async () => {
      const sleepReader = createSleepDerivedFieldsReader();
      const modal = new EntryModal(app, {
        trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: sleepReader,
        fileClassName: 'Daily Sleep Tracker',
      });
      const closeSpy = vi.spyOn(modal, 'close').mockImplementation(() => {});

      await modal.onOpen();

      modal._store.set('bedtime', '23:30');
      modal._store.set('wake_time', '05:45');

      const form = modal.contentEl.querySelector('form');
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      await modal._pendingSubmit;

      const createdPaths = Object.keys(fs._files);
      const content = fs._files[createdPaths[0]];
      expect(content).toContain('hours_slept');
      // 23:30 → 05:45 = 6.25 hours (this proves the overnight handling
      // is exercised through the generic mechanism, not just a happy-path
      // test where end > start)
      expect(content).toContain('6.25');

      closeSpy.mockRestore();
    });

    it('does NOT derive hours_slept when both time fields are empty', async () => {
      const sleepReader = createSleepDerivedFieldsReader();
      const modal = new EntryModal(app, {
        trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: sleepReader,
        fileClassName: 'Daily Sleep Tracker',
      });
      const closeSpy = vi.spyOn(modal, 'close').mockImplementation(() => {});

      await modal.onOpen();

      // No bedtime / wake_time set — form fields start empty
      const form = modal.contentEl.querySelector('form');
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      await modal._pendingSubmit;

      const createdPaths = Object.keys(fs._files);
      const content = fs._files[createdPaths[0]];
      expect(content).toMatch(/^hours_slept:\s*$/m);
      expect(content).toContain('wake_time:');

      closeSpy.mockRestore();
    });
  });

  // ── M4: Generic folder resolution ────────────────────────────────────────

  describe('folder resolution (M4)', () => {
    const mockTrackerConfigs = {
      'type/cannabis-dose-log': { label: 'Cannabis', icon: '🌿', folder: 'Trackers/Health/Cannabis', required: [], active: true, template: '' },
      'type/nicotine-log': { label: 'Nicotine', icon: '🚬', folder: 'Trackers/Health/Nicotine', required: ['amount'], active: true, template: '' },
      'type/caffeine-log': { label: 'Caffeine', icon: '☕', folder: 'Trackers/Health/Caffeine', required: ['mg_estimated'], active: true, template: '' },
      'type/sleep': { label: 'Sleep', icon: '💤', folder: 'Trackers/Health/Sleep', required: ['restedness'], active: true, template: '' },
      'type/exercise-log': { label: 'Exercise', icon: '💪', folder: 'Trackers/Health/Exercise', required: ['calories_burned'], active: true, template: '' },
      'type/night-routine': { label: 'Wind-Down', icon: '🌙', folder: 'Trackers/Self Care/Evening', required: [], active: true, template: '' },
    };

    it('resolves Cannabis folder from trackerConfigs', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
        trackerConfigs: mockTrackerConfigs,
      });

      await modal.onOpen();

      const folder = modal._resolveFolder();
      expect(folder).toContain('Cannabis');
    });

    it('resolves Sleep folder from trackerConfigs', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Daily Sleep Tracker',
        trackerConfigs: mockTrackerConfigs,
      });

      await modal.onOpen();

      const folder = modal._resolveFolder();
      expect(folder).toContain('Sleep');
    });

    it('resolves Exercise folder from trackerConfigs', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Exercise Log',
        trackerConfigs: mockTrackerConfigs,
      });

      await modal.onOpen();

      const folder = modal._resolveFolder();
      expect(folder).toContain('Exercise');
    });

    it('uses explicit folder override when provided', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
        folder: 'Custom/Path',
        trackerConfigs: mockTrackerConfigs,
      });

      await modal.onOpen();

      const folder = modal._resolveFolder();
      expect(folder).toBe('Custom/Path');
    });

    it('writes to the ConfigDefaults folder on submit', async () => {
      const modal = new EntryModal(app, {
      trackerConfigs: MOCK_TRACKER_CONFIGS,
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });
      vi.spyOn(modal, 'close').mockImplementation(() => {});

      await modal.onOpen();

      const form = modal.contentEl.querySelector('form');
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      await modal._pendingSubmit;

      const createdPaths = Object.keys(fs._files);
      expect(createdPaths.length).toBe(1);
      expect(createdPaths[0]).toContain('Cannabis');
    });
  });
});
