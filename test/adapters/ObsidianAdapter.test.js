// @ts-check
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ObsidianAdapter } from '../../src/adapters/ObsidianAdapter.js';
import { createTestI18n } from '../helpers/i18n.js';

describe('ObsidianAdapter', () => {
  /** @type {ObsidianAdapter} */
  let adapter;
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;

  beforeEach(() => {
    i18n = createTestI18n();
    adapter = new ObsidianAdapter({ i18n });
  });

  describe('constructor', () => {
    it('initialises with null TFile when obsidian is unavailable', () => {
      expect(adapter.TFile).toBeNull();
    });

    it('throws when i18n is missing', () => {
      expect(() => new ObsidianAdapter()).toThrow('ObsidianAdapter requires an i18n LocalisationAdapter instance');
    });
  });

  describe('notify', () => {
    it('logs the message via console.log when obsidian is unavailable', () => {
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      adapter.notify('Test notification');
      expect(logSpy).toHaveBeenCalledWith('[ObsidianAdapter] Notice:', i18n.t('notification.entry_saved'));
      logSpy.mockRestore();
    });
  });

  describe('showModal', () => {
    it('warns and does not throw when app is undefined', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const FakeModal = class {};
      // @ts-expect-error test double intentionally omits Obsidian modal shape
      expect(() => adapter.showModal(FakeModal)).not.toThrow();
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });
  });

  describe('TFile', () => {
    it('returns null when obsidian module is unavailable', () => {
      expect(adapter.TFile).toBeNull();
    });
  });

  describe('vault', () => {
    it('returns null when app is not defined', () => {
      expect(adapter.vault).toBeNull();
    });
  });

  describe('metadataCache', () => {
    it('returns null when app is not defined', () => {
      expect(adapter.metadataCache).toBeNull();
    });
  });

  describe('fileManager', () => {
    it('returns null when app is not defined', () => {
      expect(adapter.fileManager).toBeNull();
    });
  });

  describe('workspace', () => {
    it('returns null when app is not defined', () => {
      expect(adapter.workspace).toBeNull();
    });
  });

  describe('commands', () => {
    it('returns null when app is not defined', () => {
      expect(adapter.commands).toBeNull();
    });
  });

  describe('templater', () => {
    it('returns null when app is not defined', () => {
      expect(adapter.templater).toBeNull();
    });
  });

  describe('SuggestModal', () => {
    it('returns null when obsidian module is unavailable', () => {
      expect(adapter.SuggestModal).toBeNull();
    });
  });

  describe('Modal', () => {
    it('returns null when obsidian module is unavailable', () => {
      expect(adapter.Modal).toBeNull();
    });
  });

  describe('Notice', () => {
    it('returns null when obsidian module is unavailable', () => {
      expect(adapter.Notice).toBeNull();
    });
  });
});
