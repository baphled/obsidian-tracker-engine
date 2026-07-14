// @ts-check
import { describe, it, expect } from 'vitest';
import { LocalisationAdapter } from '../../src/i18n/index.js';

const enMessages = {
  guidance: {
    capacity_low: 'Low-capacity day',
    capacity_good: 'Capacity looks clear today.',
  },
  lever: {
    protect_sleep: "Protect tonight's sleep",
  },
  notification: {
    entry_saved: 'Entry saved',
    error_save: 'Failed to save: {{error}}',
  },
  capacity_detail: {
    short_sleep: 'Short sleep ({{hours}}h)',
  },
};

const esMessages = {
  guidance: {
    capacity_low: 'Día de baja capacidad',
    capacity_good: 'La capacidad se ve bien hoy.',
  },
};

describe('LocalisationAdapter', () => {
  describe('constructor', () => {
    it('defaults locale to en when constructed with no options', () => {
      const adapter = new LocalisationAdapter();

      expect(adapter._locale).toBe('en');
      expect(adapter._fallbackLocale).toBe('en');
    });

    it('respects the locale option', () => {
      const adapter = new LocalisationAdapter({ locale: 'es' });

      expect(adapter._locale).toBe('es');
    });

    it('populates _messages from the injected messages map', () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });

      expect(adapter._messages).toBe(enMessages);
    });

    it('applies the correct locale entry when a custom locale is given', () => {
      const adapter = new LocalisationAdapter({
        messages: { en: enMessages, es: esMessages },
        locale: 'es',
      });

      expect(adapter._locale).toBe('es');
      expect(adapter._messages).toBe(esMessages);
    });

    it('leaves _initPromise null when messages are injected', () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });

      expect(adapter._initPromise).toBeNull();
    });
  });

  describe('t()', () => {
    it('returns the correct string for an existing key', () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });

      expect(adapter.t('guidance.capacity_low')).toBe('Low-capacity day');
    });

    it('throws for a missing key', () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });

      expect(() => adapter.t('nonexistent.key')).toThrow(/missing key/);
    });

    it('throws when the messages map is empty', () => {
      const adapter = new LocalisationAdapter({ messages: {} });

      expect(() => adapter.t('guidance.capacity_low')).toThrow(/missing key/);
    });

    it('resolves dot-notation keys across multiple nesting levels', () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });

      expect(adapter.t('capacity_detail.short_sleep', { hours: '6' })).toBe('Short sleep (6h)');
    });
  });

  describe('fallback chain', () => {
    it('returns the fallback value when the primary locale lacks the key', () => {
      const adapter = new LocalisationAdapter({
        locale: 'es',
        fallbackLocale: 'en',
        messages: { en: enMessages, es: esMessages },
      });

      expect(adapter.t('lever.protect_sleep')).toBe("Protect tonight's sleep");
    });

    it('throws when neither locale has the key', () => {
      const adapter = new LocalisationAdapter({
        locale: 'es',
        fallbackLocale: 'en',
        messages: { en: enMessages, es: esMessages },
      });

      expect(() => adapter.t('completely.missing.key')).toThrow(/missing key/);
    });

    it('uses the same messages object for primary and fallback when locales are equal', () => {
      const adapter = new LocalisationAdapter({
        locale: 'en',
        fallbackLocale: 'en',
        messages: { en: enMessages },
      });

      expect(adapter._messages).toBe(adapter._fallbackMessages);
    });
  });

  describe('interpolation', () => {
    it('replaces a single {{param}} placeholder', () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });

      expect(adapter.t('capacity_detail.short_sleep', { hours: '6' })).toBe('Short sleep (6h)');
    });

    it('replaces multiple {{param}} placeholders in one string', () => {
      const messages = { en: { metrics: { summary: '{{count}} entries at {{unit}}' } } };
      const adapter = new LocalisationAdapter({ messages });

      expect(adapter.t('metrics.summary', { count: '3', unit: 'mg' })).toBe('3 entries at mg');
    });

    it('leaves unmatched {{placeholder}} tokens unchanged', () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });

      expect(adapter.t('capacity_detail.short_sleep', {})).toBe('Short sleep ({{hours}}h)');
    });

    it('static simpleInterpolate replaces all placeholders in a plain string', () => {
      const result = LocalisationAdapter.simpleInterpolate(
        'Hello {{name}}, you have {{count}} messages',
        { name: 'Alice', count: '5' },
      );

      expect(result).toBe('Hello Alice, you have 5 messages');
    });
  });

  describe('setLocale()', () => {
    it('updates _locale after the call resolves', async () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });
      adapter._dynamicallyLoadMessages = async () => {
        adapter._messages = esMessages;
        adapter._fallbackMessages = enMessages;
      };

      await adapter.setLocale('es');

      expect(adapter._locale).toBe('es');
    });

    it('t() resolves from the new locale after setLocale', async () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });
      adapter._dynamicallyLoadMessages = async () => {
        adapter._messages = esMessages;
        adapter._fallbackMessages = enMessages;
      };

      await adapter.setLocale('es');

      expect(adapter.t('guidance.capacity_low')).toBe('Día de baja capacidad');
    });

    it('fallback chain still works after a locale change', async () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });
      adapter._dynamicallyLoadMessages = async () => {
        adapter._messages = esMessages;
        adapter._fallbackMessages = enMessages;
      };

      await adapter.setLocale('es');

      expect(adapter.t('lever.protect_sleep')).toBe("Protect tonight's sleep");
    });
  });

  describe('edge cases', () => {
    it('empty string key throws', () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });

      expect(() => adapter.t('')).toThrow(/missing key/);
    });

    it('undefined key throws', () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });

      expect(() => adapter.t(/** @type {any} */ (undefined))).toThrow(/missing key/);
    });

    it('null key throws', () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });

      expect(() => adapter.t(/** @type {any} */ (null))).toThrow(/missing key/);
    });

    it('number params are coerced to strings during interpolation', () => {
      const adapter = new LocalisationAdapter({ messages: { en: enMessages } });

      expect(adapter.t('capacity_detail.short_sleep', { hours: 6 })).toBe('Short sleep (6h)');
    });
  });
});
