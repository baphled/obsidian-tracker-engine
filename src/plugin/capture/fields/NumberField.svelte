<!--
  NumberField — labelled <input type="number"> bound to the reactive store.

  Honours min/max/step from the descriptor range and stays in sync with
  external store writes (e.g. cascade auto-fills).

  British English throughout.
-->
<script>
  import { onDestroy } from 'svelte';

  /** @type {{ name: string, label: string, type?: string, range?: { min?: number, max?: number, step?: number }, default?: * }} */
  export let descriptor;
  /** @type {{ get: Function, set: Function, subscribe: Function }} */
  export let store;

  const name = descriptor.name;
  const range = descriptor.range || {};
  const initialDefault = descriptor.default !== undefined ? descriptor.default : '';

  let storedInitial = store.get(name);
  let value = storedInitial !== undefined ? String(storedInitial)
    : (initialDefault !== '' ? String(initialDefault) : '');

  const unsubValue = store.subscribe(name, (next) => {
    value = next === undefined || next === null ? '' : String(next);
  });

  onDestroy(unsubValue);

  /** @param {Event} event */
  function handleInput(event) {
    store.set(name, /** @type {any} */ (event.currentTarget).value);
  }
</script>

<label for="field-{name}">{descriptor.label}</label>
<input
  id="field-{name}"
  type="number"
  name={name}
  value={value}
  min={range.min !== undefined ? range.min : undefined}
  max={range.max !== undefined ? range.max : undefined}
  step={range.step !== undefined ? range.step : undefined}
  on:input={handleInput}
/>

<style>
  input[type='number'] {
    width: 100%;
    padding: var(--size-4-1, 4px) var(--size-4-2, 8px);
    border-radius: var(--input-radius, 6px);
    background: var(--background-primary);
    color: var(--text-normal);
    border: 1px solid var(--background-modifier-border);
    font: var(--font-interface);
    min-height: var(--input-height, 28px);
  }
</style>
