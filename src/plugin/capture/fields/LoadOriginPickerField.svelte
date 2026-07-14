<!--
  LoadOriginPickerField — select field for linking to a previous cannabis
  product name.

  Renders a list of unique product names from recentDoses and writes the
  chosen product into load_origin. The field stays visible independently of
  session role so linked products can always be adjusted.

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

  const NONE = '(none — fresh load)';

  let options = buildOptions(recentDoses);
  let value = store.get('load_origin') || NONE;

  const unsub = store.subscribe('load_origin', (next) => {
    value = next || NONE;
  });
  onDestroy(unsub);

  $: options = buildOptions(recentDoses);

  /**
   * Build unique product options from recent doses.
   * @param {Array|null} doses
   * @returns {string[]}
   */
  function buildOptions(doses) {
    if (!Array.isArray(doses) || doses.length === 0) return [NONE];
    // A load origin is any session that isn't a top-up or re-vape —
    // it started with fresh material (fresh, standalone, or unlabelled).
    const loadOrigins = doses.filter((d) => {
      if (!d) return false;
      const role = d.sessionRole || '';
      return role !== 'top-up' && role !== 're-vape';
    });
    if (loadOrigins.length === 0) return [NONE];
    return [NONE, ...loadOrigins.map((d) => d.label)];
  }

  /** @param {Event} event */
  function handleChange(event) {
    const selected = /** @type {any} */ (event.currentTarget).value;
    store.set('load_origin', selected === NONE ? '' : selected);
  }
</script>

<div class="tracker-field load-origin-picker" aria-label="Load origin product">
  <label for="field-load-origin">Load origin (fresh dose)</label>
  <select id="field-load-origin" name="load_origin" value={value} on:change={handleChange}>
    {#each options as opt}
      <option value={opt}>{opt}</option>
    {/each}
  </select>
</div>

<style>
  .load-origin-picker {
    border-top: 1px solid var(--background-modifier-border, #ccc);
    margin-top: var(--size-4-2, 8px);
    padding-top: var(--size-4-3, 12px);
  }
  .load-origin-picker select {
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
