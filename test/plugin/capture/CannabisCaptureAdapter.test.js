import { describe, it, expect } from 'vitest';
import { createStore } from '../../../src/plugin/capture/reactive.js';
import { createCannabisCaptureAdapter } from '../../../src/plugin/capture/CannabisCaptureAdapter.js';

describe('CannabisCaptureAdapter', () => {
  it('seeds the most recent Cannabis product and device when recent doses are provided', () => {
    const store = createStore();
    const adapter = createCannabisCaptureAdapter({ fileClassReader: {} });

    adapter.attach(store, {
      recentDoses: [
        { label: 'Most recent', product: 'SOMAÍ T10:C10', device: 'PAX Mini' },
      ],
    });

    expect(store.get('product')).toBe('SOMAÍ T10:C10');
    expect(store.get('device')).toBe('PAX Mini');
  });
});
