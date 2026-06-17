// @ts-check
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExplorerView, VIEW_TYPE } from '../../src/plugin/ExplorerView.js';

/**
 * Creates a mock adapter (ExplorerLensAdapter stand-in) for testing.
 * @returns {{ adapter: Object, mount: ReturnType<typeof vi.fn>, unmount: ReturnType<typeof vi.fn>, switchTo: ReturnType<typeof vi.fn>, getActiveLens: ReturnType<typeof vi.fn> }}
 */
function createMockAdapter() {
  const mount = vi.fn().mockResolvedValue(undefined);
  const unmount = vi.fn();
  const switchTo = vi.fn().mockResolvedValue(undefined);
  const getActiveLens = vi.fn().mockReturnValue('reflect');
  const adapter = { mount, unmount, switchTo, getActiveLens };
  return { adapter, mount, unmount, switchTo, getActiveLens };
}

describe('ExplorerView', () => {
  /** @type {any} */
  let mockLeaf;
  /** @type {ReturnType<typeof createMockAdapter>} */
  let mockAdapterStuff;
  /** @type {ReturnType<typeof vi.fn>} */
  let adapterFactory;

  beforeEach(() => {
    mockLeaf = { id: 'test-leaf' };
    mockAdapterStuff = createMockAdapter();
    adapterFactory = vi.fn().mockReturnValue(mockAdapterStuff.adapter);
  });

  // ─── Constants ─────────────────────────────────────────────────────

  describe('VIEW_TYPE', () => {
    it('exports the correct view type string', () => {
      expect(VIEW_TYPE).toBe('tracker-engine-explorer');
    });

    it('matches getViewType return value', () => {
      const view = new ExplorerView(mockLeaf, { adapterFactory });
      expect(view.getViewType()).toBe(VIEW_TYPE);
    });
  });

  // ─── Construction ──────────────────────────────────────────────────

  describe('constructor', () => {
    it('stores the leaf reference', () => {
      const view = new ExplorerView(mockLeaf);
      expect(view.leaf).toBe(mockLeaf);
    });

    it('creates a containerEl div element', () => {
      const view = new ExplorerView(mockLeaf);
      expect(view.containerEl).toBeInstanceOf(HTMLElement);
      expect(view.containerEl.tagName).toBe('DIV');
    });

    it('initialises adapter to null', () => {
      const view = new ExplorerView(mockLeaf);
      expect(view._adapter).toBeNull();
    });

    it('stores adapterFactory from opts', () => {
      const view = new ExplorerView(mockLeaf, { adapterFactory });
      expect(view._adapterFactory).toBe(adapterFactory);
    });

    it('stores lensBuilders from opts', () => {
      const lensBuilders = {
        reflect: vi.fn(),
        history: vi.fn(),
        day: vi.fn(),
        week: vi.fn(),
      };
      const view = new ExplorerView(mockLeaf, { adapterFactory, lensBuilders });
      expect(view._lensBuilders).toBe(lensBuilders);
    });

    it('defaults adapterFactory to null when not provided', () => {
      const view = new ExplorerView(mockLeaf);
      expect(view._adapterFactory).toBeNull();
    });

    it('defaults lensBuilders to empty object when not provided', () => {
      const view = new ExplorerView(mockLeaf);
      expect(view._lensBuilders).toEqual({});
    });
  });

  // ─── ItemView Interface ────────────────────────────────────────────

  describe('ItemView interface', () => {
    it('getViewType returns tracker-engine-explorer', () => {
      const view = new ExplorerView(mockLeaf);
      expect(view.getViewType()).toBe('tracker-engine-explorer');
    });

    it('getDisplayText returns Tracker Engine Explorer', () => {
      const view = new ExplorerView(mockLeaf);
      expect(view.getDisplayText()).toBe('Tracker Engine Explorer');
    });

    it('getIcon returns tracker-engine', () => {
      const view = new ExplorerView(mockLeaf);
      expect(view.getIcon()).toBe('tracker-engine');
    });
  });

  // ─── onOpen ────────────────────────────────────────────────────────

  describe('onOpen', () => {
    it('creates adapter via factory and mounts it', async () => {
      const view = new ExplorerView(mockLeaf, { adapterFactory });
      await view.onOpen();

      expect(adapterFactory).toHaveBeenCalledWith(view.containerEl);
      expect(mockAdapterStuff.mount).toHaveBeenCalledOnce();
    });

    it('stores the adapter instance', async () => {
      const view = new ExplorerView(mockLeaf, { adapterFactory });
      await view.onOpen();

      expect(view._adapter).toBe(mockAdapterStuff.adapter);
    });

    it('handles onOpen called twice without duplicating adapters', async () => {
      const view = new ExplorerView(mockLeaf, { adapterFactory });
      await view.onOpen();
      await view.onOpen();

      // Factory should be called twice (each onOpen creates a new adapter)
      expect(adapterFactory).toHaveBeenCalledTimes(2);
      // But the stored adapter is the last one
      expect(view._adapter).toBe(mockAdapterStuff.adapter);
    });
  });

  // ─── onClose ───────────────────────────────────────────────────────

  describe('onClose', () => {
    it('unmounts the adapter when open', async () => {
      const view = new ExplorerView(mockLeaf, { adapterFactory });
      await view.onOpen();
      view.onClose();

      expect(mockAdapterStuff.unmount).toHaveBeenCalledOnce();
    });

    it('sets adapter to null after unmount', async () => {
      const view = new ExplorerView(mockLeaf, { adapterFactory });
      await view.onOpen();
      view.onClose();

      expect(view._adapter).toBeNull();
    });

    it('does not throw when adapter is null (never opened)', () => {
      const view = new ExplorerView(mockLeaf);
      expect(() => view.onClose()).not.toThrow();
    });

    it('does not throw when called twice', async () => {
      const view = new ExplorerView(mockLeaf, { adapterFactory });
      await view.onOpen();
      view.onClose();
      // Second close should be safe (adapter already null)
      expect(() => view.onClose()).not.toThrow();
    });
  });

  // ─── Full Lifecycle ────────────────────────────────────────────────

  describe('lifecycle', () => {
    it('open → close → open works correctly', async () => {
      const view = new ExplorerView(mockLeaf, { adapterFactory });

      // First open
      await view.onOpen();
      expect(view._adapter).toBe(mockAdapterStuff.adapter);

      // Close
      view.onClose();
      expect(view._adapter).toBeNull();

      // Second open — factory returns new adapter
      const secondAdapter = createMockAdapter();
      adapterFactory.mockReturnValue(secondAdapter.adapter);

      await view.onOpen();
      expect(view._adapter).toBe(secondAdapter.adapter);
      expect(secondAdapter.mount).toHaveBeenCalledOnce();
    });
  });

  // ─── Without Adapter Factory ───────────────────────────────────────

  describe('without adapter factory', () => {
    it('constructs without error', () => {
      const view = new ExplorerView(mockLeaf);
      expect(view.containerEl).toBeInstanceOf(HTMLElement);
      expect(view._adapterFactory).toBeNull();
    });
  });

  // ─── Lens Builders ─────────────────────────────────────────────────

  describe('lens builders', () => {
    it('stores custom lens builders for later use', () => {
      const lensBuilders = {
        reflect: vi.fn().mockResolvedValue(undefined),
        history: vi.fn().mockResolvedValue(undefined),
        day: vi.fn().mockResolvedValue(undefined),
        week: vi.fn().mockResolvedValue(undefined),
      };
      const view = new ExplorerView(mockLeaf, { adapterFactory, lensBuilders });
      expect(view._lensBuilders).toBe(lensBuilders);
      expect(Object.keys(view._lensBuilders)).toHaveLength(4);
    });

    it('works with empty lens builders', () => {
      const view = new ExplorerView(mockLeaf, { adapterFactory, lensBuilders: {} });
      expect(view._lensBuilders).toEqual({});
    });
  });
});
