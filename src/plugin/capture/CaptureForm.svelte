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
  import { createEventDispatcher, onDestroy } from 'svelte';
  import Field from './fields/Field.svelte';
  import RecentDosePickerField from './fields/RecentDosePickerField.svelte';
  import LoadOriginPickerField from './fields/LoadOriginPickerField.svelte';
  import { getTemplate } from './NoteTemplates.js';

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

  /** Whether this form is for the Cannabis tracker (controls Cannabis-specific fields). */
  const isCannabis = fileClassName === 'Cannabis Dose Log';

  /** @type {any} */
  const template = getTemplate(fileClassName);
  /** @type {any} */
  const formConfig = template?.formConfig || null;

  const dispatch = createEventDispatcher();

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

  const descriptors = buildDescriptors(fileClassReader, fileClassName);

  applyDeviceVisibility(store.get('device'));
  applyRouteVisibility(store.get('route'));
  applyRoleVisibility(store.get('session_role'));

  // Wire subscriptions before applying formConfig defaults so that default
  // values for visibility-driving fields (e.g. route) trigger the correct
  // visibility re-evaluation.
  const unsubDevice = store.subscribe('device', applyDeviceVisibility);
  const unsubRoute = store.subscribe('route', applyRouteVisibility);
  const unsubRole = store.subscribe('session_role', applyRoleVisibility);
  onDestroy(unsubDevice);
  onDestroy(unsubRoute);
  onDestroy(unsubRole);

  // Apply formConfig defaults, smart defaults, and visibility rules
  applyFormConfig();

  // Subscribe to fields that drive visibility, so visibility updates reactively
  /** @type {Array<() => void>} */
  const formConfigUnsubs = [];
  if (formConfig?.visibility) {
    const drivers = new Set();
    for (const rule of Object.values(formConfig.visibility)) {
      if (rule && rule.when) drivers.add(rule.when);
    }
    for (const driverField of drivers) {
      formConfigUnsubs.push(store.subscribe(driverField, () => evaluateVisibility()));
    }
  }
  for (const u of formConfigUnsubs) onDestroy(u);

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
   */
  function applyFormConfig() {
    if (!formConfig) return;
    // Static defaults
    if (formConfig.defaults) {
      for (const [key, value] of Object.entries(formConfig.defaults)) {
        if (store.get(key) === undefined || store.get(key) === '') {
          store.set(key, value);
        }
      }
    }
    // Smart defaults from recentDoses
    if (typeof formConfig.smartDefaults === 'function') {
      try {
        const smart = formConfig.smartDefaults(recentDoses, recentEntries) || {};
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
    evaluateVisibility();
  }

  /**
   * Evaluate all formConfig.visibility rules and set `<field>:visible`
   * flags in the store. Each rule: show field only when the `when` field's
   * value equals the specified `equals` value.
   */
  function evaluateVisibility() {
    if (!formConfig?.visibility) return;
    for (const [fieldName, rule] of Object.entries(formConfig.visibility)) {
      if (!rule || !rule.when) continue;
      const driverValue = store.get(rule.when);
      const visible = driverValue === rule.equals;
      store.set(`${fieldName}:visible`, visible);
    }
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

  /**
   * Build ordered field descriptors from a FileClassReader schema.
   * @param {Object|null} reader
   * @param {string} fcName
   * @returns {Array<Object>}
   */
  function buildDescriptors(reader, fcName) {
    const fields = reader ? reader.fields(fcName) : {};
    const fieldIds = Object.keys(fields);

    // If FileClassReader returned no fields, try template fallback fields
    if (fieldIds.length === 0) {
      const template = getTemplate(fcName);
      if (template.fallbackFields && template.fallbackFields.length > 0) {
        return template.fallbackFields.map((f) => ({
          name: f.name,
          label: f.label || humanise(f.name),
          type: f.type || 'Input',
          options: f.options || [],
          range: f.range || {},
          default: '',
        }));
      }
    }

    if (!reader) return [];
    /** @type {Object<string, any>} */
    const fieldById = {};
    for (const field of Object.values(fields)) {
      if (field && field.id) fieldById[field.id] = field;
    }
    const order = reader.fieldsOrder
      ? reader.fieldsOrder(fcName)
      : Object.keys(fields);
    const orderedNames = order && order.length > 0 ? order : Object.keys(fields);

    const out = [];
    for (const key of orderedNames) {
      const field = fieldById[key] || fields[key];
      if (!field || !field.name) continue;
      const type = reader.type(fcName, field.name);
      out.push({
        name: field.name,
        label: humanise(field.name),
        type: type || 'Input',
        options: reader.options(fcName, field.name),
        range: reader.range(fcName, field.name),
        default: field.default || '',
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
