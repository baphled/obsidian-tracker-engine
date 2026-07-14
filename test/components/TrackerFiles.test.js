// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { TrackerFiles } from '../../src/components/TrackerFiles.js';
import { MockFileSystemAdapter } from '../mocks/MockFileSystemAdapter.js';
import { MockObsidianAdapter } from '../mocks/MockObsidianAdapter.js';
import { createTestI18n } from '../helpers/i18n.js';

describe('TrackerFiles', () => {
  /** @type {TrackerFiles} */
  let tf;
  /** @type {MockFileSystemAdapter} */
  let fs;
  /** @type {MockObsidianAdapter} */
  let obs;
  /** @type {ReturnType<typeof createTestI18n>} */
  let i18n;

  beforeEach(() => {
    fs = new MockFileSystemAdapter();
    i18n = createTestI18n();
    obs = new MockObsidianAdapter({ i18n });
    tf = new TrackerFiles({ fsAdapter: fs, obsAdapter: obs, i18n });
  });

  describe('resolveTFile', () => {
    it('returns {file, null} for an existing file', () => {
      fs._addFile('path/to/note.md', '---\nfoo: 1\n---\nbody');
      const result = tf.resolveTFile('path/to/note.md');
      expect(result.file).not.toBeNull();
      expect(result.error).toBeNull();
    });

    it('returns {null, error} for a non-existent path', () => {
      const result = tf.resolveTFile('nonexistent.md');
      expect(result.file).toBeNull();
      expect(result.error).toContain('Could not resolve');
    });
  });

  describe('writeFrontmatter', () => {
    it('returns true and stamps modified on success', async () => {
      fs._addFile('test.md', '---\nfoo: 1\n---\nbody');
      const ok = await tf.writeFrontmatter('test.md', (fm) => { fm.foo = 2; });
      expect(ok).toBe(true);

      const fm = /** @type {any} */ (fs._parseFrontmatter(fs._files['test.md']));
      expect(fm.foo).toBe(2);
      expect(fm.modified).toBeTruthy();
    });

    it('returns false and shows notice on missing file', async () => {
      const ok = await tf.writeFrontmatter('nope.md', (fm) => {});
      expect(ok).toBe(false);
      expect(obs.notifications.some((n) => n.includes('Could not resolve'))).toBe(true);
    });

    it('returns false on processFrontMatter error', async () => {
      fs._addFile('test.md', '---\n---\nbody');
      // Make processFrontMatter throw
      const orig = fs.processFrontMatter.bind(fs);
      fs.processFrontMatter = async () => { throw new Error('write error'); };
      const ok = await tf.writeFrontmatter('test.md', (fm) => {});
      expect(ok).toBe(false);
      expect(obs.notifications.some((n) => n.includes('Write failed'))).toBe(true);
    });
  });

  describe('appendToNotesSection', () => {
    it('appends under existing ## Notes heading', async () => {
      fs._addFile('test.md', '---\n---\nbody\n## Notes\nold note');
      const ok = await tf.appendToNotesSection('test.md', 'new observation');
      expect(ok).toBe(true);
      const content = fs._files['test.md'];
      expect(content).toContain('new observation');
    });

    it('appends under ## 📝 Notes heading', async () => {
      fs._addFile('test.md', '---\n---\nbody\n## 📝 Notes\nold');
      const ok = await tf.appendToNotesSection('test.md', 'new');
      expect(ok).toBe(true);
      const content = fs._files['test.md'];
      expect(content).toContain('new');
    });

    it('creates a new Notes section when no heading found', async () => {
      fs._addFile('test.md', '---\n---\nJust body text');
      const ok = await tf.appendToNotesSection('test.md', 'new note');
      expect(ok).toBe(true);
      const content = fs._files['test.md'];
      expect(content).toContain('## 📝 Notes');
      expect(content).toContain('new note');
    });

    it('returns false for empty content', async () => {
      const ok = await tf.appendToNotesSection('test.md', '');
      expect(ok).toBe(false);
    });

    it('returns false for non-existent file', async () => {
      const ok = await tf.appendToNotesSection('nope.md', 'hello');
      expect(ok).toBe(false);
      expect(obs.notifications.some((n) => n.includes('Could not resolve'))).toBe(true);
    });
  });

  describe('createDatedEntry', () => {
    it('returns null for invalid date', async () => {
      const result = await tf.createDatedEntry('templates/test.md', 'not-a-date');
      expect(result).toBeNull();
      expect(obs.notifications.some((n) => n.includes('Invalid target date'))).toBe(true);
    });

    it('returns null when template not found', async () => {
      const result = await tf.createDatedEntry('nonexistent.md', '2026-06-07');
      expect(result).toBeNull();
      expect(obs.notifications.some((n) => n.includes('Template not found'))).toBe(true);
    });

    it('returns null when templater not available', async () => {
      const noTmplObs = /** @type {any} */ (new MockObsidianAdapter({ i18n }));
      noTmplObs.templater = null;
      const tf2 = new TrackerFiles({ fsAdapter: fs, obsAdapter: noTmplObs, i18n });
      fs._addFile('templates/test.md', '---\n---\ntemplate body');

      const result = await tf2.createDatedEntry('templates/test.md', '2026-06-07');
      expect(result).toBeNull();
      expect(noTmplObs.notifications.some((n) => n.includes('Templater plugin not available'))).toBe(true);
    });

    it('calls templater and notifies on success', async () => {
      fs._addFile('templates/test.md', '---\n---\ntemplate body');

      const result = await tf.createDatedEntry('templates/test.md', '2026-06-07');
      // templater.create_new_note_from_template is called
      expect(obs.calls.some((c) => c.method === 'templater.create_new_note_from_template')).toBe(true);
      // Notification for success
      expect(obs.notifications.some((n) => n.includes('Added entry'))).toBe(true);
    });
  });

  describe('_localStamp', () => {
    it('formats a date as YYYY-MM-DD HH:mm', () => {
      const d = new Date(2026, 5, 7, 14, 30);
      expect(tf._localStamp(d)).toBe('2026-06-07 14:30');
    });
  });
});
