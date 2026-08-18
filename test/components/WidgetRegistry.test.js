// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { WidgetRegistry } from '../../src/components/WidgetRegistry.js';

describe('WidgetRegistry', () => {
  /** @type {WidgetRegistry} */
  let registry;

  beforeEach(() => {
    registry = new WidgetRegistry();
  });

  it('returns null for unknown widget names', () => {
    expect(registry.get('nonexistent')).toBeNull();
  });

  it('returns null for null/undefined names', () => {
    expect(registry.get(null)).toBeNull();
    expect(registry.get(undefined)).toBeNull();
  });

  it('registers and retrieves a widget by name', () => {
    const FakeWidget = class {};
    registry.register('test', FakeWidget);
    expect(registry.get('test')).toBe(FakeWidget);
  });

  it('registers a widget under multiple names', () => {
    const FakeWidget = class {};
    registry.register(['foo', 'bar'], FakeWidget);
    expect(registry.get('foo')).toBe(FakeWidget);
    expect(registry.get('bar')).toBe(FakeWidget);
  });

  it('resolves parameterised names by base key', () => {
    const ByWidget = class {};
    registry.register('by', ByWidget);
    expect(registry.get('by:form')).toBe(ByWidget);
    expect(registry.get('by:date')).toBe(ByWidget);
  });

  it('returns null for non-string get', () => {
    expect(registry.get(123)).toBeNull();
    expect(registry.get({})).toBeNull();
  });

  it('parse param from parameterised name', () => {
    expect(registry.paramOf('by:form')).toBe('form');
    expect(registry.paramOf('base:param:extra')).toBe('param:extra');
    expect(registry.paramOf('today')).toBeNull();
    expect(registry.paramOf(null)).toBeNull();
    expect(registry.paramOf('')).toBeNull();
  });

  it('lists all registered names', () => {
    registry.register('a', class {});
    registry.register('b', class {});
    const names = registry.names();
    expect(names).toContain('a');
    expect(names).toContain('b');
  });

  it('unregisters a single name', () => {
    const W = class {};
    registry.register('test', W);
    expect(registry.get('test')).toBe(W);
    registry.unregister('test');
    expect(registry.get('test')).toBeNull();
  });

  it('clears all registrations', () => {
    registry.register('a', class {});
    registry.register('b', class {});
    registry.clear();
    expect(registry.names()).toEqual([]);
  });

  it('does not register empty names', () => {
    registry.register('', class {});
    expect(registry.names()).toEqual([]);
  });

  it('allows re-registration (replaces)', () => {
    const W1 = class {};
    const W2 = class {};
    registry.register('test', W1);
    registry.register('test', W2);
    expect(registry.get('test')).toBe(W2);
  });

  it('is initially empty', () => {
    expect(registry.names()).toEqual([]);
  });
});

describe('registerBuiltinWidgets / registerPersonalWidgets', () => {
  it('registers the full supported dashboard widget set (Phase 1)', async () => {
    const { registerBuiltinWidgets } = await import('../../src/components/WidgetRegistry.js');
    const { registerPersonalWidgets } = await import('../../src/personal/widgets.js');
    const reg = new WidgetRegistry();
    registerBuiltinWidgets(reg, {});
    registerPersonalWidgets(reg, {});
    expect(reg.names().sort()).toEqual([
      'audhd-leverage',
      'capacity-dashboard',
      'day-overview',
      'forecast',
      'incomplete-logs',
      'inventory',
      'monthly-board',
      'quick-capture',
      'sleep-cannabis-correlation',
      'spoons-o-meter',
      'state-comparison',
      'to-log-complete',
      'today-board',
      'tracker-dashboard',
      'weekly-board',
      'yearly-board',
    ]);
  });
});
