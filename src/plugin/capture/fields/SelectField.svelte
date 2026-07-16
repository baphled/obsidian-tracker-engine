<!--
  SelectField — labelled <select> bound to the reactive store.

  Subscribes to `${name}:options` (cascade-driven option lists) and to
  `${name}` (external value writes, e.g. cascade auto-fills) so the
  control stays in sync with store state.

  British English throughout.
-->
<script>
  import { onDestroy } from 'svelte';

  /** @type {{ name: string, label: string, type?: string, options?: string[], default?: * }} */
  export let descriptor;
  /** @type {{ get: Function, set: Function, subscribe: Function }} */
  export let store;

  const name = descriptor.name;
  const storeName = ['pax_mode', 'craft_temp', 'crafty_temp', 'volcano_temp'].includes(name)
    ? 'temp'
    : name;
  const initialOptions = Array.isArray(descriptor.options) ? descriptor.options.slice() : [];
  const initialDefault = descriptor.default !== undefined ? descriptor.default : '';

  let options = initialOptions.slice();
  let storedInitial = store.get(storeName);
  let value = storedInitial !== undefined ? storedInitial : initialDefault;

  const unsubOptions = store.subscribe(`${storeName}:options`, (next) => {
    if (!Array.isArray(next)) return;
    options = next.slice();
    if (!next.includes(value)) value = '';
  });

  const unsubValue = store.subscribe(storeName, (next) => {
    value = next === undefined ? '' : next;
  });

  onDestroy(unsubOptions);
  onDestroy(unsubValue);

  /** @param {Event} event */
  function handleChange(event) {
    store.set(storeName, /** @type {any} */ (event.currentTarget).value);
  }
</script>

<label for="field-{name}">{descriptor.label}</label>
<select id="field-{name}" name={name} value={value} on:change={handleChange}>
  {#each options as opt}
    <option value={opt}>{opt}</option>
  {/each}
</select>

<style>
  select {
    width: 100%;
    padding: var(--size-4-1, 4px) var(--size-4-2, 8px);
    border-radius: var(--input-radius, 6px);
    background: var(--background-secondary);
    color: var(--text-normal);
    border: 1px solid var(--background-modifier-border);
    font: var(--font-interface);
    min-height: var(--input-height, 28px);
  }
</style>
