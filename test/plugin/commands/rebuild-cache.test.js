// @ts-check
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { registerRebuildCacheCommand } from '../../../src/plugin/commands/rebuild-cache.js';

/**
 * Creates a minimal mock plugin with recorded addCommand calls.
 * @returns {{ plugin: any, commands: Array<any> }}
 */
function createMockPlugin() {
  const commands = [];
  return {
    plugin: {
      addCommand(cmd) {
        commands.push(cmd);
      },
    },
    commands,
  };
}

describe('registerRebuildCacheCommand', () => {
  /** @type {{ plugin: any, commands: Array<any> }} */
  let ctx;
  /** @type {any[]} */
  let noticeCalls;

  beforeEach(() => {
    ctx = createMockPlugin();
    noticeCalls = [];

    /**
     * Stub global Notice constructor — records each invocation.
     * @param {string} message
     */
    function MockNotice(message) {
      noticeCalls.push(message);
    }
    vi.stubGlobal('Notice', MockNotice);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete window.TrackerEngine;
  });

  it('registers a command with correct id and name', () => {
    registerRebuildCacheCommand(ctx.plugin);
    expect(ctx.commands).toHaveLength(1);
    const cmd = ctx.commands[0];
    expect(cmd.id).toBe('rebuild-tracker-cache');
    expect(cmd.name).toBe('Rebuild Cache');
  });

  it('callback executes without throwing', async () => {
    registerRebuildCacheCommand(ctx.plugin);
    const cmd = ctx.commands[0];
    await expect(cmd.callback()).resolves.toBeUndefined();
  });

  it('shows success Notice on cache rebuild', async () => {
    registerRebuildCacheCommand(ctx.plugin);
    const cmd = ctx.commands[0];
    await cmd.callback();
    expect(noticeCalls).toContain('Cache rebuilt successfully');
  });

  it('shows error Notice when cache rebuild fails', async () => {
    const errorPlugin = {
      addCommand(cmd) {
        ctx.commands.push(cmd);
      },
    };

    window.TrackerEngine = {
      FileClassReader: function () {
        throw new Error('cache clear failed');
      },
    };

    registerRebuildCacheCommand(errorPlugin);
    const cmd = ctx.commands[0];
    await cmd.callback();

    expect(noticeCalls.some((m) => m.includes('Cache rebuild failed'))).toBe(true);
  });
});
