// @ts-check
/**
 * Vault migration helper — scans vault for old CustomJS view patterns and
 * generates replacement blocks for the new plugin API.
 *
 * Functions never write without explicit `migrateNote()` call.
 * `dryRun` must never write to files.
 *
 * @module
 */

const OLD_PATTERN = /cJS\(\)\.(\w+)\.render\(dv\)/g;

/**
 * Scan vault content for old CustomJS view blocks.
 * Returns array of match info with path, match text, and inferred fileClass.
 *
 * @param {Object} vault — mock-compatible vault object with read() method
 * @param {string[]} paths — array of note paths to scan
 * @returns {Promise<Array<{ path: string, match: string, fileClass: string }>>}
 */
export async function findOldViewBlocks(vault, paths) {
  const results = [];
  for (const path of paths) {
    const content = await vault.read(path);
    let match;
    while ((match = OLD_PATTERN.exec(content)) !== null) {
      results.push({
        path,
        match: match[0],
        fileClass: match[1].replace(/Log$/, ''),
      });
    }
  }
  return results;
}

/**
 * Generate the replacement DataviewJS block for the given fileClass.
 *
 * @param {string} fileClass — the FileClass name (without "Log" suffix)
 * @returns {string}
 */
export function generateNewBlock(fileClass) {
  return `app.plugins.plugins['tracker-engine'].renderView(dv)`;
}

/**
 * Replace old blocks in a vault note with new plugin API calls.
 * Preserves surrounding content — only modifies the matched lines.
 *
 * @param {Object} vault — vault object with read() and modify()
 * @param {string} path — note path
 * @param {Array<{ match: string, fileClass: string }>} replacements — replacement specs
 * @returns {Promise<number>} — number of replacements made
 */
export async function migrateNote(vault, path, replacements) {
  let content = await vault.read(path);
  let count = 0;
  for (const r of replacements) {
    const newBlock = generateNewBlock(r.fileClass);
    if (content.includes(r.match)) {
      content = content.replace(r.match, newBlock);
      count++;
    }
  }
  if (count > 0) {
    await vault.modify(path, content);
  }
  return count;
}

/**
 * Dry run: returns list of changes without modifying any files.
 *
 * @param {Object} vault — vault object
 * @param {string[]} paths — note paths to scan
 * @returns {Promise<Array<{ path: string, from: string, to: string, fileClass: string }>>}
 */
export async function dryRun(vault, paths) {
  const blocks = await findOldViewBlocks(vault, paths);
  return blocks.map(b => ({
    path: b.path,
    from: b.match,
    to: generateNewBlock(b.fileClass),
    fileClass: b.fileClass,
  }));
}
