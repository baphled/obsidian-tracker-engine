// @ts-check
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  findOldViewBlocks,
  generateNewBlock,
  migrateNote,
  dryRun,
} from '../../src/plugin/migrate.js';

describe('migrate', () => {
  /** @type {{ read: ReturnType<typeof vi.fn>, modify: ReturnType<typeof vi.fn> }} */
  let mockVault;

  beforeEach(() => {
    mockVault = {
      read: vi.fn().mockResolvedValue(''),
      modify: vi.fn().mockResolvedValue(),
    };
  });

  describe('findOldViewBlocks', () => {
    it('detects CustomJS patterns like cJS().CaffeineLog.render(dv)', async () => {
      mockVault.read.mockResolvedValue(
        'Some text\ncJS().CaffeineLog.render(dv)\nMore text',
      );
      const results = await findOldViewBlocks(mockVault, ['Tracker/Daily.md']);
      expect(results).toHaveLength(1);
      expect(results[0]).toEqual({
        path: 'Tracker/Daily.md',
        match: 'cJS().CaffeineLog.render(dv)',
        fileClass: 'Caffeine',
      });
    });

    it('handles multiple matches in one file', async () => {
      mockVault.read.mockResolvedValue(
        'cJS().CaffeineLog.render(dv)\ncJS().AlcoholLog.render(dv)\ncJS().ExerciseLog.render(dv)',
      );
      const results = await findOldViewBlocks(mockVault, ['Tracker/Daily.md']);
      expect(results).toHaveLength(3);
      expect(results[0].fileClass).toBe('Caffeine');
      expect(results[1].fileClass).toBe('Alcohol');
      expect(results[2].fileClass).toBe('Exercise');
    });

    it('returns empty array for clean notes with no matches', async () => {
      mockVault.read.mockResolvedValue(
        'Just a normal note\nNo customJS here\napp.plugins.plugins thing',
      );
      const results = await findOldViewBlocks(mockVault, ['Notes/Clean.md']);
      expect(results).toEqual([]);
    });

    it('scans multiple paths and aggregates results', async () => {
      mockVault.read
        .mockResolvedValueOnce('cJS().FoodLog.render(dv)')
        .mockResolvedValueOnce('no matches here')
        .mockResolvedValueOnce('cJS().AuDHDLog.render(dv)');
      const results = await findOldViewBlocks(mockVault, [
        'a.md',
        'b.md',
        'c.md',
      ]);
      expect(results).toHaveLength(2);
      expect(results[0].path).toBe('a.md');
      expect(results[0].fileClass).toBe('Food');
      expect(results[1].path).toBe('c.md');
      expect(results[1].fileClass).toBe('AuDHD');
    });
  });

  describe('generateNewBlock', () => {
    it('produces correct plugin API call', () => {
      const result = generateNewBlock('Caffeine');
      expect(result).toBe(
        "app.plugins.plugins['tracker-engine'].renderView(dv)",
      );
    });

    it('produces same output regardless of fileClass', () => {
      const a = generateNewBlock('Caffeine');
      const b = generateNewBlock('Alcohol');
      const c = generateNewBlock('Exercise');
      expect(a).toBe(b);
      expect(b).toBe(c);
    });
  });

  describe('migrateNote', () => {
    it('replaces old blocks and preserves surrounding content', async () => {
      const original =
        '# Daily Note\n\ncJS().CaffeineLog.render(dv)\n\nSome other content';
      mockVault.read.mockResolvedValue(original);
      const replacements = [
        {
          match: 'cJS().CaffeineLog.render(dv)',
          fileClass: 'Caffeine',
        },
      ];
      await migrateNote(mockVault, 'daily.md', replacements);
      expect(mockVault.modify).toHaveBeenCalledTimes(1);
      const written = mockVault.modify.mock.calls[0][1];
      expect(written).toContain(
        "app.plugins.plugins['tracker-engine'].renderView(dv)",
      );
      expect(written).toContain('# Daily Note');
      expect(written).toContain('Some other content');
      expect(written).not.toContain('cJS()');
    });

    it('returns correct replacement count', async () => {
      const original =
        'cJS().CaffeineLog.render(dv) and cJS().AlcoholLog.render(dv)';
      mockVault.read.mockResolvedValue(original);
      const replacements = [
        { match: 'cJS().CaffeineLog.render(dv)', fileClass: 'Caffeine' },
        { match: 'cJS().AlcoholLog.render(dv)', fileClass: 'Alcohol' },
      ];
      const count = await migrateNote(mockVault, 'daily.md', replacements);
      expect(count).toBe(2);
    });

    it('does not call modify when no replacements match', async () => {
      mockVault.read.mockResolvedValue('clean content');
      const replacements = [
        { match: 'cJS().CaffeineLog.render(dv)', fileClass: 'Caffeine' },
      ];
      const count = await migrateNote(mockVault, 'daily.md', replacements);
      expect(count).toBe(0);
      expect(mockVault.modify).not.toHaveBeenCalled();
    });
  });

  describe('dryRun', () => {
    it('returns changes without modifying files', async () => {
      mockVault.read.mockResolvedValue('cJS().CaffeineLog.render(dv)');
      const changes = await dryRun(mockVault, ['Tracker/Daily.md']);
      expect(changes).toHaveLength(1);
      expect(changes[0]).toEqual({
        path: 'Tracker/Daily.md',
        from: 'cJS().CaffeineLog.render(dv)',
        to: "app.plugins.plugins['tracker-engine'].renderView(dv)",
        fileClass: 'Caffeine',
      });
      expect(mockVault.modify).not.toHaveBeenCalled();
    });

    it('file content is unchanged after call', async () => {
      const original = 'cJS().ExerciseLog.render(dv)\nmore text';
      mockVault.read.mockResolvedValue(original);
      await dryRun(mockVault, ['fitness.md']);
      expect(mockVault.modify).not.toHaveBeenCalled();
      expect(mockVault.read).toHaveBeenCalledWith('fitness.md');
    });

    it('returns empty array when no patterns found', async () => {
      mockVault.read.mockResolvedValue('nothing to migrate');
      const changes = await dryRun(mockVault, ['clean.md']);
      expect(changes).toEqual([]);
    });
  });
});
