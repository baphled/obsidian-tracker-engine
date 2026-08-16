// @ts-check
/**
 * NoteTemplates — registry of per-tracker note body and metadata templates.
 *
 * Each template defines the title prefix, canonical tags, placeholder fields,
 * structural fields, time field name, and body markdown for a tracker type.
 * The EntryWriter consults `getTemplate(fileClassName, tag)` to inject
 * canonical metadata and render the appropriate body.
 *
 * The TEMPLATES registry is generated declaratively from the generic
 * shipping defaults in DEFAULT_SETTINGS.trackerConfigs via buildTemplates.
 * Hardcoded templates have been removed.  Personal tracker definitions are
 * NOT imported here — user configs live in the plugin's persisted settings
 * and flow through the trackerConfigs parameter.
 *
 * British English throughout.
 *
 * @module plugin/capture/NoteTemplates
 */

import { buildTemplates, buildBody } from './TemplateBuilder.js';
import { DEFAULT_SETTINGS } from '../settings.js';
import * as BodySnippets from './BodySnippets.js';

const genericBody = BodySnippets.get('generic');

/**
 * Groups whose entries represent health-related trackers.  Entries in these
 * groups receive the "resources/health" resource tag in addition to their
 * topic tag.  Substance logs are included because they are consumed as part
 * of health tracking even though their group key is "substances".
 *
 * @type {Set<string>}
 */
const HEALTH_GROUPS = new Set(['substances', 'health-vitals', 'neurodivergent', 'observations']);

/**
 * Memoised generic templates so repeated lookups for the same
 * fileClassName/tag/configs identity return the same template object,
 * mirroring the registry lookup contract.
 * @type {Map<string, NoteTemplate>}
 */
const GENERIC_TEMPLATES = new Map();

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
 * Registry of all tracker NoteTemplates, generated declaratively from the
 * shipping generic defaults via buildTemplates.
 * @type {Object<string, NoteTemplate>}
 */
const TEMPLATES = buildTemplates(DEFAULT_SETTINGS.trackerConfigs);

/**
 * Get the note template for a tracker type.
 * Falls back to a generic template built from trackerConfigs when the
 * fileClassName is not in the registry.
 *
 * @param {string} fileClassName - e.g. "Cannabis Dose Log"
 * @param {string} [tag] - tracker tag (e.g. "type/cannabis-dose-log" or with leading hash)
 * @param {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string, fileClassName?:string, topicTag?:string, timeField?:string|null, placeholderFields?:string[], fallbackFields?:Array, formDefaults?:Object, formVisibility?:Object, formSmartDefaults?:Function|string, filenameMode?:string, bodySnippet?:string, group?:string}>} [trackerConfigs] — optional tracker configs from plugin settings
 * @returns {NoteTemplate}
 */
export function getTemplate(fileClassName, tag, trackerConfigs) {
  const exact = TEMPLATES[fileClassName];
  if (exact) return exact;

  const stripped = fileClassName.replace(/^[^\w]+\s*/, '');
  const alias = TEMPLATES[stripped] || TEMPLATES[fileClassName.replace(/^[🧩🍞💪🍷☕📦🚬📓💊💧🌿💤🌞🌙🔋📊🔥🌱🧠🧹💼]+\s*/, '')];
  if (alias) return alias;

  return genericTemplate(fileClassName, tag, trackerConfigs);
}

/**
 * Build a generic fallback template from a trackerConfigs entry when the
 * fileClassName has no registered template, honouring the extended schema
 * fields (timeField, placeholderFields, fallbackFields, formConfig).
 *
 * @param {string} fileClassName
 * @param {string} [tag]
 * @param {Object<string, Object>} [trackerConfigs]
 * @returns {NoteTemplate}
 */
