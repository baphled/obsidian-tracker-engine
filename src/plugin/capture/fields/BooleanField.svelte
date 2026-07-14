<!--
  BooleanField — labelled <input type="checkbox"> bound to the reactive store.

  The label precedes the checkbox; the value stored is a boolean.

  British English throughout.
-->
<script>
  import { onDestroy } from 'svelte';

  /** @type {{ name: string, label: string, type?: string, default?: * }} */
  export let descriptor;
  /** @type {{ get: Function, set: Function, subscribe: Function }} */
  export let store;

  const name = descriptor.name;
  const initialDefault = descriptor.default !== undefined ? Boolean(descriptor.default) : false;

  let storedInitial = store.get(name);
  let checked = storedInitial !== undefined ? Boolean(storedInitial) : initialDefault;

  const unsubValue = store.subscribe(name, (next) => {
    checked = Boolean(next);
  });

  onDestroy(unsubValue);

  /** @param {Event} event */
  function handleChange(event) {
    store.set(name, /** @type {any} */ (event.currentTarget).checked);
  }
</script>

<label for="field-{name}">{descriptor.label}</label>
<input id="field-{name}" type="checkbox" name={name} checked={checked} on:change={handleChange} />

<style>
  input[type='checkbox'] {
    accent-color: var(--interactive-accent);
    width: var(--checkbox-size, 16px);
    height: var(--checkbox-size, 16px);
    margin-inline-start: var(--size-4-2, 8px);
  }
</style>
