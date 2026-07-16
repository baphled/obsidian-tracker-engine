<!--
  TrackerTypePicker — Svelte grid of tracker-type buttons, organised into
  intuitive categories with visual grouping and generous spacing.

  Renders category sections with headings, each containing a grid of tracker
  buttons (icon + label). Clicking dispatches `select` with the tracker tag;
  the Cancel button dispatches `cancel`.

  British English throughout.
-->
<script>
  import { createEventDispatcher } from 'svelte';
  import { buildTrackerTypeGroups } from './TrackerTypePicker.js';

  /** @type {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} */
  export let trackerConfigs = {};

  /** @type {Array<{id:string, label:string, order:number}>} */
  export let trackerGroups = [];

  const dispatch = createEventDispatcher();
  const groups = buildTrackerTypeGroups(trackerConfigs, trackerGroups);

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
  {#each groups as group (group.category)}
    <div class="tracker-type-section" data-category={group.category}>
      <h4 class="tracker-type-section-label">{group.label}</h4>
      <div class="tracker-type-grid">
        {#each group.trackers as tracker (tracker.tag)}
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
    </div>
  {/each}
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
    margin: 0 0 var(--size-4-4, 16px);
    color: var(--text-normal);
  }
  .tracker-type-section {
    margin-bottom: var(--size-4-6, 24px);
  }
  .tracker-type-section:last-of-type {
    margin-bottom: var(--size-4-4, 16px);
  }
  .tracker-type-section-label {
    margin: 0 0 var(--size-4-2, 8px);
    padding-bottom: var(--size-4-1, 4px);
    border-bottom: 1px solid var(--background-modifier-border);
    color: var(--text-muted);
    font-size: var(--font-ui-small, 0.8em);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .tracker-type-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    gap: var(--size-4-2, 8px);
  }
  .tracker-type-grid button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--size-4-1, 4px);
    padding: var(--size-4-3, 12px);
    aspect-ratio: 1;
    min-height: 100px;
    border-radius: var(--input-radius, 6px);
    border: 1px solid var(--background-modifier-border);
    background: var(--background-secondary);
    color: var(--text-normal);
    cursor: pointer;
    transition: background-color 0.12s ease, border-color 0.12s ease, transform 0.08s ease;
  }
  .tracker-type-grid button:hover {
    background: var(--interactive-hover);
    border-color: var(--interactive-accent);
    transform: translateY(-1px);
  }
  .tracker-type-grid button:active {
    transform: translateY(0);
  }
  .tracker-type-icon {
    font-size: 1.5em;
  }
  .tracker-type-label {
    font-size: var(--font-ui-smaller, 0.85em);
    text-align: center;
    line-height: 1.2;
  }
  .tracker-picker-cancel {
    margin-top: var(--size-4-4, 16px);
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
