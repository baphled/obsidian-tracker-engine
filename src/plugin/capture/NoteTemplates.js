// @ts-check
/**
 * NoteTemplates — registry of per-tracker note body and metadata templates.
 *
 * Each template defines the title prefix, canonical tags, placeholder fields,
 * structural fields, time field name, and body markdown for a tracker type.
 * The EntryWriter consults `getTemplate(fileClassName, tag)` to inject
 * canonical metadata and render the appropriate body.
 *
 * British English throughout.
 *
 * @module plugin/capture/NoteTemplates
 */

import { ConfigDefaults } from '../../atoms/ConfigDefaults.js';

/**
 * Shared canonical tags across all health trackers.
 * @type {string[]}
 */
const HEALTH_TAGS = ['resources/health'];

/**
 * Build canonical tags for a tracker: primary tag + type/tracker + topic + health.
 * @param {string} primaryTag
 * @param {string} topicTag
 * @returns {string[]}
 */
function trackerTags(primaryTag, topicTag) {
  return [primaryTag, 'type/tracker', topicTag, ...HEALTH_TAGS];
}

/**
 * Build the standard body with an Observations section (used by most trackers).
 * @param {string} title
 * @param {string} renderClass - CustomJS class to call .render(dv) on
 * @returns {string}
 */
function observationsBody(title, renderClass) {
  return [
    `# ${title}`,
    '',
    '```dataviewjs',
    'app.plugins.plugins["tracker-engine"].renderView(dv);',
    '```',
    '',
    '## 📝 Observations',
    '',
    '➕ Capture a free-form observation in the 📓 Observation Log — pre-linked to this entry, queryable and correlatable (no longer trapped in this note).',
    '',
    '```dataviewjs',
    'app.plugins.plugins["tracker-engine"].renderObservationButton(dv, dv.container);',
    '```',
  ].join('\n');
}

/**
 * Build the standard body without Observations section (Observation Log uses Detail).
 * @param {string} title
 * @param {string} renderClass
 * @param {string} detailHeading
 * @param {string} detailText
 * @returns {string}
 */
function detailBody(title, renderClass, detailHeading, detailText) {
  return [
    `# ${title}`,
    '',
    '```dataviewjs',
    'app.plugins.plugins["tracker-engine"].renderView(dv);',
    '```',
    '',
    `## ${detailHeading}`,
    '',
    detailText,
  ].join('\n');
}

/**
 * Cannabis Dose Log tags.
 * @type {string[]}
 */
const CANNABIS_TAGS = trackerTags('type/cannabis-dose-log', 'topic/cannabis');

/**
 * Cannabis Dose Log placeholder fields — schema fields that the wizard defers.
 * @type {string[]}
 */
const CANNABIS_PLACEHOLDERS = [];

/**
 * Cannabis Dose Log structural fields — always present in fixed trailing order.
 * @type {string[]}
 */
const CANNABIS_STRUCTURAL = [];

/**
 * Build the Cannabis Dose Log body markdown with "Edit raw" callout.
 * @param {string} title
 * @returns {string}
 */
function cannabisBody(title) {
  return [
    `# ${title}`,
    '',
    '```dataviewjs',
    'app.plugins.plugins["tracker-engine"].renderView(dv);',
    '```',
    '',
    '## 📝 Observations',
    '',
    '➕ Capture a free-form observation in the 📓 Observation Log — pre-linked to this entry, queryable and correlatable (no longer trapped in this note).',
    '',
    '```dataviewjs',
    'app.plugins.plugins["tracker-engine"].renderObservationButton(dv, dv.container);',
    '```',
    '',
    '> [!example]- 🔧 Edit raw (escape hatch — bypass forms)',
    '> Use this only if you need to fix a single field without re-running the modal. All values are in the Properties panel at the top of the note.',
    '> ',
    '> Or use Metadata Menu: right-click → Metadata Menu → Update value',
  ].join('\n');
}

/**
 * Build the Sleep body with safety signals callout.
 * @param {string} title
 * @returns {string}
 */
