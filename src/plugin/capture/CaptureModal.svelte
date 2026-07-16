<!--
  CaptureModal — two-phase controller.

  Picker phase: TrackerTypePicker renders the tracker-type grid. After a
  selection, transitions to the form phase and re-dispatches `select` with
  the resolved { tag, fileClassName } so the host (EntryModal) can attach
  cascade/override reactivity.

  Form phase: CaptureForm renders the schema-driven field form.

  British English throughout.
-->
<script>
  import { createEventDispatcher } from 'svelte';
  // `flush` is the synchronous update pump. The picker→form transition must
  // land in the DOM within the same tick as the click so callers (and the
  // modal's submit wiring) can observe the rendered form immediately.
  import { flush } from 'svelte/internal';
  import TrackerTypePicker from './TrackerTypePicker.svelte';
  import CaptureForm from './CaptureForm.svelte';
  import { fileClassNameForTag } from './TrackerTypePicker.js';

  /** @type {{ get: Function, set: Function, subscribe: Function, snapshot: Function }} */
  export let store;
  /** @type {Object|null} */
  export let fileClassReader;
  /** @type {string|null} */
  export let fileClassName = null;
  /** @type {string|null} */
  export let tag = null;
  /**
   * Recent dose data for the Cannabis load picker.
   * @type {Array<{ label: string, dayISO: string, doseTime: string, product: string }>|null}
   */
  export let recentDoses = null;
  /** @type {Object|null} */
  export let recentEntries = null;
  /** @type {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} */
  export let trackerConfigs = {};

  /** @type {Array<{id:string, label:string, order:number}>} */
  export let trackerGroups = [];

  const dispatch = createEventDispatcher();

  let mode = fileClassName ? 'form' : 'picker';
  let currentFileClassName = fileClassName;
  let currentTag = tag;

  /** @param {CustomEvent<string>} event */
  function handleSelect(event) {
    const selectedTag = event.detail;
    currentFileClassName = fileClassNameForTag(selectedTag);
    currentTag = selectedTag;
    mode = 'form';
    // Synchronously commit the picker→form swap to the DOM before the
    // `select` event reaches the host, so the form is observable by the
    // time the click handler unwinds.
    flush();
    dispatch('select', { tag: selectedTag, fileClassName: currentFileClassName });
  }

  function handleCancel() {
    dispatch('cancel');
  }

  /** @param {CustomEvent} event */
  function handleSubmit(event) {
    dispatch('submit', event.detail);
  }
</script>

{#if mode === 'picker'}
  <TrackerTypePicker on:select={handleSelect} on:cancel={handleCancel} {trackerConfigs} {trackerGroups} />
{:else}
  <CaptureForm
    {store}
    {fileClassReader}
    fileClassName={currentFileClassName}
    tag={currentTag}
    {recentDoses}
    {recentEntries}
    on:cancel={handleCancel}
    on:submit={handleSubmit}
  />
{/if}
