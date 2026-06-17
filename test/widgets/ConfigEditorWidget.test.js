// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigEditorWidget } from '../../src/widgets/ConfigEditorWidget.js';

describe('ConfigEditorWidget', () => {
  /** @type {ConfigEditorWidget} */
  let widget;
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    widget = new ConfigEditorWidget();
    container = document.createElement('div');
  });

  it('renders notice when no configStore on ctx', () => {
    widget.render(container, {});
    expect(container.textContent).toContain('no config store available');
  });

  it('renders notice when configStore has no configs', () => {
    const emptyStore = {
      allConfigs: () => ({}),
      tags: () => [],
    };
    widget.render(container, { configStore: emptyStore });
    expect(container.textContent).toContain('No tracker configs found');
  });

  it('renders config entries as rows', () => {
    const mockStore = {
      allConfigs: () => ({
        'type/caffeine-log': {
          label: 'Caffeine',
          icon: '☕',
          folder: 'Trackers/Caffeine',
          template: 'templates/caffeine.md',
          required: ['mg_estimated', 'source'],
          active: true,
        },
      }),
      tags: () => ['type/caffeine-log'],
    };
    widget.render(container, { configStore: mockStore });
    expect(container.textContent).toContain('Caffeine');
    expect(container.textContent).toContain('type/caffeine-log');
    expect(container.textContent).toContain('☕');
  });

  it('shows inactive configs', () => {
    const mockStore = {
      allConfigs: () => ({
        'type/old-tracker': {
          label: 'Old',
          active: false,
        },
      }),
      tags: () => ['type/old-tracker'],
    };
    widget.render(container, { configStore: mockStore });
    expect(container.textContent).toContain('Old');
  });
});
