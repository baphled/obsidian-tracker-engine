<!--
  Field — type dispatcher wrapping each field in a visibility-controlled
  `.tracker-field` row.

  Reads `${name}:visible` from the store so cascade and CaptureForm
  visibility logic can hide/show a field without re-mounting it. Delegates
  the actual control to the typed field component (Select/Number/Boolean/
  Text). Unknown types fall back to a text input.

  British English throughout.
-->
<script>
  import { onDestroy } from 'svelte';
  import SelectField from './SelectField.svelte';
  import NumberField from './NumberField.svelte';
  import TextField from './TextField.svelte';
  import BooleanField from './BooleanField.svelte';
  import TimeField from './TimeField.svelte';

  /** @type {{ name: string, label: string, type: string, options?: string[], range?: Object, default?: * }} */
  export let descriptor;
  /** @type {{ get: Function, set: Function, subscribe: Function }} */
  export let store;

  const name = descriptor.name;
  let visible = store.get(`${name}:visible`) !== false;

  const unsubVisible = store.subscribe(`${name}:visible`, (next) => {
    visible = next !== false;
  });
  onDestroy(unsubVisible);

  /** FileClass type → dispatch branch. Multi reuses Select. Time fields use native picker. */
  $: branch =
    descriptor.type === 'Select' || descriptor.type === 'Multi'
      ? 'select'
      : descriptor.type === 'Number'
        ? 'number'
        : descriptor.type === 'Boolean'
          ? 'boolean'
          : name === 'bedtime' || name.endsWith('_time')
            ? 'time'
          : 'text';
</script>

<div
  class="tracker-field"
  data-field-name={name}
  class:field-hidden={!visible}
  hidden={!visible}
  aria-hidden={!visible}
>
  {#if branch === 'select'}
    <SelectField {descriptor} {store} />
  {:else if branch === 'number'}
    <NumberField {descriptor} {store} />
  {:else if branch === 'boolean'}
    <BooleanField {descriptor} {store} />
  {:else if branch === 'time'}
    <TimeField {descriptor} {store} />
  {:else}
    <TextField {descriptor} {store} />
  {/if}
</div>

<style>
  .tracker-field {
    display: flex;
    flex-direction: column;
    gap: var(--size-4-1, 4px);
    padding: var(--size-4-2, 8px) 0;
  }
  .tracker-field[hidden] {
    display: none;
  }
  .field-hidden {
    display: none;
  }
</style>
