// @ts-check
/**
 * EntryWriter - assembles canonical frontmatter YAML and writes a tracker note.
 *
 * Filters internal store keys (cascade/visibility keys containing ':'),
 * injects canonical metadata (title, fileClass, tags, aliases, created,
 * time field, modified), preserves a specific field ordering, renders tags and
 * aliases as YAML block lists, and appends the per-tracker body template.
 *
 * Hand-rolls YAML serialisation for the limited value types needed
 * (strings, numbers, booleans, arrays, null). Quotes strings containing
 * YAML-special characters. No external dependencies.
 *
 * British English throughout.
 *
 * @module plugin/capture/EntryWriter
 */

import { getTemplate } from './NoteTemplates.js';

/**
 * Characters that require quoting in YAML scalar values.
 * Matches: colon, hash, brackets, braces.
 */
const YAML_SPECIAL_CHARS = /[:#{}\[\]]/;

/**
 * ISO 8601 timestamp pattern (YYYY-MM-DDTHH:mm[:ss]). These render unquoted
 * because YAML natively supports the timestamp scalar type.
 */
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

/**
 * Keys reserved for canonical metadata - never inherited from the user
 * snapshot. Time field variants are included so tracker-specific time fields
 * never leak through as user-captured fields.
 */
const RESERVED_KEYS = new Set([
  'title', 'fileClass', 'tags', 'aliases', 'created', 'modified', 'date',
  'dose_time', 'consumed_time', 'exercise_time', 'observed_time', 'check_time', 'tag',
]);

/**
 * Pad a number to two digits.
 *
 * @param {number} n
 * @returns {string}
 */
function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Format a Date as `YYYY-MM-DD HHmm` (local time).
 *
 * @param {Date} date
 * @returns {string}
 */
function formatTimestamp(date) {
  return (
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ` +
    `${pad2(date.getHours())}${pad2(date.getMinutes())}`
  );
}

/**
 * Format a Date as `YYYY-MM-DD` (local time).
 *
 * @param {Date} date
 * @returns {string}
 */
function formatDate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Format a Date as ISO `YYYY-MM-DDTHH:mm` (local time, no seconds/timezone).
 *
 * @param {Date} date
 * @returns {string}
 */
function formatISO(date) {
  return (
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  );
}

/**
 * Format a Date as `HH:mm` (local time).
 *
 * @param {Date} date
 * @returns {string}
 */
function formatTime(date) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/**
 * Combine the date portion of one Date with the time portion of a "HH:mm" string.
 *
 * Returns a new Date whose year/month/day come from `date` and whose
 * hours/minutes come from `timeStr`. Used so the entry's filename and
 * `created` timestamp reflect the time the user selected in the time field,
 * not the moment they clicked submit.
 *
 * @param {Date} date - source of year/month/day
 * @param {string} timeStr - "HH:mm" (24-hour)
 * @returns {Date}
 */
function combineDateAndTime(date, timeStr) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr);
  if (!match) return date;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const result = new Date(date);
  result.setHours(hours, minutes, 0, 0);
  return result;
}

/**
 * Serialise a single YAML scalar value.
 *
 * Empty strings render as bare empty (matching the canonical template).
 * ISO timestamps render unquoted (YAML native timestamp type). Strings with
 * YAML-special characters are double-quoted.
 *
 * @param {*} value
 * @returns {string}
 */
function serialiseScalar(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return `[${value.map(serialiseArrayItem).join(', ')}]`;
  const str = String(value);
  if (str === '') return '';
  if (ISO_TIMESTAMP.test(str)) return str;
  if (YAML_SPECIAL_CHARS.test(str) || /^\s|\s$/.test(str)) {
    return `"${str.replace(/"/g, '\\"')}"`;
  }
  return str;
}

/**
 * Serialise an inline array item (flow sequence). Strings with spaces or
 * YAML-special characters are quoted.
 *
 * @param {*} value
 * @returns {string}
 */
function serialiseArrayItem(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  const str = String(value);
  if (str === '') return '""';
  if (YAML_SPECIAL_CHARS.test(str) || /\s/.test(str)) {
    return `"${str.replace(/"/g, '\\"')}"`;
  }
  return str;
}

/**
 * Serialise a block-list array item. In YAML block sequences, spaces are
 * fine unquoted. Only quote when the value would be misparsed (colon-space
 * mapping indicator, leading special character, or empty).
 *
 * @param {*} value
 * @returns {string}
 */