function genericTemplate(fileClassName, tag, trackerConfigs) {
  const t = normaliseTag(tag);
  const configs = trackerConfigs || {};
  const cfg = t ? configs[t] : null;

  // A lookup by the config's canonical name adopts its extended schema
  // (body snippet, time field, deferred fields, form config); a lookup by
  // any other name stays generic apart from the icon+label title prefix.
  const canonical = !!cfg && canonicalName(cfg) === fileClassName.replace(/^[^\p{L}\p{N}]+/u, '').trim();

  // Reuse the built template for the same tag+name whenever the same
  // configs map is passed again (settings are stable between calls).
  const memoKey = cfg ? `${t}::${fileClassName}` : null;
  const memo = memoKey ? GENERIC_TEMPLATES.get(memoKey) : null;
  if (memo && memo.configs === configs) return memo.template;

  const template = {
    titlePrefix: genericTitlePrefix(fileClassName, t, trackerConfigs),
    tags: genericTags(t, cfg),
    placeholderFields: canonical && cfg.placeholderFields ? [...cfg.placeholderFields] : [],
    structuralFields: [],
    timeField: canonical && Object.prototype.hasOwnProperty.call(cfg, 'timeField')
      ? cfg.timeField
      : 'consumed_time',
    body: canonical ? buildBody(cfg.bodySnippet) : genericBody,
  };
  if (canonical && cfg.filenameMode) template.filenameMode = cfg.filenameMode;
  if (canonical && cfg.fallbackFields) template.fallbackFields = cfg.fallbackFields;
  if (canonical) {
    const formConfig = buildFormConfig(cfg);
    if (formConfig) template.formConfig = formConfig;
  }
  if (memoKey) GENERIC_TEMPLATES.set(memoKey, { configs, template });
  return template;
}

/**
 * Assemble a formConfig object from the extended config fields, or return
 * undefined when no form-related fields are present.  Mirrors the private
 * helper of the same name in TemplateBuilder.js.
 *
 * @param {Object} cfg
 * @returns {Object|undefined}
 */
function buildFormConfig(cfg) {
  if (!cfg) return undefined;
  const { formDefaults, formVisibility, formSmartDefaults, formConfig } = cfg;
  const source = formConfig || { defaults: formDefaults, visibility: formVisibility, smartDefaults: formSmartDefaults };
  const { defaults, visibility, smartDefaults } = source;
  if (!defaults && !visibility && !smartDefaults) return undefined;
  const built = {};
  if (defaults) built.defaults = defaults;
  if (visibility) built.visibility = visibility;
  if (smartDefaults) built.smartDefaults = smartDefaults;
  return built;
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
 * Prefers the config's fileClassName (which carries the display icon) over
 * the synthesised "icon label" form so both resolve identically.
 * @param {string} fileClassName
 * @param {string} [tag]
 * @param {Object<string, Object>} [trackerConfigs] — optional tracker configs from plugin settings
 * @returns {string}
 */
function genericTitlePrefix(fileClassName, tag, trackerConfigs) {
  const t = normaliseTag(tag);
  const configs = trackerConfigs || {};
  const cfg = t ? configs[t] : null;
  if (cfg) {
    const isCanonical = canonicalName(cfg) === fileClassName.replace(/^[^\p{L}\p{N}]+/u, '').trim();
    if (isCanonical) return cfg.fileClassName || `${cfg.icon} ${cfg.label}`.trim();
    return `${cfg.icon} ${cfg.label}`.trim();
  }
  return fileClassName;
}

/**
 * The config's template lookup key: its fileClassName with any leading
 * icon/emoji prefix stripped.  Mirrors templateKey in TemplateBuilder.js.
 * @param {Object} cfg
 * @returns {string}
 */
function canonicalName(cfg) {
  const raw = cfg.fileClassName || `${cfg.icon || ''} ${cfg.label}`.trim();
  return raw.replace(/^[^\p{L}\p{N}]+/u, '').trim() || raw;
}

/**
 * Derive canonical tags for a generic tracker.
 * @param {string} [tag]
 * @param {Object} [cfg] — the trackerConfigs entry for the tag, when known
 * @returns {string[]}
 */
function genericTags(tag, cfg) {
  const t = normaliseTag(tag);
  if (!t) return ['type/tracker'];
  const tags = [t, 'type/tracker'];
  // The resources/health tag rides along with the topic tag, matching the
  // registry builder's semantics (health resource tagging is topical).
  if (cfg?.topicTag) {
    tags.push(cfg.topicTag);
    if (HEALTH_GROUPS.has(cfg.group)) tags.push('resources/health');
  }
  return tags;
}

export { TEMPLATES };
