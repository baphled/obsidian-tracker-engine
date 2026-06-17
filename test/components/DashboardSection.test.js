// @ts-check
/**
 * DashboardSection tests — shared DOM helpers for dashboard section rendering.
 *
 * Verifies section header creation, successful content rendering via sectionCard,
 * error handling with graceful fallback display, and edge cases.
 *
 * British English throughout.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DashboardSection } from '../../src/components/DashboardSection.js';

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Creates a mock Obsidian-like element with createEl support.
 * Tracks all created children for assertion.
 */
function mockEl() {
  const children = [];

  function makeEl(tag, opts) {
    const el = {
      tagName: tag.toUpperCase(),
      textContent: '',
      style: { cssText: '' },
      children: [],
      createEl(t, o) {
        return el.createElDirect(t, o);
      },
      createElDirect(t, o) {
        const child = makeEl(t, o);
        el.children.push(child);
        return child;
      },
    };
    if (opts && opts.text) el.textContent = opts.text;
    return el;
  }

  return {
    createEl(tag, opts) {
      const el = makeEl(tag, opts);
      children.push(el);
      return el;
    },
    children,
  };
}

// ─── Tests ──────────────────────────────────────────────────────────────────

describe('DashboardSection', () => {
  /** @type {ReturnType<typeof consoleErrorSpy>} */
  let consoleErrorSpy;

  beforeEach(() => {
    consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  // ── sectionHeader ─────────────────────────────────────────────────────

  describe('sectionHeader', () => {
    it('creates an h2 element', () => {
      const el = mockEl();
      const result = DashboardSection.sectionHeader(el, 'Test Heading');
      expect(result.tagName).toBe('H2');
    });

    it('sets the text content correctly', () => {
      const el = mockEl();
      const result = DashboardSection.sectionHeader(el, 'My Section');
      expect(result.textContent).toBe('My Section');
    });

    it('applies the expected margin style', () => {
      const el = mockEl();
      const result = DashboardSection.sectionHeader(el, 'Heading');
      expect(result.style.cssText).toBe('margin: 14px 0 6px 0;');
    });

    it('returns the created element', () => {
      const el = mockEl();
      const result = DashboardSection.sectionHeader(el, 'Title');
      expect(result).toBeDefined();
      expect(el.children).toContain(result);
    });
  });

  // ── sectionCard — successful rendering ────────────────────────────────

  describe('sectionCard — successful rendering', () => {
    it('calls sectionHeader with the title', async () => {
      const el = mockEl();
      const spy = vi.spyOn(DashboardSection, 'sectionHeader');
      await DashboardSection.sectionCard(el, 'Card Title', vi.fn());
      expect(spy).toHaveBeenCalledWith(el, 'Card Title');
      spy.mockRestore();
    });

    it('creates a content div', async () => {
      const el = mockEl();
      await DashboardSection.sectionCard(el, 'Title', vi.fn());
      // el.children should contain at least the h2 from sectionHeader + the content div
      const divs = el.children.filter((c) => c.tagName === 'DIV');
      expect(divs.length).toBeGreaterThanOrEqual(1);
    });

    it('calls fn with the content div as argument', async () => {
      const el = mockEl();
      const fn = vi.fn();
      await DashboardSection.sectionCard(el, 'Title', fn);
      expect(fn).toHaveBeenCalledTimes(1);
      // fn receives the content div — a child of el
      const contentDiv = fn.mock.calls[0][0];
      expect(contentDiv).toBeDefined();
      expect(contentDiv.tagName).toBe('DIV');
    });

    it('does NOT show error when fn succeeds', async () => {
      const el = mockEl();
      const fn = vi.fn();
      await DashboardSection.sectionCard(el, 'Title', fn);
      expect(consoleErrorSpy).not.toHaveBeenCalled();
      // No error divs created inside content
      const contentDiv = fn.mock.calls[0][0];
      const errorDivs = contentDiv.children.filter(
        (c) => c.style && c.style.cssText && c.style.cssText.includes('text-error')
      );
      expect(errorDivs).toHaveLength(0);
    });
  });

  // ── sectionCard — error handling ──────────────────────────────────────

  describe('sectionCard — error handling', () => {
    it('shows error message when fn throws', async () => {
      const el = mockEl();
      const fn = vi.fn(async () => {
        throw new Error('Render failed');
      });
      await DashboardSection.sectionCard(el, 'Broken Section', fn);

      // Find the content div (the one that got error children added)
      const divs = el.children.filter((c) => c.tagName === 'DIV');
      const contentDiv = divs[0];
      const errorChildren = contentDiv.children.filter(
        (c) =>
          c.style &&
          c.style.cssText &&
          c.style.cssText.includes('text-error')
      );
      expect(errorChildren.length).toBeGreaterThanOrEqual(1);
    });

    it('logs to console.error when fn throws', async () => {
      const el = mockEl();
      const fn = vi.fn(async () => {
        throw new Error('Boom');
      });
      await DashboardSection.sectionCard(el, 'Panel', fn);
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        '[DashboardSection] Panel failed:',
        expect.any(Error)
      );
    });

    it('includes the title in the error message', async () => {
      const el = mockEl();
      const fn = vi.fn(async () => {
        throw new Error('catastrophe');
      });
      await DashboardSection.sectionCard(el, 'My Widget', fn);

      const divs = el.children.filter((c) => c.tagName === 'DIV');
      const contentDiv = divs[0];
      const errorChildren = contentDiv.children.filter(
        (c) =>
          c.style &&
          c.style.cssText &&
          c.style.cssText.includes('text-error')
      );
      const errorText = errorChildren[0].textContent;
      expect(errorText).toContain('My Widget');
    });

    it('includes the error message in the displayed text', async () => {
      const el = mockEl();
      const fn = vi.fn(async () => {
        throw new Error('detailed failure reason');
      });
      await DashboardSection.sectionCard(el, 'Section', fn);

      const divs = el.children.filter((c) => c.tagName === 'DIV');
      const contentDiv = divs[0];
      const errorChildren = contentDiv.children.filter(
        (c) =>
          c.style &&
          c.style.cssText &&
          c.style.cssText.includes('text-error')
      );
      const errorText = errorChildren[0].textContent;
      expect(errorText).toContain('detailed failure reason');
    });

    it('handles fn that throws a non-Error (string)', async () => {
      const el = mockEl();
      const fn = vi.fn(async () => {
        throw 'string error'; // eslint-disable-line no-throw-literal
      });
      await DashboardSection.sectionCard(el, 'Section', fn);

      const divs = el.children.filter((c) => c.tagName === 'DIV');
      const contentDiv = divs[0];
      const errorChildren = contentDiv.children.filter(
        (c) =>
          c.style &&
          c.style.cssText &&
          c.style.cssText.includes('text-error')
      );
      expect(errorChildren[0].textContent).toContain('string error');
    });

    it('continues execution after catching (no re-throw)', async () => {
      const el = mockEl();
      const fn = vi.fn(async () => {
        throw new Error('Fatal');
      });
      // Should resolve without throwing
      await expect(
        DashboardSection.sectionCard(el, 'Panel', fn)
      ).resolves.toBeUndefined();
    });
  });
});
