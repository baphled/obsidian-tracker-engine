// @ts-check
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PhaseChecklistWidget } from '../../src/widgets/PhaseChecklistWidget.js';
import { createTestI18n } from '../helpers/i18n.js';

// ─── Mock factories ────────────────────────────────────────────────────────

/**
 * @param {Object<string,Array<Object>>} [pagesByTag]
 * @returns {Object}
 */
function makeQueries(pagesByTag = {}) {
  return {
    safePagesByTag: vi.fn((tagExpr) => {
      const key = typeof tagExpr === 'string' ? tagExpr.replace(/^#/, '') : '';
      return pagesByTag[key] || [];
    }),
  };
}

/**
 * @param {Object} [overrides]
 * @param {string} [overrides.today]
 * @param {Function} [overrides.pageDateISO]
 * @returns {Object}
 */
function makeDates(overrides = {}) {
  const { today, pageDateISO } = overrides;
  return {
    todayISO: vi.fn(() => today || '2026-06-21'),
    pageDateISO: pageDateISO || vi.fn((p) => {
      const filePath = /** @type {any} */ (p).file?.path || '';
      // Extract ISO date from path like "tracker/2026-06-20.md"
      const match = filePath.match(/(\d{4}-\d{2}-\d{2})/);
      return match ? match[1] : '2026-06-21';
    }),
    daysAgoISO: vi.fn((n) => {
      const d = new Date('2026-06-21');
      d.setDate(d.getDate() - n);
      return d.toISOString().slice(0, 10);
    }),
  };
}

/**
 * @returns {Object}
 */
function makeModals() {
  return {
    askNumber: vi.fn(() => Promise.resolve(null)),
    pickFrom: vi.fn(() => Promise.resolve(null)),
    askText: vi.fn(() => Promise.resolve(null)),
  };
}

function makeFileClassReader(manifest = {}) {
  return {
    tracker: vi.fn(() => manifest),
  };
}

/**
 * @returns {Object}
 */
function makeObsAdapter() {
  return {
    notify: vi.fn(),
    vault: {
      getAbstractFileByPath: vi.fn(() => null),
    },
    templater: {
      create_new_note_from_template: vi.fn(() => Promise.resolve({ path: 'New Note.md' })),
    },
    commands: {
      executeCommandById: vi.fn(),
    },
  };
}

/**
 * @param {Object<string,string>} [files] - path to frontmatter content
 * @returns {Object}
 */
function makeFsAdapter(files = {}) {
  const store = { ...files };
  return {
    /** Exposed for test assertions on stored file content. */
    _store: store,
    processFrontMatter: vi.fn(async (file, mutator) => {
      const path = /** @type {any} */ (file).path || '';
      let content = store[path] || '---\nkey: value\n---\n';
      const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
      let fm = {};
      if (fmMatch) {
        for (const line of fmMatch[1].split('\n')) {
          const idx = line.indexOf(':');
          if (idx > 0) {
            const k = line.slice(0, idx).trim();
            /** @type {any} */
            let v = line.slice(idx + 1).trim();
            if (v === 'true') v = true;
            else if (v === 'false') v = false;
            else if (/^\d+(\.\d+)?$/.test(v)) v = Number(v);
            else if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
            fm[k] = v;
          }
        }
      }
      mutator(fm);
      const newFm = Object.entries(fm)
        .map(([k, v]) => {
          if (typeof v === 'boolean') return `${k}: ${v}`;
          if (typeof v === 'number') return `${k}: ${v}`;
          return `${k}: ${v}`;
        })
        .join('\n');
      const body = fmMatch ? content.slice(fmMatch[0].length) : content;
      store[path] = `---\n${newFm}\n---${body}`;
      return true;
    }),
  };
}

/**
 * Create a minimal page-like object for Dataview.
 *
 * @param {string} path
 * @param {string} isoDate
 * @param {Object} [fields] - frontmatter field values
 * @returns {Object}
 */
function makePage(path, isoDate, fields = {}) {
  const name = path.split('/').pop() || 'note.md';
  return {
    file: { path, name },
    created: isoDate,
    ...fields,
  };
}

// ─── Tests ─────────────────────────────────────────────────────────────────

describe('PhaseChecklistWidget', () => {
  /** @type {HTMLDivElement} */
  let container;
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;

  beforeEach(() => {
    container = document.createElement('div');
    i18n = createTestI18n();
  });

  afterEach(() => {
    Reflect.deleteProperty(window, 'TrackerEngine');
  });

  describe('construction', () => {
    it('throws when constructed without i18n', () => {
      expect(() => new PhaseChecklistWidget({})).toThrow(/i18n/);
    });

    it('throws without queries', () => {
      expect(() => new PhaseChecklistWidget({ i18n })).toThrow(/queries/);
    });

    it('throws without dates', () => {
      expect(() => new PhaseChecklistWidget({ i18n, queries: makeQueries() })).toThrow(/dates/);
    });

    it('constructs with minimum dependencies', () => {
      const widget = new PhaseChecklistWidget({ i18n, queries: makeQueries(), dates: makeDates() });
      expect(widget).toBeInstanceOf(PhaseChecklistWidget);
    });

    it('constructs with all dependencies', () => {
      const widget = new PhaseChecklistWidget({
        i18n,
        queries: makeQueries(),
        dates: makeDates(),
        modals: makeModals(),
        obsAdapter: makeObsAdapter(),
        fsAdapter: makeFsAdapter(),
      });
      expect(widget).toBeInstanceOf(PhaseChecklistWidget);
    });
  });

  describe('phase filtering', () => {
    it('renders sleep and morning sections for morning phaseOverride', () => {
      const widget = new PhaseChecklistWidget({ i18n, queries: makeQueries(), dates: makeDates() });
      widget.render({}, container, { phaseOverride: 'morning' });

      expect(container.textContent).toContain("Today's Routines");
      expect(container.textContent).toContain('Last Night');
      expect(container.textContent).toContain('Morning Routine');
      expect(container.textContent).not.toContain('Wind-Down');
    });

    it('renders only wind-down for evening phaseOverride', () => {
      const widget = new PhaseChecklistWidget({ i18n, queries: makeQueries(), dates: makeDates() });
      widget.render({}, container, { phaseOverride: 'evening' });

      expect(container.textContent).toContain("Today's Routines");
      expect(container.textContent).not.toContain('Last Night');
      expect(container.textContent).not.toContain('Morning Routine');
      expect(container.textContent).toContain('Wind-Down');
    });

    it('renders no sections for off phaseOverride', () => {
      const widget = new PhaseChecklistWidget({ i18n, queries: makeQueries(), dates: makeDates() });
      widget.render({}, container, { phaseOverride: 'off' });

      expect(container.textContent).toContain("Today's Routines");
      expect(container.textContent).not.toContain('Last Night');
      expect(container.textContent).not.toContain('Morning Routine');
      expect(container.textContent).not.toContain('Wind-Down');
      expect(container.querySelectorAll('button')).toHaveLength(0);
    });

    it('renders all sections with no phaseOverride at all', () => {
      const widget = new PhaseChecklistWidget({ i18n, queries: makeQueries(), dates: makeDates() });
      widget.render({}, container);
      expect(container.textContent).toContain('Last Night');
      expect(container.textContent).toContain('Morning Routine');
      expect(container.textContent).toContain('Wind-Down');
    });
  });

  describe('all sections', () => {
    it('renders sleep, morning routine, and wind-down sections', () => {
      const widget = new PhaseChecklistWidget({ i18n, queries: makeQueries(), dates: makeDates() });
      widget.render({}, container);
      expect(container.textContent).toContain("Today's Routines");
      expect(container.textContent).toContain('Last Night');
      expect(container.textContent).toContain('Morning Routine');
      expect(container.textContent).toContain('Wind-Down');
    });

    it('renders create buttons and backfill buttons when no entries exist', async () => {
      const obs = makeObsAdapter();
      obs.vault.getAbstractFileByPath = vi.fn((path) => path ? { path, name: path.split('/').pop() } : null);
      const widget = new PhaseChecklistWidget({
        i18n,
        queries: makeQueries(),
        dates: makeDates(),
        modals: makeModals(),
        obsAdapter: obs,
        fsAdapter: makeFsAdapter(),
      });
      widget.render({}, container);

      await new Promise((r) => setTimeout(r, 0));
      expect(obs.templater.create_new_note_from_template).not.toHaveBeenCalled();

      const buttons = container.querySelectorAll('button');
      expect(buttons.length).toBe(6);
      expect(buttons[0].textContent).toContain('Daily Sleep Tracker');
      expect(buttons[1].textContent).toBe('Create');
      expect(buttons[2].textContent).toContain('Morning Routine');
      expect(buttons[3].textContent).toBe('Create');
      expect(buttons[4].textContent).toContain('Wind-Down Routine');
      expect(buttons[5].textContent).toBe('Create');

      await new Promise((r) => setTimeout(r, 0));
    });

    it('opens the plugin modal from the create button for missing entries', async () => {
      const openEntryModal = vi.fn();
      Reflect.set(window, 'TrackerEngine', { plugin: { openEntryModal } });
      const obs = makeObsAdapter();
      obs.vault.getAbstractFileByPath = vi.fn((path) => path ? { path, name: path.split('/').pop() } : null);

      const widget = new PhaseChecklistWidget({
        i18n,
        queries: makeQueries(),
        dates: makeDates(),
        modals: makeModals(),
        obsAdapter: obs,
        fsAdapter: makeFsAdapter(),
      });
      widget.render({}, container);

      expect(openEntryModal).not.toHaveBeenCalled();
      expect(obs.templater.create_new_note_from_template).not.toHaveBeenCalled();

      const buttons = container.querySelectorAll('button');
      expect(buttons.length).toBe(6);
      expect(buttons[0].textContent).toContain('Daily Sleep Tracker');
      expect(buttons[1].textContent).toBe('Create');
      expect(buttons[2].textContent).toContain('Morning Routine');
      expect(buttons[3].textContent).toBe('Create');
      expect(buttons[4].textContent).toContain('Wind-Down Routine');
      expect(buttons[5].textContent).toBe('Create');

      buttons[0].click();
      expect(openEntryModal).toHaveBeenCalledTimes(1);
      expect(openEntryModal).toHaveBeenCalledWith(
        expect.objectContaining({ fileClassName: '💤 Daily Sleep Tracker' })
      );
    });

    it('does not create missing checklist entries during repeated renders', async () => {
      const obs = makeObsAdapter();
      obs.vault.getAbstractFileByPath = vi.fn((path) => path ? { path, name: path.split('/').pop() } : null);

      const deps = {
        i18n,
        queries: makeQueries(),
        dates: makeDates(),
        modals: makeModals(),
        obsAdapter: obs,
        fsAdapter: makeFsAdapter(),
      };

      const firstWidget = new PhaseChecklistWidget(deps);
      firstWidget.render({}, document.createElement('div'));

      const secondWidget = new PhaseChecklistWidget(deps);
      secondWidget.render({}, document.createElement('div'));

      await new Promise((r) => setTimeout(r, 0));

      expect(obs.templater.create_new_note_from_template).not.toHaveBeenCalled();
      expect(obs.notify).not.toHaveBeenCalledWith(expect.stringContaining('created'));
    });

    it('shows progress text when sleep entry exists', () => {
      const sleepPage = makePage('tracker/sleep/2026-06-20.md', '2026-06-20', {
        hours_slept: 7.5,
        trouble_falling_asleep: true,
        vivid_dreams: false,
      });
      const queries = makeQueries({ 'type/sleep': [sleepPage] });
      const dates = makeDates({
        pageDateISO: vi.fn(() => '2026-06-20'),
      });
      const widget = new PhaseChecklistWidget({ i18n, queries, dates });
      widget.render({}, container, { phaseOverride: 'morning' });

      expect(container.textContent).toContain('1/12 done');
    });

    it('shows checkboxes for Boolean fields when entry exists', () => {
      const sleepPage = makePage('tracker/sleep/2026-06-20.md', '2026-06-20', {
        hours_slept: 7.5,
        trouble_falling_asleep: true,
        vivid_dreams: false,
      });
      const queries = makeQueries({ 'type/sleep': [sleepPage] });
      const dates = makeDates({
        pageDateISO: vi.fn(() => '2026-06-20'),
      });
      const widget = new PhaseChecklistWidget({ i18n, queries, dates });
      widget.render({}, container, { phaseOverride: 'morning' });

      const checkboxes = container.querySelectorAll('input[type="checkbox"]');
      expect(checkboxes.length).toBeGreaterThanOrEqual(2);
    });

    it('toggles a Boolean field via processFrontMatter on checkbox change', async () => {
      const sleepPage = makePage('tracker/sleep/2026-06-20.md', '2026-06-20', {
        hours_slept: 7.5,
        trouble_falling_asleep: false,
        vivid_dreams: false,
      });
      const queries = makeQueries({ 'type/sleep': [sleepPage] });
      const dates = makeDates({ pageDateISO: vi.fn(() => '2026-06-20') });
      const fs = makeFsAdapter();

      const widget = new PhaseChecklistWidget({ i18n, queries, dates, fsAdapter: fs });
      widget.render({}, container, { phaseOverride: 'morning' });

      // Find a checkbox and click it
      const checkbox = /** @type {HTMLInputElement} */ (container.querySelector('input[type="checkbox"]'));
      expect(checkbox).not.toBeNull();
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event('change'));

      // processFrontMatter should have been called
      expect(fs.processFrontMatter).toHaveBeenCalled();
    });

    it('renders non-Boolean fields as clickable rows when entry exists', () => {
      const sleepPage = makePage('tracker/sleep/2026-06-20.md', '2026-06-20', {
        hours_slept: 7.5,
        quality: 'restful',
      });
      const queries = makeQueries({ 'type/sleep': [sleepPage] });
      const dates = makeDates({ pageDateISO: vi.fn(() => '2026-06-20') });
      const modals = makeModals();

      const widget = new PhaseChecklistWidget({
        i18n, queries, dates, modals,
        fsAdapter: makeFsAdapter(),
      });
      widget.render({}, container, { phaseOverride: 'morning' });

      // Should show values
      expect(container.textContent).toContain('restful');
      expect(container.textContent).not.toContain('7.5');
      expect(container.querySelector('[data-field-name="hours_slept"]')).toBeNull();
    });

    it('derives hours_slept when editing bedtime via section-derivedFields', async () => {
      const sleepPage = makePage('tracker/sleep/2026-06-20.md', '2026-06-20', {
        hours_slept: 7.5,
        bedtime: '23:00',
        wake_time: '07:30',
        trouble_falling_asleep: true,
        vivid_dreams: false,
      });
      const queries = makeQueries({ 'type/sleep': [sleepPage] });
      const dates = makeDates({ pageDateISO: vi.fn(() => '2026-06-20') });
      const modals = makeModals();
      // Simulate user editing bedtime to a different value
      modals.askText = vi.fn(() => Promise.resolve('22:30'));
      const fs = makeFsAdapter({
        'tracker/sleep/2026-06-20.md':
          '---\nbedtime: 23:00\nwake_time: 07:30\nhours_slept: 7.5\ntrouble_falling_asleep: true\nvivid_dreams: false\n---\n',
      });
      const fileClassReader = makeFileClassReader({
        derivedFields: [
          { target: 'hours_slept', sources: ['bedtime', 'wake_time'], method: 'timeDifference' },
        ],
      });

      const widget = new PhaseChecklistWidget({ i18n, queries, dates, modals, fsAdapter: fs, fileClassReader });
      widget.render({}, container, { phaseOverride: 'morning' });

      // Find the bedtime row — it is rendered as a non-Boolean field
      // so the label <span> contains "Bedtime"
      const allSpans = container.querySelectorAll('span');
      const bedtimeSpan = Array.from(allSpans).find((s) => s.textContent === 'Bedtime');
      expect(bedtimeSpan).not.toBeNull();
      if (!bedtimeSpan) {
        throw new Error('Bedtime span not found');
      }

      // Click the parent row (the click listener is on the row div)
      const row = bedtimeSpan.parentElement;
      if (!row) {
        throw new Error('Bedtime row not found');
      }
      row.click();
      await new Promise((resolve) => setTimeout(resolve, 50));

      // processFrontMatter must have been called
      expect(fs.processFrontMatter).toHaveBeenCalled();
      expect(fileClassReader.tracker).toHaveBeenCalledWith('💤 Daily Sleep Tracker');

      // The stored file must contain the derived hours_slept (22:30 → 07:30 = 9.0h)
      const content = fs._store['tracker/sleep/2026-06-20.md'];
      expect(content).toContain('hours_slept');
      expect(content).toContain('9');
      // And bedtime must show the new value
      expect(content).toContain('22:30');
    });

    it('shows yesterday date for night-before sections', () => {
      const dates = makeDates();
      // Sleep entry file from yesterday
      const sleepPage = makePage('tracker/sleep/2026-06-20.md', '2026-06-20', {
        hours_slept: 7,
        trouble_falling_asleep: true,
      });
      const queries = makeQueries({ 'type/sleep': [sleepPage] });
      const pageDateISO = vi.fn((p) => {
        const path = /** @type {any} */ (p).file?.path || '';
        return path.includes('2026-06-20') ? '2026-06-20' : '2026-06-21';
      });

      const widget = new PhaseChecklistWidget({
        i18n,
        queries,
        dates: { ...dates, pageDateISO },
      });
      widget.render({}, container, { phaseOverride: 'morning' });

      // Should find sleep section with progress
      expect(container.textContent).toContain('Sleep');
      expect(container.textContent).toContain('1/12 done');
    });
  });

  describe('wind-down section', () => {
    it('renders wind-down section', () => {
      const widget = new PhaseChecklistWidget({ i18n, queries: makeQueries(), dates: makeDates() });
      widget.render({}, container);
      expect(container.textContent).toContain('Wind-Down');
    });

    it('shows backfill buttons for all sections when no entries exist', () => {
      const obs = makeObsAdapter();
      obs.vault.getAbstractFileByPath = vi.fn((path) => path ? { path, name: path.split('/').pop() } : null);
      const widget = new PhaseChecklistWidget({
        i18n, queries: makeQueries(), dates: makeDates(), obsAdapter: obs, fsAdapter: makeFsAdapter(),
      });
      widget.render({}, container);
      const buttons = container.querySelectorAll('button');
      expect(buttons.length).toBe(6);
      expect(buttons[0].textContent).toContain('Daily Sleep Tracker');
      expect(buttons[1].textContent).toBe('Create');
      expect(buttons[2].textContent).toContain('Morning Routine');
      expect(buttons[3].textContent).toBe('Create');
      expect(buttons[4].textContent).toContain('Wind-Down Routine');
      expect(buttons[5].textContent).toBe('Create');
    });

    it('shows progress and checkboxes when wind-down entry exists', () => {
      const nightPage = makePage('tracker/wind-down/2026-06-21.md', '2026-06-21', {
        light_tidy: true,
        prep_tomorrow: false,
        regulating_drink: true,
        warm_light: false,
      });
      const queries = makeQueries({ 'type/night-routine': [nightPage] });
      const dates = makeDates({ pageDateISO: vi.fn(() => '2026-06-21') });

      const widget = new PhaseChecklistWidget({ i18n, queries, dates });
      widget.render({}, container, { phaseOverride: 'evening' });

      // 2/14 Boolean fields done
      expect(container.textContent).toContain('2/14 done');
      const checkboxes = container.querySelectorAll('input[type="checkbox"]');
      expect(checkboxes.length).toBe(14);
    });
  });

  describe('error handling', () => {
    it('reverts checkbox on toggle when no fsAdapter is provided', () => {
      const sleepPage = makePage('tracker/sleep/2026-06-20.md', '2026-06-20', {
        trouble_falling_asleep: false,
      });
      const queries = makeQueries({ 'type/sleep': [sleepPage] });
      const dates = makeDates({ pageDateISO: vi.fn(() => '2026-06-20') });

      const widget = new PhaseChecklistWidget({ i18n, queries, dates });
      widget.render({}, container, { phaseOverride: 'morning' });

      const checkbox = /** @type {HTMLInputElement} */ (container.querySelector('input[type="checkbox"]'));
      expect(checkbox).not.toBeNull();

      // Try to toggle — should be reverted since no fsAdapter
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event('change'));
      expect(checkbox.checked).toBe(false);
    });

    it('shows text hint when no obsAdapter and no entry exists', () => {
      const widget = new PhaseChecklistWidget({ i18n, queries: makeQueries(), dates: makeDates() });
      widget.render({}, container, { phaseOverride: 'morning' });
      // Should show hint text rather than a button
      expect(container.textContent).toContain('Daily Sleep Tracker');
      expect(container.textContent).toContain('Morning Routine');
    });

    it('does not throw when modals are missing and non-Boolean field is clicked', async () => {
      const sleepPage = makePage('tracker/sleep/2026-06-20.md', '2026-06-20', {
        hours_slept: 7.5,
      });
      const queries = makeQueries({ 'type/sleep': [sleepPage] });
      const dates = makeDates({ pageDateISO: vi.fn(() => '2026-06-20') });

      const widget = new PhaseChecklistWidget({ i18n, queries, dates });
      expect(() => widget.render({}, container, { phaseOverride: 'morning' })).not.toThrow();
    });
  });

  describe('i18n key coverage', () => {
    it('uses all expected translation keys without error', () => {
      const obs = makeObsAdapter();
      obs.vault.getAbstractFileByPath = vi.fn((path) => path ? { path, name: path.split('/').pop() } : null);

      // Render morning with a template that will trigger create button
      const widget = new PhaseChecklistWidget({
        i18n, queries: makeQueries(), dates: makeDates(),
        obsAdapter: obs,
        fsAdapter: makeFsAdapter(),
      });

      // Should not throw for any phase
      expect(() => widget.render({}, container, { phaseOverride: 'morning' })).not.toThrow();
      expect(() => widget.render({}, container, { phaseOverride: 'evening' })).not.toThrow();
      expect(() => widget.render({}, container, { phaseOverride: 'off' })).not.toThrow();
    });
  });
});
