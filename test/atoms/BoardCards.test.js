// @ts-check
import { describe, it, expect } from 'vitest';
import { boardCard, boardNote, boardDetails, BOARD_TONES } from '../../src/atoms/BoardCards.js';

// ── BOARD_TONES ───────────────────────────────────────────────────────────────

describe('BOARD_TONES', () => {
  it('exposes the tone keys used by the board widgets', () => {
    expect(Object.keys(BOARD_TONES).sort()).toEqual(
      ['clinical', 'events', 'foundation', 'seasons', 'state', 'trends'],
    );
  });

  it('gives every tone an accent, width and tint', () => {
    for (const tone of Object.values(BOARD_TONES)) {
      expect(typeof tone.accent).toBe('string');
      expect(typeof tone.width).toBe('string');
      expect(typeof tone.tint).toBe('string');
    }
  });

  it('is frozen (defensive against runtime mutation)', () => {
    expect(Object.isFrozen(BOARD_TONES)).toBe(true);
  });
});

// ── boardCard ─────────────────────────────────────────────────────────────────

describe('boardCard', () => {
  it('returns a div styled from the requested tone', () => {
    const el = boardCard('🏛️ Foundations', 'Whole-year sleep + energy', 'foundation');
    expect(el.tagName).toBe('DIV');
    expect(el.style.cssText).toContain(BOARD_TONES.foundation.accent);
    expect(el.style.cssText).toContain(BOARD_TONES.foundation.width);
    expect(el.style.cssText).toContain(BOARD_TONES.foundation.tint);
  });

  it('renders the title as an h4 and the subtitle as a muted div', () => {
    const el = boardCard('🌡️ Annual overview', 'Year so far', 'state');
    const h = el.querySelector('h4');
    expect(h).not.toBeNull();
    expect(h.textContent).toBe('🌡️ Annual overview');
    const subs = el.querySelectorAll('div');
    expect(Array.from(subs).some((d) => d.textContent === 'Year so far')).toBe(true);
  });

  it('omits the title and subtitle nodes when they are not supplied', () => {
    const el = boardCard('', null, 'state');
    expect(el.querySelector('h4')).toBeNull();
    expect(el.children.length).toBe(0);
  });

  it('falls back to the foundation tone for an unknown tone name', () => {
    const el = boardCard('T', null, 'not-a-tone');
    expect(el.style.cssText).toContain(BOARD_TONES.foundation.accent);
  });
});

// ── boardNote ─────────────────────────────────────────────────────────────────

describe('boardNote', () => {
  it('appends a muted note to the parent and returns it', () => {
    const parent = document.createElement('div');
    const note = boardNote(parent, 'Energy: no per-day data this year.');
    expect(parent.children.length).toBe(1);
    expect(parent.children[0]).toBe(note);
    expect(note.textContent).toBe('Energy: no per-day data this year.');
    expect(note.style.cssText).toContain('var(--text-muted)');
  });
});

// ── boardDetails ──────────────────────────────────────────────────────────────

describe('boardDetails', () => {
  it('returns a details element with a summary child', () => {
    const el = boardDetails('Show month-by-month table', false);
    expect(el.tagName).toBe('DETAILS');
    const sum = el.querySelector('summary');
    expect(sum).not.toBeNull();
    expect(sum.textContent).toBe('Show month-by-month table');
  });

  it('opens by default only when asked', () => {
    expect(boardDetails('S', true).open).toBe(true);
    expect(boardDetails('S', false).open).toBe(false);
    expect(boardDetails('S').open).toBe(false);
  });
});
