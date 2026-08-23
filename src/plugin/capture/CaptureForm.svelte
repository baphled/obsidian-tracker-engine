<!--
  CaptureForm — the field form for a single tracker type.

  Builds field descriptors from the FileClass schema, renders each field
  via Field.svelte, and adds device/route/role-specific field visibility
  on top of what the cascade already drives. On submit it dispatches
  `submit` with { fileClassName, tag, snapshot }; on cancel, `cancel`.

  The cascade (attachCannabisDefaults) and generic overrides are attached
  to the shared store by EntryModal, which owns the lifecycle. This
  component only reads store state for rendering.

  Visibility logic:
    - Device → temperature field visibility (only matching device shown)
    - Route → amount field visibility (flower = amount_g + draws, oil = amount_ml)
    - Session role → amount visibility override for top-up/re-vape
    - Session role → load_id/load_origin visibility for top-up/re-vape

  British English throughout.
-->
<script>
  import { createEventDispatcher, onDestroy, onMount } from 'svelte';
  import Field from './fields/Field.svelte';
  import RecentDosePickerField from './fields/RecentDosePickerField.svelte';
  import LoadOriginPickerField from './fields/LoadOriginPickerField.svelte';
  import { getTemplate } from './NoteTemplates.js';
  import * as SmartDefaultsRegistry from './SmartDefaultsRegistry.js';

  /** @type {{ get: Function, set: Function, subscribe: Function, snapshot: Function }} */
  export let store;
  /** @type {Object|null} */
  export let fileClassReader;
  /** @type {string} */
  export let fileClassName;
  /** @type {string|null} */
  export let tag;
  /**
   * Recent dose data for the load picker.
   * @type {Array<{ label: string, dayISO: string, doseTime: string, product: string }>|null}
   */
  export let recentDoses = null;
  /** @type {Object|null} */
  export let recentEntries = null;
  /** @type {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} */
  export let trackerConfigs = {};

  /**
   * Device model → its dedicated temperature field name.
   * @type {Object<string, string>}
   */
  const DEVICE_TEMP_FIELD = {
    'PAX Mini': 'pax_mode',
    'S&B Craft+': 'craft_temp',
    'S&B Crafty': 'crafty_temp',
    'S&B Volcano': 'volcano_temp',
  };

  /** All device-specific temperature field names (hidden by default). */
  const ALL_TEMP_FIELDS = Object.values(DEVICE_TEMP_FIELD);

  // Reactive: recompute when fileClassName or fileClassReader changes
  $: isCannabis = fileClassName === 'Cannabis Dose Log';
  $: descriptors = buildDescriptors(fileClassReader, fileClassName);
  $: formConfig = getTemplate(fileClassName, tag, trackerConfigs)?.formConfig || null;

  const dispatch = createEventDispatcher();

  /** @type {Array<() => void>} */
  const unsubs = [];

  // Compute formConfig synchronously for initial application (before first render)
  const initialFormConfig = getTemplate(fileClassName, tag, trackerConfigs)?.formConfig || null;

  /**
   * Show only the temperature field matching the active device; hide all
   * when the device is sublingual or unset.
   * @param {string} device
   */
  function applyDeviceVisibility(device) {
    for (const field of ALL_TEMP_FIELDS) store.set(`${field}:visible`, false);
    if (!device || device === 'sublingual') return;
    const shown = DEVICE_TEMP_FIELD[device];
    if (shown) store.set(`${shown}:visible`, true);
  }

  /**
   * Toggle route-specific amount/draws fields: flower shows amount_g and
   * draws_total; oil shows amount_ml. Respects session_role override:
   * top-up/re-vape hides all amount fields regardless of route.
   * @param {string} route
   */
  function applyRouteVisibility(route) {
    const role = store.get('session_role');
    const isReuse = role === 'top-up' || role === 're-vape';
    store.set('amount_g:visible', !isReuse && route === 'flower');
    store.set('amount_ml:visible', !isReuse && route === 'oil');
    store.set('draws_total:visible', !isReuse && route === 'flower');
  }

  /**
   * Toggle session-role-specific field visibility:
   * top-up/re-vape shows load_id and load_origin; fresh/standalone hides them.
   * Also recalculates route visibility to respect role overrides.
   * @param {string} role
   */
  function applyRoleVisibility(role) {
    const isReuse = role === 'top-up' || role === 're-vape';
    store.set('load_id:visible', isReuse);
    // Recalculate route visibility so amount fields update immediately
    applyRouteVisibility(store.get('route'));
  }

  /**
   * Apply formConfig: static defaults, smart defaults from recentDoses,
   * and initial visibility evaluation. Called once on mount.
   * @param {Object|null} config - formConfig to apply
   */
  function applyFormConfig(config) {
    if (!config) return;
    // Static defaults
    if (config.defaults) {
      for (const [key, value] of Object.entries(config.defaults)) {
        if (store.get(key) === undefined || store.get(key) === '') {
          store.set(key, value);
        }
      }
    }
    // Smart defaults from recentDoses — resolve named registry keys or use
    // inline functions (legacy) via SmartDefaultsRegistry.resolve
    const smartDefaultsFn = SmartDefaultsRegistry.resolve(config.smartDefaults);
    if (typeof smartDefaultsFn === 'function') {
      try {
        const smart = smartDefaultsFn(recentDoses, recentEntries) || {};
        for (const [key, value] of Object.entries(smart)) {
          if (store.get(key) === undefined || store.get(key) === '') {
            store.set(key, value);
          }
        }
      } catch (_err) {
        // Smart defaults are best-effort — never block form opening
      }
    }
    // Initial visibility
    evaluateVisibility(config);
  }

  /**
   * Evaluate all formConfig.visibility rules and set `<field>:visible`
   * flags in the store. Each rule: show field only when the `when` field's
   * value equals the specified `equals` value.
   * @param {Object|null} config - formConfig to evaluate
   */
  function evaluateVisibility(config) {
    if (!config?.visibility) return;
    for (const [fieldName, rule] of Object.entries(config.visibility)) {
      if (!rule || !rule.when) continue;
      const driverValue = store.get(rule.when);
      const visible = driverValue === rule.equals;
      store.set(`${fieldName}:visible`, visible);
    }
  }

  // Run initial visibility setup synchronously during component initialization
  // (before first render) so tests can assert on initial state
  applyDeviceVisibility(store.get('device'));
  applyRouteVisibility(store.get('route'));
  applyRoleVisibility(store.get('session_role'));

  // Subscribe to store changes for reactive visibility (synchronous, before first render)
  unsubs.push(store.subscribe('device', applyDeviceVisibility));
  unsubs.push(store.subscribe('route', applyRouteVisibility));
  unsubs.push(store.subscribe('session_role', applyRoleVisibility));

  // Apply formConfig defaults, smart defaults, and visibility rules
  applyFormConfig(initialFormConfig);

  // Subscribe to fields that drive visibility via formConfig (use reactive formConfig for updates)
  $: if (formConfig?.visibility) {
    const drivers = new Set();
    for (const rule of Object.values(formConfig.visibility)) {
      if (rule && rule.when) drivers.add(rule.when);
    }
    for (const driverField of drivers) {
      unsubs.push(store.subscribe(driverField, () => evaluateVisibility(formConfig)));
    }
  }

  onDestroy(() => {
    for (const unsub of unsubs) unsub();
  });

  /**
   * Build ordered field descriptors from a FileClassReader schema.
   * @param {Object|null} reader
   * @param {string} fcName
   * @returns {Array<Object>}
   */
  function buildDescriptors(reader, fcName) {
    const template = getTemplate(fcName, tag, trackerConfigs);
    const isSleepTracker = template?.titlePrefix === '💤 Daily Sleep Tracker';
    const fields = reader?.fields(fcName) || {};
    const fieldIds = Object.keys(fields);
    const hasDeviceTempField = fieldIds.some((fieldId) => {
      const field = fields[fieldId];
      return ALL_TEMP_FIELDS.includes(fieldId) || ALL_TEMP_FIELDS.includes(field?.name);
    });
    /** @type {Set<string>} */
    const seen = new Set();
    /** @type {Array<Object>} */
    const out = [];

    /** @param {Object|null|undefined} descriptor */
    const pushDescriptor = (descriptor) => {
      if (!descriptor || !descriptor.name || seen.has(descriptor.name)) return;
      seen.add(descriptor.name);
      out.push(descriptor);
    };

    // Start with the reader schema when available.
    if (reader && fieldIds.length > 0) {
      /** @type {Object<string, any>} */
      const fieldById = {};
      for (const field of Object.values(fields)) {
        if (field && field.id) fieldById[field.id] = field;
      }
      const order = reader.fieldsOrder
        ? reader.fieldsOrder(fcName)
        : Object.keys(fields);
      const orderedNames = order && order.length > 0 ? order : Object.keys(fields);

      for (const key of orderedNames) {
        const field = fieldById[key] || fields[key];
        if (!field || !field.name) continue;
        if (isSleepTracker && field.name === 'hours_slept') continue;
        const type = reader.type(fcName, field.name);
        pushDescriptor({
          name: field.name,
          label: humanise(field.name),
          type: type || 'Input',
          options: reader.options(fcName, field.name),
          range: reader.range(fcName, field.name),
          default: field.default || '',
        });
      }
    }

    // Merge template fallback fields for any cannabis-specific fields the
    // schema omitted (for example amount_g, amount_ml, or temp).
    if (template?.fallbackFields?.length > 0) {
      for (const f of template.fallbackFields) {
        if (isSleepTracker && f.name === 'hours_slept') continue;
        if (f.name === 'temp' && hasDeviceTempField) continue;
        pushDescriptor({
          name: f.name,
          label: f.label || humanise(f.name),
          type: f.type || 'Input',
          options: f.options || [],
          range: f.range || {},
          default: '',
        });
      }
    }

    // Ensure the template time field is always rendered even when the
    // FileClass schema does not declare it.
    if (template?.timeField) {
      pushDescriptor({
        name: template.timeField,
        label: humanise(template.timeField),
        type: 'Input',
        options: [],
        range: {},
        default: '',
      });
    }

    return out;
  }

  /**
   * Convert a snake_case field name to a human-readable label.
   * @param {string} name
   * @returns {string}
   */
  function humanise(name) {
    return name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function handleSubmit() {
    dispatch('submit', {
      fileClassName,
      tag,
      snapshot: store.snapshot(),
    });
  }

  function handleCancel() {
    dispatch('cancel');
  }
</script>

<form class="tracker-form" role="group" aria-label="{fileClassName} entry form" on:submit|preventDefault={handleSubmit}>
  <h3 class="tracker-form-title">{fileClassName}</h3>

  <div class="tracker-form-fields">
    {#each descriptors as descriptor (descriptor.name)}
      <Field {descriptor} {store} />
    {/each}
  </div>

  {#if isCannabis}
    <!-- Recent dose picker for top-up/re-vape (Cannabis only) -->
    <RecentDosePickerField {store} {recentDoses} />

    <!-- Load origin picker: select from previous cannabis product names -->
    <LoadOriginPickerField {store} {recentDoses} />
  {/if}

  <div class="tracker-modal-buttons">
    <button type="submit">Submit</button>
    <button type="button" on:click={handleCancel}>Cancel</button>
  </div>
</form>

<style>
  .tracker-form {
    padding: var(--size-4-4, 16px);
    display: flex;
    flex-direction: column;
    gap: var(--size-4-2, 8px);
    color: var(--text-normal);
    background: var(--background-primary);
    font: var(--font-interface);
    min-width: 360px;
  }
  .tracker-form-title {
    margin: 0 0 var(--size-4-1, 4px);
    color: var(--text-normal);
    font-size: var(--font-ui-medium, 1em);
  }
  .tracker-form-fields {
    display: flex;
    flex-direction: column;
  }
  .tracker-modal-buttons {
    display: flex;
    justify-content: flex-end;
    gap: var(--size-4-2, 8px);
    margin-top: var(--size-4-3, 12px);
  }
  .tracker-modal-buttons button {
    padding: var(--size-4-1, 4px) var(--size-4-4, 16px);
    border-radius: var(--input-radius, 6px);
    border: 1px solid var(--background-modifier-border);
    background: var(--interactive-normal);
    color: var(--text-normal);
    cursor: pointer;
  }
  .tracker-modal-buttons button[type='submit'] {
    background: var(--interactive-accent);
    color: var(--text-on-accent);
    border-color: var(--interactive-accent);
  }
  .tracker-modal-buttons button:hover {
    background: var(--interactive-accent-hover);
  }
</style>
