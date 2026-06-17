// @ts-check
/**
 * SafeSection tests — error boundary for dashboard section rendering.
 *
 * Verifies that section renderers are called correctly, errors are caught
 * and surfaced gracefully, and the component handles various edge cases.
 *
 * British English throughout.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SafeSection } from '../../src/components/SafeSection.js';

// ─── Tests ─────────────────────────────────────────────────────────────────

describe('SafeSection', () => {
  /** @type {{ paragraph: ReturnType<typeof vi.fn> }} */
  let dv;
  /** @type {ReturnType<typeof vi.fn>} */
  let consoleErrorSpy;

  beforeEach(() => {
    dv = { paragraph: vi.fn() };
    consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  // ── Successful rendering ──────────────────────────────────────────────

  it('calls fn() exactly once when no error occurs', () => {
    const fn = vi.fn();
    SafeSection.safeSection(dv, 'Test Section', fn);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does NOT call dv.paragraph when fn succeeds', () => {
    const fn = vi.fn();
    SafeSection.safeSection(dv, 'Test Section', fn);
    expect(dv.paragraph).not.toHaveBeenCalled();
  });

  it('does NOT log to console.error when fn succeeds', () => {
    const fn = vi.fn();
    SafeSection.safeSection(dv, 'Test Section', fn);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  // ── Error handling ────────────────────────────────────────────────────

  it('calls dv.paragraph with error message when fn throws', () => {
    const fn = vi.fn(() => {
      throw new Error('Something broke');
    });
    SafeSection.safeSection(dv, 'Test Section', fn);
    expect(dv.paragraph).toHaveBeenCalledTimes(1);
    expect(dv.paragraph).toHaveBeenCalledWith(
      '_⚠ Test Section unavailable: Something broke_'
    );
  });

  it('logs to console.error with label when fn throws', () => {
    const fn = vi.fn(() => {
      throw new Error('Boom');
    });
    SafeSection.safeSection(dv, 'My Panel', fn);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[SafeSection] section "My Panel" failed:',
      expect.any(Error)
    );
  });

  it('continues execution after catching error (no re-throw)', () => {
    const fn = vi.fn(() => {
      throw new Error('Fatal');
    });
    // Should not throw — the error is caught internally
    expect(() => SafeSection.safeSection(dv, 'Panel', fn)).not.toThrow();
  });

  it('handles fn that throws an Error with a message property', () => {
    const fn = vi.fn(() => {
      throw new Error('Specific error text');
    });
    SafeSection.safeSection(dv, 'Section', fn);
    expect(dv.paragraph).toHaveBeenCalledWith(
      '_⚠ Section unavailable: Specific error text_'
    );
  });

  it('handles fn that throws a string (non-Error)', () => {
    const fn = vi.fn(() => {
      throw 'string error'; // eslint-disable-line no-throw-literal
    });
    SafeSection.safeSection(dv, 'Section', fn);
    expect(dv.paragraph).toHaveBeenCalledWith(
      '_⚠ Section unavailable: string error_'
    );
  });

  it('handles fn that throws undefined', () => {
    const fn = vi.fn(() => {
      throw undefined; // eslint-disable-line no-throw-literal
    });
    SafeSection.safeSection(dv, 'Section', fn);
    expect(dv.paragraph).toHaveBeenCalledWith(
      '_⚠ Section unavailable: undefined_'
    );
  });

  it('handles fn that throws null', () => {
    const fn = vi.fn(() => {
      throw null; // eslint-disable-line no-throw-literal
    });
    SafeSection.safeSection(dv, 'Section', fn);
    expect(dv.paragraph).toHaveBeenCalledWith(
      '_⚠ Section unavailable: null_'
    );
  });

  // ── Label formatting ─────────────────────────────────────────────────

  it('includes the label in the dv.paragraph output', () => {
    const fn = vi.fn(() => {
      throw new Error('err');
    });
    SafeSection.safeSection(dv, 'Custom Label', fn);
    const call = dv.paragraph.mock.calls[0][0];
    expect(call).toContain('Custom Label');
  });

  it('includes the error message in the dv.paragraph output', () => {
    const fn = vi.fn(() => {
      throw new Error('detailed failure reason');
    });
    SafeSection.safeSection(dv, 'Section', fn);
    const call = dv.paragraph.mock.calls[0][0];
    expect(call).toContain('detailed failure reason');
  });

  // ── Edge cases ────────────────────────────────────────────────────────

  it('handles empty label string', () => {
    const fn = vi.fn(() => {
      throw new Error('oops');
    });
    SafeSection.safeSection(dv, '', fn);
    expect(dv.paragraph).toHaveBeenCalledWith(
      '_⚠  unavailable: oops_'
    );
  });

  it('handles fn that throws an Error with no message', () => {
    const fn = vi.fn(() => {
      throw new Error();
    });
    SafeSection.safeSection(dv, 'Section', fn);
    // Error with no message — err.message is empty string, falsy-ish but exists
    // The ternary checks err && err.message, so empty string is falsy → falls through to err
    expect(dv.paragraph).toHaveBeenCalledTimes(1);
  });
});
