export const CANNABIS_TRACKER_FILE_CLASS = 'Cannabis Dose Log';

export const CANNABIS_TRACKER_DISPLAY_FILE_CLASS = '🌿 Cannabis Dose Log';

export const CANNABIS_TRACKER_TAG = 'type/cannabis-dose-log';

const CANNABIS_TEMPLATE_TAGS = Object.freeze([
  CANNABIS_TRACKER_TAG,
  'type/tracker',
  'topic/cannabis',
  'resources/health',
]);

const CANNABIS_PLACEHOLDER_FIELDS = Object.freeze([]);

const CANNABIS_STRUCTURAL_FIELDS = Object.freeze([]);

const CANNABIS_STATIC_FORM_DEFAULTS = Object.freeze({ route: 'flower' });

const CANNABIS_FALLBACK_FIELDS = Object.freeze([
  { name: 'product', label: 'Product', type: 'Select', options: [] },
  { name: 'device', label: 'Device', type: 'Select', options: [] },
  { name: 'route', label: 'Route', type: 'Select', options: [] },
  { name: 'amount_g', label: 'Amount (g)', type: 'Number', range: { min: 0, max: 5, step: 0.01 } },
  { name: 'amount_ml', label: 'Amount (ml)', type: 'Number', range: { min: 0, max: 1000, step: 0.1 } },
  { name: 'temp', label: 'Temperature', type: 'Input' },
]);

const CANNABIS_BASE = Object.freeze({
  tag: CANNABIS_TRACKER_TAG,
  label: 'Cannabis',
  icon: '🌿',
  folder: '1. Projects/Personal Development/Trackers/Health/Cannabis Dose',
  required: Object.freeze([]),
  active: true,
  template: '',
  group: 'substances',
});

export const CANNABIS_TRACKER = Object.freeze({
  ...CANNABIS_BASE,
  fileClassName: CANNABIS_TRACKER_FILE_CLASS,
  displayFileClassName: CANNABIS_TRACKER_DISPLAY_FILE_CLASS,
  titlePrefix: CANNABIS_TRACKER_DISPLAY_FILE_CLASS,
  templateTags: CANNABIS_TEMPLATE_TAGS,
  timeField: 'dose_time',
  placeholderFields: CANNABIS_PLACEHOLDER_FIELDS,
  structuralFields: CANNABIS_STRUCTURAL_FIELDS,
  staticFormDefaults: CANNABIS_STATIC_FORM_DEFAULTS,
  fallbackFields: CANNABIS_FALLBACK_FIELDS,
});

export const CANNABIS_TRACKER_SETTINGS = Object.freeze({
  label: CANNABIS_TRACKER.label,
  icon: CANNABIS_TRACKER.icon,
  folder: CANNABIS_TRACKER.folder,
  required: CANNABIS_TRACKER.required,
  active: CANNABIS_TRACKER.active,
  template: CANNABIS_TRACKER.template,
  group: CANNABIS_TRACKER.group,
  fileClassName: CANNABIS_TRACKER.displayFileClassName,
});

export const CANNABIS_TRACKER_NOTE_TEMPLATE = Object.freeze({
  titlePrefix: CANNABIS_TRACKER.titlePrefix,
  tags: CANNABIS_TRACKER.templateTags,
  placeholderFields: CANNABIS_TRACKER.placeholderFields,
  structuralFields: CANNABIS_TRACKER.structuralFields,
  timeField: CANNABIS_TRACKER.timeField,
  fallbackFields: CANNABIS_TRACKER.fallbackFields,
  formConfig: Object.freeze({
    defaults: CANNABIS_TRACKER.staticFormDefaults,
  }),
});

export function isCannabisDoseLogTag(tag) {
  return String(tag ?? '').replace(/^#/, '') === CANNABIS_TRACKER_TAG;
}

export function isCannabisDoseLogFileClassName(fileClassName) {
  return String(fileClassName ?? '').replace(/^[^\p{L}\p{N}]+\s*/u, '').trim() === CANNABIS_TRACKER_FILE_CLASS;
}
