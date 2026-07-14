// @ts-check
/**
 * createSelect — vanilla-DOM select field factory for the entry modal.
 *
 * Renders a labelled `<select>` bound to a reactive store. Subscribes to
 * the `<name>:options` key so that cascade reactivity (M2) can push new
 * option lists without re-mounting the field.
 *
 * Returns an unsubscribe function that removes all listeners and store
 * subscriptions for clean modal teardown.
 *
 * British English throughout.
 *
 * @module plugin/capture/fields/selectField
 */

/**
 * Field descriptor shape.
 * @typedef {Object} SelectDescriptor
 * @property {string} name — frontmatter key
 * @property {string} label — human-readable label
 * @property {string} type — FileClass field type (Select / Multi)
 * @property {string[]} [options] — option values
 * @property {string} [default] — initial value
 */

/**
 * Reactive store interface (subset used by field factories).
 * @typedef {Object} ReactiveStore
 * @property {(key: string) => any} get
 * @property {(key: string, value: any) => void} set
 * @property {(key: string, fn: (value: any, key: string) => void) => () => void} subscribe
 */

/**
 * Create a select field element bound to a reactive store.
 *
 * @param {SelectDescriptor} descriptor — field descriptor
 * @param {ReactiveStore} store — reactive store
 * @returns {{ el: HTMLElement, unsubscribe: () => void }}
 */
export function createSelect(descriptor, store) {
  const { name, label, options = [], default: defaultVal = '' } = descriptor;

  const wrap = document.createElement('div');
  wrap.className = 'tracker-field';
  wrap.dataset.fieldName = name;

  const labelEl = document.createElement('label');
  const fieldId = `field-${name}`;
  labelEl.setAttribute('for', fieldId);
  labelEl.textContent = label;
  wrap.appendChild(labelEl);

  const select = document.createElement('select');
  select.id = fieldId;
  select.name = name;
  populateOptions(select, options);

  const stored = store.get(name);
  const initialVal = stored !== undefined ? stored : defaultVal;
  if (initialVal !== '') select.value = initialVal;

  const onChange = () => store.set(name, select.value);
  select.addEventListener('change', onChange);

  wrap.appendChild(select);

  const unsubOptions = store.subscribe(`${name}:options`, (newOptions) => {
    if (!Array.isArray(newOptions)) return;
    const currentVal = select.value;
    populateOptions(select, newOptions);
    if (newOptions.includes(currentVal)) {
      select.value = currentVal;
    }
  });

  return {
    el: wrap,
    unsubscribe() {
      select.removeEventListener('change', onChange);
      unsubOptions();
    },
  };
}

/**
 * Populate a select element with option elements.
 *
 * @param {HTMLSelectElement} select
 * @param {string[]} options
 */
function populateOptions(select, options) {
  select.innerHTML = '';
  for (const opt of options) {
    const optionEl = document.createElement('option');
    optionEl.value = opt;
    optionEl.textContent = opt;
    select.appendChild(optionEl);
  }
}
