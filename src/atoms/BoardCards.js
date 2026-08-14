// @ts-check
/**
 * BoardCards — shared board primitives for the board-style widgets.
 *
 * The Weekly / Monthly / Yearly board widgets previously each carried their
 * own private copies of the TONES palette plus card / note / details builders.
 * This atom is the single shared home for those primitives so every board
 * renders with one visual idiom.
 *
 * Requires a DOM (Obsidian runtime or the jsdom test environment); performs no
 * lookups and holds no state — every export is a pure DOM factory.
 *
 * British English throughout.
 *
 * @module
 */

/**
 * Tone palette for board cards. Each tone provides the left-border accent
 * colour, its width, and the card background tint.
 *
 * @type {Readonly<Record<string, {accent: string, width: string, tint: string}>>}
 */
export const BOARD_TONES = Object.freeze({
  foundation: { accent: 'var(--text-accent)', width: '4px', tint: 'rgba(255, 200, 100, 0.04)' },
  state: { accent: 'var(--text-muted)', width: '3px', tint: 'var(--background-secondary)' },
  clinical: { accent: 'var(--color-green, #4a8a3a)', width: '5px', tint: 'rgba(74, 138, 58, 0.05)' },
  events: { accent: 'var(--color-orange, #c8763a)', width: '3px', tint: 'transparent' },
  seasons: { accent: 'var(--text-accent)', width: '3px', tint: 'rgba(100, 160, 220, 0.04)' },
  trends: { accent: 'var(--color-purple, #8a6ac4)', width: '4px', tint: 'rgba(138, 106, 196, 0.05)' },
});

/**
 * Build a titled board card styled by tone.
 *
 * @param {string} titleText - Card heading; omitted when falsy.
 * @param {string} [subtitle] - Muted italic sub-heading; omitted when falsy.
 * @param {string} [tone] - Key into {@link BOARD_TONES}; unknown keys fall
 *   back to the `foundation` tone.
 * @returns {HTMLElement} The card container.
 */
export function boardCard(titleText, subtitle, tone) {
  const t = BOARD_TONES[tone] || BOARD_TONES.foundation;
  const w = document.createElement('div');
  w.style.cssText = `margin: 12px 0; padding: 12px 16px; border-radius: 8px; background: ${t.tint}; border-left: ${t.width} solid ${t.accent}; max-width: 100%;`;
  if (titleText) {
    const h = document.createElement('h4');
    h.style.cssText = 'margin: 0 0 2px 0; font-weight: 600;';
    h.textContent = titleText;
    w.appendChild(h);
  }
  if (subtitle) {
    const s = document.createElement('div');
    s.textContent = subtitle;
    s.style.cssText = 'margin: 0 0 10px 0; color: var(--text-muted); font-size: 0.85em; font-style: italic;';
    w.appendChild(s);
  }
  return w;
}

/**
 * Append a muted note to a parent element.
 *
 * @param {HTMLElement} parent - Element to append the note to.
 * @param {string} text - Note text.
 * @returns {HTMLElement} The appended note element.
 */
export function boardNote(parent, text) {
  const p = document.createElement('div');
  p.textContent = text;
  p.style.cssText = 'margin: 6px 0 0 0; color: var(--text-muted); font-size: 0.8em;';
  parent.appendChild(p);
  return p;
}

/**
 * Build a collapsible `<details>` block with a styled summary.
 *
 * @param {string} summaryText - Summary label text.
 * @param {boolean} [openByDefault] - Whether the block starts expanded.
 * @returns {HTMLElement} The details element.
 */
export function boardDetails(summaryText, openByDefault) {
  const d = document.createElement('details');
  if (openByDefault) d.open = true;
  d.style.cssText = 'margin-top: 10px;';
  const sum = document.createElement('summary');
  sum.textContent = summaryText;
  sum.style.cssText = 'cursor: pointer; color: var(--text-muted); font-size: 0.82em; user-select: none;';
  d.appendChild(sum);
  return d;
}
