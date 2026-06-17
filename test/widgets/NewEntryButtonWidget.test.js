// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NewEntryButtonWidget } from '../../src/widgets/NewEntryButtonWidget.js';
import { MockObsidianAdapter } from '../mocks/MockObsidianAdapter.js';

describe('NewEntryButtonWidget', () => {
  /** @type {NewEntryButtonWidget} */
  let widget;
  /** @type {MockObsidianAdapter} */
  let obs;
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    obs = new MockObsidianAdapter();
    widget = new NewEntryButtonWidget({ obsAdapter: obs });
    container = document.createElement('div');
  });

  it('renders a button element', () => {
    widget.render(container, { label: 'Add Caffeine', templatePath: 'templates/caffeine.md' });
    const btn = container.querySelector('button');
    expect(btn).not.toBeNull();
  });

  it('button has correct label and default icon', () => {
    widget.render(container, { label: 'Add Caffeine', templatePath: 'templates/caffeine.md' });
    const btn = container.querySelector('button');
    expect(btn.textContent).toContain('➕');
    expect(btn.textContent).toContain('Add Caffeine');
  });

  it('uses custom icon when provided', () => {
    widget.render(container, { label: 'Water', templatePath: 'templates/water.md', icon: '💧' });
    const btn = container.querySelector('button');
    expect(btn.textContent).toContain('💧');
  });

  it('applies custom colour', () => {
    widget.render(container, { label: 'Test', templatePath: 't.md', color: '#ff0000' });
    const btn = container.querySelector('button');
    expect(btn.style.background).toBe('rgb(255, 0, 0)');
  });

  it('shows notification when vault API is unavailable', async () => {
    const noVaultObs = new MockObsidianAdapter();
    noVaultObs.vault = null;
    const w = new NewEntryButtonWidget({ obsAdapter: noVaultObs });

    w.render(container, { label: 'Test', templatePath: 't.md' });
    container.querySelector('button').click();
    await new Promise((r) => setTimeout(r, 10));

    expect(noVaultObs.notifications.some((n) => n.includes('Vault API'))).toBe(true);
  });

  it('shows notification when template not found', async () => {
    const noTmplObs = new MockObsidianAdapter();
    noTmplObs.vault = {
      getAbstractFileByPath: () => null,
    };
    const w = new NewEntryButtonWidget({ obsAdapter: noTmplObs });

    w.render(container, { label: 'Test', templatePath: 'nonexistent.md' });
    container.querySelector('button').click();
    await new Promise((r) => setTimeout(r, 10));

    expect(noTmplObs.notifications.some((n) => n.includes('Template not found'))).toBe(true);
  });

  it('calls templater.create_new_note_from_template on click', async () => {
    widget.render(container, { label: 'Caffeine', templatePath: 'templates/☕ Caffeine Log.md' });
    container.querySelector('button').click();
    await new Promise((r) => setTimeout(r, 10));

    expect(obs.calls.some((c) => c.method === 'templater.create_new_note_from_template')).toBe(true);
  });

  it('creates notification with label on success', async () => {
    widget.render(container, { label: 'Caffeine', templatePath: 'templates/caffeine.md' });
    container.querySelector('button').click();
    await new Promise((r) => setTimeout(r, 10));

    expect(obs.notifications.some((n) => n.includes('Created from template'))).toBe(true);
    expect(obs.notifications.some((n) => n.includes('Caffeine'))).toBe(true);
  });

  it('falls back to command when no templater', async () => {
    const noTmplObs = new MockObsidianAdapter();
    noTmplObs.templater = null;
    const w = new NewEntryButtonWidget({ obsAdapter: noTmplObs });

    w.render(container, { label: 'Test', templatePath: 't.md' });
    container.querySelector('button').click();
    await new Promise((r) => setTimeout(r, 10));

    expect(noTmplObs.calls.some((c) => c.method === 'commands.executeCommandById')).toBe(true);
    expect(noTmplObs.notifications.some((n) => n.includes('Templater modal'))).toBe(true);
  });

  it('shows error notification on failure', async () => {
    const brokenObs = new MockObsidianAdapter();
    brokenObs.vault = {
      getAbstractFileByPath: () => { throw new Error('broken'); },
    };
    const w = new NewEntryButtonWidget({ obsAdapter: brokenObs });

    w.render(container, { label: 'Test', templatePath: 't.md' });
    container.querySelector('button').click();
    await new Promise((r) => setTimeout(r, 10));

    expect(brokenObs.notifications.some((n) => n.includes('Failed to create'))).toBe(true);
  });

  it('adds mouseenter/mouseleave hover effects', () => {
    widget.render(container, { label: 'Test', templatePath: 't.md' });
    const btn = container.querySelector('button');

    btn.dispatchEvent(new MouseEvent('mouseenter'));
    expect(btn.style.opacity).toBe('0.85');

    btn.dispatchEvent(new MouseEvent('mouseleave'));
    expect(btn.style.opacity).toBe('1');
  });
});