function sleepBody(title) {
  return [
    `# ${title}`,
    '',
    '```dataviewjs',
    'app.plugins.plugins["tracker-engine"].renderView(dv);',
    '```',
    '',
    '## 📝 Observations',
    '',
    '➕ Capture a free-form observation in the 📓 Observation Log — pre-linked to this entry, queryable and correlatable (no longer trapped in this note).',
    '',
    '```dataviewjs',
    'app.plugins.plugins["tracker-engine"].renderObservationButton(dv, dv.container);',
    '```',
    '',
    '> [!warning]- 🚨 Safety signals (weekly check, not daily)',
    '> Run during weekly review. If any have been present this week → cease MC + contact Releaf.',
    '> - [ ] Reduced need for sleep (and feeling fine for days)',
    '> - [ ] Racing thoughts — quantitative shift',
    '> - [ ] Elevated or irritable mood',
    '> - [ ] Increased impulsivity',
    '> - [ ] Paranoia or unusual beliefs',
  ].join('\n');
}

/**
 * @typedef {Object} NoteTemplate
 * @property {string} titlePrefix - string prepended to the timestamp in the title
 * @property {string[]} tags - canonical tags array (without leading hash)
 * @property {string[]} placeholderFields - deferred schema fields to write as empty
 * @property {string[]} structuralFields - fields always present in fixed trailing order
 * @property {string|null} [timeField] - frontmatter time field name. null = no time field
 * @property {'timestamp'|'date'} [filenameMode] - title/alias/filename date granularity
 * @property {(title: string) => string} body - body markdown generator
 * @property {Array<{name: string, label: string, type: string, options?: string[], range?: Object}>} [fallbackFields] - inline field definitions used when no FileClass exists
 * @property {Object} [formConfig] - declarative form configuration
 * @property {Object<string, *>} [formConfig.defaults] - static values applied on mount when store is empty
 * @property {Object<string, { when: string, equals: * }>} [formConfig.visibility] - field visibility rules keyed by field name; shows field only when the `when` field's value `equals` the specified value
 * @property {((recentDoses: Array|null) => Object<string, *>)} [formConfig.smartDefaults] - function returning values to apply on mount, derived from recent entries
 */

/**
 * Registry of all tracker NoteTemplates.
 * @type {Object<string, NoteTemplate>}
 */
