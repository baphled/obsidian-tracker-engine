// @ts-check
/**
 * createBoolean — vanilla-DOM checkbox field factory for the entry modal.
 *
 * Renders a labelled `<input type="checkbox">` bound to a reactive store,
 * storing a boolean value on change.
 *
 * Returns an unsubscribe function that removes the event listener for
 * clean modal teardown.
 *
 * British English throughout.
 *
 * @module plugin/capture/fields/booleanField
 */

/**
 * @typedef {Object} BooleanDescriptor
 * @property {string} name — frontmatter key
 * @property {string} label — human-readable label
 * @property {string} type — FileClass field type (Boolean)
 * @property {boolean} [default] — initial checked state
 */

/**
 * @typedef {Object} ReactiveStore
 * @property {(key: string) => any} get
 * @property {(key: string, value: any) => void} set
 * @property {(key: string, fn: (value: any, key: string) => void) => () => void} subscribe
 */

/**
 * Create a boolean checkbox field element bound to a reactive store.
 *
 * @param {BooleanDescriptor} descriptor
 * @param {ReactiveStore} store
 * @returns {{ el: HTMLElement, unsubscribe: () => void }}
 */
export function createBoolean(descriptor, store) {
  const { name, label, default: defaultVal = false } = descriptor;

  const wrap = document.createElement('div');
  wrap.className = 'tracker-field';

  const fieldId = `field-${name}`;
  const labelEl = document.createElement('label');
  labelEl.setAttribute('for', fieldId);
  labelEl.textContent = label;
  wrap.appendChild(labelEl);

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = fieldId;
  input.name = name;

  const stored = store.get(name);
  const initialVal = stored !== undefined ? stored : defaultVal;
  input.checked = Boolean(initialVal);

  const onChange = () => store.set(name, input.checked);
  input.addEventListener('change', onChange);

  wrap.appendChild(input);

  return {
    el: wrap,
    unsubscribe() {
      input.removeEventListener('change', onChange);
    },
  };
}
