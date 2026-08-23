// @ts-check
import { describe, it, expect, vi } from 'vitest';
import { createStore } from '../../../src/plugin/capture/reactive.js';
import { attachTrackerCaptureReactivity, getTrackerCaptureAdapter } from '../../../src/plugin/capture/TrackerCaptureAdapters.js';

describe('TrackerCaptureAdapters', () => {
  it('selects the Cannabis adapter for the Cannabis Dose Log file class', () => {
    const adapter = getTrackerCaptureAdapter('Cannabis Dose Log', { fileClassReader: {} });

    expect(typeof adapter.attach).toBe('function');
    expect(adapter.kind).toBe('cannabis');
  });

  it('returns a no-op adapter for non-Cannabis trackers', () => {
    const adapter = getTrackerCaptureAdapter('Sleep', {});
    const store = createStore();

    expect(adapter.kind).toBe('noop');
    expect(adapter.attach(store)).toBeNull();
  });

  it('delegates attachment through the generic seam', () => {
    const store = createStore();
    const detach = vi.fn();
    const adapter = {
      kind: 'stub',
      attach: vi.fn(() => detach),
    };

    const result = attachTrackerCaptureReactivity(store, {
      fileClassName: 'Cannabis Dose Log',
      captureAdapter: adapter,
    });

    expect(adapter.attach).toHaveBeenCalledWith(store, expect.objectContaining({
      fileClassName: 'Cannabis Dose Log',
    }));
    expect(result).toBe(detach);
  });
});
