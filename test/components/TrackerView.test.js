// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { TrackerView } from '../../src/components/TrackerView.js';
import { MockFileSystemAdapter } from '../mocks/MockFileSystemAdapter.js';
import { FileClassReader } from '../../src/components/FileClassReader.js';
import { TrackerFieldRenderer } from '../../src/components/TrackerFieldRenderer.js';
import { TrackerModals } from '../../src/components/TrackerModals.js';
import { MockObsidianAdapter } from '../mocks/MockObsidianAdapter.js';
import { CapturedTableComponent } from '../../src/components/CapturedTableComponent.js';
import { TrackerSchema } from '../../src/atoms/TrackerSchema.js';

/**
 * Build a mock FileClass frontmatter for testing.
 */
function fileClassFrontmatter(fields, extras = {}) {
  const fm = { fields, ...extras };
  return `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n')}\n---\n`;
}

describe('TrackerView', () => {
  /** @type {TrackerView} */
  let view;
  /** @type {MockFileSystemAdapter} */
  let fs;
  /** @type {FileClassReader} */
  let reader;
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    // Set up MockObsidianAdapter globally for TrackerModals
    globalThis.app = {};

    fs = new MockFileSystemAdapter();
    reader = new FileClassReader({ fsAdapter: fs });
    const fieldRenderer = new TrackerFieldRenderer({ fileClassReader: reader });
    const obsAdapter = new MockObsidianAdapter();
    const modals = new TrackerModals({ obsAdapter });
    const capturedTable = new CapturedTableComponent({ fsAdapter: fs, obsAdapter });
    const schema = new TrackerSchema();

    view = new TrackerView({
      fileClassReader: reader,
      fieldRenderer,
      modals,
      schema,
      capturedTable,
    });

    container = document.createElement('div');

    // Set up a FileClass with fields
    fs._addFile('Class/Tracker Log.md', fileClassFrontmatter([
      { name: 'product', type: 'Select', id: 'fld_product',
        options: { valuesList: { '0': 'Option A', '1': 'Option B' } } },
      { name: 'amount', type: 'Number', id: 'fld_amount',
        options: { min: '0', max: '100' } },
      { name: 'with_food', type: 'Boolean', id: 'fld_with_food' },
    ], {
      tagNames: ['type/tracker-log'],
      fieldsOrder: ['fld_product', 'fld_amount', 'fld_with_food'],
    }));
  });

  it('renders a table with all fields', () => {
    view.render(container, {
      fileClass: 'Tracker Log',
      page: { product: 'Option A', amount: 42, with_food: true },
    });
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    // Should have 3 rows (one per field)
    const rows = table.querySelectorAll('tbody tr');
    expect(rows.length).toBe(3);
  });

  it('renders incomplete notice when no fileClass given', () => {
    view.render(container, {});
    expect(container.textContent).toContain('no fileClass');
  });

  it('renders incomplete notice when FileClass has no fields', () => {
    view.render(container, { fileClass: 'Empty', page: {} });
    expect(container.textContent).toContain('no readable fields');
  });

  it('hides fields listed in hide array', () => {
    view.render(container, {
      fileClass: 'Tracker Log',
      page: { product: 'Option A', amount: 42, with_food: true },
      hide: ['amount'],
    });
    const table = container.querySelector('table');
    const rows = table.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(container.textContent).not.toContain('42');
  });

  it('supports sections grouping', () => {
    view.render(container, {
      fileClass: 'Tracker Log',
      page: { product: 'Option A', amount: 42, with_food: true },
      sections: [
        { section: 'Details', fields: ['product', 'amount'] },
        { section: 'Health', fields: ['with_food'] },
      ],
    });
    const table = container.querySelector('table');
    expect(table.textContent).toContain('Details');
    expect(table.textContent).toContain('Health');
  });

  it('supports overrides', () => {
    view.render(container, {
      fileClass: 'Tracker Log',
      page: { product: 'Option A', amount: 42, with_food: true },
      overrides: {
        product: (page, modals, fc, defaultRow) => ({
          ...defaultRow,
          display: 'OVERRIDDEN',
        }),
      },
    });
    expect(container.textContent).toContain('OVERRIDDEN');
  });

  it('supports customSections', () => {
    view.render(container, {
      fileClass: 'Tracker Log',
      page: { product: 'Option A', amount: 42, with_food: true },
      customSections: [
        () => [{ label: 'Custom', display: 'Extra row' }],
      ],
    });
    expect(container.textContent).toContain('Extra row');
  });

  it('renders without error even when FileClass has no tagNames', () => {
    // FileClass with no tagNames (tagFor returns null → _renderCompletion returns early)
    fs._addFile('Class/Simple.md', fileClassFrontmatter([
      { name: 'note', type: 'Input', id: 'fld_note' },
    ]));

    view.render(container, {
      fileClass: 'Simple',
      page: { note: 'hello' },
    });
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    const rows = table.querySelectorAll('tbody tr');
    expect(rows.length).toBe(1);
  });

  it('handles missing reader gracefully', () => {
    const minimalView = new TrackerView({
      fieldRenderer: new TrackerFieldRenderer({}),
      modals: new TrackerModals({}),
      capturedTable: new CapturedTableComponent({}),
    });
    minimalView.render(container, {
      fileClass: 'Anything',
      page: {},
    });
    expect(container.textContent).toContain('no readable fields');
  });

  it('handles null spec gracefully', () => {
    view.render(container, null);
    expect(container.textContent).toContain('no fileClass');
  });
});
