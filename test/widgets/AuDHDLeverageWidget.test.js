// @ts-check
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuDHDLeverageWidget } from '../../src/widgets/AuDHDLeverageWidget';
import { MockDataviewAdapter } from '../mocks/MockDataviewAdapter.js';

describe('AuDHDLeverageWidget', () => {
  /** @type {AuDHDLeverageWidget} */
  let widget;
  /** @type {MockDataviewAdapter} */
  let dv;
  /** @type {HTMLDivElement} */
  let container;
  /** @type {{ safePagesByTag: ReturnType<typeof vi.fn> }} */
  let queries;
  /** @type {{ isAnswered: ReturnType<typeof vi.fn>, isLinkValue: ReturnType<typeof vi.fn>, linkTarget: ReturnType<typeof vi.fn> }} */
  let format;

  beforeEach(() => {
    dv = new MockDataviewAdapter();
    queries = { safePagesByTag: vi.fn() };
    format = { isAnswered: vi.fn(), isLinkValue: vi.fn(), linkTarget: vi.fn() };

    widget = new AuDHDLeverageWidget({ queries, format });

    container = document.createElement('div');
  });

  it('renders leverage readout correctly', async () => {
    queries.safePagesByTag.mockReturnValue([
      { valence: 'strength', domain: 'Focus', lever: 'Morning routine' },
      { valence: 'strain', domain: 'Focus', lever: 'Loud noise' },
    ]);

    await widget.render(dv, container);

    expect(container.textContent).toContain("What's working");
    expect(container.textContent).toContain('strength');
    expect(container.textContent).toContain('strain');
  });

});
