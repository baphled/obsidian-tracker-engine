// @ts-check
/**
 * Create Tracker Type command — interactive wizard for creating new tracker types.
 *
 * Registers the "Create Tracker Type" command on a TrackerEnginePlugin instance.
 * The full wizard flow (FuzzySuggestModal / Modal interaction) is deferred;
 * this module provides the command skeleton with graceful dependency handling.
 *
 * @module
 */

import { Modal, Notice } from 'obsidian';

/**
 * Interactive Modal for creating a new tracker type.
 *
 * Collects tracker name, emoji prefix, folder path, and field definitions
 * from the user, then delegates to the provided onSubmit callback.
 */
class CreateTrackerModal extends Modal {
  /**
   * @param {any} app - Obsidian app instance
   * @param {(data: { name: string, emoji: string, folder: string, fields: string[] }) => Promise<void>} onSubmit
   */
  constructor(app, onSubmit) {
    super(app);
    this.onSubmit = onSubmit;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl('h2', { text: 'Create Tracker Type' });

    // Name input
    const nameContainer = contentEl.createEl('div');
    nameContainer.createEl('label', { text: 'Tracker name:' });
    const nameInput = nameContainer.createEl('input', { type: 'text', placeholder: 'e.g. Caffeine' });
    nameInput.style.width = '100%';

    // Emoji input
    const emojiContainer = contentEl.createEl('div');
    emojiContainer.style.marginTop = '12px';
    emojiContainer.createEl('label', { text: 'Emoji prefix (optional):' });
    const emojiInput = emojiContainer.createEl('input', { type: 'text', placeholder: 'e.g. ☕' });
    emojiInput.style.width = '100%';

    // Folder input
    const folderContainer = contentEl.createEl('div');
    folderContainer.style.marginTop = '12px';
    folderContainer.createEl('label', { text: 'Folder path:' });
    const folderInput = folderContainer.createEl('input', { type: 'text', value: 'Tracker/' });
    folderInput.style.width = '100%';

    // Fields input
    const fieldsContainer = contentEl.createEl('div');
    fieldsContainer.style.marginTop = '12px';
    fieldsContainer.createEl('label', { text: 'Fields (comma-separated):' });
    const fieldsInput = fieldsContainer.createEl('input', { type: 'text', placeholder: 'source, mg_estimated, notes' });
    fieldsInput.style.width = '100%';

    // Submit button
    const btnContainer = contentEl.createEl('div');
    btnContainer.style.marginTop = '16px';
    const submitBtn = btnContainer.createEl('button', { text: 'Create' });
    submitBtn.addEventListener('click', () => {
      const name = nameInput.value.trim();
      if (!name) {
        new Notice('Tracker name is required');
        return;
      }
      const fields = fieldsInput.value.split(',').map(f => f.trim()).filter(Boolean);
      this.onSubmit({ name, emoji: emojiInput.value.trim(), folder: folderInput.value.trim(), fields });
      this.close();
    });
  }

  onClose() {
    this.contentEl.empty();
  }
}

/**
 * Serialise a value as a YAML scalar, quoting anything that would otherwise
 * break Obsidian's frontmatter parser (colons, #, {{, leading/trailing
 * spaces, emoji…). Plain [A-Za-z0-9_-]+ passes through unquoted; everything
 * else is emitted as a double-quoted YAML string (JSON string syntax is a
 * YAML double-quoted scalar subset, so this is always safe).
 *
 * @param {string} value
 * @returns {string}
 */
export function yamlScalar(value) {
  const s = String(value);
  if (/^[A-Za-z0-9_-]+$/.test(s)) return s;
  return JSON.stringify(s);
}

/**
 * Build FileClass .md content with frontmatter in the canonical shape
 * FileClassReader consumes: `fields` as a block sequence of
 * `{ name, type, options }` mappings (options as a block mapping with
 * valuesList), or an unindented `fields: []` flow sequence when empty.
 *
 * @param {string} fullName — FileClass name (may include emoji prefix)
 * @param {string[]} fields — field names
 * @returns {string} — full file content including --- delimiters
 */
export function buildFileClassFrontmatter(fullName, fields) {
  const lines = ['---', `name: ${yamlScalar(fullName)}`];
  if (!fields || fields.length === 0) {
    lines.push('fields: []');
  } else {
    lines.push('fields:');
    for (const f of fields) {
      lines.push(`  - name: ${yamlScalar(f)}`);
      lines.push('    type: Input');
      lines.push('    options:');
      lines.push('      valuesList: {}');
    }
  }
  lines.push('---', '');
  return lines.join('\n');
}

/**
 * Register the create-tracker-type command on the given plugin instance.
 *
 * @param {{ addCommand: (cmd: { id: string, name: string, callback: () => Promise<void> }) => void, app?: any }} plugin — TrackerEnginePlugin instance
 */
export function registerCreateTrackerCommand(plugin) {
  plugin.addCommand({
    id: 'create-tracker-type',
    name: 'Create Tracker Type',
    callback: async () => {
      try {
        await _runCreateTrackerWizard(plugin);
      } catch (/** @type {any} */ err) {
        console.warn('[CreateTrackerCommand] wizard failed:', err);
      }
    },
  });
}

/**
 * Interactive wizard: name, emoji prefix, folder path, required fields.
 *
 * Uses Obsidian FuzzySuggestModal or Modal for multi-step input.
 * Creates FileClass .md file in Class/ directory with correct frontmatter,
 * generates field definitions from user input, and registers the new
 * tracker type in settings via saveSettings.
 *
 * Currently a placeholder — full wizard UI is deferred pending Modal
 * testing infrastructure in jsdom.
 *
 * @param {{ app?: any }} plugin — TrackerEnginePlugin instance
 * @returns {Promise<void>}
 * @private
 */
async function _runCreateTrackerWizard(plugin) {
  if (!plugin.app) return;
  const { vault } = plugin.app;
  if (!vault) return;

  return new Promise((resolve) => {
    const modal = new CreateTrackerModal(plugin.app, async (data) => {
      try {
        const { name, emoji, folder, fields } = data;
        const emojiPrefix = emoji ? `${emoji} ` : '';
        const fullName = `${emojiPrefix}${name} Log`;

        // Generate FileClass frontmatter (canonical FileClassReader shape)
        const content = buildFileClassFrontmatter(fullName, fields);

        const path = `Class/${fullName}.md`;

        // Check if already exists
        let exists = false;
        try {
          exists = await vault.adapter.exists(path);
        } catch (_) { /* adapter may not support exists */ }

        if (exists) {
          new Notice(`Tracker type already exists: ${fullName}`);
          resolve(null);
          return;
        }

        await vault.create(path, content);
        new Notice(`Created tracker type: ${fullName}`);

        // Generate tag from name (e.g., "Caffeine" -> "type/caffeine-log")
        const tag = `type/${name.toLowerCase().replace(/\s+/g, '-')}-log`;
        
        // Add to plugin settings trackerConfigs
        if (!plugin._settings.trackerConfigs) {
          plugin._settings.trackerConfigs = {};
        }
        plugin._settings.trackerConfigs[tag] = {
          label: name,
          icon: emoji || '📋',
          folder: folder || `Tracker/${name}`,
          required: fields.filter(f => f !== 'notes'), // all except notes are required by default
          active: true,
          template: ''
        };
        
        // Persist settings
        await plugin.saveSettings(plugin._settings);
        
        resolve(path);
      } catch (err) {
        new Notice(`Failed to create tracker type: ${err.message}`);
        console.warn('[CreateTrackerCommand] write failed:', err);
        resolve(null);
      }
    });
    modal.open();
  });
}
