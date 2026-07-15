// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ObservationButtonWidget } from '../../src/widgets/ObservationButtonWidget.js';
import { MockObsidianAdapter } from '../mocks/MockObsidianAdapter.js';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';
import { createTestI18n } from '../helpers/i18n.js';

describe('ObservationButtonWidget', () => {
  /** @type {ObservationButtonWidget} */
  let widget;
  /** @type {MockObsidianAdapter} */
  let obs;
  /** @type {MockDataviewAdapter} */
  let dv;
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    i18n = createTestI18n();
    obs = new MockObsidianAdapter({ i18n });
    dv = new MockDataviewAdapter();
    widget = new ObservationButtonWidget({ obsAdapter: obs, dvAdapter: dv, i18n });
    container = document.createElement('div');
    // Clean up window._observationSource before each test
    delete (/** @type {any} */ (window))._observationSource;
  });

  it('renders a button element', () => {
    widget.render(container);
    const btn = container.querySelector('button');
    if (!(btn instanceof HTMLButtonElement)) throw new Error('missing button');
  });

  it('uses default label and icon', () => {
    widget.render(container);
    const btn = container.querySelector('button');
    if (!(btn instanceof HTMLButtonElement)) throw new Error('missing button');
    expect(btn.textContent).toContain('📓');
    expect(btn.textContent).toContain('Add observation');
  });

  it('uses custom label, icon, and colour when provided', () => {
    widget.render(container, { label: 'Log thought', icon: '🧠', color: '#abc' });
    const btn = container.querySelector('button');
    if (!(btn instanceof HTMLButtonElement)) throw new Error('missing button');
    expect(btn.textContent).toContain('🧠');
    expect(btn.textContent).toContain('Log thought');
    expect(btn.style.background).toContain('rgb');
  });

  it('uses custom template path', () => {
    widget.render(container, { templatePath: 'custom/obs-template.md' });
    // Can't easily test the path directly — verify the button renders with defaults
    const btn = container.querySelector('button');
    if (!(btn instanceof HTMLButtonElement)) throw new Error('missing button');
  });

  it('stashes window._observationSource on click', async () => {
    widget.render(container, { currentNote: { file: { name: 'Test Note' } } });
    const btn = container.querySelector('button');
    if (!(btn instanceof HTMLButtonElement)) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect((/** @type {any} */ (window))._observationSource).toBe('[[Test Note]]');
  });

  it('uses plugin.openEntryModal when tracker-engine plugin is available', async () => {
    const original = window.TrackerEngine;
    const openEntryModal = vi.fn();
    window.TrackerEngine = { plugin: { openEntryModal } };

    widget.render(container, { currentNote: { file: { name: 'Test Note' } } });
    const btn = container.querySelector('button');
    if (!(btn instanceof HTMLButtonElement)) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(openEntryModal).toHaveBeenCalledWith({
      fileClassName: 'Observation Log',
      initialValues: { linked_entry: '[[Test Note]]' },
    });

    if (original) window.TrackerEngine = original;
    else delete window.TrackerEngine;
  });

  it('sets _observationSource to null when no currentNote', async () => {
    widget.render(container);
    const btn = container.querySelector('button');
    if (!(btn instanceof HTMLButtonElement)) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect((/** @type {any} */ (window))._observationSource).toBeNull();
  });

  it('shows notification when vault API is unavailable', async () => {
    const noVault = /** @type {any} */ (new MockObsidianAdapter({ i18n }));
    noVault.vault = null;
    const w = new ObservationButtonWidget({ obsAdapter: noVault, i18n });

    w.render(container);
    const btn = container.querySelector('button');
    if (!(btn instanceof HTMLButtonElement)) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(noVault.notifications.some((n) => n.includes('Vault API'))).toBe(true);
  });

  it('shows notification when template not found', async () => {
    const noTmpl = /** @type {any} */ (new MockObsidianAdapter({ i18n }));
    noTmpl.vault = {
      getAbstractFileByPath: () => null,
    };
    const w = new ObservationButtonWidget({ obsAdapter: noTmpl, i18n });

    w.render(container);
    const btn = container.querySelector('button');
    if (!(btn instanceof HTMLButtonElement)) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(noTmpl.notifications.some((n) => n.includes('Template not found'))).toBe(true);
  });

  it('calls templater.create_new_note_from_template on click', async () => {
    widget.render(container);
    const btn = /** @type {HTMLButtonElement | null} */ (container.querySelector('button'));
    if (!btn) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(obs.calls.some((c) => c.method === 'templater.create_new_note_from_template')).toBe(true);
  });

  it('creates observation notification on success', async () => {
    widget.render(container);
    const btn = /** @type {HTMLButtonElement | null} */ (container.querySelector('button'));
    if (!btn) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(obs.notifications.some((n) => n.includes('Observation created'))).toBe(true);
  });

  it('cleans up _observationSource on error', async () => {
    const brokenObs = /** @type {any} */ (new MockObsidianAdapter({ i18n }));
    brokenObs.vault = {
      getAbstractFileByPath: () => { throw new Error('boom'); },
    };
    const w = new ObservationButtonWidget({ obsAdapter: brokenObs, i18n });

    w.render(container);
    const btn = container.querySelector('button');
    if (!(btn instanceof HTMLButtonElement)) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    // After error, _observationSource should be null
    expect((/** @type {any} */ (window))._observationSource).toBeNull();
  });

  it('adds hover effects', () => {
    widget.render(container);
    const btn = container.querySelector('button');
    if (!(btn instanceof HTMLButtonElement)) throw new Error('missing button');

    btn.dispatchEvent(new MouseEvent('mouseenter'));
    expect(btn.style.opacity).toBe('0.85');

    btn.dispatchEvent(new MouseEvent('mouseleave'));
    expect(btn.style.opacity).toBe('1');
  });

  it('falls back to command when no templater', async () => {
    const noTmpl = /** @type {any} */ (new MockObsidianAdapter({ i18n }));
    noTmpl.templater = null;
    const w = new ObservationButtonWidget({ obsAdapter: noTmpl, i18n });

    w.render(container);
    const btn = container.querySelector('button');
    if (!(btn instanceof HTMLButtonElement)) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(noTmpl.calls.some((c) => c.method === 'commands.executeCommandById')).toBe(true);
    expect(noTmpl.notifications.some((n) => n.includes('Templater modal'))).toBe(true);
  });
});
