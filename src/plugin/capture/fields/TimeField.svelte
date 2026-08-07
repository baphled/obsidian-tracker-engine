<!--
  TimeField — labelled <input type="time"> bound to the reactive store.

  Auto-fills with the current time (HH:mm) on mount when the store has no
  existing value, so the user sees the time immediately and can adjust it
  via the native browser time picker.

  British English throughout.
-->
<script>
  import { onDestroy } from 'svelte';

  /** @type {{ name: string, label: string, type?: string, default?: * }} */
  export let descriptor;
  /** @type {{ get: Function, set: Function, subscribe: Function }} */
  export let store;

  const name = descriptor.name;

  /**
   * Format current time as HH:mm for the <input type="time"> value.
   * @returns {string}
   */
  function currentTime() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }

  const storedInitial = store.get(name);
  let value = storedInitial !== undefined && storedInitial !== null && storedInitial !== ''
    ? String(storedInitial)
    : '';

  if (value === '' && name !== 'bedtime') {
    value = currentTime();
    store.set(name, value);
  }

  const unsubValue = store.subscribe(name, (next) => {
    value = next === undefined || next === null ? '' : String(next);
  });
  onDestroy(unsubValue);

  /** @param {Event} event */
  function handleChange(event) {
    store.set(name, /** @type {any} */ (event.currentTarget).value);
  }
</script>

<label for="field-{name}">{descriptor.label}</label>
<input id="field-{name}" type="time" name={name} value={value} on:change={handleChange} />

<style>
  input[type='time'] {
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
