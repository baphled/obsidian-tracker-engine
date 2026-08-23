// @ts-check
/**
 * BodySnippets — named registry of body markdown generators for tracker notes.
 *
 * Each snippet is a function `(title, opts?) => string` that produces the
 * markdown body for a tracker note. Snippets are registered by name so that
 * trackerConfigs can reference them declaratively via the `bodySnippet` field.
 *
 * Pre-registered snippets:
 *   - observations  — standard body with an Observations section
 *   - sleep         — sleep body with safety-signals callout
 *   - cannabis      — cannabis body with edit-raw callout
 *   - detail        — body with a single detail heading (Observation Log)
 *   - generic       — minimal body using the plugin composable renderer
 *
 * British English throughout.
 *
 * @module plugin/capture/BodySnippets
 */

/** @type {Map<string, (title: string, opts?: Object) => string>} */
const _snippets = new Map();

/**
 * Register a body snippet function by name.
 *
 * @param {string} name — snippet key (e.g. "observations")
 * @param {(title: string, opts?: Object) => string} fn — body generator
 * @returns {void}
 */
export function register(name, fn) {
  if (typeof name !== 'string' || name.length === 0) {
    throw new Error('BodySnippets.register: name must be a non-empty string');
  }
  if (typeof fn !== 'function') {
    throw new Error(`BodySnippets.register: fn must be a function for "${name}"`);
  }
  _snippets.set(name, fn);
}

/**
 * Retrieve a registered body snippet by name.
 *
 * @param {string} name — snippet key
 * @returns {(title: string, opts?: Object) => string}
 * @throws {Error} when the snippet is not registered
 */
export function get(name) {
  const fn = _snippets.get(name);
  if (!fn) {
    throw new Error(`BodySnippets: unknown snippet "${name}". Registered: ${list().join(', ')}`);
  }
  return fn;
}

/**
 * Return all registered snippet names.
 *
 * @returns {string[]}
 */
export function list() {
  return Array.from(_snippets.keys()).sort();
}

/**
 * Check whether a snippet is registered.
 *
 * @param {string} name
 * @returns {boolean}
 */
export function has(name) {
  return _snippets.has(name);
}

// ─── Pre-registered snippets ──────────────────────────────────────────────

/**
 * Standard body with an Observations section (used by most trackers).
 *
 * @param {string} title
 * @returns {string}
 */
function observationsBody(title) {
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
 * Body with a single detail heading (Observation Log uses this).
 *
 * @param {string} title
 * @param {Object} [opts]
 * @param {string} [opts.detailHeading='📝 Detail']
 * @param {string} [opts.detailText]
 * @returns {string}
 */
function detailBody(title, opts) {
  const heading = opts?.detailHeading || '📝 Detail';
  const text = opts?.detailText || '_Free-write — the full observation. What you noticed, why it stood out, what (if anything) it links to._';
  return [
    `# ${title}`,
    '',
    '```dataviewjs',
    'app.plugins.plugins["tracker-engine"].renderView(dv);',
    '```',
    '',
    `## ${heading}`,
    '',
    text,
  ].join('\n');
}

/**
 * Cannabis Dose Log body with edit-raw callout.
 *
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
 * Sleep body with safety-signals callout.
 *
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
 * Generic body using the plugin composable renderer.
 *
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

register('observations', observationsBody);
register('detail', detailBody);
register('cannabis', cannabisBody);
register('sleep', sleepBody);
register('generic', genericBody);
