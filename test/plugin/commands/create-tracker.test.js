// @ts-check
import { describe, it, expect, vi } from 'vitest';
import { registerCreateTrackerCommand } from '../../../src/plugin/commands/create-tracker.js';

/**
 * Creates a minimal mock plugin that records addCommand calls.
 * @returns {{ plugin: { addCommand: Function, _calls: { addCommand: Array<any> } } }}
 */
function createMockPlugin() {
  const plugin = {
    /** @type {Array<any>} */
    _calls: { addCommand: [] },
    /**
     * @param {any} cmd
     */
    addCommand(cmd) {
      plugin._calls.addCommand.push(cmd);
    },
  };
  return { plugin };
}

describe('registerCreateTrackerCommand', () => {
  it('registers a command with id "create-tracker-type"', () => {
    const { plugin } = createMockPlugin();
    registerCreateTrackerCommand(plugin);

    expect(plugin._calls.addCommand).toHaveLength(1);
    const cmd = plugin._calls.addCommand[0];
    expect(cmd.id).toBe('create-tracker-type');
  });

  it('registers a command with name "Create Tracker Type"', () => {
    const { plugin } = createMockPlugin();
    registerCreateTrackerCommand(plugin);

    const cmd = plugin._calls.addCommand[0];
    expect(cmd.name).toBe('Create Tracker Type');
  });

  it('registers a command with an async callback', () => {
    const { plugin } = createMockPlugin();
    registerCreateTrackerCommand(plugin);

    const cmd = plugin._calls.addCommand[0];
    expect(typeof cmd.callback).toBe('function');
  });

  it('callback executes without throwing', async () => {
    const { plugin } = createMockPlugin();
    registerCreateTrackerCommand(plugin);

    const cmd = plugin._calls.addCommand[0];
    // The callback is async — should resolve without error
    await expect(cmd.callback()).resolves.toBeUndefined();
  });

  it('handles missing plugin gracefully — no app', async () => {
    const { plugin } = createMockPlugin();
    // Plugin has no app property
    registerCreateTrackerCommand(plugin);

    const cmd = plugin._calls.addCommand[0];
    // Should not throw even without app
    await expect(cmd.callback()).resolves.toBeUndefined();
  });

  it('handles missing vault on app gracefully', async () => {
    const { plugin } = createMockPlugin();
    plugin.app = {}; // app exists but no vault
    registerCreateTrackerCommand(plugin);

    const cmd = plugin._calls.addCommand[0];
    await expect(cmd.callback()).resolves.toBeUndefined();
  });
});
