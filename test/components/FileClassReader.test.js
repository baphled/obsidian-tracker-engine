// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { FileClassReader } from '../../src/components/FileClassReader.js';
import { MockFileSystemAdapter } from '../mocks/MockFileSystemAdapter.js';

/**
 * Build a mock FileClass frontmatter for testing.
 */
function fileClassFrontmatter(fields, extras = {}) {
  const fm = { fields, ...extras };
  return `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n')}\n---\n`;
}

describe('FileClassReader', () => {
  /** @type {FileClassReader} */
  let reader;
  /** @type {MockFileSystemAdapter} */
  let fs;

  beforeEach(() => {
    fs = new MockFileSystemAdapter();
    reader = new FileClassReader({ fsAdapter: fs });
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
      tracker: { label: 'My Tracker', icon: '📊', folder: 'Logs/' },
    }));

    const t = reader.tracker('Tracker Log');
    expect(t.label).toBe('My Tracker');
    expect(t.icon).toBe('📊');
    expect(t.folder).toBe('Logs/');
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

    expect(reader.fieldsOrder('Tracker Log')).toEqual(['amount', 'product', 'with_food']);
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
});
