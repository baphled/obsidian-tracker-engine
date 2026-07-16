// @ts-check
/**
 * British English throughout.
 *
 * Usage:
 *   import { TrackerModals } from '../components/TrackerModals.js';
 *   const m = new TrackerModals({ obsAdapter });
 *   const choice = await m.pickFrom(["a", "b"], "Pick one");
 *
 * @module
 */

/** @typedef {import("../i18n/index.js").LocalisationAdapter} LocalisationAdapter */

import { TIMEOUTS } from '../constants/timeouts.js';

export class TrackerModals {
  /**
   * @param {Object} [opts]
   * @param {Object} [opts.obsAdapter] - ObsidianAdapter instance
   * @param {Object} [opts.i18n] - LocalisationAdapter instance
   */
  constructor(/** @type {any} */ opts = {}) {
    opts = opts || {};
    if (!opts.i18n || typeof opts.i18n.t !== 'function') {
      throw new Error('TrackerModals requires an i18n LocalisationAdapter instance');
    }
    /** @type {Object} */
    this._obs = opts.obsAdapter;
    /** @type {LocalisationAdapter} */
    this._i18n = opts.i18n;
  }

  /** @returns {Function|null} — SuggestModal class from adapter */
  get _SuggestModal() {
    return this._obs ? this._obs.SuggestModal : null;
  }

  /** @returns {Function|null} — Modal class from adapter */
  get _Modal() {
    return this._obs ? this._obs.Modal : null;
  }

  /** @returns {Function|null} — Notice class from adapter */
  get _Notice() {
    if (this._obs && typeof this._obs.Notice === "function") return this._obs.Notice;
    // Fallback for adapters that expose notify() but not Notice class
    return null;
  }

  // ─── Promise-wrapped suggest modal ──────────────────────────────────────
  // Resolves with the chosen option, or null on close-without-choice.
  pickFrom(options, placeholder) {
    const SuggestModal = this._SuggestModal;
    if (!SuggestModal) return Promise.resolve(null);
    if (placeholder === undefined) {
      placeholder = this._i18n ? this._i18n.t('modal.pick_one') : "Pick one";
    }
    const i18n = this._i18n;
    const appRef = /** @type {any} */ (globalThis.app);
    return new Promise((resolve) => {
      let settled = false;
      const settle = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      const SuggestModalClass = /** @type {any} */ (SuggestModal);
      class Picker extends SuggestModalClass {
        constructor() {
          super(appRef);
          this.setPlaceholder(placeholder);
          this._chosen = null;
          this._hasChoice = false;
        }
        getSuggestions(query) {
          const q = (query || "").toLowerCase();
          return options.filter((o) => String(o).toLowerCase().includes(q));
        }
        renderSuggestion(item, el) {
          el.createDiv({ text: String(item) });
        }
        onChooseSuggestion(item) {
          this._chosen = item;
          this._hasChoice = true;
          settle(item);
        }
        onClose() {
          setTimeout(() => {
            if (this._hasChoice) settle(this._chosen);
            else settle(null);
          }, 0);
        }
      }
      new Picker().open();
    });
  }

  // ─── Yes / No convenience wrapper ───────────────────────────────────────
  // Returns true / false / null.
  pickYesNo(placeholder) {
    return this.pickFrom(["yes", "no"], placeholder).then((choice) => {
      if (choice === "yes") return true;
      if (choice === "no") return false;
      return null;
    });
  }

