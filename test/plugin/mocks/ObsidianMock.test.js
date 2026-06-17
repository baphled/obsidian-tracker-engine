// @ts-check

import { describe, it, expect } from 'vitest';
import {
  Plugin,
  ItemView,
  PluginSettingTab,
  Notice,
  Modal,
  Setting,
  createMockApp,
} from './ObsidianMock.js';

// ---------------------------------------------------------------------------
// Plugin
// ---------------------------------------------------------------------------
describe('Plugin', () => {
  it('stores app property', () => {
    const app = { id: 1 };
    const plugin = new Plugin(app);
    expect(plugin.app).toBe(app);
  });

  it('defaults app to null when omitted', () => {
    const plugin = new Plugin();
    expect(plugin.app).toBeNull();
  });

  it('records addCommand calls', () => {
    const plugin = new Plugin();
    const cmd = { id: 'test', name: 'Test' };
    plugin.addCommand(cmd);
    expect(plugin._calls.addCommand).toHaveLength(1);
    expect(plugin._calls.addCommand[0]).toEqual(cmd);
  });

  it('records multiple addCommand calls', () => {
    const plugin = new Plugin();
    plugin.addCommand({ id: 'a' });
    plugin.addCommand({ id: 'b' });
    expect(plugin._calls.addCommand).toHaveLength(2);
  });

  it('records addSettingTab calls', () => {
    const plugin = new Plugin();
    const tab = { id: 'settings' };
    plugin.addSettingTab(tab);
    expect(plugin._calls.addSettingTab).toHaveLength(1);
    expect(plugin._calls.addSettingTab[0]).toEqual(tab);
  });

  it('records registerView calls with type and constructor', () => {
    const plugin = new Plugin();
    const ViewCtor = class {};
    plugin.registerView('my-view', ViewCtor);
    expect(plugin._calls.registerView).toHaveLength(1);
    expect(plugin._calls.registerView[0].type).toBe('my-view');
    expect(plugin._calls.registerView[0].ctor).toBe(ViewCtor);
  });

  it('loadData returns null before saveData is called', async () => {
    const plugin = new Plugin();
    const data = await plugin.loadData();
    expect(data).toBeNull();
  });

  it('saveData then loadData round-trips data', async () => {
    const plugin = new Plugin();
    const payload = { theme: 'dark', items: [1, 2, 3] };
    await plugin.saveData(payload);
    const loaded = await plugin.loadData();
    expect(loaded).toEqual(payload);
  });

  it('loadData returns updated data after second saveData', async () => {
    const plugin = new Plugin();
    await plugin.saveData({ version: 1 });
    await plugin.saveData({ version: 2 });
    const loaded = await plugin.loadData();
    expect(loaded).toEqual({ version: 2 });
  });
});

