// @ts-check
import { describe, it, expect } from 'vitest';
import { WidgetPreset } from '../../src/widgets/WidgetPreset.js';

describe('WidgetPreset', () => {
  it('creates registry with all standard widgets', () => {
    const reg = WidgetPreset.create();
    const names = reg.names();
    expect(names).toContain('today');
    expect(names).toContain('recent-days');
    expect(names).toContain('insights');
    expect(names).toContain('cannabis-cap');
    expect(names).toContain('new-entry');
    expect(names).toContain('observation');
    expect(names).toContain('config-editor');
    expect(names).toContain('settings-editor');
    expect(names.length).toBe(8);
  });

  it('registered widgets can be instantiated and have render method', () => {
    const reg = WidgetPreset.create();
    for (const name of reg.names()) {
      const WidgetClass = reg.get(name);
      const instance = new WidgetClass();
      expect(typeof instance.render).toBe('function');
    }
  });
});
