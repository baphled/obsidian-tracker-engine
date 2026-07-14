<!--
  RecentDosePickerField — select field for linking to a recent cannabis dose.

  Shown only when session_role is 'top-up' or 're-vape'. Queries recent
  cannabis dose notes via the loadRecentDoses prop and renders a <select>
  with dose labels. On selection, sets load_id (selected dose label) and
  load_origin (product name) in the reactive store.

  Accepts a recentDoses prop — an array of { label, dayISO, doseTime, product }
  objects, or null/undefined if none available. This keeps the component
  testable without Dataview dependency.

  British English throughout.
-->
<script>
  import { onDestroy } from 'svelte';

  /** @type {{ get: Function, set: Function, subscribe: Function, snapshot: Function }} */
  export let store;
  /**
   * Array of recent dose descriptors, or null/undefined.
   * @type {Array<{ label: string, dayISO: string, doseTime: string, product: string }>|null}
   */
  export let recentDoses = null;

  const DOSE_NONE = '(none — no linked dose)';

  let options = buildOptions(recentDoses);
  let isVisible = isReuseRole(store.get('session_role'));

  let value = store.get('load_id') || DOSE_NONE;

  const unsubRole = store.subscribe('session_role', (role) => {
    isVisible = isReuseRole(role);
    if (!isVisible) {
      // Clear load_id when switching away from top-up/re-vape
      store.set('load_id', '');
    }
  });

  const unsubLoadId = store.subscribe('load_id', (next) => {
    value = next || DOSE_NONE;
  });

  onDestroy(unsubRole);
  onDestroy(unsubLoadId);

  /** @param {string} role */
  function isReuseRole(role) {
    return role === 'top-up' || role === 're-vape';
  }

  /**
   * Build select options from the doses array.
   * @param {Array|null} doses
   * @returns {string[]}
   */
  function buildOptions(doses) {
    if (!Array.isArray(doses) || doses.length === 0) {
      return [DOSE_NONE];
    }
    return [DOSE_NONE, ...doses.map((d) => d.label)];
  }

  /** @param {Event} event */
  function handleChange(event) {
    const selected = /** @type {any} */ (event.currentTarget).value;
    store.set('load_id', selected);
    if (selected === DOSE_NONE || !Array.isArray(recentDoses)) {
      store.set('load_origin', '');
      return;
    }
    const match = recentDoses.find((d) => d.label === selected);
    store.set('load_origin', match ? match.product : '');
  }
</script>

{#if isVisible}
  <div class="tracker-field recent-dose-picker" aria-label="Link to previous dose">
    <label for="field-recent-dose">Link to previous dose (for top-up/re-vape)</label>
    <select id="field-recent-dose" name="load_id" value={value} on:change={handleChange}>
      {#each options as opt}
        <option value={opt}>{opt}</option>
      {/each}
    </select>
  </div>
{/if}

<style>
  .recent-dose-picker {
    border-top: 1px solid var(--background-modifier-border, #ccc);
    margin-top: var(--size-4-2, 8px);
    padding-top: var(--size-4-3, 12px);
  }
  .recent-dose-picker select {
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
