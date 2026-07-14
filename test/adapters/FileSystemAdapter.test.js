// @ts-check
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FileSystemAdapter } from '../../src/adapters/FileSystemAdapter.js';

describe('FileSystemAdapter', () => {
  /** @type {FileSystemAdapter} */
  let adapter;

  beforeEach(() => {
    adapter = new FileSystemAdapter();
  });

  describe('constructor', () => {
    it('initialises with null TFile when obsidian is unavailable', () => {
      // TFile is a private field; we verify indirectly through getFileByPath behaviour
      expect(adapter).toBeDefined();
    });
  });

  describe('getAbstractFileByPath', () => {
    it('returns null when app is not defined', () => {
      expect(adapter.getAbstractFileByPath('path/to/note.md')).toBeNull();
    });
  });

  describe('getFileByPath', () => {
    it('returns null when app is not defined', () => {
      expect(adapter.getFileByPath('path/to/note.md')).toBeNull();
    });
  });

  describe('read', () => {
    it('throws an error when app is not defined', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const file = { path: 'test.md' };
      await expect(adapter.read(file)).rejects.toThrow();
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });
  });

  describe('write', () => {
    it('throws an error when app is not defined', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const file = { path: 'test.md' };
      await expect(adapter.write(file, 'content')).rejects.toThrow();
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });
  });

  describe('processFrontMatter', () => {
    it('returns false when app is not defined', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const file = { path: 'test.md' };
      const result = await adapter.processFrontMatter(file, () => {});
      expect(result).toBe(false);
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });
  });

  describe('getFileCache', () => {
    it('returns null when app is not defined', () => {
      const file = { path: 'test.md' };
      expect(adapter.getFileCache(file)).toBeNull();
    });
  });

  describe('getFiles', () => {
    it('returns an empty array when app is not defined', () => {
      expect(adapter.getFiles()).toEqual([]);
    });
  });

  describe('getActiveFile', () => {
    it('returns null when app is not defined', () => {
      expect(adapter.getActiveFile()).toBeNull();
    });
  });

  describe('renameFile', () => {
    it('throws an error when app is not defined', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const file = { path: 'test.md' };
      await expect(adapter.renameFile(file, 'new-path.md')).rejects.toThrow();
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });
  });

  describe('on', () => {
    it('returns null when app is not defined', () => {
      expect(adapter.on('modified', () => {})).toBeNull();
    });
  });

  describe('onMetadataChange', () => {
    it('returns null when app is not defined', () => {
      expect(adapter.onMetadataChange('changed', () => {})).toBeNull();
    });
  });

  describe('offref', () => {
    it('does not throw when app is not defined', () => {
      expect(() => adapter.offref({})).not.toThrow();
    });
  });
});
