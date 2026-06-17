// @ts-check
/**
 * WidgetLoader tests — on-demand loader for heavy widgets.
 *
 * Verifies loading, caching, error handling, constructor injection,
 * and cache management behaviour.
 *
 * British English throughout.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WidgetLoader } from '../../src/components/WidgetLoader.js';

// ─── Tests ─────────────────────────────────────────────────────────────────

describe('WidgetLoader', () => {
  /** @type {{ read: ReturnType<typeof vi.fn> }} */
  let mockAdapter;
  /** @type {ReturnType<typeof vi.fn>} */
  let mockEval;
  /** @type {ReturnType<typeof vi.fn>} */
  let consoleErrorSpy;

  /** Helper: create a widget class that the mock eval returns. */
  const makeWidgetClass = () => class MockWidget { render() {} };

  /** Helper: wire up mockEval to return a widget class for a given source. */
  const setupSuccessfulEval = () => {
    mockEval.mockImplementation((src) => {
      // src is "(class MockWidget { render() {} })" — eval it
      return eval(src);
    });
  };

  /** Helper: wire up adapter to return source for a widget. */
  const setupSuccessfulRead = (widgetName = 'TestWidget') => {
    mockAdapter.read.mockResolvedValue(`class MockWidget { render() {} }`);
  };

  beforeEach(() => {
    mockAdapter = { read: vi.fn() };
    mockEval = vi.fn((src) => eval(src));
    consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  // ── Loading ──────────────────────────────────────────────────────────────

  describe('loading', () => {
    it('returns a widget instance on successful load', async () => {
      setupSuccessfulRead();
      setupSuccessfulEval();

      const loader = new WidgetLoader({ adapter: mockAdapter, evalFn: mockEval });
      const instance = await loader.load('TestWidget');

      expect(instance).not.toBeNull();
      expect(instance).toBeInstanceOf(Object);
    });

    it('caches the instance (second call returns same object)', async () => {
      setupSuccessfulRead();
      setupSuccessfulEval();

      const loader = new WidgetLoader({ adapter: mockAdapter, evalFn: mockEval });
      const first = await loader.load('TestWidget');
      const second = await loader.load('TestWidget');

      expect(first).toBe(second);
      // Adapter.read should only be called once — second load hits cache
      expect(mockAdapter.read).toHaveBeenCalledTimes(1);
    });

    it('returns null when the widget file does not exist', async () => {
      mockAdapter.read.mockRejectedValue(new Error('File not found'));

      const loader = new WidgetLoader({ adapter: mockAdapter, evalFn: mockEval });
      const result = await loader.load('MissingWidget');

      expect(result).toBeNull();
    });

    it('returns null when eval fails', async () => {
      setupSuccessfulRead();
      mockEval.mockImplementation(() => {
        throw new SyntaxError('Unexpected token');
      });

      const loader = new WidgetLoader({ adapter: mockAdapter, evalFn: mockEval });
      const result = await loader.load('BadWidget');

      expect(result).toBeNull();
    });

    it('returns null when constructor throws', async () => {
      setupSuccessfulRead();
      mockEval.mockImplementation(() => {
        return class BrokenWidget {
          constructor() { throw new Error('Construction failed'); }
        };
      });

      const loader = new WidgetLoader({ adapter: mockAdapter, evalFn: mockEval });
      const result = await loader.load('BrokenWidget');

      expect(result).toBeNull();
    });

    it('logs error to console.error on failure', async () => {
      mockAdapter.read.mockRejectedValue(new Error('File not found'));

      const loader = new WidgetLoader({ adapter: mockAdapter, evalFn: mockEval });
      await loader.load('MissingWidget');

      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        '[WidgetLoader] failed to load widget "MissingWidget":',
        expect.any(Error)
      );
    });
  });

  // ── Constructor injection ────────────────────────────────────────────────

  describe('constructor injection', () => {
    it('uses adapter.read when provided', async () => {
      setupSuccessfulRead('CustomWidget');
      setupSuccessfulEval();

      const loader = new WidgetLoader({ adapter: mockAdapter, evalFn: mockEval });
      await loader.load('CustomWidget');

      expect(mockAdapter.read).toHaveBeenCalledWith('widgets/CustomWidget.js');
    });

    it('falls back to app.vault.adapter when no adapter provided', async () => {
      // Set up global app mock for this test
      const globalAppRead = vi.fn().mockResolvedValue('class MockWidget { render() {} }');
      const originalApp = globalThis.app;
      globalThis.app = { vault: { adapter: { read: globalAppRead } } };

      setupSuccessfulEval();

      const loader = new WidgetLoader({ evalFn: mockEval });
      await loader.load('ObsidianWidget');

      expect(globalAppRead).toHaveBeenCalledWith('widgets/ObsidianWidget.js');

      // Restore
      globalThis.app = originalApp;
    });

    it('uses custom evalFn when provided', async () => {
      setupSuccessfulRead();
      const customEval = vi.fn(() => makeWidgetClass());

      const loader = new WidgetLoader({ adapter: mockAdapter, evalFn: customEval });
      await loader.load('CustomEvalWidget');

      expect(customEval).toHaveBeenCalledTimes(1);
      // evalFn receives "(source)" — wrapped in parens
      expect(customEval).toHaveBeenCalledWith(expect.stringContaining('class MockWidget'));
    });
  });

  // ── Cache management ────────────────────────────────────────────────────

  describe('cache management', () => {
    it('clear(name) removes specific widget from cache', async () => {
      setupSuccessfulRead();
      setupSuccessfulEval();

      const loader = new WidgetLoader({ adapter: mockAdapter, evalFn: mockEval });
      const first = await loader.load('TestWidget');

      loader.clear('TestWidget');

      // Loading again should call read again (cache was cleared)
      const second = await loader.load('TestWidget');
      expect(mockAdapter.read).toHaveBeenCalledTimes(2);
      expect(second).not.toBe(first);
    });

    it('clear() with no args removes all widgets from cache', async () => {
      setupSuccessfulRead();
      setupSuccessfulEval();

      const loader = new WidgetLoader({ adapter: mockAdapter, evalFn: mockEval });
      await loader.load('WidgetA');
      await loader.load('WidgetB');

      loader.clear();

      // Both should reload from adapter
      await loader.load('WidgetA');
      await loader.load('WidgetB');
      // 2 initial + 2 after clear = 4
      expect(mockAdapter.read).toHaveBeenCalledTimes(4);
    });

    it('re-loads a widget after it is cleared from cache', async () => {
      setupSuccessfulRead();
      setupSuccessfulEval();

      const loader = new WidgetLoader({ adapter: mockAdapter, evalFn: mockEval });
      const first = await loader.load('TestWidget');

      loader.clear('TestWidget');

      const second = await loader.load('TestWidget');
      expect(second).not.toBe(first);
      expect(second).not.toBeNull();
    });
  });
});
