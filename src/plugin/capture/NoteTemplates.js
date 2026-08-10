// @ts-check
/**
 * NoteTemplates — registry of per-tracker note body and metadata templates.
 *
 * Each template defines the title prefix, canonical tags, placeholder fields,
 * structural fields, time field name, and body markdown for a tracker type.
 * The EntryWriter consults `getTemplate(fileClassName, tag)` to inject
 * canonical metadata and render the appropriate body.
 *
 * The TEMPLATES registry is generated declaratively from trackerConfigs via
 * buildTemplates (TemplateBuilder). Hardcoded templates have been removed.
 *
 * British English throughout.
 *
 * @module plugin/capture/NoteTemplates
 */

import { buildTemplates } from './TemplateBuilder.js';
import { DEFAULT_SETTINGS } from '../settings.js';
import { PERSONAL_TRACKER_DEFINITIONS } from './personal-tracker-definitions.js';
import * as BodySnippets from './BodySnippets.js';

const genericBody = BodySnippets.get('generic');

/**
 * Combined tracker configs: generic shipping defaults plus the full personal
 * set.  User-saved settings always override these at runtime via mergeSettings.
 */
const ALL_TRACKER_CONFIGS = {
  ...DEFAULT_SETTINGS.trackerConfigs,
  ...PERSONAL_TRACKER_DEFINITIONS,
};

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
 * Registry of all tracker NoteTemplates, generated declaratively from
 * trackerConfigs via buildTemplates.
 * @type {Object<string, NoteTemplate>}
 */
const TEMPLATES = buildTemplates(ALL_TRACKER_CONFIGS);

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
  const exact = TEMPLATES[fileClassName];
  if (exact) return exact;

  const stripped = fileClassName.replace(/^[^\w]+\s*/, '');
  const alias = TEMPLATES[stripped] || TEMPLATES[fileClassName.replace(/^[🧩🍞💪🍷☕📦🚬📓💊💧🌿💤🌞🌙]+\s*/, '')];
  if (alias) return alias;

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
  const configs = trackerConfigs || {};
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

export { TEMPLATES };