const TEMPLATES = {
  'Cannabis Dose Log': {
    titlePrefix: '🌿 Cannabis Dose Log',
    tags: [...CANNABIS_TAGS],
    placeholderFields: [...CANNABIS_PLACEHOLDERS],
    structuralFields: [...CANNABIS_STRUCTURAL],
    timeField: 'dose_time',
    body: cannabisBody,
    fallbackFields: [
      { name: 'product', label: 'Product', type: 'Select', options: [] },
      { name: 'device', label: 'Device', type: 'Select', options: [] },
      { name: 'route', label: 'Route', type: 'Select', options: ['flower', 'oil'] },
      { name: 'amount_g', label: 'Amount (g)', type: 'Number', range: { min: 0, max: 5, step: 0.01 } },
      { name: 'amount_ml', label: 'Amount (ml)', type: 'Number', range: { min: 0, max: 1000, step: 0.1 } },
      { name: 'temp', label: 'Temperature', type: 'Input' },
    ],
    formConfig: {
        defaults: {
          route: 'flower',
        },
      smartDefaults: (recentDoses) => {
        if (!Array.isArray(recentDoses) || recentDoses.length === 0) return {};
        const last = recentDoses[0];
        const out = {};
        if (last.product) out.product = last.product;
        if (last.device) out.device = last.device;
        return out;
      },
    },
  },
  'Caffeine Log': {
    titlePrefix: '☕ Caffeine Log',
    tags: trackerTags('type/caffeine-log', 'topic/caffeine'),
    placeholderFields: [],
    structuralFields: [],
    timeField: 'consumed_time',
    body: (t) => observationsBody(t, 'CaffeineLog'),
    formConfig: {
      defaults: {
        source: 'coffee',
      },
    },
  },
  'Nicotine Log': {
    titlePrefix: '🚬 Nicotine Log',
    tags: trackerTags('type/nicotine-log', 'topic/nicotine'),
    placeholderFields: [],
    structuralFields: [],
    timeField: 'consumed_time',
    body: (t) => observationsBody(t, 'NicotineLog'),
    formConfig: {
      defaults: {
        form: 'spray',
      },
    },
  },
  'Supplement Log': {
    titlePrefix: '💊 Supplement Log',
    tags: trackerTags('type/supplement-log', 'topic/supplements'),
    placeholderFields: [],
    structuralFields: [],
    timeField: 'consumed_time',
    body: (t) => observationsBody(t, 'SupplementLog'),
    formConfig: {
      smartDefaults: (_recentDoses, recentEntries) => {
        const last = recentEntries?.mostRecent?.('type/supplement-log');
        if (!last) return {};
        const out = {};
        if (last.fields.supplement) out.supplement = last.fields.supplement;
        if (last.fields.unit) out.unit = last.fields.unit;
        return out;
      },
    },
  },
  'Prescription Order Log': {
    titlePrefix: '📦 Prescription Order Log',
    tags: trackerTags('type/prescription-order', 'topic/cannabis'),
    placeholderFields: ['status', 'received_date', 'amount_left', 'cost_gbp'],
    structuralFields: [],
    timeField: null,
    body: (t) => observationsBody(t, 'PrescriptionOrderLog'),
    fallbackFields: [
      { name: 'status', label: 'Order status', type: 'Select', options: ['ordered', 'delivered', 'depleted', 'cancelled'] },
      { name: 'received_date', label: 'Received date', type: 'Input' },
      { name: 'amount_left', label: 'Amount left', type: 'Number', range: { min: 0, max: 1000, step: 0.01 } },
      { name: 'cost_gbp', label: 'Cost (£)', type: 'Number', range: { min: 0, max: 10000, step: 0.01 } },
    ],
    formConfig: {
      defaults: {
        status: 'ordered',
      },
    },
  },
  'Observation Log': {
    titlePrefix: '📓 Observation Log',
    tags: trackerTags('type/observation-log', 'topic/observations'),
    placeholderFields: [],
    structuralFields: [],
    timeField: 'observed_time',
    body: (t) => detailBody(t, 'ObservationLog', '📝 Detail',
      '_Free-write — the full observation. What you noticed, why it stood out, what (if anything) it links to._'),
  },
  'Food Log': {
    titlePrefix: '🍞 Food Log',
    tags: trackerTags('type/food-log', 'topic/food'),
    placeholderFields: ['portion', 'context', 'recipe_uri', 'recipe_name'],
    structuralFields: [],
    timeField: 'consumed_time',
    body: (t) => observationsBody(t, 'FoodLog'),
    formConfig: {
      smartDefaults: (_recentDoses, recentEntries) => {
        const last = recentEntries?.mostRecent?.('type/food-log');
        if (!last) return {};
        const out = {};
        if (last.fields.item) out.item = last.fields.item;
        if (last.fields.recipe_uri) out.recipe_uri = last.fields.recipe_uri;
        if (last.fields.recipe_name) out.recipe_name = last.fields.recipe_name;
        return out;
      },
    },
  },
  'Alcohol Log': {
    titlePrefix: '🍷 Alcohol Log',
    tags: trackerTags('type/alcohol-log', 'topic/alcohol'),
    placeholderFields: ['context'],
    structuralFields: [],
    timeField: 'consumed_time',
    body: (t) => observationsBody(t, 'AlcoholLog'),
  },
  'Daily Sleep Tracker': {
    titlePrefix: '💤 Daily Sleep Tracker',
    tags: ['type/sleep', 'type/tracker'],
    placeholderFields: [
      'hours_slept', 'restedness', 'quality',
      'sleep_mood', 'bedtime', 'wake_time',
'trouble_falling_asleep',
      'trouble_staying_asleep', 'vivid_dreams',
      'stress_before_bed', 'physical_discomfort',
      'noise_light_disturbance', 'screens_before_bed',
    ],
    structuralFields: [],
    timeField: null,
    body: sleepBody,
    fallbackFields: [
      { name: 'hours_slept', label: 'Hours slept', type: 'Number' },
      { name: 'restedness', label: 'Morning restedness (0-5)', type: 'Number' },
      { name: 'quality', label: 'Sleep quality', type: 'Select', options: ['restful', 'mixed', 'fragmented', 'poor'] },
      { name: 'sleep_mood', label: 'Sleep Mood', type: 'Select', options: ['positive', 'neutral', 'negative'] },
      { name: 'bedtime', label: 'Bedtime', type: 'Input' },
      { name: 'wake_time', label: 'Wake time', type: 'Input' },
      { name: 'trouble_falling_asleep', label: 'Trouble falling asleep', type: 'Boolean' },
      { name: 'trouble_staying_asleep', label: 'Trouble staying asleep', type: 'Boolean' },
      { name: 'vivid_dreams', label: 'Vivid dreams', type: 'Boolean' },
      { name: 'stress_before_bed', label: 'Stress before bed', type: 'Boolean' },
      { name: 'physical_discomfort', label: 'Physical discomfort', type: 'Boolean' },
      { name: 'noise_light_disturbance', label: 'Noise/light disturbance', type: 'Boolean' },
      { name: 'screens_before_bed', label: 'Screens before bed', type: 'Boolean' },
    ],
  },
  'Hydration Log': {
    titlePrefix: '💧 Hydration Log',
    tags: trackerTags('type/hydration-log', 'topic/hydration'),
    placeholderFields: ['context'],
    structuralFields: [],
    timeField: 'consumed_time',
    body: (t) => observationsBody(t, 'HydrationLog'),
    formConfig: {
      defaults: {
        type: 'water',
      },
    },
  },
  'Exercise Log': {
    titlePrefix: '💪 Exercise Log',
    tags: trackerTags('type/exercise-log', 'topic/exercise'),
    placeholderFields: [],
    structuralFields: [],
    timeField: 'exercise_time',
    body: (t) => observationsBody(t, 'ExerciseLog'),
  },
  'AuDHD Log': {
    titlePrefix: '🧩 AuDHD Log',
    tags: trackerTags('type/audhd-log', 'topic/audhd'),
    placeholderFields: ['trigger'],
    structuralFields: [],
    timeField: 'check_time',
    body: (t) => observationsBody(t, 'AuDHDLog'),
  },
  'State Check': {
    titlePrefix: '📊 State Check',
    tags: trackerTags('type/state-check-log', 'topic/state-check'),
    placeholderFields: ['mood', 'focus'],
    structuralFields: [],
    timeField: 'check_time',
    body: (t) => observationsBody(t, 'StateCheckLog'),
    formConfig: {
      defaults: {
        mode: 'Quick state',
        energy_source: 'logged',
      },
      visibility: {
        // Effect check-in only
        sensations:     { when: 'mode', equals: 'Effect check-in' },
        phase:          { when: 'mode', equals: 'Effect check-in' },
        linked_dose:    { when: 'mode', equals: 'Effect check-in' },
        // Legacy somatic fields — hidden for new entries
        somatic_location:   { when: 'mode', equals: '__never__' },
        somatic_quality:    { when: 'mode', equals: '__never__' },
        somatic_intensity:  { when: 'mode', equals: '__never__' },
        // Mood/focus noted via Entry table, not the quick form
        mood:  { when: 'mode', equals: '__never__' },
        focus: { when: 'mode', equals: '__never__' },
      },
    },
  },
  'Morning Routine': {
    titlePrefix: '🌞 Morning Routine',
    tags: ['type/morning-routine', 'type/self-care', 'type/daily-routine', 'type/tracker'],
    placeholderFields: [],
    structuralFields: [],
    timeField: null,
    body: (t) => observationsBody(t, 'MorningRoutineLog'),
    fallbackFields: [
      { name: 'wake_no_phone', label: 'No phone first thing', type: 'Boolean' },
      { name: 'slow_breaths', label: 'Slow breaths', type: 'Boolean' },
      { name: 'water', label: 'Water', type: 'Boolean' },
      { name: 'brush_teeth', label: 'Brush teeth', type: 'Boolean' },
      { name: 'light_move', label: 'Light movement', type: 'Boolean' },
      { name: 'stillness', label: 'Stillness', type: 'Boolean' },
      { name: 'daylight', label: 'Daylight exposure', type: 'Boolean' },
      { name: 'shower', label: 'Shower', type: 'Boolean' },
      { name: 'review_priorities', label: 'Review priorities', type: 'Boolean' },
      { name: 'scan_calendar', label: 'Scan calendar', type: 'Boolean' },
      { name: 'set_intention', label: 'Set intention', type: 'Boolean' },
      { name: 'music', label: 'Music', type: 'Boolean' },
      { name: 'connect', label: 'Connect with someone', type: 'Boolean' },
    ],
  },
  'Energy Restoration Tracker': {
    titlePrefix: '🔋 Energy Restoration Tracker',
    tags: ['type/energy-restoration', 'type/regulation', 'type/tracker', 'daily-log'],
    placeholderFields: ['notes'],
    structuralFields: [],
    timeField: null,
    body: (t) => observationsBody(t, 'EnergyRestorationLog'),
    formConfig: {
      defaults: {
        recovery_pocket_protected: false,
      },
    },
    fallbackFields: [
      { name: 'sleep', label: 'Sleep hours', type: 'Number' },
      { name: 'wake_capacity', label: 'Wake capacity (0-10)', type: 'Number' },
      { name: 'internal_state_wide', label: 'Internal state: wide', type: 'Boolean' },
      { name: 'internal_state_narrow', label: 'Internal state: narrow', type: 'Boolean' },
      { name: 'internal_state_flickering', label: 'Internal state: flickering', type: 'Boolean' },
      { name: 'internal_state_opaque', label: 'Internal state: opaque', type: 'Boolean' },
      { name: 'first_stabiliser_water', label: 'Stabiliser: water', type: 'Boolean' },
      { name: 'first_stabiliser_walk', label: 'Stabiliser: walk', type: 'Boolean' },
      { name: 'first_stabiliser_stretch', label: 'Stabiliser: stretch', type: 'Boolean' },
      { name: 'first_stabiliser_silence', label: 'Stabiliser: silence', type: 'Boolean' },
      { name: 'first_stabiliser_other', label: 'Stabiliser: other', type: 'Boolean' },
      { name: 'recovery_pocket_protected', label: 'Recovery pocket protected', type: 'Boolean' },
      { name: 'final_capacity', label: 'Final capacity (0-10)', type: 'Number' },
    ],
  },
  'Wind-Down Routine': {
    titlePrefix: '🌙 Wind-Down Routine',
    tags: ['type/night-routine', 'type/self-care', 'type/daily-routine', 'type/sleep', 'type/tracker'],
    placeholderFields: [],
    structuralFields: [],
    timeField: null,
    filenameMode: 'date',
    body: (t) => observationsBody(t, 'WindDownLog'),
    fallbackFields: [
      { name: 'light_tidy', label: 'Light tidy', type: 'Boolean' },
      { name: 'prep_tomorrow', label: 'Prep tomorrow', type: 'Boolean' },
      { name: 'regulating_drink', label: 'Regulating drink', type: 'Boolean' },
      { name: 'warm_light', label: 'Warm light', type: 'Boolean' },
      { name: 'stop_scroll', label: 'Stop scroll', type: 'Boolean' },
      { name: 'calming_input', label: 'Calming input', type: 'Boolean' },
      { name: 'gentle_move', label: 'Gentle movement', type: 'Boolean' },
      { name: 'breathing', label: 'Breathing', type: 'Boolean' },
      { name: 'offload_jot', label: 'Offload jot', type: 'Boolean' },
      { name: 'brush_teeth_wind', label: 'Brush teeth', type: 'Boolean' },
      { name: 'phone_away', label: 'Phone away', type: 'Boolean' },
      { name: 'lights_dimmed', label: 'Lights dimmed', type: 'Boolean' },
      { name: 'comfort_check', label: 'Comfort check', type: 'Boolean' },
      { name: 'goodnight_cue', label: 'Goodnight cue', type: 'Boolean' },
    ],
  },
  'Self-Care Tracker': {
    titlePrefix: '🌱 Self-Care Tracker',
    tags: ['type/self-care', 'type/wellbeing', 'type/regulation', 'type/tracker', 'type/mood'],
    placeholderFields: [],
    structuralFields: [],
    timeField: null,
    body: (t) => observationsBody(t, 'SelfCareLog'),
  },
  'Daily Burn Tracker': {
    titlePrefix: '🔥 Daily Burn Tracker',
    tags: ['type/calorie-tracker', 'type/health', 'type/tracker', 'type/daily'],
    placeholderFields: [],
    structuralFields: [],
    timeField: null,
    body: (t) => observationsBody(t, 'DailyBurnLog'),
    formConfig: {
      defaults: {
        caffeine_limited_after_2pm: true,
      },
    },
  },
  'Quick Regulation Log': {
    titlePrefix: '🧠 Quick Regulation Log',
    tags: ['type/quick-log', 'type/regulation', 'type/emotion', 'type/tracker'],
    placeholderFields: [],
    structuralFields: [],
    timeField: 'check_time',
    body: (t) => observationsBody(t, 'QuickRegulationLog'),
    formConfig: {
      defaults: {
        outcome: '',
      },
    },
  },
  'Panic Debrief': {
    titlePrefix: '🧠 Panic Debrief',
    tags: ['self-care/panic', 'type/debrief', 'type/overwhelm-triage'],
    placeholderFields: [],
    structuralFields: [],
    timeField: 'check_time',
    body: (t) => observationsBody(t, 'PanicDebriefLog'),
  },
};

