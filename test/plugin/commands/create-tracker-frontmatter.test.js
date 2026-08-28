// @ts-check
import { describe, it, expect } from 'vitest';
import { buildFileClassFrontmatter, yamlScalar } from '../../../src/plugin/commands/create-tracker.js';

// Minimal frontmatter parser sufficient to prove the output is valid YAML:
// the generated shape is small and controlled (block mappings, block
// sequences, one unindented flow sequence, one block mapping `valuesList: {}`).
function parseFrontmatter(content) {
  const m = content.match(/^---\n([\s\S]*?)\n---\n$/);
  if (!m) throw new Error('missing --- delimiters');
  const root = {};
  let list = null;   // current fields array
  let field = null;  // current field mapping
  let options = null; // current options mapping
  for (const line of m[1].split('\n')) {
    // Double-quoted values are JSON-compatible; plain scalars are raw strings.
    const scalar = (v) => (v === '{}' || v === '[]' ? eval(v) : v.startsWith('"') ? JSON.parse(v) : v);
    if (/^\S/.test(line)) {
      const [, key, val = ''] = line.match(/^(\w+): ?(.*)$/) ?? [];
      if (!key) throw new Error(`unparseable top-level line: ${line}`);
      field = null; options = null;
      list = val === '' ? (root[key] = []) : null;
      if (val !== '') root[key] = scalar(val);
    } else if (/^ {2}- /.test(line)) {
      if (!list) throw new Error('sequence item outside a list');
      const [, key, val] = line.slice(4).match(/^(\w+): ?(.*)$/);
      field = { [key]: scalar(val) };
      options = key === 'options' ? field[key] : null;
      list.push(field);
    } else {
      const indent = line.length - line.trimStart().length;
      const [, key, val = ''] = line.trim().match(/^(\w+): ?(.*)$/) ?? [];
      if (indent >= 6) { options[key] = scalar(val); }
      else { field[key] = val === '' ? (key === 'options' ? {} : null) : scalar(val); options = key === 'options' ? field[key] : null; }
    }
  }
  return root;
}

describe('yamlScalar', () => {
  it('emits plain scalars unquoted', () => {
    expect(yamlScalar('mg_estimated')).toBe('mg_estimated');
  });

  it('quotes scalars containing colons, hashes, moustaches, spaces, or emoji', () => {
    expect(yamlScalar('a: b')).toBe('"a: b"');
    expect(yamlScalar('tag #1')).toBe('"tag #1"');
    expect(yamlScalar('{{tpl}}')).toBe('"{{tpl}}"');
    expect(yamlScalar(' leading')).toBe('" leading"');
    expect(yamlScalar('trailing ')).toBe('"trailing "');
    expect(yamlScalar('☕ Caffeine Log')).toBe('"☕ Caffeine Log"');
  });
});

describe('buildFileClassFrontmatter', () => {
  it('emits unindented `fields: []` for an empty field list', () => {
    const out = buildFileClassFrontmatter('Empty Log', []);
    expect(out).toContain('\nfields: []\n');
    expect(out).not.toContain('  []');
    const fm = parseFrontmatter(out);
    expect(fm.fields).toEqual([]);
  });

  it('emits a single field in the canonical FileClassReader shape', () => {
    const out = buildFileClassFrontmatter('Caffeine Log', ['mg_estimated']);
    const fm = parseFrontmatter(out);
    expect(fm.name).toBe('Caffeine Log');
    expect(fm.fields).toHaveLength(1);
    expect(fm.fields[0].name).toBe('mg_estimated');
    expect(fm.fields[0].type).toBe('Input');
    expect(typeof fm.fields[0].options).toBe('object');
  });

  it('emits multiple fields preserving order', () => {
    const out = buildFileClassFrontmatter('Multi Log', ['source', 'mg_estimated', 'notes']);
    const fm = parseFrontmatter(out);
    expect(fm.fields.map((f) => f.name)).toEqual(['source', 'mg_estimated', 'notes']);
  });

  it('quotes a FileClass name containing an emoji prefix and spaces', () => {
    const out = buildFileClassFrontmatter('☕ Caffeine Log', ['source']);
    expect(out).toContain('name: "☕ Caffeine Log"');
    const fm = parseFrontmatter(out);
    expect(fm.name).toBe('☕ Caffeine Log');
  });

  it('quotes field names containing colons, emoji, or spaces', () => {
    const out = buildFileClassFrontmatter('Weird Log', ['note: extra', 'dose 💊', 'start time']);
    const fm = parseFrontmatter(out);
    expect(fm.fields.map((f) => f.name)).toEqual(['note: extra', 'dose 💊', 'start time']);
  });
});
