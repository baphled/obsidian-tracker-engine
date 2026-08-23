// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { EntryWriter } from '../../../src/plugin/capture/EntryWriter.js';
import { MockFileSystemAdapter } from '../../mocks/MockFileSystemAdapter.js';

/**
 * T1.3 (defect D3) — auto-derive `check_time` from the creation timestamp
 * when the user leaves it absent.
 *
 * Existing behaviour already falls back to `formatTime(now)` for missing
 * time fields generally; these tests pin the State Check contract:
 * check_time == creation time on new notes, explicit values untouched.
 */

describe('T1.3 check_time auto-derivation (State Check)', () => {
  /** @type {MockFileSystemAdapter} */
  let fs;
  /** @type {EntryWriter} */
  let writer;

  beforeEach(() => {
    fs = new MockFileSystemAdapter();
    writer = new EntryWriter({ fsAdapter: fs });
  });

  const writeStateCheck = (frontmatter, now) => writer.write({
    fileClassName: 'State Check',
    tag: 'type/state-check-log',
    folder: 'Trackers/Health/State Checks',
    frontmatter,
    now,
  });

  it('derives check_time from the creation timestamp when absent', async () => {
    const now = new Date('2026-08-19T14:07:33');
    const result = await writeStateCheck({ mood: 'neutral' }, now);
    const content = await fs.readByPath(result.path);
    const fm = content.match(/^---\n([\s\S]*?)\n---/)[1];
    const checkTime = fm.split('\n').find((l) => l.startsWith('check_time:'));
    expect(checkTime).toMatch(/^check_time: "?14:07"?$/);
    const created = fm.split('\n').find((l) => l.startsWith('created:'));
    expect(created).toContain('2026-08-19T14:07');
  });

  it('leaves an explicit check_time untouched', async () => {
    const now = new Date('2026-08-19T22:00:00');
    const result = await writeStateCheck({ check_time: '09:15' }, now);
    const content = await fs.readByPath(result.path);
    expect(content).toContain('09:15');
  });

  it('blank-string check_time is treated as absent and auto-derived', async () => {
    const now = new Date('2026-08-19T08:05:00');
    const result = await writeStateCheck({ check_time: '' }, now);
    const content = await fs.readByPath(result.path);
    expect(content).toContain('08:05');
  });
});
