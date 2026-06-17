// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { TrackerFieldRenderer } from '../../src/components/TrackerFieldRenderer.js';
import { MockFileSystemAdapter } from '../mocks/MockFileSystemAdapter.js';
import { FileClassReader } from '../../src/components/FileClassReader.js';

/**
 * Build a mock FileClass with select fields for testing.
 */
function fileClassFrontmatter(fields, extras = {}) {
  const fm = { fields, ...extras };
  return `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n')}\n---\n`;
}

describe('TrackerFieldRenderer', () => {
  /** @type {TrackerFieldRenderer} */
  let renderer;
  /** @type {FileClassReader} */
  let reader;
  /** @type {MockFileSystemAdapter} */
  let fs;

  /** Mock modals (not needed for read-only display tests) */
  const mockModals = {};

  /** Mock page data */
  const mockPage = {
    product: 'Option A',
    amount: 42,
    with_food: true,
    notes: 'Test entry',
    multi_field: ['x', 'y'],
    file_field: { path: 'Some/Note.md' },
    empty_field: null,
  };

  beforeEach(() => {
    fs = new MockFileSystemAdapter();
    reader = new FileClassReader({ fsAdapter: fs });
    renderer = new TrackerFieldRenderer({ fileClassReader: reader });

    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([
      { name: 'product', type: 'Select', options: { valuesList: { '0': 'Option A', '1': 'Option B' } } },
      { name: 'amount', type: 'Number', options: { min: '0', max: '100', step: '1' } },
      { name: 'with_food', type: 'Boolean' },
      { name: 'notes', type: 'Input' },
      { name: 'multi_field', type: 'Multi', options: { valuesList: { '0': 'x', '1': 'y', '2': 'z' } } },
      { name: 'file_field', type: 'File' },
      { name: 'empty_field', type: 'Select', options: { valuesList: {} } },
    ]));
  });

  it('renders Select field with display value', () => {
    const field = { name: 'product', type: 'Select' };
    const row = renderer.rowFor(field, mockPage, mockModals, 'Tracker Log');
    expect(row.label).toBe('Product');
    expect(row.display).toBe('Option A');
    expect(typeof row.edit).toBe('function');
  });

  it('renders Select as read-only when FileClass has no options', () => {
    const field = { name: 'empty_field', type: 'Select' };
    const row = renderer.rowFor(field, mockPage, mockModals, 'Tracker Log');
    expect(row.display).toBe('\u2014');
    expect(row.edit).toBeUndefined();
  });

  it('renders Number field with display value', () => {
    const field = { name: 'amount', type: 'Number' };
    const row = renderer.rowFor(field, mockPage, mockModals, 'Tracker Log');
    expect(row.display).toBe('42');
    expect(typeof row.edit).toBe('function');
  });

  it('renders Boolean field', () => {
    const field = { name: 'with_food', type: 'Boolean' };
    const row = renderer.rowFor(field, mockPage, mockModals, 'Tracker Log');
    expect(row.display).toBe('yes');
    expect(typeof row.edit).toBe('function');
  });

  it('renders Input field as read-only', () => {
    const field = { name: 'notes', type: 'Input' };
    const row = renderer.rowFor(field, mockPage, mockModals, 'Tracker Log');
    expect(row.display).toBe('Test entry');
    expect(row.edit).toBeUndefined();
  });

  it('renders Multi field with comma-separated display', () => {
    const field = { name: 'multi_field', type: 'Multi' };
    const row = renderer.rowFor(field, mockPage, mockModals, 'Tracker Log');
    expect(row.display).toBe('x, y');
    expect(typeof row.edit).toBe('function');
  });

  it('renders File field as read-only with filename (no extension)', () => {
    const field = { name: 'file_field', type: 'File' };
    const row = renderer.rowFor(field, mockPage, mockModals, 'Tracker Log');
    // _fmtFile strips the .md extension for display
    expect(row.display).toBe('Note');
    expect(row.edit).toBeUndefined();
  });

  it('renders null values as em-dash', () => {
    const field = { name: 'empty_field', type: 'Input' };
    const row = renderer.rowFor(field, mockPage, mockModals, 'Tracker Log');
    expect(row.display).toBe('\u2014');
  });

  it('uses tooltip as label when available', () => {
    const field = { name: 'product', type: 'Select', tooltip: 'Choose product type' };
    const row = renderer.rowFor(field, mockPage, mockModals, 'Tracker Log');
    expect(row.label).toBe('Choose product type');
  });

  it('defaults unknown field types to read-only text', () => {
    const field = { name: 'custom', type: 'UnknownType' };
    const row = renderer.rowFor(field, mockPage, mockModals, 'Tracker Log');
    expect(row.display).toBe('\u2014');
    expect(row.edit).toBeUndefined();
  });

  it('handles null field gracefully', () => {
    const row = renderer.rowFor(null, mockPage, mockModals, 'Tracker Log');
    expect(row.label).toBe('');
    expect(row.display).toBe('\u2014');
  });

  it('renders read-only when no reader available (value still displays)', () => {
    const r = new TrackerFieldRenderer({});
    const field = { name: 'product', type: 'Select' };
    const row = r.rowFor(field, mockPage, mockModals, 'Anything');
    // Without a reader, no options can be resolved => read-only (no edit fn)
    // But the value from page data still displays
    expect(row.display).toBe('Option A');
    expect(row.edit).toBeUndefined();
  });

  it('uses humanised fallback when no tooltip', () => {
    const field = { name: 'with_food', type: 'Boolean' };
    const row = renderer.rowFor(field, mockPage, mockModals, 'Tracker Log');
    expect(row.label).toBe('With Food');
  });

  it('renders Boolean false as "no"', () => {
    const page = { flag: false };
    const field = { name: 'flag', type: 'Boolean' };
    const row = renderer.rowFor(field, page, mockModals, 'Tracker Log');
    expect(row.display).toBe('no');
  });

  it('renders numeric string values', () => {
    const page = { score: '85' };
    const field = { name: 'score', type: 'Number' };
    const row = renderer.rowFor(field, page, mockModals, 'Tracker Log');
    expect(row.display).toBe('85');
  });

  it('handles empty string as unanswered', () => {
    const page = { text: '' };
    const field = { name: 'text', type: 'Input' };
    const row = renderer.rowFor(field, page, mockModals, 'Tracker Log');
    expect(row.display).toBe('\u2014');
  });
});
