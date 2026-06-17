// @ts-check
import { describe, it, expect, vi } from 'vitest';
import { registerOpenDashboardCommand } from '../../../src/plugin/commands/open-dashboard.js';

/**
 * Creates a minimal mock plugin with call recording.
 * @param {Object} [app]
 * @returns {{ plugin: any, commands: Array<any> }}
 */
function createMockPlugin(app = createMockApp()) {
  const commands = [];
  return {
    plugin: {
      app,
      addCommand(cmd) {
        commands.push(cmd);
      },
    },
    commands,
  };
}

/**
 * Creates a mock app with workspace stubs needed by the command.
 * @param {Object} [overrides]
 * @returns {any}
 */
function createMockApp(overrides = {}) {
  return {
    workspace: {
      getRightLeaf: vi.fn(() => ({
        setViewState: vi.fn(async () => {}),
      })),
      setActiveLeaf: vi.fn(),
      ...overrides.workspace,
    },
  };
}

/**
 * Creates a mock ExplorerView constructor.
 * @returns {{ ExplorerView: Function, instances: Array<any> }}
 */
function createMockExplorerView() {
  const instances = [];
  function ExplorerView(leaf) {
    this.leaf = leaf;
    instances.push(this);
  }
  ExplorerView.prototype.getViewType = () => 'tracker-engine-explorer';
  return { ExplorerView, instances };
}

describe('registerOpenDashboardCommand', () => {
  it('registers command with correct id and name', () => {
    const { plugin, commands } = createMockPlugin();
    const { ExplorerView } = createMockExplorerView();

    registerOpenDashboardCommand(plugin, ExplorerView);

    expect(commands).toHaveLength(1);
    expect(commands[0].id).toBe('open-tracker-dashboard');
    expect(commands[0].name).toBe('Open Dashboard');
  });

  it('callback opens ExplorerView in right leaf', async () => {
    const app = createMockApp();
    const { plugin, commands } = createMockPlugin(app);
    const { ExplorerView } = createMockExplorerView();

    registerOpenDashboardCommand(plugin, ExplorerView);

    const cmd = commands[0];
    await cmd.callback();

    expect(app.workspace.getRightLeaf).toHaveBeenCalledWith(false);
  });

  it('callback sets view state with correct view type', async () => {
    const mockLeaf = { setViewState: vi.fn(async () => {}) };
    const app = createMockApp({ workspace: { getRightLeaf: vi.fn(() => mockLeaf) } });
    const { plugin, commands } = createMockPlugin(app);
    const { ExplorerView } = createMockExplorerView();

    registerOpenDashboardCommand(plugin, ExplorerView);

    await commands[0].callback();

    expect(mockLeaf.setViewState).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'tracker-engine-explorer',
        active: true,
      }),
    );
  });

  it('callback activates the leaf', async () => {
    const mockLeaf = { setViewState: vi.fn(async () => {}) };
    const app = createMockApp({ workspace: { getRightLeaf: vi.fn(() => mockLeaf) } });
    const { plugin, commands } = createMockPlugin(app);
    const { ExplorerView } = createMockExplorerView();

    registerOpenDashboardCommand(plugin, ExplorerView);

    await commands[0].callback();

    expect(app.workspace.setActiveLeaf).toHaveBeenCalledWith(mockLeaf);
  });

  it('callback handles missing workspace gracefully', async () => {
    const { plugin, commands } = createMockPlugin({ workspace: null });
    const { ExplorerView } = createMockExplorerView();

    registerOpenDashboardCommand(plugin, ExplorerView);

    // Should not throw
    await expect(commands[0].callback()).resolves.toBeUndefined();
  });

  it('callback executes without throwing', async () => {
    const app = createMockApp();
    const { plugin, commands } = createMockPlugin(app);
    const { ExplorerView } = createMockExplorerView();

    registerOpenDashboardCommand(plugin, ExplorerView);

    await expect(commands[0].callback()).resolves.toBeUndefined();
  });
});