/**
 * Get the note template for a tracker type.
 * Falls back to a generic template built from trackerConfigs when the
 * fileClassName is not in the registry.
 *
 * @param {string} fileClassName - e.g. "Cannabis Dose Log"
 * @param {string} [tag] - tracker tag (e.g. "type/cannabis-dose-log" or with leading hash)
 * @param {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} [trackerConfigs] — optional tracker configs from plugin settings
 * @returns {NoteTemplate}
 */
export function getTemplate(fileClassName, tag, trackerConfigs) {
  // 1. Exact match in the registry
  const exact = TEMPLATES[fileClassName];
  if (exact) return exact;

  // 2. Map fileClassName to a known alias (e.g. fileClass "💤 Daily Sleep Tracker" → registry key)
  //    FileClass names often use icon prefixes; try stripping common icons
  const stripped = fileClassName.replace(/^[^\w]+\s*/, '');
  const alias = TEMPLATES[stripped] || TEMPLATES[fileClassName.replace(/^[🧩🍞💪🍷☕📦🚬📓💊💧🌿💤🌞🌙]+\s*/, '')];
  if (alias) return alias;

  // 3. Fallback: generic template from trackerConfigs
  return {
    titlePrefix: genericTitlePrefix(fileClassName, tag, trackerConfigs),
    tags: genericTags(tag),
    placeholderFields: [],
    structuralFields: [],
    timeField: 'consumed_time',
    body: genericBody,
  };
}

