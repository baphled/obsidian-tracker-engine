// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { FileClassReader, clearEmojiCache } from '../../src/components/FileClassReader.js';
import { MockFileSystemAdapter } from '../mocks/MockFileSystemAdapter.js';

/**
 * Build a mock FileClass frontmatter for testing.
 */
  function fileClassFrontmatter(/** @type {Array<Object>} */ fields, extras = {}) {
  const fm = { fields, ...extras };
  return `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n')}\n---\n`;
}

describe('FileClassReader', () => {
  /** @type {FileClassReader} */
  let reader;
  /** @type {MockFileSystemAdapter} */
  let fs;

  // Mock tracker configs for emoji resolution
  const mockTrackerConfigs = {
    'type/alcohol-log': { label: 'Alcohol', icon: '🍷', folder: 'Trackers/Alcohol', required: ['units'], active: true, template: '' },
    'type/caffeine-log': { label: 'Caffeine', icon: '☕', folder: 'Trackers/Caffeine', required: ['mg_estimated'], active: true, template: '' },
    'type/cannabis-dose-log': { label: 'Cannabis', icon: '🌿', folder: 'Trackers/Cannabis', required: [], active: true, template: '' },
  };

  beforeEach(() => {
    fs = new MockFileSystemAdapter();
    reader = new FileClassReader({ fsAdapter: fs, trackerConfigs: mockTrackerConfigs });
    // Clear emoji cache to ensure fresh emoji map for each test
    clearEmojiCache();
  });

  it('returns {} for non-existent FileClass', () => {
    const result = reader.fields('DoesNotExist');
    expect(result).toEqual({});
  });

  it('reads fields from FileClass frontmatter', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([
      { name: 'product', type: 'Select', options: { valuesList: { '0': 'Option A', '1': 'Option B' } } },
      { name: 'amount', type: 'Number', options: { min: '0', max: '100', step: '0.5' } },
      { name: 'with_food', type: 'Boolean' },
    ]));

    const fields = reader.fields('Tracker Log');
    expect(Object.keys(fields).length).toBe(3);
    expect(fields.product.type).toBe('Select');
    expect(fields.amount.type).toBe('Number');
    expect(fields.with_food.type).toBe('Boolean');
  });

  it('returns options ordered by valuesList keys', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([
      { name: 'product', type: 'Select', options: { valuesList: { '0': 'B Option', '1': 'A Option' } } },
    ]));

    const opts = reader.options('Tracker Log', 'product');
    expect(opts).toEqual(['B Option', 'A Option']);
  });

  it('returns metadata-backed cannabis product options including Lemon Diesel', () => {
    fs._addFile('Class/Cannabis Dose Log.md', fileClassFrontmatter([
      {
        name: 'product',
        type: 'Select',
        options: {
          valuesList: {
            '0': 'SOMAÍ T10:C10',
            '1': 'Lemon Diesel',
            '2': 'Blackberry CBG',
          },
        },
      },
    ]));

    const opts = reader.options('Cannabis Dose Log', 'product');
    expect(opts).toEqual(['SOMAÍ T10:C10', 'Lemon Diesel', 'Blackberry CBG']);
  });

  it('returns empty array for non-Select fields', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([
      { name: 'amount', type: 'Number' },
    ]));

    const opts = reader.options('Tracker Log', 'amount');
    expect(opts).toEqual([]);
  });

  it('returns range for Number fields', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([
      { name: 'amount', type: 'Number', options: { min: '0', max: '100', step: '0.5' } },
    ]));

    const r = reader.range('Tracker Log', 'amount');
    expect(r.min).toBe(0);
    expect(r.max).toBe(100);
    expect(r.step).toBe(0.5);
  });

  it('returns undefined for missing range values', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([
      { name: 'score', type: 'Number' },
    ]));

    const r = reader.range('Tracker Log', 'score');
    expect(r.min).toBeUndefined();
    expect(r.max).toBeUndefined();
    expect(r.step).toBeUndefined();
  });

  it('returns type for a field', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([
      { name: 'product', type: 'Select' },
    ]));

    expect(reader.type('Tracker Log', 'product')).toBe('Select');
    expect(reader.type('Tracker Log', 'nonexistent')).toBeNull();
  });

  it('returns tracker manifest block', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([], {
      tracker: {
        label: 'My Tracker',
        icon: '📊',
        folder: 'Logs/',
        derivedFields: [
          { target: 'hours_total', sources: ['start_time', 'end_time'], method: 'timeDifference' },
        ],
      },
    }));

    const t = reader.tracker('Tracker Log');
    expect(t.label).toBe('My Tracker');
    expect(t.icon).toBe('📊');
    expect(t.folder).toBe('Logs/');
    expect(t.derivedFields).toEqual([
      { target: 'hours_total', sources: ['start_time', 'end_time'], method: 'timeDifference' },
    ]);
  });

  it('returns {} for missing tracker block', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([]));
    expect(reader.tracker('Tracker Log')).toEqual({});
  });

  it('returns canonical tag from tagNames', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([], {
      tagNames: ['type/my-tracker-log', 'type/tracker-config'],
    }));

    expect(reader.tagFor('Tracker Log')).toBe('type/my-tracker-log');
  });

  it('returns null when no tagNames', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([]));
    expect(reader.tagFor('Tracker Log')).toBeNull();
  });

  it('returns fieldsOrder array', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([], {
      fieldsOrder: ['amount', 'product', 'with_food'],
    }));

    expect(reader.fieldsOrder('Tracker Log')).toEqual(['with_food', 'product', 'amount']);
  });

  it('returns [] for missing fieldsOrder', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([]));
    expect(reader.fieldsOrder('Tracker Log')).toEqual([]);
  });

  it('caches fields results', () => {
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([
      { name: 'product', type: 'Select' },
    ]));

    // First call reads from adapter
    reader.fields('Tracker Log');
    const callCount = fs.calls.length;

    // Second call should use cache
    reader.fields('Tracker Log');
    expect(fs.calls.length).toBe(callCount); // no additional adapter calls
  });

  it('clear() busts cache for a single name', () => {
    fs._addFile('Class/A.md', fileClassFrontmatter([{ name: 'f1', type: 'Text' }]));
    fs._addFile('Class/B.md', fileClassFrontmatter([{ name: 'f2', type: 'Text' }]));

    reader.fields('A');
    reader.fields('B');
    reader.clear('A');

    expect(reader._cache['A']).toBeUndefined();
    expect(reader._cache['B']).toBeDefined();
  });

  it('clear() busts entire cache when no name given', () => {
    fs._addFile('Class/A.md', fileClassFrontmatter([{ name: 'f1', type: 'Text' }]));
    reader.fields('A');
    reader.clear();
    expect(reader._cache).toEqual({});
  });

  it('handles null obsAdapter gracefully', () => {
    const r = new FileClassReader({});
    expect(r.fields('Anything')).toEqual({});
  });

  it('resolves emoji-prefixed FileClass files (e.g., 🍷 Alcohol Log)', () => {
    fs._addFile('Class/🍷 Alcohol Log.md', fileClassFrontmatter([
      { name: 'units', type: 'Number', options: { min: '0', max: '20', step: '0.5' } },
      { name: 'context', type: 'Input' },
    ]));

    const fields = reader.fields('Alcohol Log');
    expect(Object.keys(fields).length).toBe(2);
    expect(fields.units.type).toBe('Number');
    expect(fields.context.type).toBe('Input');
  });

  it('resolves emoji-prefixed FileClass for tracker() and fieldsOrder()', () => {
    fs._addFile('Class/☕ Caffeine Log.md', fileClassFrontmatter([], {
      tracker: { label: 'Caffeine', icon: '☕', folder: 'Caffeine/' },
      fieldsOrder: ['product', 'mg_estimated'],
    }));

    expect(reader.tracker('Caffeine Log').label).toBe('Caffeine');
    expect(reader.fieldsOrder('Caffeine Log')).toEqual(['mg_estimated', 'product']);
  });

  it('still resolves non-emoji FileClass files (Cannabis Dose Log)', () => {
    fs._addFile('Class/Cannabis Dose Log.md', fileClassFrontmatter([
      { name: 'product', type: 'Select' },
    ]));

    const fields = reader.fields('Cannabis Dose Log');
    expect(fields.product.type).toBe('Select');
  });

  it('resolves FileClass when fileClassName includes emoji prefix (e.g., 🌿 Cannabis Dose Log)', () => {
    fs._addFile('Class/🌿 Cannabis Dose Log.md', fileClassFrontmatter([
      { name: 'product', type: 'Select' },
    ]));

    // Lookup with emoji prefix in the class name
    const fields = reader.fields('🌿 Cannabis Dose Log');
    expect(Object.keys(fields).length).toBe(1);
    expect(fields.product.type).toBe('Select');
  });

  it('returns {} when neither exact nor emoji-prefixed file exists', () => {
    const result = reader.fields('Nonexistent Log');
    expect(result).toEqual({});
  });

  it('caches resolved file for emoji-prefixed lookups', () => {
    fs._addFile('Class/🍷 Alcohol Log.md', fileClassFrontmatter([
      { name: 'units', type: 'Number' },
    ]));

    reader.fields('Alcohol Log');
    const callCount = fs.calls.length;

    // Second call should use cache
    reader.fields('Alcohol Log');
    expect(fs.calls.length).toBe(callCount);
  });

  // Regression: module-level emoji map used to be first-caller-wins, so a
  // defaults-only reader poisoned it and later readers constructed WITH
  // personal tracker configs (e.g. sleep → 💤) never resolved their emoji
  // FileClass paths. The map is now derived per call from the reader's own
  // trackerConfigs, so construction order no longer matters.
  it('resolves personal emoji FileClass even after a defaults-only reader was constructed first (cache poisoning regression)', () => {
    fs._addFile('Class/💤 Daily Sleep Tracker.md', fileClassFrontmatter([
      { name: 'restedness', type: 'Number' },
      { name: 'quality', type: 'Select' },
    ]));

    // Defaults-only reader first — would poison a module-level cache.
    const defaultsOnlyReader = new FileClassReader({ fsAdapter: fs });
    expect(defaultsOnlyReader.fields('Daily Sleep Tracker')).toEqual({});

    // Reader WITH the sleep tracker config must still resolve correctly.
    const sleepConfigs = {
      'type/sleep': { label: 'Sleep', icon: '💤', fileClassName: '💤 Daily Sleep Tracker', active: true },
    };
    const seededReader = new FileClassReader({ fsAdapter: fs, trackerConfigs: sleepConfigs });
    const fields = seededReader.fields('Daily Sleep Tracker');
    expect(Object.keys(fields).length).toBe(2);
    expect(fields.restedness.type).toBe('Number');
    expect(fields.quality.type).toBe('Select');
  });

  it('resolves settings-seeded configs end-to-end (seedPersonalConfigs → reader)', async () => {
    fs._addFile('Class/💤 Daily Sleep Tracker.md', fileClassFrontmatter([
      { name: 'restedness', type: 'Number' },
    ]));

    const { DEFAULT_SETTINGS, seedPersonalConfigs } = await import('../../src/plugin/settings.js');
    const seeded = seedPersonalConfigs(DEFAULT_SETTINGS).trackerConfigs;
    expect(seeded['type/sleep'].fileClassName).toBe('💤 Daily Sleep Tracker');

    const reader2 = new FileClassReader({ fsAdapter: fs, trackerConfigs: seeded });
    expect(reader2.fields('Daily Sleep Tracker').restedness.type).toBe('Number');
  });

  // ─── Regression: emoji FileClass name resolution (State Check, Daily Sleep) ──

  it('resolves "State Check" to emoji-prefixed FileClass via seeded configs (b regression)', async () => {
    fs._addFile('Class/📊 State Check.md', fileClassFrontmatter([
      { name: 'mode', type: 'Select' },
      { name: 'mood', type: 'Number' },
      { name: 'focus', type: 'Number' },
    ]));

    const { DEFAULT_SETTINGS, seedPersonalConfigs } = await import('../../src/plugin/settings.js');
    const seeded = seedPersonalConfigs(DEFAULT_SETTINGS).trackerConfigs;
    expect(seeded['type/state-check-log'].fileClassName).toBe('📊 State Check');

    const r = new FileClassReader({ fsAdapter: fs, trackerConfigs: seeded });
    const fields = r.fields('State Check');
    expect(Object.keys(fields).length).toBe(3);
    expect(fields.mode.type).toBe('Select');
    expect(fields.mood.type).toBe('Number');
  });

  it('resolves "Daily Sleep Tracker" to 💤-prefixed FileClass via seeded configs with no explicit trackerConfigs source (EngineInit fallback path)', async () => {
    fs._addFile('Class/💤 Daily Sleep Tracker.md', fileClassFrontmatter([
      { name: 'restedness', type: 'Number' },
    ]));

    // Mirror the EngineInit fallback: when opts.trackerConfigs is empty,
    // seeded personal configs are the fallback source.
    const { DEFAULT_SETTINGS, seedPersonalConfigs } = await import('../../src/plugin/settings.js');
    const emptyConfigs = {};
    const sourceConfigs = (emptyConfigs && Object.keys(emptyConfigs).length > 0)
      ? emptyConfigs
      : seedPersonalConfigs(DEFAULT_SETTINGS).trackerConfigs;
    const r = new FileClassReader({ fsAdapter: fs, trackerConfigs: sourceConfigs });
    expect(r.fields('Daily Sleep Tracker').restedness.type).toBe('Number');
  });
});
