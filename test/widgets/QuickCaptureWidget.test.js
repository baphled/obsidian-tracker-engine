// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import { QuickCaptureWidget } from '../../src/widgets/QuickCaptureWidget.js';

/**
 * Minimal TemplaterCapture-like double. Only captureLink is exercised by
 * QuickCaptureWidget; we build real spans so the DOM assertions are honest.
 */
function makeCapture() {
  return {
    captureLink(label, template, logged) {
      const span = document.createElement('span');
      span.className = 'capture-link';
      span.textContent = `${label}|${template}|${logged ? 'done' : 'open'}`;
      return span;
    },
  };
}

describe('QuickCaptureWidget', () => {
  /** @type {HTMLDivElement} */
  let container;
  /** @type {Object} */
  let capture;

  beforeEach(() => {
    container = document.createElement('div');
    capture = makeCapture();
  });

  it('throws when constructed without capture', () => {
    expect(() => new QuickCaptureWidget(/** @type {any} */ ({}))).toThrow(/capture/);
    expect(() => new QuickCaptureWidget(/** @type {any} */ (undefined))).toThrow(/capture/);
  });

  it('renders the Quick capture card with the default item row', async () => {
    const widget = new QuickCaptureWidget({ capture });
    await widget.render({}, container);

    expect(container.textContent).toContain('⚡ Quick capture:');
    // Default items from Home.md section 4.
    expect(container.textContent).toContain('🌿 Cannabis dose');
    expect(container.textContent).toContain('💊 Supplement');
    expect(container.textContent).toContain('📊 State');
    expect(container.textContent).toContain('🧩 AuDHD moment');
  });

  it('renders a capture-link span for each item', async () => {
    const widget = new QuickCaptureWidget({ capture });
    await widget.render({}, container);

    const links = container.querySelectorAll('.capture-link');
    expect(links.length).toBe(4); // the 4 default quick items
  });

  it('passes logged=false to every captureLink (event-cadence: no done state)', async () => {
    const widget = new QuickCaptureWidget({ capture });
    await widget.render({}, container);

    const links = container.querySelectorAll('.capture-link');
    links.forEach((l) => {
      expect(l.textContent).toContain('|open');
      expect(l.textContent).not.toContain('|done');
    });
  });

  it('honours opts.items override', async () => {
    const widget = new QuickCaptureWidget({ capture });
    await widget.render({}, container, {
      items: [
        { label: '🍷 Wine', template: '🍷 Alcohol Log' },
        { label: '🚬 Nicotine', template: '🚬 Nicotine Log' },
      ],
    });

    expect(container.textContent).toContain('🍷 Wine');
    expect(container.textContent).toContain('🚬 Nicotine');
    // Default items are absent when an override is supplied.
    expect(container.textContent).not.toContain('🌿 Cannabis dose');
    expect(container.querySelectorAll('.capture-link').length).toBe(2);
  });

  it('ignores an empty items array and falls back to defaults', async () => {
    const widget = new QuickCaptureWidget({ capture });
    await widget.render({}, container, { items: [] });
    expect(container.querySelectorAll('.capture-link').length).toBe(4);
  });

  it('ignores a non-array items value and falls back to defaults', async () => {
    const widget = new QuickCaptureWidget({ capture });
    await widget.render({}, container, { items: /** @type {any} */ ('not an array') });
    expect(container.querySelectorAll('.capture-link').length).toBe(4);
  });

  it('renders into dv.container when no container arg is supplied', async () => {
    const widget = new QuickCaptureWidget({ capture });
    const dvContainer = document.createElement('div');
    const dv = { container: dvContainer };
    await widget.render(dv, /** @type {any} */ (undefined));
    expect(dvContainer.textContent).toContain('⚡ Quick capture:');
  });

  it('swallows errors from capture.captureLink without crashing', async () => {
    const originalError = console.error;
    console.error = () => {};
    try {
      const brokenCapture = {
        captureLink() { throw new Error('boom'); },
      };
      const widget = new QuickCaptureWidget({ capture: brokenCapture });
      // Should reject-resolve cleanly (try/catch in render) rather than throw.
      await expect(widget.render({}, container)).resolves.toBeUndefined();
    } finally {
      console.error = originalError;
    }
  });

  it('renders the card with the Home.md section-4 styling', async () => {
    const widget = new QuickCaptureWidget({ capture });
    await widget.render({}, container);
    const card = container.firstElementChild;
    expect(card).not.toBeNull();
    // border-left colour matches Home section 4 (green accent).
    expect(/** @type {HTMLElement} */ (card).style.borderLeft).toContain('3px');
    expect(/** @type {HTMLElement} */ (card).style.cssText).toContain('flex');
    expect(/** @type {HTMLElement} */ (card).style.cssText).toContain('flex-wrap');
  });
});
