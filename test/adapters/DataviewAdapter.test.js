// @ts-check
import { describe, it, expect, vi } from 'vitest';
import { DataviewAdapter } from '../../src/adapters/DataviewAdapter.js';

describe('DataviewAdapter', () => {
  describe('constructor', () => {
    it('stores the dv reference when provided', () => {
      const dv = { pages: () => [], current: () => null, fileLink: () => '', paragraph: () => {} };
      const adapter = new DataviewAdapter(dv);
      expect(adapter._dv).toBe(dv);
    });

    it('sets _dv to null when no dv is provided', () => {
      const adapter = new DataviewAdapter();
      expect(adapter._dv).toBeNull();
    });

    it('sets _dv to null when undefined is passed', () => {
      const adapter = new DataviewAdapter(undefined);
      expect(adapter._dv).toBeNull();
    });
  });

  describe('pages', () => {
    it('delegates to dv.pages with the given query', () => {
      const mockResult = { [Symbol.iterator]: function* () { yield { name: 'Page 1' }; } };
      const dv = { pages: vi.fn().mockReturnValue(mockResult) };
      const adapter = new DataviewAdapter(dv);
      const result = adapter.pages('#type/test');
      expect(dv.pages).toHaveBeenCalledWith('#type/test');
    });

    it('materialises the iterable into an array', () => {
      const mockResult = { [Symbol.iterator]: function* () { yield { name: 'Page 1' }; yield { name: 'Page 2' }; } };
      const dv = { pages: vi.fn().mockReturnValue(mockResult) };
      const adapter = new DataviewAdapter(dv);
      const result = adapter.pages('#type/test');
      expect(Array.isArray(result)).toBe(true);
      expect(result).toHaveLength(2);
    });

    it('returns an empty array when no dv instance', () => {
      const adapter = new DataviewAdapter();
      expect(adapter.pages('#type/test')).toEqual([]);
    });

    it('returns an empty array when dv.pages is not a function', () => {
      const dv = { pages: 'not a function' };
      const adapter = new DataviewAdapter(dv);
      expect(adapter.pages('#type/test')).toEqual([]);
    });

    it('returns an empty array when dv.pages returns null', () => {
      const dv = { pages: vi.fn().mockReturnValue(null) };
      const adapter = new DataviewAdapter(dv);
      expect(adapter.pages('#type/test')).toEqual([]);
    });

    it('logs a warning and returns empty array when dv.pages throws', () => {
      const dv = { pages: vi.fn().mockImplementation(() => { throw new Error('dv error'); }) };
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const adapter = new DataviewAdapter(dv);
      const result = adapter.pages('#type/test');
      expect(result).toEqual([]);
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });
  });

  describe('current', () => {
    it('returns the result of dv.current()', () => {
      const page = { name: 'Current Page' };
      const dv = { current: vi.fn().mockReturnValue(page) };
      const adapter = new DataviewAdapter(dv);
      expect(adapter.current()).toBe(page);
    });

    it('returns null when no dv instance', () => {
      const adapter = new DataviewAdapter();
      expect(adapter.current()).toBeNull();
    });

    it('returns null when dv.current is not a function', () => {
      const dv = { current: 'not a function' };
      const adapter = new DataviewAdapter(dv);
      expect(adapter.current()).toBeNull();
    });

    it('returns null when dv.current throws', () => {
      const dv = { current: vi.fn().mockImplementation(() => { throw new Error('error'); }) };
      const adapter = new DataviewAdapter(dv);
      expect(adapter.current()).toBeNull();
    });
  });

  describe('fileLink', () => {
    it('delegates to dv.fileLink with the given path', () => {
      const dv = { fileLink: vi.fn().mockReturnValue('[[path]]') };
      const adapter = new DataviewAdapter(dv);
      adapter.fileLink('path/to/note');
      expect(dv.fileLink).toHaveBeenCalledWith('path/to/note', undefined);
    });

    it('passes the embed flag to dv.fileLink', () => {
      const dv = { fileLink: vi.fn().mockReturnValue('![[path]]') };
      const adapter = new DataviewAdapter(dv);
      adapter.fileLink('path/to/note', true);
      expect(dv.fileLink).toHaveBeenCalledWith('path/to/note', true);
    });

    it('returns the dv.fileLink result', () => {
      const dv = { fileLink: vi.fn().mockReturnValue('![[path/to/note]]') };
      const adapter = new DataviewAdapter(dv);
      expect(adapter.fileLink('path/to/note', true)).toBe('![[path/to/note]]');
    });

    it('returns [[path]] fallback when no dv instance', () => {
      const adapter = new DataviewAdapter();
      expect(adapter.fileLink('path/to/note')).toBe('[[path/to/note]]');
    });

    it('returns [[path]] fallback when dv.fileLink is not a function', () => {
      const dv = { fileLink: 'not a function' };
      const adapter = new DataviewAdapter(dv);
      expect(adapter.fileLink('path/to/note')).toBe('[[path/to/note]]');
    });

    it('returns [[path]] fallback when dv.fileLink throws', () => {
      const dv = { fileLink: vi.fn().mockImplementation(() => { throw new Error('error'); }) };
      const adapter = new DataviewAdapter(dv);
      expect(adapter.fileLink('path/to/note')).toBe('[[path/to/note]]');
    });
  });

  describe('paragraph', () => {
    it('delegates to dv.paragraph with the given text', () => {
      const dv = { paragraph: vi.fn() };
      const adapter = new DataviewAdapter(dv);
      adapter.paragraph('Hello');
      expect(dv.paragraph).toHaveBeenCalledWith('Hello');
    });

    it('does nothing when no dv instance', () => {
      const adapter = new DataviewAdapter();
      expect(() => adapter.paragraph('Hello')).not.toThrow();
    });

    it('does nothing when dv.paragraph is not a function', () => {
      const dv = { paragraph: 'not a function' };
      const adapter = new DataviewAdapter(dv);
      expect(() => adapter.paragraph('Hello')).not.toThrow();
    });

    it('handles dv.paragraph throwing gracefully', () => {
      const dv = { paragraph: vi.fn().mockImplementation(() => { throw new Error('error'); }) };
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const adapter = new DataviewAdapter(dv);
      expect(() => adapter.paragraph('Hello')).not.toThrow();
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });
  });
});
