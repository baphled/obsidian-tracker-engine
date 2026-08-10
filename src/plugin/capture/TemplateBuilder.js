// @ts-check
/**
 * TemplateBuilder — generator that builds the TEMPLATES registry from trackerConfigs.
 *
 * Reads declarative config entries (with extended fields: bodySnippet, topicTag,
 * timeField, formDefaults, formVisibility, fallbackFields, etc.) and produces
 * the same NoteTemplate-shaped objects that NoteTemplates.js used to hardcode.
 *
 * The hardcoded TEMPLATES object is re-exported here so existing callers can
 * import it unchanged; buildTemplates is the dynamic path used once the
 * generator is trusted (Phase 4 switches NoteTemplates over to it).
 *
 * British English throughout.
 *
 * @module plugin/capture/TemplateBuilder
 */

import * as BodySnippets from './BodySnippets.js';

/**
 * Cannabis last-dose smart defaults (oracle reference).
 * Mirrors the original inline function from pre-refactor NoteTemplates.
 *
 * @param {Array|null} _recentDoses
 * @param {Object|null} recentEntries
 * @returns {Object<string, *>}
 */
function cannabisLastDose(_recentDoses, recentEntries) {
  const last = recentEntries?.mostRecent?.('type/cannabis-dose-log');
  if (!last) return {};
  const out = {};
  if (last.fields.product) out.product = last.fields.product;
  if (last.fields.device) out.device = last.fields.device;
  return out;
}

/**
 * Supplement last-entry smart defaults (oracle reference).
 *
 * @param {Array|null} _recentDoses
 * @param {Object|null} recentEntries
 * @returns {Object<string, *>}
 */
function supplementLast(_recentDoses, recentEntries) {
  const last = recentEntries?.mostRecent?.('type/supplement-log');
  if (!last) return {};
  const out = {};
  if (last.fields.supplement) out.supplement = last.fields.supplement;
  if (last.fields.unit) out.unit = last.fields.unit;
  return out;
}

/**
 * Food last-entry smart defaults (oracle reference).
 *
 * @param {Array|null} _recentDoses
 * @param {Object|null} recentEntries
 * @returns {Object<string, *>}
 */
function foodLast(_recentDoses, recentEntries) {
  const last = recentEntries?.mostRecent?.('type/food-log');
  if (!last) return {};
  const out = {};
  if (last.fields.item) out.item = last.fields.item;
  if (last.fields.recipe_uri) out.recipe_uri = last.fields.recipe_uri;
  if (last.fields.recipe_name) out.recipe_name = last.fields.recipe_name;
  return out;
}

/**
 * @typedef {import('./NoteTemplates.js').NoteTemplate} NoteTemplate
 */

/**
 * Build the canonical template tags for a tracker.
 *
 * @param {{ tag: string, topicTag?: string, extraTags?: string[], extraTagsAfter?: string[] }} parts
 * @returns {string[]}
 */
function buildTags({ tag, topicTag, extraTags, extraTagsAfter }) {
  const tags = [tag];
  if (extraTags && extraTags.length > 0) tags.push(...extraTags);
  tags.push('type/tracker');
  if (topicTag) tags.push(topicTag);
  if (extraTagsAfter && extraTagsAfter.length > 0) tags.push(...extraTagsAfter);
  return tags;
}

/**
 * Build a body generator from a named snippet, applying optional snippet
 * options and appending optional bodyExtras.
 *
 * @param {string} snippetName
 * @param {Object} [snippetOpts] — options forwarded to the snippet function
 * @param {string} [bodyExtras] — extra markdown appended after the snippet output
 * @returns {(title: string) => string}
 */
function buildBody(snippetName, snippetOpts, bodyExtras) {
  const fn = BodySnippets.has(snippetName)
    ? BodySnippets.get(snippetName)
    : BodySnippets.get('generic');
  const generator = snippetOpts
    ? (title) => fn(title, snippetOpts)
    : fn;
  if (!bodyExtras) return generator;
  return (title) => `${generator(title)}\n${bodyExtras}`;
}

/**
 * Assemble a formConfig object from the extended config fields, or return
 * undefined when no form-related fields are present.
 *
 * @param {Object} cfg
 * @param {Object<string, *>} [cfg.formDefaults]
 * @param {Object<string, { when: string, equals: * }>} [cfg.formVisibility]
 * @param {Function|string} [cfg.formSmartDefaults]
 * @returns {Object|undefined}
 */
