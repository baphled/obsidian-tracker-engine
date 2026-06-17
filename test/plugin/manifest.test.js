// @ts-check
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const manifestPath = resolve(import.meta.dirname, '../../manifest.json');

/**
 * Parse and return the manifest.json contents.
 * Throws if the file is not valid JSON.
 */
function loadManifest() {
  const raw = readFileSync(manifestPath, 'utf-8');
  return JSON.parse(raw);
}

describe('manifest.json', () => {
  const manifest = loadManifest();

  const requiredFields = {
    id: 'tracker-engine',
    name: 'Tracker Engine',
    version: '0.1.0',
    minAppVersion: '1.0.0',
    description: 'Composable tracker views and Power Dashboard for Obsidian',
    author: 'baphled',
    isDesktopOnly: false,
  };

  describe('required fields', () => {
    for (const [field, expected] of Object.entries(requiredFields)) {
      it(`has "${field}" equal to ${JSON.stringify(expected)}`, () => {
        expect(manifest).toHaveProperty(field, expected);
      });
    }
  });

  it('contains no unexpected fields', () => {
    const allowedKeys = Object.keys(requiredFields);
    const actualKeys = Object.keys(manifest);
    expect(actualKeys.sort()).toEqual(allowedKeys.sort());
  });
});
