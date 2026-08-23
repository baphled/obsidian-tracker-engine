// @ts-check
/**
 * createMultiSelectField — vanilla-DOM multi-select (chips) field factory
 * for the entry modal.
 *
 * Renders one toggleable chip button per option; the store value is an
 * array of selected option strings (empty array when nothing selected).
 * Selected chips carry aria-pressed="true" for accessibility.
 *
 * British English throughout.
 *
 * @module plugin/capture/fields/multiSelectField
 */

/**
 * @typedef {Object} MultiSelectDescriptor
 * @property {string} name — frontmatter key
 * @property {string} label — human-readable label
 * @property {string} type — FileClass field type (Multi)
 * @property {string} inputType — 'multiSelect'
 * @property {string[]} options — option values
 * @property {string[]} [default] — initial selection
 */

/**
 * Create a multi-select chips element bound to a reactive store.
 *
 * @param {MultiSelectDescriptor} descriptor — field descriptor
 * @param {{ get: (k: string) => any, set: (k: string, v: any) => void, subscribe?: (k: string, fn: (v: any, k: string) => void) => () => void }} store — reactive store
 * @returns {{ el: HTMLElement, unsubscribe: () => void }}
 */
export function createMultiSelectField(descriptor, store) {
  const { name, label, options = [], default: defaultVal = [] } = descriptor;

  const wrap = document.createElement('div');
  wrap.className = 'tracker-field tracker-field--multi';
  wrap.dataset.fieldName = name;

  const labelEl = document.createElement('label');
  labelEl.id = `field-${name}-label`;
  labelEl.textContent = label;
  wrap.appendChild(labelEl);

  const chipRow = document.createElement('div');
  chipRow.className = 'chip-row';
  chipRow.setAttribute('role', 'group');
  chipRow.setAttribute('aria-labelledby', `field-${name}-label`);

  const stored = store.get(name);
  let selected = Array.isArray(stored) ? [...stored] : Array.isArray(defaultVal) ? [...defaultVal] : [];

  /** @type {HTMLButtonElement[]} */
  const chips = [];

  for (const opt of options) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = opt;
    chip.setAttribute('aria-pressed', selected.includes(opt) ? 'true' : 'false');

    const onClick = () => {
      selected = selected.includes(opt)
        ? selected.filter((v) => v !== opt)
        : [...selected, opt];
      chip.setAttribute('aria-pressed', selected.includes(opt) ? 'true' : 'false');
      store.set(name, [...selected]);
    };
    chip.addEventListener('click', onClick);
    chips.push(chip);
    chipRow.appendChild(chip);
  }

  wrap.appendChild(chipRow);

  return {
    el: wrap,
    unsubscribe() {
      for (const chip of chips) {
        chip.replaceWith(chip.cloneNode(true)); // drops all listeners
      }
    },
  };
}
