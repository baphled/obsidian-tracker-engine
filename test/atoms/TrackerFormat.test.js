// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TrackerFormat, renderEmptyState } from '../../src/atoms/TrackerFormat.js';

describe('TrackerFormat', () => {
  const f = new TrackerFormat();

  it('isAnswered handles various inputs', () => {
    expect(f.isAnswered('text')).toBe(true);
    expect(f.isAnswered(0)).toBe(true);
    expect(f.isAnswered('')).toBe(false);
    expect(f.isAnswered(null)).toBe(false);
  });

  it('fmtText formats text display', () => {
    expect(f.fmtText('hello')).toBe('hello');
    expect(f.fmtText('')).toBe('—');
    expect(f.fmtText(null)).toBe('—');
  });

  it('fmtNum formats number display', () => {
    expect(f.fmtNum(42)).toBe('42');
    expect(f.fmtNum(NaN)).toBe('—');
    expect(f.fmtNum(null)).toBe('—');
  });

  it('fmtBool formats boolean display', () => {
    expect(f.fmtBool(true)).toBe('yes');
    expect(f.fmtBool(false)).toBe('no');
    expect(f.fmtBool(null)).toBe('—');
  });

  it('linkTarget normalises link values', () => {
    expect(f.linkTarget('[[Note Name]]')).toBe('Note Name');
    expect(f.linkTarget(null)).toBe('');
    expect(f.linkTarget({ path: 'dir/Note.md', display: 'Note' })).toBe('Note');
  });

  it('isLinkValue detects link values', () => {
    expect(f.isLinkValue('[[Note]]')).toBe(true);
    expect(f.isLinkValue(null)).toBe(false);
  });

  it('fileLinkFor returns dv.fileLink for string targets', () => {
    const mockDv = { fileLink: (t) => `[[${t}]]` };
    expect(f.fileLinkFor(mockDv, 'Note')).toBe('[[Note]]');
  });

  it('fileLinkFor returns dash for empty values', () => {
    expect(f.fileLinkFor({}, null)).toBe('—');
    expect(f.fileLinkFor({}, '')).toBe('—');
  });
  // ── linkEl ────────────────────────────────────────────────────────────

  it('linkEl returns null for null value', () => {
    expect(f.linkEl(null, 'test.md')).toBeNull();
  });

  it('linkEl creates anchor with internal-link class', () => {
    const a = f.linkEl('[[Note Name]]', 'source.md');
    expect(a).toBeInstanceOf(HTMLAnchorElement);
    expect(a.classList.contains('internal-link')).toBe(true);
    expect(a.textContent).toBe('Note Name');
    expect(a.dataset.href).toBe('Note Name');
    expect(a.getAttribute('href')).toBe('Note Name');
    expect(a.dataset.sourcePath).toBe('source.md');
  });

  it('linkEl handles object values', () => {
    const a = f.linkEl({ display: 'Note', path: 'dir/Note.md' });
    expect(a.textContent).toBe('Note');
    expect(a.dataset.sourcePath).toBeUndefined();
  });

  it('linkEl omits sourcePath when not provided', () => {
    const a = f.linkEl('[[Other Note]]');
    expect(a.dataset.sourcePath).toBeUndefined();
  });

});

describe('renderEmptyState', () => {
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    container = document.createElement('div');
  });

  it('renders default message', () => {
    renderEmptyState(container);
    expect(container.textContent).toBe('_No data yet._');
    const p = container.querySelector('p');
    expect(p).not.toBeNull();
    expect(p.style.fontStyle).toBe('italic');
  });

  it('renders custom message', () => {
    renderEmptyState(container, 'Nothing to show');
    expect(container.textContent).toBe('Nothing to show');
  });

  it('applies italic and opacity styles', () => {
    renderEmptyState(container);
    const p = container.querySelector('p');
    expect(p.style.opacity).toBe('0.7');
    expect(p.style.fontStyle).toBe('italic');
  });
});