function buildFormConfig({ formDefaults, formVisibility, formSmartDefaults }) {
  if (!formDefaults && !formVisibility && !formSmartDefaults) return undefined;
  const formConfig = {};
  if (formDefaults) formConfig.defaults = formDefaults;
  if (formVisibility) formConfig.visibility = formVisibility;
  if (formSmartDefaults) formConfig.smartDefaults = formSmartDefaults;
  return formConfig;
}

/**
 * Derive the template lookup key from a config entry.
 *
 * The key is the fileClassName with any leading emoji/icon prefix stripped,
 * so it matches the lookup shape used by getTemplate() (e.g.
 * fileClassName "🌿 Cannabis Dose Log" → key "Cannabis Dose Log").
 * Falls back to the raw name when stripping yields an empty string.
 *
 * @param {Object} cfg
 * @returns {string}
 */
function templateKey(cfg) {
  const raw = cfg.fileClassName || `${cfg.icon || ''} ${cfg.label}`.trim();
  const stripped = raw.replace(/^[^\p{L}\p{N}]+/u, '').trim();
  return stripped || raw;
}

/**
 * Normalise a tracker label into a template lookup key.
 *
 * @param {Object} cfg
 * @returns {string}
 */
function titlePrefixOf(cfg) {
  return `${cfg.icon || ''} ${cfg.titlePrefix || cfg.label}`.trim();
}

/**
 * Build the full TEMPLATES registry from a trackerConfigs map.
 *
 * Each config entry is keyed by tag (e.g. "type/cannabis-dose-log"). The
 * resulting template is keyed by the fileClassName with the leading emoji
 * stripped (e.g. "Cannabis Dose Log") so getTemplate() can look it up by
 * FileClass name.
 *
 * @param {Object<string, Object>} trackerConfigs
 * @returns {Object<string, NoteTemplate>}
 */
export function buildTemplates(trackerConfigs) {
  if (!trackerConfigs || typeof trackerConfigs !== 'object') return {};

  const templates = {};
  for (const [tag, cfg] of Object.entries(trackerConfigs)) {
    if (!cfg || typeof cfg !== 'object') continue;

    const name = cfg.fileClassName || `${cfg.icon || ''} ${cfg.label}`.trim();
    const key = templateKey(cfg);
    const titlePrefix = cfg.titlePrefix
      ? titlePrefixOf(cfg)
      : name;

    const isHealthTracker = cfg.group === 'substances' || cfg.group === 'health-vitals' || cfg.group === 'neurodivergent' || cfg.group === 'observations';
    const defaultExtraTagsAfter = cfg.extraTagsAfter || (cfg.topicTag && isHealthTracker ? ['resources/health'] : null) || [];
    const effectiveExtraTagsAfter = cfg.topicTag
      ? defaultExtraTagsAfter
      : (cfg.extraTagsAfter || []);

    const snippet = cfg.bodySnippet || 'generic';
    const hasTopicTag = !!cfg.topicTag;

    const template = {
      titlePrefix: name,
      tags: hasTopicTag
        ? buildTags({ tag, topicTag: cfg.topicTag, extraTags: cfg.extraTags, extraTagsAfter: effectiveExtraTagsAfter })
        : buildTags({ tag, extraTags: cfg.extraTags, extraTagsAfter: cfg.extraTagsAfter }),
      placeholderFields: cfg.placeholderFields ? [...cfg.placeholderFields] : [],
      structuralFields: [],
      timeField: Object.prototype.hasOwnProperty.call(cfg, 'timeField')
        ? cfg.timeField
        : 'consumed_time',
      body: buildBody(snippet, cfg.snippetOpts, cfg.bodyExtras),
    };

    if (cfg.filenameMode) template.filenameMode = cfg.filenameMode;
    if (cfg.fallbackFields) template.fallbackFields = cfg.fallbackFields;

    const formConfig = buildFormConfig(cfg);
    if (formConfig) template.formConfig = formConfig;

    templates[key] = template;
  }
  return templates;
}

