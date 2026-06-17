// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsEditorWidget } from '../../src/widgets/SettingsEditorWidget.js';

describe('SettingsEditorWidget', () => {
  /** @type {SettingsEditorWidget} */
  let widget;
  /** @type {HTMLDivElement} */
  let container;

  beforeEach(() => {
    widget = new SettingsEditorWidget();
    container = document.createElement('div');
  });

  it('renders notice when no settingsStore on ctx', () => {
    widget.render(container, {});
    expect(container.textContent).toContain('no settings store available');
  });

  it('renders notice when settingsStore has no settings', () => {
    const emptyStore = {
      all: () => ({}),
    };
    widget.render(container, { settingsStore: emptyStore });
    expect(container.textContent).toContain('No settings found');
  });

  it('renders settings entries as rows', () => {
    const mockStore = {
      all: () => ({
        cannabis_oil_cap_ml: 30,
        cannabis_flower_cap_g: 60,
        insights_enabled: true,
        default_dashboard_window: 7,
        default_dashboard_sections: ['week', 'month'],
      }),
    };
    widget.render(container, { settingsStore: mockStore });
    expect(container.textContent).toContain('Tracker Settings');
    expect(container.textContent).toContain('Cannabis Oil Cap');
    expect(container.textContent).toContain('30');
    expect(container.textContent).toContain('Yes');
    expect(container.textContent).toContain('week, month');
  });

  it('handles single setting gracefully', () => {
    const singleStore = {
      all: () => ({ insights_enabled: false }),
    };
    widget.render(container, { settingsStore: singleStore });
    expect(container.textContent).toContain('No');
  });
});
