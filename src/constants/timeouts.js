// @ts-check

/**
 * Timer and delay constants used across components for UI interactions,
 * file operations, and cache lifecycle management.
 *
 * @type {{
 *   readonly MODAL_FOCUS_DELAY_MS: number,
 *   readonly TEMPLATER_CAPTURE_DELAY_MS: number,
 *   readonly FILE_OPERATION_DELAY_MS: number,
 *   readonly BACKSTOP_DELAY_MS: number,
 *   readonly CACHE_TTL_MS: number,
 *   readonly ONE_DAY_MS: number,
 *   readonly ONE_WEEK_MS: number,
 *   readonly ONE_MONTH_MS: number,
 *   readonly ONE_YEAR_MS: number,
 * }}
 */
export const TIMEOUTS = Object.freeze({
  // ── Modal/UI delays (ms) ──
  MODAL_FOCUS_DELAY_MS: 50,
  TEMPLATER_CAPTURE_DELAY_MS: 200,
  FILE_OPERATION_DELAY_MS: 250,
  BACKSTOP_DELAY_MS: 4000,

  // ── Cache TTLs (ms) ──
  CACHE_TTL_MS: 250,

  // ── Time durations (ms) ──
  ONE_DAY_MS: 86400000,
  ONE_WEEK_MS: 604800000,
  ONE_MONTH_MS: 2592000000,
  ONE_YEAR_MS: 31536000000,
});
