// @ts-check
/**
 * NumberStepper — reusable one-tap number-picker control: a minus button, a
 * value display, and a plus button, with configurable min/max/step and
 * clamping on every change.
 *
 * Deliberately dependency-free vanilla DOM with inline styles (matching how
 * the capture fields self-style) so it can be embedded in the entry modal
 * (via the `inputType: 'stepper'` opt-in in FormRenderer) or rendered
 * standalone inside any dashboard container.
 *
 * Simple click steps only — no hold-repeat. British English throughout.
 *
 * @module widgets/NumberStepper
 */

/**
 * @typedef {Object} StepperOptions
 * @property {number} [value]    — initial value (clamped to range)
 * @property {number} [min]      — inclusive lower bound
 * @property {number} [max]      — inclusive upper bound
 * @property {number} [step]     — increment size (positive number, default 1)
 * @param {(value: number) => void} [onChange] — fired after every committed change
 */

const DEFAULT_STEP = 1;

export class NumberStepper {
  /**
   * @param {StepperOptions} [options]
   */
  constructor(options = {}) {
    const { value = 0, min, max, step, onChange } = options;
    /** @private @type {number|undefined} */
    this._min = typeof min === 'number' ? min : undefined;
    /** @private @type {number|undefined} */
    this._max = typeof max === 'number' ? max : undefined;
    /** @private @type {number} */
    this._step = typeof step === 'number' && step > 0 ? step : DEFAULT_STEP;
    /** @private @type {(value: number) => void} */
    this._onChange = typeof onChange === 'function' ? onChange : () => {};
    /** @private @type {number} */
    this._value = this.clamp(value);
    /** @private {HTMLElement|null} */
    this._display = null;
  }

  /** Current value. @returns {number} */
  get value() {
    return this._value;
  }

  /**
   * Clamp a candidate value into [min, max], snapping to the step grid
   * anchored at min when min is defined.
   *
   * @param {number} n
   * @returns {number}
   */
  clamp(n) {
    if (typeof n !== 'number' || Number.isNaN(n)) {
      return typeof this._min === 'number' ? this._min : 0;
    }
    let v = n;
    if (typeof this._min === 'number') v = Math.max(this._min, v);
    if (typeof this._max === 'number') v = Math.min(this._max, v);
    if (typeof this._min === 'number' && this._step > 0) {
      v = this._min + Math.round((v - this._min) / this._step) * this._step;
    }
    return Math.round(v * 1e6) / 1e6;
  }

  /**
   * Step the value by the given signed multiple of the step size, clamped.
   *
   * @param {number} direction — -1 to decrease, +1 to increase
   * @returns {number} the new value
   */
  stepBy(direction) {
    return this.set(this._value + direction * this._step);
  }

  /**
   * Set (and clamp) the value; updates the display and fires onChange.
   *
   * @param {number} n
   * @returns {number} the committed value
   */
  set(n) {
    const v = this.clamp(n);
    if (v !== this._value) {
      this._value = v;
      if (this._display) this._display.textContent = String(v);
      this._onChange(v);
    }
    return v;
  }

  /**
   * Build the control's DOM into a fresh element and return it.
   *
   * @returns {HTMLElement}
   */
  render() {
    const el = document.createElement('div');
    el.className = 'number-stepper';
    el.style.cssText = 'display: flex; align-items: center; gap: 6px;';

    const makeButton = (text, direction, ariaLabel) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = text;
      btn.setAttribute('aria-label', ariaLabel);
      btn.style.cssText = 'min-width: 32px; height: 30px; font-size: 1.05em; cursor: pointer;';
      btn.addEventListener('click', () => this.stepBy(direction));
      return btn;
    };

    el.appendChild(makeButton('−', -1, 'decrease'));

    const display = document.createElement('span');
    display.className = 'number-stepper-value';
    display.textContent = String(this._value);
    display.style.cssText =
      'min-width: 2.5em; text-align: center; padding: 2px 6px; ' +
      'border-radius: var(--input-radius, 6px); background: var(--background-primary, transparent); ' +
      'border: 1px solid var(--background-modifier-border, transparent);';
    this._display = display;
    el.appendChild(display);

    el.appendChild(makeButton('+', 1, 'increase'));

    return el;
  }
}

/**
 * createStepperField — field-factory adapter conforming to the FormRenderer
 * TYPE_DISPATCH contract ({ el, unsubscribe }) so descriptors opting in via
 * `inputType: 'stepper'` render a NumberStepper instead of the default
 * control for their FileClass type.
 *
 * @param {Object} descriptor — field descriptor (name, label, range, default)
 * @param {{ get: Function, set: Function, subscribe: Function }} store — reactive store
 * @returns {{ el: HTMLElement, unsubscribe: () => void }}
 */
export function createStepperField(descriptor, store) {
  const { name, label, range = {}, default: defaultVal } = descriptor;

  const wrap = document.createElement('div');
  wrap.className = 'tracker-field';

  const labelEl = document.createElement('label');
  labelEl.setAttribute('for', `field-${name}`);
  labelEl.textContent = label;
  wrap.appendChild(labelEl);

  const stored = store.get(name);
  const initial = stored !== undefined && stored !== '' ? stored : defaultVal;
  const start = initial !== undefined && initial !== '' ? Number(initial) : range.min;

  const stepper = new NumberStepper({
    value: start,
    min: range.min,
    max: range.max,
    step: range.step,
    onChange: (v) => store.set(name, String(v)),
  });

  wrap.appendChild(stepper.render());

  return {
    el: wrap,
    unsubscribe() {
      /* click listeners die with the element; nothing to detach */
    },
  };
}
