// @ts-check

/**
 * Queries recent cannabis dose notes and presents them via a suggester prompt.
 *
 * Extracted from the 📊 State Check template (lines 93–165) so that both
 * the template and future `StateCheckWizard` can share the same logic
 * without duplicating Dataview queries and label formatting.
 *
 * The `suggester` callback mirrors `tp.system.suggester`:
 *   async (items, displayItems, prompt) => selectedValue
 * In production the template passes `tp.system.suggester`; in tests a mock
 * is injected.
 */

import { TAGS } from "../../../constants/tags.js";

/**
 * Returns empty string when value is null or undefined.
 * @param {*} v
 * @returns {string}
 */
function orBlank(v) {
  return (v === null || v === undefined) ? '' : String(v);
}

/**
 * Parses "HH:mm" to total minutes since midnight.
 * Returns null when input is unparseable.
 * @param {string} hhmm
 * @returns {number|null}
 */
function minutesFromTime(hhmm) {
  const m = String(hhmm).match(/^(\d{1,2}):(\d{2})$/);
  return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
}

export class RecentDosePicker {
  /** @readonly */
  DOSE_TAG = TAGS.CANNABIS;

  /** @readonly */
  DOSE_NONE = '(none — no linked dose)';

  /** @readonly */
  MAX_DOSES = 10;

  /**
   * @param {object} opts
   * @param {object} [opts.dataviewApi] - Dataview API (app.plugins.plugins.dataview.api)
   * @param {object} [opts.vault] - Obsidian vault (app.vault) for fallback
   * @param {string} [opts.doseFolder] - folder override; resolved from the
   *   plugin's persisted trackerConfigs (settings), never from repo constants
   * @param {Object<string, any>} [opts.trackerConfigs] - tracker configs from
   *   plugin settings; cannabis dose folder is read from
   *   trackerConfigs['type/cannabis-dose-log'].folder
   */
  constructor({ dataviewApi, vault, doseFolder, trackerConfigs } = {}) {
    this._dataviewApi = dataviewApi || null;
    this._vault = vault || null;
    this._doseFolder = this._resolveDoseFolder(doseFolder, trackerConfigs);
  }

  /**
   * Resolved dose folder, always with a trailing slash so vault-path prefix
   * matching keeps its exact-boundary semantics (".../Cannabis/" must not
   * match ".../Cannabis Extra/...").
   * @returns {string}
   */
  get DOSE_FOLDER() { return this._doseFolder; }

  /**
   * Resolve the dose folder: explicit override first, then the cannabis
   * entry in the supplied trackerConfigs (from plugin settings).  With no
   * override and no configured folder, the vault fallback path scan is
   * skipped (empty string) — callers that need vault scanning must pass a
   * folder explicitly.
   * @param {string} [override]
   * @param {Object<string, any>} [trackerConfigs] - tracker configs from plugin settings
   * @returns {string}
   */
  _resolveDoseFolder(override, trackerConfigs) {
    const candidate = (typeof override === 'string' && override.trim())
      || (trackerConfigs && trackerConfigs['type/cannabis-dose-log'] && trackerConfigs['type/cannabis-dose-log'].folder)
      || '';
    const trimmed = candidate.replace(/\/+$/, '');
    return trimmed.length ? trimmed + '/' : candidate;
  }

  /**
   * Format a human-readable dose label for the picker.
   * Produces "📅 2025-05-29 ⏰ 19:25 — Blackberry CBG" from dose metadata.
   *
   * @param {string|null|undefined} dayISO - ISO date "YYYY-MM-DD" or null
   * @param {string|null|undefined} doseTime - "HH:mm" string
   * @param {string|null|undefined} product - Product name
   * @returns {string}
   */
  doseLabelFrom(dayISO, doseTime, product) {
    const day = orBlank(dayISO);
    const time = orBlank(doseTime);
    const name = orBlank(product);
    return `📅 ${day} ⏰ ${time} — ${name}`;
  }

  /**
   * Query recent cannabis dose notes.
   *
   * 1. Try Dataview API first (dataviewApi.pages(DOSE_TAG))
   * 2. Fall back to vault.getFiles() filtered by DOSE_FOLDER path prefix
   * 3. Sort by ISO date desc, then time desc within same date
   * 4. Slice to MAX_DOSES (10)
   * 5. Return [] on any error (never throws)
   *
   * @returns {Array<{label: string, dayISO: string, doseTime: string, product: string, device: string}>}
   */
  recentDoses() {
    try {
      /** @type {Array<{iso: string, time: string, product: string, device: string}>} */
      let rows = [];

      if (this._dataviewApi) {
        const pages = Array.from(this._dataviewApi.pages(this.DOSE_TAG));
        rows = pages.map((p) => {
          const iso = (p.file && p.file.day && p.file.day.toISODate)
            ? p.file.day.toISODate()
            : (p.file && p.file.name ? (String(p.file.name).match(/\d{4}-\d{2}-\d{2}/) || [])[0] : '');
          return {
            iso: iso || '',
            time: p.dose_time ? String(p.dose_time) : '',
            product: p.product ? String(p.product) : '',
            sessionRole: p.session_role ? String(p.session_role) : '',
            device: p.device ? String(p.device) : '',
          };
        });
      } else if (this._vault) {
        const files = this._vault.getFiles().filter((f) => f.path.startsWith(this.DOSE_FOLDER));
        rows = files.map((f) => {
          const iso = (String(f.basename).match(/\d{4}-\d{2}-\d{2}/) || [])[0] || '';
          const hhmm = (String(f.basename).match(/(\d{2})(\d{2})(?:\s|$)/) || []);
          return {
            iso,
            time: hhmm.length ? `${hhmm[1]}:${hhmm[2]}` : '',
            product: '',
            sessionRole: '',
            device: '',
          };
        });
      }

      rows.sort((a, b) => {
        if (a.iso !== b.iso) return a.iso < b.iso ? 1 : -1;
        const tA = minutesFromTime(a.time);
        const tB = minutesFromTime(b.time);
        if (tA === null && tB === null) return 0;
        if (tA === null) return 1;
        if (tB === null) return -1;
        return tB - tA;
      });

      return rows.slice(0, this.MAX_DOSES).map((r) => ({
        label: this.doseLabelFrom(r.iso, r.time, r.product),
        dayISO: r.iso,
        doseTime: r.time,
        product: r.product,
        device: r.device || '',
      }));
    } catch (_err) {
      return [];
    }
  }

  /**
   * Prompt user to pick a linked dose from recent doses.
   *
   * @param {Function} suggester - async (items, displayItems, prompt) => value
   * @returns {Promise<string>} selected label or DOSE_NONE if cancelled
   */
  async pickLinkedDose(suggester) {
    const doses = this.recentDoses();
    if (!doses.length) return this.DOSE_NONE;

    const labels = [this.DOSE_NONE, ...doses.map((d) => d.label)];
    const chosen = await suggester(labels, labels, 'Link which dose? (recent first, or none)');

    if (chosen === null || chosen === undefined) return this.DOSE_NONE;

    return chosen;
  }
}
