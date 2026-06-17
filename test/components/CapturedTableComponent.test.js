// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { CapturedTableComponent } from '../../src/components/CapturedTableComponent.js';
import { MockFileSystemAdapter } from '../mocks/MockFileSystemAdapter.js';
import { MockObsidianAdapter } from '../mocks/MockObsidianAdapter.js';

describe('CapturedTableComponent', () => {
  /** @type {CapturedTableComponent} */
  let table;
  /** @type {MockFileSystemAdapter} */
  let fs;
  /** @type {MockObsidianAdapter} */
  let obs;
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    fs = new MockFileSystemAdapter();
    obs = new MockObsidianAdapter();
    table = new CapturedTableComponent({ fsAdapter: fs, obsAdapter: obs });
    container = document.createElement('div');
  });

  it('stores adapters from constructor', () => {
    const t = new CapturedTableComponent({ fsAdapter: fs, obsAdapter: obs });
    expect(t._fs).toBe(fs);
    expect(t._obs).toBe(obs);
  });

  it('handles null opts gracefully', () => {
    const t = new CapturedTableComponent();
    expect(t._fs).toBeNull();
    expect(t._obs).toBeNull();
  });

  it('renders a table element', () => {
    table.render(container, { filePath: 'test.md', rows: [] });
    const tbl = container.querySelector('table');
    expect(tbl).not.toBeNull();
  });

  it('renders a row for each spec item', () => {
    const rows = [
      { icon: '☕', label: 'Caffeine', display: '200mg' },
      { icon: '💧', label: 'Water', display: '1.5L' },
    ];
    table.render(container, { filePath: 'test.md', rows });
    const tbl = container.querySelector('table');
    expect(tbl).not.toBeNull();
    // 2 data rows (no section rows)
    expect(tbl.querySelectorAll('tr').length).toBe(2);
  });

  it('renders section separators', () => {
    const rows = [
      { section: 'Nutrition' },
      { icon: '☕', label: 'Caffeine', display: '200mg' },
      { section: 'Hydration' },
      { icon: '💧', label: 'Water', display: '1.5L' },
    ];
    table.render(container, { filePath: 'test.md', rows });
    const allTrs = container.querySelectorAll('table tr');
    // 2 section rows + 2 data rows = 4
    expect(allTrs.length).toBe(4);
    // Section rows should have colspan=2
    const sectionTds = container.querySelectorAll('td[colspan="2"]');
    expect(sectionTds.length).toBe(2);
    expect(sectionTds[0].textContent).toBe('Nutrition');
    expect(sectionTds[1].textContent).toBe('Hydration');
  });

  it('uses displayEl when provided', () => {
    const el = document.createElement('span');
    el.textContent = 'Custom Element';
    table.render(container, {
      filePath: 'test.md',
      rows: [{ icon: '🔗', label: 'Link', display: 'fallback', displayEl: el }],
    });
    expect(container.querySelector('span')).not.toBeNull();
    expect(container.querySelector('span').textContent).toBe('Custom Element');
  });

  it('makes rows clickable when edit handler is provided', () => {
    const editFn = () => null; // cancel
    table.render(container, {
      filePath: 'test.md',
      rows: [{ icon: '✏️', label: 'Editable', display: 'value', edit: editFn }],
    });
    const tr = container.querySelector('table tr');
    expect(tr.style.cursor).toBe('pointer');
    expect(tr.title).toBe('Click to edit');
  });

  it('marks read-only rows', () => {
    table.render(container, {
      filePath: 'test.md',
      rows: [{ icon: '🔒', label: 'ReadOnly', display: 'value' }],
    });
    const td = container.querySelector('table td:last-child');
    expect(td.style.opacity).toBe('0.75');
  });

  it('writes frontmatter on edit confirm', async () => {
    const filePath = 'test-note.md';
    fs._addFile(filePath, '---\nfield: old\n---\nBody text');

    const editFn = () => ({ field: 'updated', new_field: 42 });
    table.render(container, { filePath, rows: [{ icon: '✏️', label: 'X', display: 'v', edit: editFn }] });

    // Click the row to trigger edit
    const tr = container.querySelector('table tr');
    tr.click();

    // Give async handler time to complete
    await new Promise((r) => setTimeout(r, 10));

    // processFrontMatter should have been called
    expect(fs.calls.some((c) => c.method === 'processFrontMatter')).toBe(true);

    // File content should be updated
    const content = await fs.readByPath(filePath);
    expect(content).toContain('field: updated');
    expect(content).toContain('new_field: 42');
  });

  it('shows notification on successful edit', async () => {
    const editFn = () => ({ status: 'done' });
    table.render(container, {
      filePath: 'test.md',
      rows: [{ icon: '✅', label: 'Status', display: 'pending', edit: editFn }],
    });

    container.querySelector('table tr').click();
    await new Promise((r) => setTimeout(r, 10));

    expect(obs.notifications.length).toBeGreaterThan(0);
    expect(obs.notifications[0]).toContain('Updated');
  });

  it('shows error notification when edit throws', async () => {
    const editFn = () => { throw new Error('Edit crashed'); };
    table.render(container, {
      filePath: 'test.md',
      rows: [{ icon: '💥', label: 'Crash', display: 'v', edit: editFn }],
    });

    container.querySelector('table tr').click();
    await new Promise((r) => setTimeout(r, 10));

    expect(obs.notifications.some((n) => n.includes('Edit failed'))).toBe(true);
  });

  it('does NOT write when edit returns null', async () => {
    const editFn = () => null; // cancel
    table.render(container, {
      filePath: 'test.md',
      rows: [{ icon: '✏️', label: 'Cancel', display: 'v', edit: editFn }],
    });

    container.querySelector('table tr').click();
    await new Promise((r) => setTimeout(r, 10));

    // processFrontMatter should NOT have been called
    expect(fs.calls.some((c) => c.method === 'processFrontMatter')).toBe(false);
  });

  it('renders icon + label in label cell', () => {
    table.render(container, {
      filePath: 'test.md',
      rows: [{ icon: '☕', label: 'Coffee', display: '2 cups' }],
    });
    const td = container.querySelector('table td');
    expect(td.textContent).toBe('☕ Coffee');
  });

  it('handles empty rows array', () => {
    table.render(container, { filePath: 'test.md', rows: [] });
    const tbl = container.querySelector('table');
    expect(tbl).not.toBeNull();
    expect(tbl.querySelectorAll('tr').length).toBe(0);
  });
});