  // ─── Numeric input modal ────────────────────────────────────────────────
  // opts: { min?, max?, step? }
  // Resolves with a finite Number, or null on cancel / empty submit.
  askNumber(promptText, opts = {}) {
    const Modal = this._Modal;
    if (!Modal) return Promise.resolve(null);
    const i18n = this._i18n;
    const t = (key, fallback) => (i18n && typeof i18n.t === 'function' ? i18n.t(key) : fallback);
    const Notice = /** @type {any} */ (this._Notice);
    const NoticeClass = /** @type {any} */ (Notice);
    const appRef = /** @type {any} */ (globalThis.app);
    return new Promise((resolve) => {
      const ModalClass = /** @type {any} */ (Modal);
      class NumberInputModal extends ModalClass {
        constructor() {
          super(appRef);
          this._resolved = false;
        }
        onOpen() {
          const { contentEl } = this;
          contentEl.createEl("h3", { text: promptText });
          const input = contentEl.createEl("input", {
            type: "number",
            attr: { inputmode: "decimal", autofocus: true },
          });
          input.style.cssText = "width: 100%; padding: 8px; font-size: 1em; margin: 8px 0;";
          if (opts.min !== undefined) input.min = String(opts.min);
          if (opts.max !== undefined) input.max = String(opts.max);
          if (opts.step !== undefined) input.step = String(opts.step);

          const btnRow = contentEl.createDiv();
          btnRow.style.cssText = "display: flex; gap: 8px; justify-content: flex-end; margin-top: 8px;";
          const cancel = btnRow.createEl("button", { text: t('modal.cancel', 'Cancel') });
          const submit = btnRow.createEl("button", { text: t('modal.save', 'Save') });
          submit.style.cssText = "background: var(--interactive-accent); color: var(--text-on-accent);";

          const commit = () => {
            const raw = input.value.trim();
            if (raw === "") {
              this._resolved = true;
              this.close();
              resolve(null);
              return;
            }
            const n = Number(raw);
            if (Number.isNaN(n)) {
              if (NoticeClass) new NoticeClass(t('modal.enter_number', 'Enter a number'));
              return;
            }
            this._resolved = true;
            this.close();
            resolve(n);
          };

          submit.onclick = commit;
          cancel.onclick = () => {
            this._resolved = true;
            this.close();
            resolve(null);
          };
          input.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          });
          setTimeout(() => input.focus(), TIMEOUTS.MODAL_FOCUS_DELAY_MS);
        }
        onClose() {
          this.contentEl.empty();
          if (!this._resolved) resolve(null);
        }
      }
      new NumberInputModal().open();
    });
  }

  // ─── Text input modal ───────────────────────────────────────────────────
  // opts: { multiline? }
  //   multiline -> <textarea>; Enter inserts newline, Ctrl/Cmd+Enter submits.
  //   autoSkip  -> if true, resolves immediately with "—" for skipped.
  // Resolves with the entered string, or null on cancel.
  askText(promptText, opts = {}) {
    const Modal = this._Modal;
    if (!Modal) return Promise.resolve(null);
    const i18n = this._i18n;
    const appRef = /** @type {any} */ (globalThis.app);
    return new Promise((resolve) => {
      const ModalClass = /** @type {any} */ (Modal);
      class TextInputModal extends ModalClass {
        constructor() { super(appRef); this._resolved = false; }
        onOpen() {
          const { contentEl } = this;
          contentEl.createEl("h3", { text: promptText });
          const input = opts.multiline
            ? contentEl.createEl("textarea", { attr: { rows: "4", autofocus: true } })
            : contentEl.createEl("input", { type: "text", attr: { autofocus: true } });
          input.style.cssText = "width: 100%; padding: 8px; font-size: 1em; margin: 8px 0; box-sizing: border-box;"
            + (opts.multiline ? " min-height: 96px; resize: vertical;" : "");
          const btnRow = contentEl.createDiv();
          btnRow.style.cssText = "display: flex; gap: 8px; justify-content: flex-end; margin-top: 8px;";
          const cancel = btnRow.createEl("button", { text: i18n.t('modal.cancel') });
          const submit = btnRow.createEl("button", { text: i18n.t('modal.save') });
          submit.style.cssText = "background: var(--interactive-accent); color: var(--text-on-accent);";
          const done = (val) => { this._resolved = true; this.close(); resolve(val); };
          submit.onclick = () => done(input.value);
          cancel.onclick = () => done(null);
          input.addEventListener("keydown", (e) => {
            if (opts.multiline) {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); done(input.value); }
            } else if (e.key === "Enter") { e.preventDefault(); done(input.value); }
          });
          setTimeout(() => input.focus(), TIMEOUTS.MODAL_FOCUS_DELAY_MS);
        }
        onClose() { this.contentEl.empty(); if (!this._resolved) resolve(null); }
      }
      new TextInputModal().open();
    });
  }

  // ─── Multi-pick with looped suggester ───────────────────────────────────
  async pickMany(choices, opts = {}) {
    const placeholder = opts.placeholder || this._i18n.t('modal.pick_more_hint');
    const doneLabel = opts.doneLabel || this._i18n.t('modal.done');
    const clearLabel = this._i18n.t('modal.clear_all');
    const chosen = Array.isArray(opts.initialSelected) ? opts.initialSelected.slice() : [];
    let touched = false;
    while (true) {
      const remaining = choices.filter((c) => !chosen.includes(c.value));
      const summary = chosen.length ? ` [${chosen.length} picked]` : "";
      const rows = [doneLabel];
      if (chosen.length) rows.push(clearLabel);
      for (const c of remaining) rows.push(c.label);
      const pick = await this.pickFrom(rows, placeholder + summary);
      if (pick === null) break;
      if (pick === doneLabel) { touched = true; break; }
      if (pick === clearLabel) { chosen.length = 0; touched = true; continue; }
      const match = remaining.find((c) => c.label === pick);
      if (match && !chosen.includes(match.value)) { chosen.push(match.value); touched = true; }
    }
    if (!touched && chosen.length === 0) return null;
    return chosen;
  }

  // ─── Multi-select modal (checkbox list) ─────────────────────────────────
  askMulti(options, placeholder, opts = {}) {
    const Modal = this._Modal;
    if (!Modal) return Promise.resolve(null);
    const i18n = this._i18n;
    const appRef = /** @type {any} */ (globalThis.app);
    const initial = Array.isArray(opts.initialSelected) ? new Set(opts.initialSelected) : new Set();
    return new Promise((resolve) => {
      const ModalClass = /** @type {any} */ (Modal);
      class MultiPickModal extends ModalClass {
        constructor() { super(appRef); this._resolved = false; }
        onOpen() {
          const { contentEl } = this;
          contentEl.createEl("h3", { text: placeholder });
          const list = contentEl.createDiv();
          list.style.cssText = "display: flex; flex-direction: column; gap: 6px; margin: 8px 0; max-height: 50vh; overflow-y: auto;";
          const inputs = [];
          for (const opt of options) {
            const row = list.createEl("label");
            row.style.cssText = "display: flex; align-items: center; gap: 8px; padding: 4px 6px; cursor: pointer;";
            const cb = row.createEl("input", { type: "checkbox" });
            if (initial.has(opt)) cb.checked = true;
            const txt = row.createSpan({ text: String(opt) });
            txt.style.cssText = "flex: 1;";
            inputs.push({ cb, value: opt });
          }
          const btnRow = contentEl.createDiv();
          btnRow.style.cssText = "display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px;";
          const cancel = btnRow.createEl("button", { text: i18n.t('modal.cancel') });
          const submit = btnRow.createEl("button", { text: i18n.t('modal.save') });
          submit.style.cssText = "background: var(--interactive-accent); color: var(--text-on-accent);";
          const done = (val) => { this._resolved = true; this.close(); resolve(val); };
          submit.onclick = () => done(inputs.filter((i) => i.cb.checked).map((i) => i.value));
          cancel.onclick = () => done(null);
        }
        onClose() { this.contentEl.empty(); if (!this._resolved) resolve(null); }
      }
      new MultiPickModal().open();
    });
  }
}