/**
 * Hardcoded TEMPLATES — legacy shape kept for dual-write equivalence testing.
 *
 * This mirrors the original NoteTemplates TEMPLATES literal so that the Phase 3
 * equivalence tests can compare generated output against a stable reference.
 * Once Phase 4 switches NoteTemplates over to buildTemplates, this export
 * becomes the regression oracle and may be deleted in a later cleanup.
 *
 * @type {Object<string, NoteTemplate>}
 */
export const TEMPLATES = {
  'Cannabis Dose Log': {
    titlePrefix: '🌿 Cannabis Dose Log',
    tags: ['type/cannabis-dose-log', 'type/tracker', 'topic/cannabis', 'resources/health'],
    placeholderFields: [],
    structuralFields: [],
    timeField: 'dose_time',
    body: BodySnippets.get('cannabis'),
    fallbackFields: [
      { name: 'product', label: 'Product', type: 'Select', options: [] },
      { name: 'device', label: 'Device', type: 'Select', options: [] },
      { name: 'route', label: 'Route', type: 'Select', options: ['flower', 'oil'] },
      { name: 'amount_g', label: 'Amount (g)', type: 'Number', range: { min: 0, max: 5, step: 0.01 } },
      { name: 'amount_ml', label: 'Amount (ml)', type: 'Number', range: { min: 0, max: 1000, step: 0.1 } },
      { name: 'temp', label: 'Temperature', type: 'Input' },
    ],
    formConfig: {
      defaults: { route: 'flower' },
      smartDefaults: cannabisLastDose,
    },
  },
  'Caffeine Log': {
    titlePrefix: '☕ Caffeine Log',
    tags: ['type/caffeine-log', 'type/tracker', 'topic/caffeine', 'resources/health'],
    placeholderFields: [],
    structuralFields: [],
    timeField: 'consumed_time',
    body: BodySnippets.get('observations'),
    formConfig: { defaults: { source: 'coffee' } },
  },
  'Nicotine Log': {
    titlePrefix: '🚬 Nicotine Log',
    tags: ['type/nicotine-log', 'type/tracker', 'topic/nicotine', 'resources/health'],
    placeholderFields: [],
    structuralFields: [],
    timeField: 'consumed_time',
    body: BodySnippets.get('observations'),
    formConfig: { defaults: { form: 'spray' } },
  },
  'Supplement Log': {
    titlePrefix: '💊 Supplement Log',
    tags: ['type/supplement-log', 'type/tracker', 'topic/supplements', 'resources/health'],
    placeholderFields: [],
    structuralFields: [],
    timeField: 'consumed_time',
    body: BodySnippets.get('observations'),
    formConfig: { smartDefaults: supplementLast },
  },
  'Prescription Order Log': {
    titlePrefix: '📦 Prescription Order Log',
    tags: ['type/prescription-order', 'type/tracker', 'topic/cannabis', 'resources/health'],
    placeholderFields: ['status', 'received_date', 'amount_left', 'cost_gbp'],
    structuralFields: [],
    timeField: null,
    body: BodySnippets.get('observations'),
    fallbackFields: [
      { name: 'status', label: 'Order status', type: 'Select', options: ['ordered', 'delivered', 'depleted', 'cancelled'] },
      { name: 'received_date', label: 'Received date', type: 'Input' },
      { name: 'amount_left', label: 'Amount left', type: 'Number', range: { min: 0, max: 1000, step: 0.01 } },
      { name: 'cost_gbp', label: 'Cost (£)', type: 'Number', range: { min: 0, max: 10000, step: 0.01 } },
    ],
    formConfig: { defaults: { status: 'ordered' } },
  },
  'Observation Log': {
    titlePrefix: '📓 Observation Log',
    tags: ['type/observation-log', 'type/tracker', 'topic/observations', 'resources/health'],
    placeholderFields: [],
    structuralFields: [],
    timeField: 'observed_time',
    body: BodySnippets.get('detail'),
  },
  'Food Log': {
    titlePrefix: '🍞 Food Log',
    tags: ['type/food-log', 'type/tracker', 'topic/food', 'resources/health'],
    placeholderFields: ['portion', 'context', 'recipe_uri', 'recipe_name'],
    structuralFields: [],
    timeField: 'consumed_time',
    body: BodySnippets.get('observations'),
    formConfig: { smartDefaults: foodLast },
  },
  'Alcohol Log': {
    titlePrefix: '🍷 Alcohol Log',
    tags: ['type/alcohol-log', 'type/tracker', 'topic/alcohol', 'resources/health'],
    placeholderFields: ['context'],
    structuralFields: [],
    timeField: 'consumed_time',
    body: BodySnippets.get('observations'),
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
    body: BodySnippets.get('sleep'),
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
    tags: ['type/hydration-log', 'type/tracker', 'topic/hydration', 'resources/health'],
    placeholderFields: ['context'],
    structuralFields: [],
    timeField: 'consumed_time',
    body: BodySnippets.get('observations'),
    formConfig: { defaults: { type: 'water' } },
  },
  'Exercise Log': {
    titlePrefix: '💪 Exercise Log',
    tags: ['type/exercise-log', 'type/tracker', 'topic/exercise', 'resources/health'],
    placeholderFields: [],
    structuralFields: [],
    timeField: 'exercise_time',
    body: BodySnippets.get('observations'),
  },
  'AuDHD Log': {
    titlePrefix: '🧩 AuDHD Log',
    tags: ['type/audhd-log', 'type/tracker', 'topic/audhd', 'resources/health'],
    placeholderFields: ['trigger'],
    structuralFields: [],
    timeField: 'check_time',
    body: BodySnippets.get('observations'),
  },
  'State Check': {
    titlePrefix: '📊 State Check',
    tags: ['type/state-check-log', 'type/tracker', 'topic/state-check', 'resources/health'],
    placeholderFields: ['mood', 'focus'],
    structuralFields: [],
    timeField: 'check_time',
    body: BodySnippets.get('observations'),
    formConfig: {
      defaults: { mode: 'Quick state', energy_source: 'logged' },
      visibility: {
        sensations: { when: 'mode', equals: 'Effect check-in' },
        phase: { when: 'mode', equals: 'Effect check-in' },
        linked_dose: { when: 'mode', equals: 'Effect check-in' },
        somatic_location: { when: 'mode', equals: '__never__' },
        somatic_quality: { when: 'mode', equals: '__never__' },
        somatic_intensity: { when: 'mode', equals: '__never__' },
        mood: { when: 'mode', equals: '__never__' },
        focus: { when: 'mode', equals: '__never__' },
      },
    },
  },
  'Morning Routine': {
    titlePrefix: '🌞 Morning Routine',
    tags: ['type/morning-routine', 'type/tracker'],
    placeholderFields: [],
    structuralFields: [],
    timeField: null,
    body: BodySnippets.get('observations'),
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
    tags: ['type/energy-restoration', 'type/tracker'],
    placeholderFields: ['notes'],
    structuralFields: [],
    timeField: null,
    body: BodySnippets.get('observations'),
    formConfig: { defaults: { recovery_pocket_protected: false } },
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
    tags: ['type/night-routine', 'type/tracker'],
    placeholderFields: [],
    structuralFields: [],
    timeField: null,
    filenameMode: 'date',
    body: BodySnippets.get('observations'),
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
    tags: ['type/self-care', 'type/tracker'],
    placeholderFields: [],
    structuralFields: [],
    timeField: null,
    body: BodySnippets.get('observations'),
  },
  'Daily Burn Tracker': {
    titlePrefix: '🔥 Daily Burn Tracker',
    tags: ['type/calorie-tracker', 'type/tracker'],
    placeholderFields: [],
    structuralFields: [],
    timeField: null,
    body: BodySnippets.get('observations'),
    formConfig: { defaults: { caffeine_limited_after_2pm: true } },
  },
  'Quick Regulation Log': {
    titlePrefix: '🧠 Quick Regulation Log',
    tags: ['type/quick-log', 'type/tracker'],
    placeholderFields: [],
    structuralFields: [],
    timeField: 'check_time',
    body: BodySnippets.get('observations'),
    formConfig: { defaults: { outcome: '' } },
  },
  'Panic Debrief': {
    titlePrefix: '🧠 Panic Debrief',
    tags: ['self-care/panic', 'type/tracker'],
    placeholderFields: [],
    structuralFields: [],
    timeField: 'check_time',
    body: BodySnippets.get('observations'),
  },
};