/**
 * Strip a leading '#' from a tag if present.
 * @param {string} [tag]
 * @returns {string}
 */
function normaliseTag(tag) {
  if (!tag) return '';
  return String(tag).replace(/^#/, '');
}

/**
 * Derive a title prefix for a generic tracker from trackerConfigs.
 * @param {string} fileClassName
 * @param {string} [tag]
 * @param {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} [trackerConfigs] — optional tracker configs from plugin settings
 * @returns {string}
 */
function genericTitlePrefix(fileClassName, tag, trackerConfigs) {
  const t = normaliseTag(tag);
  const configs = trackerConfigs || ConfigDefaults;
  const cfg = t ? configs[t] : null;
  if (cfg) return `${cfg.icon} ${cfg.label}`;
  return fileClassName;
}

/**
 * Derive canonical tags for a generic tracker.
 * @param {string} [tag]
 * @returns {string[]}
 */
function genericTags(tag) {
  const t = normaliseTag(tag);
  if (!t) return ['type/tracker'];
  return [t, 'type/tracker'];
}

/**
 * Generic body using the plugin's composable renderer.
 * @param {string} title
 * @returns {string}
 */
function genericBody(title) {
  return [
    `# ${title}`,
    '',
    '```dataviewjs',
    'const { TrackerEngine } = window;',
    "const plugin = app.plugins.plugins['tracker-engine'];",
    'if (plugin) plugin.renderView(dv);',
    '```',
  ].join('\n');
}
