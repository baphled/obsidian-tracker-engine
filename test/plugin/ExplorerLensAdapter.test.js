// @ts-check

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExplorerLensAdapter } from '../../src/plugin/ExplorerLensAdapter.js';
import { LensController } from '../../src/components/LensController.js';

class MockLensCtrl {
  constructor(opts = {}) {
    this._root = opts.rootEl || null;
    this._lenses = new Map();
    this._order = [];
    this._activeKey = null;
  }
  register(key, label, buildFn) {
    this._lenses.set(key, { label, build: buildFn });
    this._order.push(key);
  }
  async mount() {
    if (this._order.length > 0) {
      this._activeKey = this._order[0];
    }
    if (this._root) {
      const chip = this._root.ownerDocument.createElement('div');
      this._root.appendChild(chip);
    }
  }
  async switchTo(key) {
    if (this._lenses.has(key)) {
      this._activeKey = key;
    }
  }
}

describe('ExplorerLensAdapter', () => {
  // ─── Construction ────────────────────────────────────────────────────────

  describe('construction', () => {
    it('registers 4 lenses', () => {
      const root = document.createElement('div');
      const builders = {
        reflect: vi.fn(),
        history: vi.fn(),
        day: vi.fn(),
        week: vi.fn(),
      };
      const adapter = new ExplorerLensAdapter({ rootEl: root, lensBuilders: builders, LensCtrl: MockLensCtrl });

      expect(adapter._ctrl._lenses.size).toBe(4);
      expect(adapter._ctrl._lenses.has('reflect')).toBe(true);
      expect(adapter._ctrl._lenses.has('history')).toBe(true);
      expect(adapter._ctrl._lenses.has('day')).toBe(true);
      expect(adapter._ctrl._lenses.has('week')).toBe(true);
    });

    it('creates a rootEl when none provided', () => {
      const adapter = new ExplorerLensAdapter({ LensCtrl: MockLensCtrl });
      expect(adapter.rootEl).toBeInstanceOf(HTMLElement);
    });
  });

  // ─── Mount ───────────────────────────────────────────────────────────────

  describe('mount', () => {
    it('mount delegates to LensController and renders chip bar', async () => {
      const root = document.createElement('div');
      const adapter = new ExplorerLensAdapter({ rootEl: root, LensCtrl: MockLensCtrl });
      await adapter.mount();

      // LensController creates a chip bar (div with buttons) and body div
      expect(root.children.length).toBeGreaterThan(0);
    });
  });

  // ─── switchTo ────────────────────────────────────────────────────────────

  describe('switchTo', () => {
    it('delegates to LensController.switchTo', async () => {
      const root = document.createElement('div');
      const adapter = new ExplorerLensAdapter({ rootEl: root, LensCtrl: MockLensCtrl });
      const spy = vi.spyOn(adapter._ctrl, 'switchTo');

      await adapter.switchTo('day');

      expect(spy).toHaveBeenCalledWith('day');
    });
  });

  // ─── jumpToDay ───────────────────────────────────────────────────────────

  describe('jumpToDay', () => {
    beforeEach(() => {
      delete window.__powerExploreDay;
    });

    it('sets window.__powerExploreDay to the ISO date', () => {
      const adapter = new ExplorerLensAdapter({ rootEl: document.createElement('div'), LensCtrl: MockLensCtrl });
      adapter.jumpToDay('2025-06-12');

      expect(window.__powerExploreDay).toBe('2025-06-12');
    });

    it('switches to the day lens', () => {
      const adapter = new ExplorerLensAdapter({ rootEl: document.createElement('div'), LensCtrl: MockLensCtrl });
      const spy = vi.spyOn(adapter._ctrl, 'switchTo');

      adapter.jumpToDay('2025-06-12');

      expect(spy).toHaveBeenCalledWith('day');
    });
  });

  // ─── setExploreLens ──────────────────────────────────────────────────────

  describe('setExploreLens', () => {
    beforeEach(() => {
      delete window.__powerExploreLens;
    });

    it('sets window.__powerExploreLens to the given key', () => {
      const adapter = new ExplorerLensAdapter({ rootEl: document.createElement('div'), LensCtrl: MockLensCtrl });
      adapter.setExploreLens('history');

      expect(window.__powerExploreLens).toBe('history');
    });
  });

  // ─── getActiveLens ──────────────────────────────────────────────────────

  describe('getActiveLens', () => {
    it('returns the current active lens key after mount', async () => {
      const root = document.createElement('div');
      const builders = {
        reflect: async () => {},
        history: async () => {},
        day: async () => {},
        week: async () => {},
      };
      const adapter = new ExplorerLensAdapter({ rootEl: root, lensBuilders: builders, LensCtrl: MockLensCtrl });
      await adapter.mount();

      // First lens mounted should be 'reflect' (first registered)
      const key = adapter.getActiveLens();
      expect(key).toBe('reflect');
    });

    it('returns null before mount', () => {
      const adapter = new ExplorerLensAdapter({ rootEl: document.createElement('div'), LensCtrl: MockLensCtrl });
      expect(adapter.getActiveLens()).toBeNull();
    });
  });

  // ─── unmount ─────────────────────────────────────────────────────────────

  describe('unmount', () => {
    it('clears the root element', () => {
      const root = document.createElement('div');
      root.innerHTML = '<span>existing content</span>';

      const adapter = new ExplorerLensAdapter({ rootEl: root, LensCtrl: MockLensCtrl });
      adapter.unmount();

      expect(root.innerHTML).toBe('');
    });

    it('can be safely called when root is already empty', () => {
      const root = document.createElement('div');
      const adapter = new ExplorerLensAdapter({ rootEl: root, LensCtrl: MockLensCtrl });

      expect(() => adapter.unmount()).not.toThrow();
      expect(root.innerHTML).toBe('');
    });
  });
});