function serialiseBlockItem(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  const str = String(value);
  if (str === '') return '""';
  if (/:\s/.test(str) || /^[-?:#\[\]{}'"&*!|>%@`~]/.test(str)) {
    return `"${str.replace(/"/g, '\\"')}"`;
  }
  return str;
}

/**
 * Filter out internal store keys. Any key containing a colon is a cascade
 * or visibility key (e.g. `pax_mode:visible`, `temp:options`) that must not
 * leak into the YAML frontmatter.
 *
 * @param {Object<string, any>} snapshot
 * @returns {Object<string, any>}
 */
function filterInternalKeys(snapshot) {
  const result = {};
  for (const [key, value] of Object.entries(snapshot)) {
    if (key.includes(':')) continue;
    result[key] = value;
  }
  return result;
}

/**
 * Derive placeholder field names from the FileClassReader schema.
 * Returns schema field names that are not already written or structural.
 *
 * @param {Object} reader - FileClassReader instance
 * @param {string} fileClassName
 * @param {Set<string>} skipKeys - keys already written or structural
 * @returns {string[]}
 */
function derivePlaceholders(reader, fileClassName, skipKeys) {
  if (!reader || typeof reader.fields !== 'function') return [];
  const fields = reader.fields(fileClassName);
  if (!fields || typeof fields !== 'object') return [];
  return Object.keys(fields).filter((name) => !skipKeys.has(name));
}

export class EntryWriter {
  /**
   * @param {Object} [opts]
   * @param {Object} [opts.fsAdapter] - FileSystemAdapter (must have `create(path, content)`)
   * @param {Object} [opts.i18n] - optional localisation adapter
   */
  constructor({ fsAdapter, i18n } = {}) {
    /** @private @type {Object} */
    this._fs = fsAdapter;
    /** @private @type {Object|null} */
    this._i18n = i18n || null;
  }

  /**
   * Serialise frontmatter YAML. The `tags` and `aliases` keys render as YAML
   * block lists (indented `- ` items) when their values are arrays; all other
   * keys use inline scalar serialisation.
   *
   * @param {Object<string, any>} frontmatter - ordered key/value map
   * @returns {string}
   */
  _serialiseFrontmatter(frontmatter) {
    const lines = [];
    for (const [key, value] of Object.entries(frontmatter)) {
      if ((key === 'tags' || key === 'aliases') && Array.isArray(value)) {
        if (value.length === 0) {
          lines.push(`${key}: []`);
        } else {
          lines.push(`${key}:`);
          for (const item of value) {
            lines.push(`  - ${serialiseBlockItem(item)}`);
          }
        }
      } else {
        lines.push(`${key}: ${serialiseScalar(value)}`);
      }
    }
    return lines.join('\n');
  }

  /**
   * Resolve the filename for a new entry.
   *
   * @param {string} titlePrefix
   * @param {string} suffix
   * @returns {string}
   */
  _filename(titlePrefix, suffix) {
    return `${titlePrefix} - ${suffix}.md`;
  }

  /**
   * Resolve the title/alias/filename suffix from template policy.
   *
   * @param {Object} template
   * @param {Date} effectiveNow
   * @returns {string}
   * @private
   */
  _titleSuffix(template, effectiveNow) {
    return template.filenameMode === 'date'
      ? formatDate(effectiveNow)
      : formatTimestamp(effectiveNow);
  }

  /**
   * Build the ordered frontmatter map from canonical fields, user snapshot,
   * placeholders, and structural fields.
   *
   * Ordering:
   *   1. title          2. fileClass
   *   3. tags           4. aliases
    *   5. created        6. time field (if defined by the template)
   *   7. user-captured fields (excluding reserved/structural)
   *   8. empty placeholder fields
   *   9. structural fields (from snapshot or empty)
   *  10. modified
   *
   * @param {Object} params
   * @param {string} params.title
   * @param {string} params.fileClassName
   * @param {Object} params.template - note template descriptor
   * @param {string} params.isoNow - ISO timestamp
    * @param {string} params.timeValue - HH:mm
   * @param {Object<string, any>} params.userFields - filtered user snapshot
   * @param {string[]} params.placeholders - placeholder field names
   * @returns {Object<string, any>}
   * @private
   */
  _buildOrderedFrontmatter({ title, fileClassName, template, isoNow, timeValue, userFields, placeholders }) {
    const ordered = {};

    // 1-2. Title and fileClass
    ordered.title = title;
    ordered.fileClass = fileClassName;

    // 3-4. Tags and aliases (rendered as block lists)
    ordered.tags = template.tags;
    ordered.aliases = [title];

    // 5-6. Created and time field (per-tracker, skipped when null)
    ordered.created = isoNow;
    if (template.timeField) {
      // Blank-string values count as absent (defect D3): auto-derive from creation time.
      const explicit = userFields[template.timeField];
      ordered[template.timeField] = explicit !== undefined && String(explicit) !== ''
        ? explicit
        : timeValue;
    }

    // Track what we've written so placeholders don't duplicate
    const writtenKeys = new Set(Object.keys(ordered));

    // 7. User-captured fields (excluding reserved and structural)
    const structural = new Set(template.structuralFields);
    for (const [key, value] of Object.entries(userFields)) {
      if (RESERVED_KEYS.has(key)) continue;
      if (structural.has(key)) continue;
      ordered[key] = value;
      writtenKeys.add(key);
    }

    // 8. Placeholder fields (not already written, not structural)
    for (const field of placeholders) {
      if (writtenKeys.has(field)) continue;
      if (structural.has(field)) continue;
      ordered[field] = '';
      writtenKeys.add(field);
    }

    // 9. Structural fields (from snapshot or empty, in fixed order)
    for (const field of template.structuralFields) {
      ordered[field] = userFields[field] !== undefined ? userFields[field] : '';
    }

    // 10. Modified (same as created for new notes)
    ordered.modified = isoNow;

    return ordered;
  }

  /**
   * Write a new tracker note to the vault.
   *
   * Filters internal store keys, injects canonical metadata (title, fileClass,
   * tags, aliases, created, dose_time, modified), preserves field ordering,
   * renders tags/aliases as YAML block lists, and appends the per-tracker
   * body template.
   *
   * @param {Object} params
   * @param {string} params.fileClassName - e.g. "Cannabis Dose Log"
   * @param {string} [params.tag] - tracker tag (used to select the template)
   * @param {string} params.folder - destination folder
   * @param {Object<string, any>} params.frontmatter - user snapshot (store.snapshot())
   * @param {string} [params.body] - explicit body override (skips template body)
   * @param {Object} [params.fileClassReader] - for deriving placeholder fields from schema
   * @param {Object<string, {label:string, icon:string, folder:string, required:string[], active:boolean, template:string}>} [params.trackerConfigs] — optional tracker configs from plugin settings
   * @param {Date} [params.now] - injected timestamp (for deterministic testing)
   * @returns {Promise<{ path: string, file: any }>}
   */
  async write({ fileClassName, tag, folder, frontmatter, body, fileClassReader, trackerConfigs, now = new Date() }) {
    // 1. Filter internal keys (cascade/visibility keys containing ':')
    const userFields = filterInternalKeys(frontmatter || {});

    // 2. Get the per-tracker template
    const template = getTemplate(fileClassName, tag, trackerConfigs);

    // 3. Build canonical timestamps and title
    //    If the user selected a time in the time field, use that time
    //    (combined with today's date) for the filename, created, and title,
    //    so the entry reflects when the event happened, not when the form
    //    was submitted.
    const userTime = template.timeField && userFields[template.timeField]
      ? String(userFields[template.timeField])
      : null;
    let effectiveNow = userTime ? combineDateAndTime(now, userTime) : now;

    const dateStr = userFields.date && typeof userFields.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(userFields.date)
      ? userFields.date
      : null;
    if (dateStr) {
      const parsed = new Date(dateStr + 'T00:00:00');
      if (!isNaN(parsed.getTime())) {
        effectiveNow = new Date(parsed);
        effectiveNow.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
      }
    }
    const titleSuffix = this._titleSuffix(template, effectiveNow);
    const isoNow = formatISO(effectiveNow);
    const timeValue = userTime || formatTime(now);
    const title = `${template.titlePrefix} - ${titleSuffix}`;

    // 4. Derive placeholders: from reader schema when available, else template fallback
    const structural = new Set(template.structuralFields);
    const skipKeys = new Set([...Object.keys(userFields), ...structural, ...RESERVED_KEYS]);
    const placeholders = fileClassReader
      ? derivePlaceholders(fileClassReader, fileClassName, skipKeys)
      : template.placeholderFields;

    // 5. Build ordered frontmatter
    const ordered = this._buildOrderedFrontmatter({
      title,
      fileClassName,
      template,
      isoNow,
      timeValue,
      userFields,
      placeholders,
    });

    // 6. Serialise YAML
    const yamlLines = this._serialiseFrontmatter(ordered);

    // 7. Body: explicit override wins, otherwise use the template body
    const bodyContent = body !== undefined ? body : template.body(title);

    const content = `---\n${yamlLines}\n---\n${bodyContent}`;

    // 8. Write file
    const filename = this._filename(template.titlePrefix, titleSuffix);
    const path = folder ? `${folder}/${filename}` : filename;

    const file = await this._fs.create(path, content);
    return { path, file };
  }
}