// ---------------------------------------------------------------------------
// ItemView
// ---------------------------------------------------------------------------
describe('ItemView', () => {
  it('stores leaf from constructor', () => {
    const leaf = { id: 'leaf-1' };
    const view = new ItemView(leaf);
    expect(view.leaf).toBe(leaf);
  });

  it('containerEl is a real DOM element', () => {
    const view = new ItemView({});
    const el = view.containerEl;
    expect(el).toBeInstanceOf(HTMLElement);
    expect(el.tagName).toBe('DIV');
  });

  it('containerEl returns the same element on repeated access', () => {
    const view = new ItemView({});
    const first = view.containerEl;
    const second = view.containerEl;
    expect(first).toBe(second);
  });

  it('getViewType returns empty string', () => {
    const view = new ItemView({});
    expect(view.getViewType()).toBe('');
  });

  it('onOpen and onClose are callable without error', () => {
    const view = new ItemView({});
    expect(() => view.onOpen()).not.toThrow();
    expect(() => view.onClose()).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// PluginSettingTab
// ---------------------------------------------------------------------------
describe('PluginSettingTab', () => {
  it('stores app and plugin from constructor', () => {
    const app = { id: 'app' };
    const plugin = { id: 'plugin' };
    const tab = new PluginSettingTab(app, plugin);
    expect(tab.app).toBe(app);
    expect(tab.plugin).toBe(plugin);
  });

  it('containerEl is a real DOM element', () => {
    const tab = new PluginSettingTab({}, {});
    const el = tab.containerEl;
    expect(el).toBeInstanceOf(HTMLElement);
    expect(el.tagName).toBe('DIV');
  });

  it('containerEl returns the same element on repeated access', () => {
    const tab = new PluginSettingTab({}, {});
    expect(tab.containerEl).toBe(tab.containerEl);
  });

  it('display is callable without error', () => {
    const tab = new PluginSettingTab({}, {});
    expect(() => tab.display()).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Notice
// ---------------------------------------------------------------------------
describe('Notice', () => {
  it('records message', () => {
    const notice = new Notice('Hello world');
    expect(notice.message).toBe('Hello world');
  });

  it('records optional timeout', () => {
    const notice = new Notice('Saved', 5000);
    expect(notice.message).toBe('Saved');
    expect(notice.timeout).toBe(5000);
  });

  it('timeout is undefined when omitted', () => {
    const notice = new Notice('Test');
    expect(notice.timeout).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------------
describe('Modal', () => {
  it('stores app from constructor', () => {
    const app = { id: 'app' };
    const modal = new Modal(app);
    expect(modal.app).toBe(app);
  });

  it('contentEl is a real DOM element', () => {
    const modal = new Modal({});
    const el = modal.contentEl;
    expect(el).toBeInstanceOf(HTMLElement);
    expect(el.tagName).toBe('DIV');
  });

  it('contentEl returns the same element on repeated access', () => {
    const modal = new Modal({});
    expect(modal.contentEl).toBe(modal.contentEl);
  });

  it('open and close are callable without error', () => {
    const modal = new Modal({});
    expect(() => modal.open()).not.toThrow();
    expect(() => modal.close()).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Setting
// ---------------------------------------------------------------------------
describe('Setting', () => {
  it('stores containerEl from constructor', () => {
    const container = document.createElement('div');
    const setting = new Setting(container);
    expect(setting.containerEl).toBe(container);
  });

  it('setName is chainable and records call', () => {
    const setting = new Setting(document.createElement('div'));
    const result = setting.setName('My Setting');
    expect(result).toBe(setting);
    expect(setting._calls.setName).toEqual(['My Setting']);
  });

  it('setDesc is chainable and records call', () => {
    const setting = new Setting(document.createElement('div'));
    const result = setting.setDesc('A description');
    expect(result).toBe(setting);
    expect(setting._calls.setDesc).toEqual(['A description']);
  });

  it('addToggle is chainable and records callback', () => {
    const cb = () => {};
    const setting = new Setting(document.createElement('div'));
    const result = setting.addToggle(cb);
    expect(result).toBe(setting);
    expect(setting._calls.addToggle).toHaveLength(1);
    expect(setting._calls.addToggle[0]).toBe(cb);
  });

  it('addSlider is chainable and records callback', () => {
    const cb = () => {};
    const setting = new Setting(document.createElement('div'));
    const result = setting.addSlider(cb);
    expect(result).toBe(setting);
    expect(setting._calls.addSlider).toHaveLength(1);
    expect(setting._calls.addSlider[0]).toBe(cb);
  });

  it('addDropdown is chainable and records callback', () => {
    const cb = () => {};
    const setting = new Setting(document.createElement('div'));
    const result = setting.addDropdown(cb);
    expect(result).toBe(setting);
    expect(setting._calls.addDropdown).toHaveLength(1);
    expect(setting._calls.addDropdown[0]).toBe(cb);
  });

  it('addText is chainable and records callback', () => {
    const cb = () => {};
    const setting = new Setting(document.createElement('div'));
    const result = setting.addText(cb);
    expect(result).toBe(setting);
    expect(setting._calls.addText).toHaveLength(1);
    expect(setting._calls.addText[0]).toBe(cb);
  });

  it('addButton is chainable and records callback', () => {
    const cb = () => {};
    const setting = new Setting(document.createElement('div'));
    const result = setting.addButton(cb);
    expect(result).toBe(setting);
    expect(setting._calls.addButton).toHaveLength(1);
    expect(setting._calls.addButton[0]).toBe(cb);
  });

  it('full chain: setName → setDesc → addToggle → addText', () => {
    const setting = new Setting(document.createElement('div'));
    const toggleCb = () => {};
    const textCb = () => {};
    const result = setting
      .setName('Enable')
      .setDesc('Toggle feature')
      .addToggle(toggleCb)
      .addText(textCb);
    expect(result).toBe(setting);
    expect(setting._calls.setName).toEqual(['Enable']);
    expect(setting._calls.setDesc).toEqual(['Toggle feature']);
    expect(setting._calls.addToggle).toHaveLength(1);
    expect(setting._calls.addText).toHaveLength(1);
  });

  it('records multiple calls to the same method', () => {
    const setting = new Setting(document.createElement('div'));
    setting.setName('First');
    setting.setName('Second');
    expect(setting._calls.setName).toEqual(['First', 'Second']);
  });
});

// ---------------------------------------------------------------------------
// createMockApp
// ---------------------------------------------------------------------------
describe('createMockApp', () => {
  it('returns an app object with required top-level keys', () => {
    const app = createMockApp();
    expect(app).toHaveProperty('plugins');
    expect(app).toHaveProperty('vault');
    expect(app).toHaveProperty('metadataCache');
    expect(app).toHaveProperty('workspace');
  });

  it('provides dataview api with page and pages stubs', () => {
    const app = createMockApp();
    const dvApi = app.plugins.plugins.dataview.api;
    expect(typeof dvApi.page).toBe('function');
    expect(typeof dvApi.pages).toBe('function');
  });

  it('dataview page() returns null by default', () => {
    const app = createMockApp();
    expect(app.plugins.plugins.dataview.api.page('some/path')).toBeNull();
  });

  it('dataview pages() returns empty array by default', () => {
    const app = createMockApp();
    expect(app.plugins.plugins.dataview.api.pages('tag')).toEqual([]);
  });

  it('provides vault with read and modify stubs', () => {
    const app = createMockApp();
    expect(typeof app.vault.read).toBe('function');
    expect(typeof app.vault.modify).toBe('function');
  });

  it('vault read() resolves to empty string', async () => {
    const app = createMockApp();
    const content = await app.vault.read({ path: 'test.md' });
    expect(content).toBe('');
  });

  it('vault modify() resolves without error', async () => {
    const app = createMockApp();
    await expect(app.vault.modify({ path: 'test.md' }, 'content')).resolves.toBeUndefined();
  });

  it('provides metadataCache with getFileCache stub', () => {
    const app = createMockApp();
    expect(typeof app.metadataCache.getFileCache).toBe('function');
  });

  it('metadataCache getFileCache() returns null', () => {
    const app = createMockApp();
    expect(app.metadataCache.getFileCache({ path: 'test.md' })).toBeNull();
  });

  it('provides workspace with getActiveFile stub', () => {
    const app = createMockApp();
    expect(typeof app.workspace.getActiveFile).toBe('function');
  });

  it('workspace getActiveFile() returns null', () => {
    const app = createMockApp();
    expect(app.workspace.getActiveFile()).toBeNull();
  });

  it('returns a fresh object each call (no shared state)', () => {
    const app1 = createMockApp();
    const app2 = createMockApp();
    expect(app1).not.toBe(app2);
    expect(app1.vault).not.toBe(app2.vault);
    expect(app1.plugins).not.toBe(app2.plugins);
  });
});
