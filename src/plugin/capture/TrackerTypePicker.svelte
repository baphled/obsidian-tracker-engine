<!--
  TrackerTypePicker — Svelte grid of tracker-type buttons.

  Renders one native <button> per tracker (icon + label) sourced from
  buildTrackerTypeList(). Clicking dispatches `select` with the tracker
  tag; the Cancel button dispatches `cancel`.

  British English throughout.
-->
<script>
  import { createEventDispatcher } from 'svelte';
  import { buildTrackerTypeList } from './TrackerTypePicker.js';

  const dispatch = createEventDispatcher();
  const trackers = buildTrackerTypeList();

  /** @param {string} tag */
  function select(tag) {
    dispatch('select', tag);
  }

  function cancel() {
    dispatch('cancel');
  }
</script>

<div class="tracker-type-picker">
  <h3>Select tracker type</h3>
  <div class="tracker-type-grid">
    {#each trackers as tracker (tracker.tag)}
      <button
        type="button"
        data-tracker-tag={tracker.tag}
        aria-label="{tracker.icon} {tracker.label}"
        on:click={() => select(tracker.tag)}
      >
        <span class="tracker-type-icon">{tracker.icon}</span>
        <span class="tracker-type-label">{tracker.label}</span>
      </button>
    {/each}
  </div>
  <button type="button" class="tracker-picker-cancel" on:click={cancel}>Cancel</button>
</div>

<style>
  .tracker-type-picker {
    padding: var(--size-4-4, 16px);
    color: var(--text-normal);
    background: var(--background-primary);
    font: var(--font-interface);
  }
  .tracker-type-picker h3 {
    margin: 0 0 var(--size-4-3, 12px);
    color: var(--text-normal);
  }
  .tracker-type-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: var(--size-4-2, 8px);
  }
  .tracker-type-grid button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--size-4-1, 4px);
    padding: var(--size-4-3, 12px);
    border-radius: var(--input-radius, 6px);
    border: 1px solid var(--background-modifier-border);
    background: var(--background-secondary);
    color: var(--text-normal);
    cursor: pointer;
    transition: background-color 0.12s ease, border-color 0.12s ease;
  }
  .tracker-type-grid button:hover {
    background: var(--interactive-hover);
    border-color: var(--interactive-accent);
  }
  .tracker-type-icon {
    font-size: 1.5em;
  }
  .tracker-type-label {
    font-size: var(--font-ui-smaller, 0.85em);
  }
  .tracker-picker-cancel {
    margin-top: var(--size-4-3, 12px);
    padding: var(--size-4-1, 4px) var(--size-4-4, 16px);
    border-radius: var(--input-radius, 6px);
    border: 1px solid var(--background-modifier-border);
    background: var(--background-secondary);
    color: var(--text-normal);
    cursor: pointer;
  }
  .tracker-picker-cancel:hover {
    background: var(--interactive-hover);
  }
</style>
