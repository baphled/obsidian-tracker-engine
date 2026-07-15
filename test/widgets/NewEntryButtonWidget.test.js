// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NewEntryButtonWidget } from '../../src/widgets/NewEntryButtonWidget.js';
import { MockObsidianAdapter } from '../mocks/MockObsidianAdapter.js';
import { createTestI18n } from '../helpers/i18n.js';

describe('NewEntryButtonWidget', () => {
  /** @type {NewEntryButtonWidget} */
  let widget;
  /** @type {MockObsidianAdapter} */
  let obs;
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    i18n = createTestI18n();
    obs = new MockObsidianAdapter({ i18n });
    widget = new NewEntryButtonWidget({ obsAdapter: obs, i18n });
    container = document.createElement('div');
  });

  it('renders a button element', () => {
    widget.render(container, { label: 'Add Caffeine', templatePath: 'templates/caffeine.md' });
    const btn = /** @type {HTMLButtonElement} */ (container.querySelector('button'));
    expect(btn).not.toBeNull();
  });

  it('button has correct label and default icon', () => {
    widget.render(container, { label: 'Add Caffeine', templatePath: 'templates/caffeine.md' });
    const btn = /** @type {HTMLButtonElement} */ (container.querySelector('button'));
    expect(btn.textContent).toContain('➕');
    expect(btn.textContent).toContain('Add Caffeine');
  });

  it('uses plugin.openEntryModal when tracker-engine plugin is available', async () => {
    const original = window.TrackerEngine;
    const openEntryModal = vi.fn();
    window.TrackerEngine = { plugin: { openEntryModal } };

    widget.render(container, { label: 'Add Caffeine', fileClassName: '☕ Caffeine Log' });
    const btn = /** @type {HTMLButtonElement | null} */ (container.querySelector('button'));
    if (!btn) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(openEntryModal).toHaveBeenCalledWith({ fileClassName: '☕ Caffeine Log' });

    if (original) window.TrackerEngine = original;
    else delete window.TrackerEngine;
  });

  it('uses custom icon when provided', () => {
    widget.render(container, { label: 'Water', templatePath: 'templates/water.md', icon: '💧' });
    const btn = /** @type {HTMLButtonElement} */ (container.querySelector('button'));
    expect(btn.textContent).toContain('💧');
  });

  it('applies custom colour', () => {
    widget.render(container, { label: 'Test', templatePath: 't.md', color: '#ff0000' });
    const btn = /** @type {HTMLButtonElement} */ (container.querySelector('button'));
    expect(btn.style.background).toBe('rgb(255, 0, 0)');
  });

  it('shows notification when vault API is unavailable', async () => {
    const noVaultObs = /** @type {any} */ (new MockObsidianAdapter({ i18n }));
    noVaultObs.vault = null;
    const w = new NewEntryButtonWidget({ obsAdapter: noVaultObs, i18n });

    w.render(container, { label: 'Test', templatePath: 't.md' });
    const btn = /** @type {HTMLButtonElement | null} */ (container.querySelector('button'));
    if (!btn) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(noVaultObs.notifications.some((n) => n.includes('Vault API'))).toBe(true);
  });

  it('shows notification when template not found', async () => {
    const noTmplObs = /** @type {any} */ (new MockObsidianAdapter({ i18n }));
    noTmplObs.vault = {
      getAbstractFileByPath: () => null,
    };
    const w = new NewEntryButtonWidget({ obsAdapter: noTmplObs, i18n });

    w.render(container, { label: 'Test', templatePath: 'nonexistent.md' });
    const btn = /** @type {HTMLButtonElement | null} */ (container.querySelector('button'));
    if (!btn) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(noTmplObs.notifications.some((n) => n.includes('Template not found'))).toBe(true);
  });

  it('calls templater.create_new_note_from_template on click', async () => {
    widget.render(container, { label: 'Caffeine', templatePath: 'templates/TrackerEngineTemplate.md' });
    const btn = /** @type {HTMLButtonElement | null} */ (container.querySelector('button'));
    if (!btn) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(obs.calls.some((c) => c.method === 'templater.create_new_note_from_template')).toBe(true);
  });

  it('creates notification with label on success', async () => {
    widget.render(container, { label: 'Caffeine', templatePath: 'templates/TrackerEngineTemplate.md' });
    const btn = /** @type {HTMLButtonElement | null} */ (container.querySelector('button'));
    if (!btn) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(obs.notifications.some((n) => n.includes('Created from template'))).toBe(true);
    expect(obs.notifications.some((n) => n.includes('Caffeine'))).toBe(true);
  });

  it('falls back to command when no templater', async () => {
    const noTmplObs = /** @type {any} */ (new MockObsidianAdapter({ i18n }));
    noTmplObs.templater = null;
    const w = new NewEntryButtonWidget({ obsAdapter: noTmplObs, i18n });

    w.render(container, { label: 'Test', templatePath: 't.md' });
    const btn = /** @type {HTMLButtonElement | null} */ (container.querySelector('button'));
    if (!btn) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(noTmplObs.calls.some((c) => c.method === 'commands.executeCommandById')).toBe(true);
    expect(noTmplObs.notifications.some((n) => n.includes('Templater modal'))).toBe(true);
  });

  it('shows error notification on failure', async () => {
    const brokenObs = /** @type {any} */ (new MockObsidianAdapter({ i18n }));
    brokenObs.vault = {
      getAbstractFileByPath: () => { throw new Error('broken'); },
    };
    const w = new NewEntryButtonWidget({ obsAdapter: brokenObs, i18n });

    w.render(container, { label: 'Test', templatePath: 't.md' });
    const btn = /** @type {HTMLButtonElement | null} */ (container.querySelector('button'));
    if (!btn) throw new Error('missing button');
    btn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(brokenObs.notifications.some((n) => n.includes('Failed to create'))).toBe(true);
  });

  it('adds mouseenter/mouseleave hover effects', () => {
    widget.render(container, { label: 'Test', templatePath: 't.md' });
    const btn = /** @type {HTMLButtonElement} */ (container.querySelector('button'));

    btn.dispatchEvent(new MouseEvent('mouseenter'));
    expect(btn.style.opacity).toBe('0.85');

    btn.dispatchEvent(new MouseEvent('mouseleave'));
    expect(btn.style.opacity).toBe('1');
  });
});
