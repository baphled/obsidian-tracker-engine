// @ts-check
/**
 * createNumber — vanilla-DOM number field factory for the entry modal.
 *
 * Renders a labelled `<input type="number">` bound to a reactive store,
 * honouring min/max/step from the descriptor range.
 *
 * Returns an unsubscribe function that removes the event listener for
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

/**
 * Create a number field element bound to a reactive store.
 *
 * @param {NumberDescriptor} descriptor
 * @param {ReactiveStore} store
 * @returns {{ el: HTMLElement, unsubscribe: () => void }}
 */
export function createNumber(descriptor, store) {
  const { name, label, range = {}, default: defaultVal = '' } = descriptor;

  const wrap = document.createElement('div');
  wrap.className = 'tracker-field';

  const fieldId = `field-${name}`;
  const labelEl = document.createElement('label');
  labelEl.setAttribute('for', fieldId);
  labelEl.textContent = label;
  wrap.appendChild(labelEl);

  const input = document.createElement('input');
  input.type = 'number';
  input.id = fieldId;
  input.name = name;

  if (range.min !== undefined) input.min = String(range.min);
  if (range.max !== undefined) input.max = String(range.max);
  if (range.step !== undefined) input.step = String(range.step);

  const stored = store.get(name);
  const initialVal = stored !== undefined ? stored : defaultVal;
  if (initialVal !== '') input.value = String(initialVal);

  const onInput = () => store.set(name, input.value);
  input.addEventListener('input', onInput);

  wrap.appendChild(input);

  return {
    el: wrap,
    unsubscribe() {
      input.removeEventListener('input', onInput);
    },
  };
}
