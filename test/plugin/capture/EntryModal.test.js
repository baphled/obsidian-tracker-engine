// @ts-check
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EntryModal } from '../../../src/plugin/capture/EntryModal.js';
import { createStore } from '../../../src/plugin/capture/reactive.js';
import { MockFileSystemAdapter } from '../../mocks/MockFileSystemAdapter.js';

/**
 * Build a mock FileClassReader with Cannabis Dose Log fields.
 * @returns {{ fields: Function, options: Function, range: Function, type: Function, tagFor: Function }}
 */
function createMockFileClassReader() {
  const fields = {
    product: { name: 'product', type: 'Select' },
    device: { name: 'device', type: 'Select' },
    amount: { name: 'amount', type: 'Number' },
    with_food: { name: 'with_food', type: 'Boolean' },
    note: { name: 'note', type: 'Input' },
  };
  return {
    fields: () => fields,
    options: (_fc, field) => {
      if (field === 'product') return ['SOMAÍ T10:C10', 'Blackberry CBG'];
      if (field === 'device') return ['PAX Mini', 'S&B Craft+'];
      return [];
    },
    range: (_fc, field) => (field === 'amount' ? { min: 0, max: 100, step: 0.5 } : {}),
    type: (_fc, field) => fields[field]?.type || null,
    tagFor: () => '#type/cannabis-dose-log',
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
      fsAdapter: fs,
      fileClassReader: reader,
      fileClassName: 'Cannabis Dose Log',
    });

    expect(modal).toBeInstanceOf(EntryModal);
    expect(modal._fileClassReader).toBe(reader);
    expect(modal._fsAdapter).toBe(fs);
  });

  it('defaults fileClassName to null when not passed (picker mode)', () => {
    const modal = new EntryModal(app, {
      fsAdapter: fs,
      fileClassReader: reader,
    });

    expect(modal._fileClassName).toBeNull();
  });

  it('resolves the configured Evening folder for emoji-prefixed Wind-Down Routine', () => {
    const modal = new EntryModal(app, {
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
        tracker: () => ({ overrides }),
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
    it('shows picker buttons when no fileClassName is passed', async () => {
      const modal = new EntryModal(app, {
        fsAdapter: fs,
        fileClassReader: reader,
      });

      await modal.onOpen();

      const pickerButtons = modal.contentEl.querySelectorAll('button[data-tracker-tag]');
    expect(pickerButtons.length).toBe(24);
    });

    it('does not show a form in picker mode', async () => {
      const modal = new EntryModal(app, {
        fsAdapter: fs,
        fileClassReader: reader,
      });

      await modal.onOpen();

      expect(modal.contentEl.querySelector('form')).toBeNull();
    });

    it('direct mode with fileClassName skips picker and shows form', async () => {
      const modal = new EntryModal(app, {
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      expect(modal.contentEl.querySelector('form')).not.toBeNull();
      expect(modal.contentEl.querySelectorAll('button[data-tracker-tag]').length).toBe(0);
    });

    it('selecting a tracker type transitions to the form phase', async () => {
      const modal = new EntryModal(app, {
        fsAdapter: fs,
        fileClassReader: reader,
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
        fsAdapter: fs,
        fileClassReader: reader,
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
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      expect(modal._detachCascade).not.toBeNull();
    });

    it('does NOT attach cascade for non-Cannabis trackers', async () => {
      const modal = new EntryModal(app, {
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Sleep',
      });

      await modal.onOpen();

      expect(modal._detachCascade).toBeNull();
    });

    it('does NOT attach cascade for Nicotine Log', async () => {
      const modal = new EntryModal(app, {
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Nicotine Log',
      });

      await modal.onOpen();

      expect(modal._detachCascade).toBeNull();
    });
  });

  // ── M4: Generic folder resolution ────────────────────────────────────────

  describe('folder resolution (M4)', () => {
    it('resolves Cannabis folder from ConfigDefaults', async () => {
      const modal = new EntryModal(app, {
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
      });

      await modal.onOpen();

      const folder = modal._resolveFolder();
      expect(folder).toContain('Cannabis');
    });

    it('resolves Sleep folder from ConfigDefaults', async () => {
      const modal = new EntryModal(app, {
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Daily Sleep Tracker',
      });

      await modal.onOpen();

      const folder = modal._resolveFolder();
      expect(folder).toContain('Sleep');
    });

    it('resolves Exercise folder from ConfigDefaults', async () => {
      const modal = new EntryModal(app, {
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Exercise Log',
      });

      await modal.onOpen();

      const folder = modal._resolveFolder();
      expect(folder).toContain('Exercise');
    });

    it('uses explicit folder override when provided', async () => {
      const modal = new EntryModal(app, {
        fsAdapter: fs,
        fileClassReader: reader,
        fileClassName: 'Cannabis Dose Log',
        folder: 'Custom/Path',
      });

      await modal.onOpen();

      const folder = modal._resolveFolder();
      expect(folder).toBe('Custom/Path');
    });

    it('writes to the ConfigDefaults folder on submit', async () => {
      const modal = new EntryModal(app, {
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
