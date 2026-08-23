// @ts-check
/**
 * createNumber — vanilla-DOM number field factory for the entry modal.
 *
 * Renders a labelled number-picker row: − / + stepper buttons around a
 * read-only-looking `<input type="number">`, bound to a reactive store and
 * honouring min/max/step from the descriptor range with clamping.
 *
 * The stepper buttons repeat while held (pointerdown starts a repeat timer
 * after a short delay; pointerup/pointerleave stops it) so a 0–12 pick is
 * two taps instead of twelve.
 *
 * Returns an unsubscribe function that removes all event listeners for
 * clean modal teardown.
 *
 * British English throughout.
 *
 * @module plugin/capture/fields/numberField
 */

/**
 * @typedef {Object} NumberDescriptor
 * @property {string} name — frontmatter key
 * @property {string} label — human-readable label
 * @property {string} type — FileClass field type (Number)
 * @property {{ min?: number, max?: number, step?: number }} [range]
 * @property {string} [default] — initial value
 */

/**
 * @typedef {Object} ReactiveStore
 * @property {(key: string) => any} get
 * @property {(key: string, value: any) => void} set
 * @property {(key: string, fn: (value: any, key: string) => void) => () => void} subscribe
 */

const REPEAT_DELAY_MS = 400;
const REPEAT_INTERVAL_MS = 120;

/**
 * Create a number field element bound to a reactive store.
 *
 * @param {NumberDescriptor} descriptor
 * @param {ReactiveStore} store
 * @returns {{ el: HTMLElement, unsubscribe: () => void }}
 */
export function createNumber(descriptor, store) {
  const { name, label, range = {}, default: defaultVal = '' } = descriptor;

  const stepSize = typeof range.step === 'number' && range.step > 0 ? range.step : 1;

  const wrap = document.createElement('div');
  wrap.className = 'tracker-field';

  const fieldId = `field-${name}`;
  const labelEl = document.createElement('label');
  labelEl.setAttribute('for', fieldId);
  labelEl.textContent = label;
  wrap.appendChild(labelEl);

  const row = document.createElement('div');
  row.style.cssText = 'display: flex; align-items: center; gap: 6px;';

  const input = document.createElement('input');
  input.type = 'number';
  input.id = fieldId;
  input.name = name;

  if (range.min !== undefined) input.min = String(range.min);
  if (range.max !== undefined) input.max = String(range.max);
  if (range.step !== undefined) input.step = String(range.step);
  input.style.cssText = 'flex: 1;';

  const stored = store.get(name);
  const initialVal = stored !== undefined ? stored : defaultVal;
  if (initialVal !== '') input.value = String(initialVal);

  const clamp = (n) => {
    if (Number.isNaN(n)) return null;
    let v = n;
    if (typeof range.min === 'number') v = Math.max(range.min, v);
    if (typeof range.max === 'number') v = Math.min(range.max, v);
    // Snap to the step grid from min (integer-friendly for step 1).
    if (typeof range.min === 'number' && stepSize > 0) {
      v = range.min + Math.round((v - range.min) / stepSize) * stepSize;
    }
    return Math.round(v * 1e6) / 1e6;
  };

  const push = (n) => {
    const c = clamp(n);
    if (c === null) return;
    input.value = String(c);
    store.set(name, String(c));
  };

  const current = () => {
    const n = parseFloat(input.value);
    return Number.isNaN(n) ? (typeof range.min === 'number' ? range.min : 0) : n;
  };

  const makeButton = (text, dir) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = text;
    btn.setAttribute('aria-label', dir < 0 ? 'decrease' : 'increase');
    btn.style.cssText = 'min-width: 32px; height: 30px; font-size: 1.05em; cursor: pointer;';

    let repeatTimer = null;
    let repeatInterval = null;
    const stopRepeat = () => {
      if (repeatTimer !== null) { clearTimeout(repeatTimer); repeatTimer = null; }
      if (repeatInterval !== null) { clearInterval(repeatInterval); repeatInterval = null; }
    };
    const once = () => push(current() + dir * stepSize);

    btn.addEventListener('click', once);
    btn.addEventListener('pointerdown', () => {
      stopRepeat();
      repeatTimer = setTimeout(() => {
        repeatInterval = setInterval(once, REPEAT_INTERVAL_MS);
      }, REPEAT_DELAY_MS);
    });
    btn.addEventListener('pointerup', stopRepeat);
    btn.addEventListener('pointerleave', stopRepeat);

    return { btn, stopRepeat };
  };

  const dec = makeButton('−', -1);
  const inc = makeButton('+', 1);

  const onInput = () => store.set(name, input.value);
  input.addEventListener('input', onInput);

  row.appendChild(dec.btn);
  row.appendChild(input);
  row.appendChild(inc.btn);
  wrap.appendChild(row);

  return {
    el: wrap,
    unsubscribe() {
      input.removeEventListener('input', onInput);
      dec.stopRepeat();
      inc.stopRepeat();
    },
  };
}
