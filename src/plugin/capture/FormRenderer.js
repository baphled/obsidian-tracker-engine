// @ts-check
/**
 * FormRenderer — vanilla-DOM form builder for the entry-capture modal.
 *
 * Dispatches field descriptors to the appropriate field factory by type,
 * appends each rendered field to a container, and tracks unsubscribe
 * functions for clean teardown via `unmount()`.
 *
 * British English throughout.
 *
 * @module plugin/capture/FormRenderer
 */

import { createSelect } from './fields/selectField.js';
import { createNumber } from './fields/numberField.js';
import { createText } from './fields/textField.js';
import { createBoolean } from './fields/booleanField.js';
import { createStepperField } from '../../widgets/NumberStepper.js';
import { createMultiSelectField } from './fields/multiSelectField.js';

/**
 * @typedef {Object} FieldDescriptor
 * @property {string} name
 * @property {string} label
 * @property {string} type
 * @property {string[]} [options]
 * @property {{ min?: number, max?: number, step?: number }} [range]
 * @property {*} [default]
 * @property {boolean} [required] — when true, sets aria-required on the field
 */

/**
 * @typedef {Object} ReactiveStore
 * @property {(key: string) => any} get
 * @property {(key: string, value: any) => void} set
 * @property {(key: string, fn: (value: any, key: string) => void) => () => void} subscribe
 */

/**
 * Map of FileClass types to field factory functions.
 * @type {Object<string, (descriptor: FieldDescriptor, store: ReactiveStore) => { el: HTMLElement, unsubscribe: () => void }>}
 */
const TYPE_DISPATCH = {
  Select: createSelect,
  Multi: createSelect,
  Number: createNumber,
  Boolean: createBoolean,
  Input: createText,
};

/**
 * Explicit control opt-ins keyed by descriptor.inputType. A descriptor with a
 * matching inputType renders the named control instead of the default for its
 * FileClass type — e.g. `inputType: 'stepper'` gives any Number field a +/- one-tap
 * stepper without forking the rendering path.
 *
 * @type {Object<string, (descriptor: FieldDescriptor, store: ReactiveStore) => { el: HTMLElement, unsubscribe: () => void }>}
 */
const INPUT_TYPE_DISPATCH = {
  stepper: createStepperField,
  multiSelect: createMultiSelectField,
};

export class FormRenderer {
  /**
   * @param {Object} [opts]
   * @param {Object} [opts.i18n] — optional localisation adapter
   */
  constructor(opts = {}) {
    /** @private @type {Object|null} */
    this._i18n = opts.i18n || null;
  }

  /**
   * Build a form from descriptors into a container element.
   *
   * @param {HTMLElement} containerEl — target container (cleared first)
   * @param {FieldDescriptor[]} descriptors — field definitions
   * @param {ReactiveStore} store — reactive store for field bindings
   * @returns {{ unmount: () => void }}
   */
  build(containerEl, descriptors, store) {
    containerEl.innerHTML = '';
    const unsubscribers = [];

    for (const descriptor of descriptors) {
      const factory = INPUT_TYPE_DISPATCH[descriptor.inputType] || TYPE_DISPATCH[descriptor.type];
      const field = factory
        ? factory(descriptor, store)
        : this._fallbackField(descriptor, store);

      field.el.dataset.fieldName = descriptor.name;

      if (descriptor.required) {
        field.el.setAttribute('aria-required', 'true');
        const input = field.el.querySelector('input, select');
        if (input) input.setAttribute('aria-required', 'true');
      }

      const visibilityKey = `${descriptor.name}:visible`;
      const unsubVis = store.subscribe(visibilityKey, (visible) => {
        const isHidden = visible === false;
        field.el.hidden = isHidden;
        field.el.setAttribute('aria-hidden', isHidden ? 'true' : 'false');
      });

      containerEl.appendChild(field.el);
      unsubscribers.push(field.unsubscribe);
      unsubscribers.push(unsubVis);
    }

    return {
      unmount() {
        for (const unsub of unsubscribers) unsub();
      },
    };
  }

  /**
   * Fallback for unknown field types — renders a text input and warns.
   *
   * @param {FieldDescriptor} descriptor
   * @param {ReactiveStore} store
   * @returns {{ el: HTMLElement, unsubscribe: () => void }}
   * @private
   */
  _fallbackField(descriptor, store) {
    console.warn(
      `[FormRenderer] Unknown field type "${descriptor.type}" for field "${descriptor.name}" — falling back to text input.`,
    );
    return createText(descriptor, store);
  }
}
