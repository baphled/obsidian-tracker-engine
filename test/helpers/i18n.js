// @ts-check
/**
 * Test helper: create a default LocalisationAdapter pre-loaded with en.json.
 * Use in tests that need i18n injection but don't care about specific locale.
 *
 * Usage:
 *   import { createTestI18n } from '../helpers/i18n.js';
 *   const i18n = createTestI18n();
 */
import { LocalisationAdapter } from '../../src/i18n/index.js';
import en from '../../src/i18n/locales/en.json';

export function createTestI18n() {
  return new LocalisationAdapter({ messages: { en } });
}
