// @ts-nocheck
import { describe, it, expect, beforeEach } from 'vitest';
import { SpoonsOMeterWidget } from '../../src/widgets/SpoonsOMeterWidget.js';

const baseRead = {
  date: '2026-08-18',
  believed: 8,
  modelled: 6,
  spent: null,
  debt: { total: 0, breakdown: {} },
  divergence: { flag: false, delta: 2, kind: null },
};

describe('SpoonsOMeterWidget', () => {
  let container;
  let meter;

  beforeEach(() => {
    container = document.createElement('div');
  });

  const render = async (read, extraMeter = {}) => {
    meter = { read: () => read, debtExplanation: () => null, ...extraMeter };
    const w = new SpoonsOMeterWidget({ meter });
    await w.render({}, container, { dateISO: read.date });
  };

  it('renders the three bars and labels', async () => {
    await render({ ...baseRead, modelled: 8, divergence: { flag: false, delta: 0, kind: null } });
    expect(container.textContent).toContain('Believed');
    expect(container.textContent).toContain('Modelled');
    expect(container.textContent).toContain('Spent');
  });

  it('renders the divergence banner when flagged', async () => {
    await render({ ...baseRead, divergence: { flag: true, delta: 3, kind: 'overspend-risk' } });
    expect(container.textContent).toContain('Overspend risk');
    expect(container.textContent).toContain('Δ believed − modelled = 3');
  });

  it('renders a carry-over debt indicator when debt is present', async () => {
    await render({
      ...baseRead,
      debt: { total: 2.5, breakdown: { maskingYesterday: 1.5, weekendSocial: 1 } },
    }, {
      debtExplanation: () => '−2.5 carry-over (1.5 social/masking from 2026-08-17)',
    });
    expect(container.textContent).toContain('Carry-over debt: −2.5');
    expect(container.textContent).toContain('yesterday/weekend');
    expect(container.textContent).toContain('social/masking from 2026-08-17');
  });

  it('explains WHY the model is low when sleep was fine', async () => {
    await render({
      ...baseRead,
      modelled: 4,
      believed: 8,
      debt: { total: 3, breakdown: { maskingYesterday: 3 } },
      divergence: { flag: true, delta: 4, kind: 'overspend-risk' },
    }, {
      debtExplanation: () => '−3 carry-over (3 social/masking from 2026-08-17)',
    });
    expect(container.textContent).toContain('of which −3 is carry-over debt');
  });

  it('renders no debt line when there is no carry-over debt', async () => {
    await render(baseRead);
    expect(container.textContent).not.toContain('Carry-over debt');
  });

  it('renders nothing when the meter throws', async () => {
    const w = new SpoonsOMeterWidget({ meter: { read: () => { throw new Error('boom'); } } });
    await w.render({}, container, {});
    expect(container.textContent).toBe('');
  });
});
