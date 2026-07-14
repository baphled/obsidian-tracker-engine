// @ts-check

/**
 * LocalisationAdapter — lightweight i18n for obsidian-tracker-engine.
 *
 * Works in three deployment contexts without external dependencies:
 *   - Node.js ESM (npm package) — dynamic import() resolves locale files
 *   - Obsidian plugin (browser + Obsidian API, bundled by esbuild) — dynamic import() resolved at build time
 *   - CustomJS IIFE (browser, no bundler) — inject `messages` via constructor; dynamic import unavailable
 *
 * Fallback chain: current locale → fallback locale.
 *
 * @example Injection (works in all three contexts including IIFE):
 *   import en from './locales/en.json' assert { type: 'json' };
 *   const i18n = new LocalisationAdapter({ messages: { en } });
 *   i18n.t('guidance.capacity_low');
 *   i18n.t('capacity_detail.short_sleep', { hours: '6' });
 *
 * @example Dynamic loading (Node.js / bundled only — must await init()):
 *   const i18n = new LocalisationAdapter({ locale: 'en' });
 *   await i18n.init();
 *   i18n.t('guidance.capacity_low');
 */
export class LocalisationAdapter {
  /**
   * @param {Object} [options]
   * @param {string} [options.locale] Current locale code. Defaults to 'en'.
   * @param {string} [options.fallbackLocale] Fallback locale code. Defaults to 'en'.
   * @param {Object} [options.messages] Pre-loaded messages map `{ [locale]: Object }`.
   *   Takes priority over dynamic loading. Required in IIFE/CustomJS contexts.
   */
  constructor({ locale = 'en', fallbackLocale = 'en', messages } = {}) {
    /** @type {string} */
    this._locale = locale;

    /** @type {string} */
    this._fallbackLocale = fallbackLocale;

    /** @type {Object} — resolved messages for the current locale */
    this._messages = {};

    /** @type {Object} — resolved messages for the fallback locale */
    this._fallbackMessages = {};

    /** @type {Promise<void> | null} — pending async load, if any */
    this._initPromise = null;

    if (messages) {
      this._applyMessages(messages, locale, fallbackLocale);
    } else {
      this._initPromise = this._dynamicallyLoadMessages(locale, fallbackLocale);
    }
  }

  /**
   * Await locale load completion. Safe to call when messages were injected (no-op).
   * Required before calling t() when relying on dynamic loading.
   * @returns {Promise<void>}
   */
  async init() {
    if (this._initPromise) {
      await this._initPromise;
    }
  }

  /**
   * Change the active locale and reload its messages.
   * Falls back to injected messages if dynamic loading fails.
   * @param {string} locale
   * @returns {Promise<void>}
   */
  async setLocale(locale) {
    this._locale = locale;
    this._messages = {};
    this._initPromise = this._dynamicallyLoadMessages(locale, this._fallbackLocale);
    await this._initPromise;
  }

  /**
   * Look up a translation key with optional `{{param}}` interpolation.
   *
   * Fallback chain: current locale → fallback locale.
   * Throws when the key is not found anywhere.
   *
   * @param {string} key — dot-notation key, e.g. 'guidance.capacity_low'
   * @param {Object} [params] Interpolation params, e.g. `{ hours: '6' }`.
   * @returns {string}
   * @throws {Error} When the key is missing from both locales.
   */
  t(key, params) {
    let resolved = this._resolveDotKey(this._messages, key);

    if (resolved === undefined) {
      resolved = this._resolveDotKey(this._fallbackMessages, key);
    }

    if (resolved === undefined) {
      throw new Error(`i18n: missing key "${key}" in locale "${this._locale}" and fallback "${this._fallbackLocale}"`);
    }

    const str = typeof resolved === 'string' ? resolved : String(resolved);
    return params ? LocalisationAdapter.simpleInterpolate(str, params) : str;
  }

  /**
   * Resolve a dot-notation key path against a plain object.
   * Returns undefined if any segment in the path does not exist.
   *
   * @param {Object} obj
   * @param {string} key — e.g. 'capacity_detail.short_sleep'
   * @returns {any}
   */
  _resolveDotKey(obj, key) {
    if (!obj || typeof obj !== 'object' || !key) return undefined;

    return key.split('.').reduce((current, segment) => {
      if (current == null || typeof current !== 'object') return undefined;
      return current[segment];
    }, obj);
  }

  /**
   * Apply a pre-loaded messages map to internal state.
   * Prefers the exact locale; falls back to fallbackLocale if the locale is absent.
   *
   * @param {Object} messagesMap — `{ [locale]: Object }`
   * @param {string} locale
   * @param {string} fallbackLocale
   */
  _applyMessages(messagesMap, locale, fallbackLocale) {
    this._messages = messagesMap[locale] ?? messagesMap[fallbackLocale] ?? {};
    this._fallbackMessages = messagesMap[fallbackLocale] ?? this._messages;
  }

  /**
   * Dynamically import locale files and populate internal message state.
   * Silently degrades to empty objects if imports fail (e.g. IIFE context).
   *
   * @param {string} locale
   * @param {string} fallbackLocale
   * @returns {Promise<void>}
   */
  async _dynamicallyLoadMessages(locale, fallbackLocale) {
    this._messages = await this._importLocale(locale);

    if (locale === fallbackLocale) {
      this._fallbackMessages = this._messages;
      return;
    }

    this._fallbackMessages = await this._importLocale(fallbackLocale);
  }

  /**
   * Attempt to import a single locale JSON file by code.
   * Returns an empty object if the file cannot be loaded.
   *
   * @param {string} localeCode
   * @returns {Promise<Object>}
   */
  async _importLocale(localeCode) {
    try {
      const mod = await import(`./locales/${localeCode}.json`);
      return mod.default ?? mod;
    } catch (_) {
      return {};
    }
  }

  /**
   * Replace `{{key}}` placeholders in a string with values from params.
   * Unmatched placeholders are left unchanged.
   *
   * @param {string} str
   * @param {Object} params
   * @returns {string}
   */
  static simpleInterpolate(str, params) {
    return str.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return Object.prototype.hasOwnProperty.call(params, key)
        ? String(params[key])
        : match;
    });
  }
}
