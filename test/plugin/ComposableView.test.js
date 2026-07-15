// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ComposableView } from '../../src/plugin/ComposableView.js';

describe('ComposableView', () => {
  /** @type {ComposableView} */
  let view;
  /** @type {Object} */
  let mockReader;
  /** @type {Object} */
  let mockResolver;
  /** @type {Function} */
  let mockViewFactory;
  /** @type {Object} */
  let mockTrackerView;
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    mockReader = { tracker: vi.fn() };
    mockResolver = { resolve: vi.fn() };
    mockTrackerView = { render: vi.fn() };
    mockViewFactory = vi.fn(() => mockTrackerView);

    container = document.createElement('div');

    view = new ComposableView({
      fileClassReader: mockReader,
      patternResolver: mockResolver,
      trackerViewFactory: mockViewFactory,
    });
  });

  // ─── Happy path ─────────────────────────────────────────────────────

  describe('renderView with valid fileClass + overrides', () => {
    it('resolves overrides and delegates to TrackerView.render', async () => {
      const overrideFn = vi.fn();
      const page = { fileClass: '🚬 Nicotine Log', mg_estimated: '3' };
      const dv = { current: vi.fn(() => page) };

      const overridesConfig = {
        mg_estimated: { pattern: 'derived-default', source: 'mg' },
      };
      mockReader.tracker.mockReturnValue({ overrides: overridesConfig });
      mockResolver.resolve.mockReturnValue({ mg_estimated: overrideFn });

      await view.renderView(dv, container);

      expect(dv.current).toHaveBeenCalledOnce();
      expect(mockReader.tracker).toHaveBeenCalledWith('🚬 Nicotine Log');
      expect(mockResolver.resolve).toHaveBeenCalledWith(overridesConfig);
      expect(mockViewFactory).toHaveBeenCalledOnce();
      expect(mockTrackerView.render).toHaveBeenCalledWith(container, {
        fileClass: '🚬 Nicotine Log',
        page,
        overrides: { mg_estimated: overrideFn },
      });
    });

    it('passes multiple overrides through to TrackerView', async () => {
      const fn1 = vi.fn();
      const fn2 = vi.fn();
      const page = { fileClass: 'Cannabis Dose Log' };
      const dv = { current: vi.fn(() => page) };

      const overridesConfig = {
        mg_estimated: { pattern: 'derived-default' },
        intensity: { pattern: 'scale-mapping' },
      };
      mockReader.tracker.mockReturnValue({ overrides: overridesConfig });
      mockResolver.resolve.mockReturnValue({ mg_estimated: fn1, intensity: fn2 });

      await view.renderView(dv, container);

      expect(mockTrackerView.render).toHaveBeenCalledWith(container, {
        fileClass: 'Cannabis Dose Log',
        page,
        overrides: { mg_estimated: fn1, intensity: fn2 },
      });
    });
  });

  // ─── Fallback: no fileClass ─────────────────────────────────────────

  describe('renderView with page having no fileClass', () => {
    it('does not delegate or warn when Dataview has not exposed fileClass yet', async () => {
      const page = { someField: 'value' };
      const dv = { current: vi.fn(() => page) };
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      await view.renderView(dv, container);

      expect(mockReader.tracker).not.toHaveBeenCalled();
      expect(mockResolver.resolve).not.toHaveBeenCalled();
      expect(mockViewFactory).not.toHaveBeenCalled();
      expect(mockTrackerView.render).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalledWith(
        '[TrackerView]',
        'TrackerView: no fileClass supplied.',
      );

      warnSpy.mockRestore();
    });

    it('renders without overrides when fileClass is empty string', async () => {
      const page = { fileClass: '' };
      const dv = { current: vi.fn(() => page) };

      await view.renderView(dv, container);

      expect(mockReader.tracker).not.toHaveBeenCalled();
      expect(mockTrackerView.render).toHaveBeenCalledWith(container, {
        fileClass: '',
        page,
        overrides: {},
      });
    });

    it('renders without overrides when fileClass is null', async () => {
      const page = { fileClass: null };
      const dv = { current: vi.fn(() => page) };

      await view.renderView(dv, container);

      expect(mockReader.tracker).not.toHaveBeenCalled();
      expect(mockTrackerView.render).toHaveBeenCalledWith(container, {
        fileClass: null,
        page,
        overrides: {},
      });
    });
  });

  // ─── Fallback: no tracker.overrides ─────────────────────────────────

  describe('renderView with fileClass having no tracker.overrides', () => {
    it('renders without overrides when tracker config is empty', async () => {
      const page = { fileClass: 'Test Log' };
      const dv = { current: vi.fn(() => page) };

      mockReader.tracker.mockReturnValue({});

      await view.renderView(dv, container);

      expect(mockReader.tracker).toHaveBeenCalledWith('Test Log');
      expect(mockResolver.resolve).not.toHaveBeenCalled();
      expect(mockTrackerView.render).toHaveBeenCalledWith(container, {
        fileClass: 'Test Log',
        page,
        overrides: {},
      });
    });

    it('renders without overrides when tracker config has sections but no overrides', async () => {
      const page = { fileClass: 'Test Log' };
      const dv = { current: vi.fn(() => page) };

      mockReader.tracker.mockReturnValue({ sections: [{ section: 'Details', fields: ['a'] }] });

      await view.renderView(dv, container);

      expect(mockResolver.resolve).not.toHaveBeenCalled();
      expect(mockTrackerView.render).toHaveBeenCalledWith(container, {
        fileClass: 'Test Log',
        page,
        overrides: {},
      });
    });
  });

  // ─── Fallback: invalid overrides config ──────────────────────────────

  describe('renderView with invalid overrides config', () => {
    it('logs warning and renders without overrides when overrides is not an object', async () => {
      const page = { fileClass: 'Test Log' };
      const dv = { current: vi.fn(() => page) };
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      mockReader.tracker.mockReturnValue({ overrides: 'not-an-object' });

      await view.renderView(dv, container);

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('[ComposableView]'),
        expect.anything(),
      );
      expect(mockResolver.resolve).not.toHaveBeenCalled();
      expect(mockTrackerView.render).toHaveBeenCalledWith(container, {
        fileClass: 'Test Log',
        page,
        overrides: {},
      });

      warnSpy.mockRestore();
    });

    it('logs warning and renders without overrides when overrides is null', async () => {
      const page = { fileClass: 'Test Log' };
      const dv = { current: vi.fn(() => page) };
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      mockReader.tracker.mockReturnValue({ overrides: null });

      await view.renderView(dv, container);

      expect(warnSpy).toHaveBeenCalled();
      expect(mockResolver.resolve).not.toHaveBeenCalled();
      expect(mockTrackerView.render).toHaveBeenCalledWith(container, {
        fileClass: 'Test Log',
        page,
        overrides: {},
      });

      warnSpy.mockRestore();
    });
  });

  // ─── Edge: dv.current returns null/undefined ─────────────────────────

  describe('renderView with null page from dv.current', () => {
    it('handles null page gracefully', async () => {
      const dv = { current: vi.fn(() => null) };

      await view.renderView(dv, container);

      expect(mockReader.tracker).not.toHaveBeenCalled();
      expect(mockTrackerView.render).toHaveBeenCalledWith(container, {
        fileClass: undefined,
        page: null,
        overrides: {},
      });
    });

    it('handles undefined page gracefully', async () => {
      const dv = { current: vi.fn(() => undefined) };

      await view.renderView(dv, container);

      expect(mockTrackerView.render).toHaveBeenCalledWith(container, {
        fileClass: undefined,
        page: undefined,
        overrides: {},
      });
    });
  });
});
