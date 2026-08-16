// @ts-check
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { EntryWriter } from '../../../src/plugin/capture/EntryWriter.js';
import { MockFileSystemAdapter } from '../../mocks/MockFileSystemAdapter.js';
import { DEFAULT_SETTINGS } from '../../../src/plugin/settings.js';
import { TRACKER_CONFIG_FIXTURE } from '../../fixtures/tracker-config-fixture.js';

// Combined tracker configs: shipping generic defaults merged with the
// synthetic full-config fixture so every tracker resolves with its extended
// schema (icon prefix, fileClassName, timeField) exactly as a configured
// vault would.
const ALL_TRACKER_CONFIGS = {
  ...DEFAULT_SETTINGS.trackerConfigs,
  ...TRACKER_CONFIG_FIXTURE,
};

describe('EntryWriter', () => {
  /** @type {MockFileSystemAdapter} */
  let fs;
  /** @type {EntryWriter} */
  let writer;

  beforeEach(() => {
    fs = new MockFileSystemAdapter();
    writer = new EntryWriter({ fsAdapter: fs });
  });

  it('serialises string frontmatter values (quoting those with special chars)', async () => {
    const result = await writer.write({
      fileClassName: 'Cannabis Dose Log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker/Cannabis',
      frontmatter: { product: 'SOMAÍ T10:C10', route: 'flower' },
    });

    expect(result.path).toContain('Cannabis Dose Log');
    expect(result.path).toContain('Tracker/Cannabis');
    expect(result.path.endsWith('.md')).toBe(true);

    const written = fs._files[result.path];
    expect(written).toContain('---');
    expect(written).toContain('product: "SOMAÍ T10:C10"');
    expect(written).toContain('route: flower');
  });

  it('quotes strings containing special YAML characters', async () => {
    await writer.write({
      fileClassName: 'Test',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker',
      frontmatter: { note: 'value: with colon' },
    });

    const paths = Object.keys(fs._files);
    const written = fs._files[paths[0]];
    expect(written).toContain('note: "value: with colon"');
  });

  it('serialises number frontmatter values unquoted', async () => {
    await writer.write({
      fileClassName: 'Test',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker',
      frontmatter: { amount: 42 },
    });

    const paths = Object.keys(fs._files);
    const written = fs._files[paths[0]];
    expect(written).toContain('amount: 42');
    expect(written).not.toContain('"42"');
  });

  it('serialises boolean frontmatter values', async () => {
    await writer.write({
      fileClassName: 'Test',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker',
      frontmatter: { with_food: true, shared: false },
    });

    const paths = Object.keys(fs._files);
    const written = fs._files[paths[0]];
    expect(written).toContain('with_food: true');
    expect(written).toContain('shared: false');
  });

  it('serialises array frontmatter values as inline YAML lists', async () => {
    await writer.write({
      fileClassName: 'Test',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker',
      frontmatter: { sensations: ['warm', 'tingly'] },
    });

    const paths = Object.keys(fs._files);
    const written = fs._files[paths[0]];
    expect(written).toContain('sensations: [warm, tingly]');
  });

  it('serialises null frontmatter values', async () => {
    await writer.write({
      fileClassName: 'Test',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker',
      frontmatter: { optional: null },
    });

    const paths = Object.keys(fs._files);
    const written = fs._files[paths[0]];
    expect(written).toContain('optional: null');
  });

  it('wraps frontmatter between --- delimiters with body appended', async () => {
    const result = await writer.write({
      fileClassName: 'Test',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker',
      frontmatter: { product: 'A' },
      body: '# Entry\nSome content',
    });

    const written = fs._files[result.path];
    expect(written.startsWith('---\n')).toBe(true);
    expect(written).toContain('\n---\n');
    expect(written).toContain('# Entry');
    expect(written).toContain('Some content');
  });

  it('generates a filename with timestamp in YYYY-MM-DD HHmm format', async () => {
    const result = await writer.write({
      fileClassName: 'Cannabis Dose Log',
      tag: 'type/cannabis-dose-log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker/Cannabis',
      frontmatter: {},
    });

    const filename = result.path.split('/').pop() || '';
    expect(filename).toMatch(/^🌿 Cannabis Dose Log - \d{4}-\d{2}-\d{2} \d{4}\.md$/);
  });

  it('includes the emoji prefix in the filename for non-Cannabis trackers', async () => {
    const result = await writer.write({
      fileClassName: 'Alcohol Log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      tag: 'type/alcohol-log',
      folder: 'Tracker/Alcohol',
      frontmatter: { units: 2 },
    });

    const filename = result.path.split('/').pop() || '';
    expect(filename).toMatch(/^🍷 Alcohol Log - \d{4}-\d{2}-\d{2} \d{4}\.md$/);
  });

  it('calls fsAdapter.create with the resolved path and content', async () => {
    const createSpy = vi.spyOn(fs, 'create');
    await writer.write({
      fileClassName: 'Test',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker',
      frontmatter: { x: 1 },
    });

    expect(createSpy).toHaveBeenCalledTimes(1);
    const [path, content] = createSpy.mock.calls[0];
    expect(path).toContain('Tracker/Test');
    expect(content).toContain('x: 1');
    createSpy.mockRestore();
  });

  it('returns { file, path } on success', async () => {
    const result = await writer.write({
      fileClassName: 'Test',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker',
      frontmatter: {},
    });

    expect(result).toHaveProperty('path');
    expect(typeof result.path).toBe('string');
  });

  it('throws when fsAdapter.create fails', async () => {
    vi.spyOn(fs, 'create').mockRejectedValueOnce(new Error('disk full'));
    await expect(
      writer.write({ fileClassName: 'Test', folder: 'T', frontmatter: {} }),
    ).rejects.toThrow('disk full');
  });

  it('writes tags as a YAML block list (not inline tag:)', async () => {
    const result = await writer.write({
      fileClassName: 'Test',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker',
      tag: '#type/test-log',
      frontmatter: { x: 1 },
    });

    const written = fs._files[result.path];
    expect(written).toContain('tags:');
    expect(written).toContain('  - type/test-log');
    expect(written).toContain('  - type/tracker');
    // tag (singular) is reserved — should NOT appear in frontmatter
    expect(written).not.toContain('\ntag:');
  });

  it('includes canonical metadata (title, fileClass, created, modified)', async () => {
    const result = await writer.write({
      fileClassName: 'Cannabis Dose Log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker/Cannabis',
      frontmatter: { product: 'Blackberry CBG' },
    });

    const written = fs._files[result.path];
    expect(written).toContain('fileClass: Cannabis Dose Log');
    expect(written).toContain('title:');
    expect(written).toContain('created:');
    expect(written).toContain('modified:');
  });

  it('writes no stale placeholder fields for trimmed Cannabis schema', async () => {
    const result = await writer.write({
      fileClassName: 'Cannabis Dose Log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker/Cannabis',
      frontmatter: { product: 'Blackberry CBG' },
    });

    const written = fs._files[result.path];
    expect(written).not.toContain('grind_quality:');
    expect(written).not.toContain('pack_density:');
    expect(written).not.toContain('chamber_fill_pct:');
    expect(written).not.toContain('draws_total:');
  });

  it('includes current Cannabis fields in the frontmatter when provided', async () => {
    const result = await writer.write({
      fileClassName: 'Cannabis Dose Log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker/Cannabis',
      frontmatter: { product: 'Blackberry CBG', device: 'PAX Mini', route: 'flower', temp: '193°C' },
    });

    const written = fs._files[result.path];
    expect(written).toContain('product:');
    expect(written).toContain('device:');
    expect(written).toContain('route:');
    expect(written).toContain('temp:');
  });

  it('filters internal store keys containing colons', async () => {
    const result = await writer.write({
      fileClassName: 'Test',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker',
      frontmatter: {
        product: 'A',
        'pax_mode:visible': true,
        'temp:options': ['x'],
        'route:visible': false,
      },
    });

    const written = fs._files[result.path];
    expect(written).toContain('product: A');
    expect(written).not.toContain('pax_mode:visible');
    expect(written).not.toContain('temp:options');
    expect(written).not.toContain('route:visible');
  });

  it('writes the per-tracker timeField (consumed_time for Caffeine)', async () => {
    const result = await writer.write({
      fileClassName: 'Caffeine Log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker/Caffeine',
      frontmatter: { product: 'Coffee', caffeine_mg: 100 },
    });

    const written = fs._files[result.path];
    expect(written).toContain('consumed_time:');
    expect(written).not.toContain('\ndose_time:');
  });

  it('skips the time field when template.timeField is null (Sleep)', async () => {
    const result = await writer.write({
      fileClassName: 'Daily Sleep Tracker',
      tag: 'type/sleep',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker/Sleep',
      frontmatter: { mood: 'good', bedtime: '23:00' },
    });

    const written = fs._files[result.path];
    expect(written).not.toContain('\ndose_time:');
    expect(written).not.toContain('\nconsumed_time:');
    expect(written).not.toContain('\nexercise_time:');
    expect(written).not.toContain('\nobserved_time:');
    expect(written).not.toContain('\ncheck_time:');
  });

  it('writes the per-tracker timeField (exercise_time for Exercise)', async () => {
    const result = await writer.write({
      fileClassName: 'Exercise Log',
      tag: 'type/exercise-log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker/Exercise',
      frontmatter: { exercise_type: 'Running' },
    });

    const written = fs._files[result.path];
    expect(written).toContain('exercise_time:');
  });

  it('writes the per-tracker timeField (observed_time for Observation)', async () => {
    const result = await writer.write({
      fileClassName: 'Observation Log',
      tag: 'type/observation-log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker/Observation',
      frontmatter: { observation: 'Felt tired' },
    });

    const written = fs._files[result.path];
    expect(written).toContain('observed_time:');
  });

  it('writes the per-tracker timeField (check_time for AuDHD)', async () => {
    const result = await writer.write({
      fileClassName: 'AuDHD Log',
      tag: 'type/audhd-log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker/AuDHD',
      frontmatter: { trigger: 'Loud noise' },
    });

    const written = fs._files[result.path];
    expect(written).toContain('check_time:');
  });

  it('accepts user override of time field value', async () => {
    const result = await writer.write({
      fileClassName: 'Caffeine Log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      folder: 'Tracker/Caffeine',
      frontmatter: { product: 'Tea', consumed_time: '14:30' },
    });

    const written = fs._files[result.path];
    expect(written).toContain('consumed_time: "14:30"');
  });

  it('uses the user-selected time for the filename timestamp', async () => {
    const result = await writer.write({
      fileClassName: 'Cannabis Dose Log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      tag: 'type/cannabis-dose-log',
      folder: 'Tracker/Cannabis',
      frontmatter: { product: 'Test', dose_time: '13:45' },
      now: new Date(2026, 5, 19, 14, 2),
    });

    const filename = result.path.split('/').pop() || '';
    expect(filename).toContain('1345');
    expect(filename).not.toContain('1402');
  });

  it('uses the user-selected time for the created frontmatter field', async () => {
    const result = await writer.write({
      fileClassName: 'Caffeine Log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      tag: 'type/caffeine-log',
      folder: 'Tracker/Caffeine',
      frontmatter: { product: 'Coffee', consumed_time: '08:30' },
      now: new Date(2026, 5, 19, 9, 15),
    });

    const written = fs._files[result.path];
    expect(written).toContain('created: 2026-06-19T08:30');
    expect(written).not.toContain('created: 2026-06-19T09:15');
  });

  it('falls back to submit time when no user time value is provided', async () => {
    const result = await writer.write({
      fileClassName: 'Cannabis Dose Log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      tag: 'type/cannabis-dose-log',
      folder: 'Tracker/Cannabis',
      frontmatter: { product: 'Test' },
      now: new Date(2026, 5, 19, 14, 30),
    });

    const filename = result.path.split('/').pop() || '';
    expect(filename).toContain('1430');
  });

  it('falls back to submit time for trackers with no timeField (Sleep)', async () => {
    const result = await writer.write({
      fileClassName: 'Daily Sleep Tracker',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      tag: 'type/sleep',
      folder: 'Tracker/Sleep',
      frontmatter: { mood: 'good' },
      now: new Date(2026, 5, 19, 7, 0),
    });

    const filename = result.path.split('/').pop() || '';
    expect(filename).toContain('0700');
  });

  it('writes Wind-Down with a date-only filename, title, and alias', async () => {
    const result = await writer.write({
      fileClassName: '🌙 Wind-Down Routine',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      tag: 'type/night-routine',
      folder: '1. Projects/Personal Development/Trackers/Self Care/Evening',
      frontmatter: { phone_away: true },
      now: new Date(2026, 6, 14, 18, 58),
    });

    expect(result.path).toBe(
      '1. Projects/Personal Development/Trackers/Self Care/Evening/🌙 Wind-Down Routine - 2026-07-14.md',
    );

    const written = fs._files[result.path];
    expect(written).toContain('title: 🌙 Wind-Down Routine - 2026-07-14');
    expect(written).toContain('aliases:');
    expect(written).toContain('  - 🌙 Wind-Down Routine - 2026-07-14');
    expect(written).not.toContain('1858');
  });

  it('uses the date from now but time from the user value', async () => {
    const result = await writer.write({
      fileClassName: 'Cannabis Dose Log',
      trackerConfigs: ALL_TRACKER_CONFIGS,
      tag: 'type/cannabis-dose-log',
      folder: 'Tracker/Cannabis',
      frontmatter: { product: 'Test', dose_time: '23:59' },
      now: new Date(2026, 5, 19, 0, 5),
    });

    const written = fs._files[result.path];
    expect(written).toContain('created: 2026-06-19T23:59');
    const filename = result.path.split('/').pop() || '';
    expect(filename).toContain('2026-06-19');
    expect(filename).toContain('2359');
  });
});
