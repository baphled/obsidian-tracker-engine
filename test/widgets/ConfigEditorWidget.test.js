// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigEditorWidget } from '../../src/widgets/ConfigEditorWidget.js';
import { createTestI18n } from '../helpers/i18n.js';

describe('ConfigEditorWidget', () => {
  /** @type {ConfigEditorWidget} */
  let widget;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {*} */
  let i18n;

  beforeEach(() => {
    widget = new ConfigEditorWidget();
    container = document.createElement('div');
    i18n = createTestI18n();
  });

  it('renders notice when no configStore on ctx', () => {
    widget.render(container, { i18n });
    expect(container.textContent).toContain('no config store available');
  });

  it('renders notice when configStore has no configs', () => {
    const emptyStore = {
      allConfigs: () => ({}),
      tags: () => [],
    };
    widget.render(container, { configStore: emptyStore, i18n });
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
    widget.render(container, { configStore: mockStore, i18n });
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
    widget.render(container, { configStore: mockStore, i18n });
    expect(container.textContent).toContain('Old');
  });
});
