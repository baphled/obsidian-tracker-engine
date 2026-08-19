// @ts-nocheck
import { describe, it, expect, beforeEach } from 'vitest';
import { SpoonsOMeterWidget } from '../../src/widgets/SpoonsOMeterWidget.js';

const baseRead = {
  date: '2026-08-18',
  planned: 6,
  believed: 6, // legacy alias
  modelled: 6,
  spent: 6,
  actualSpent: 6,
  derivedSpent: null,
  restorationCredit: 0,
  debt: { total: 0, breakdown: {} },
  plannedDelta: { flag: false, delta: 0, kind: null, provisional: false },
  capacityDelta: { flag: false, delta: 0, kind: null, provisional: false },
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

  it('renders the three bars with the new labels', async () => {
    await render(baseRead);
    expect(container.textContent).toContain('Planned spoons');
    expect(container.textContent).toContain('Actual spent');
    expect(container.textContent).toContain('Modelled');
    expect(container.textContent).not.toContain('Believed');
    expect(container.textContent).not.toContain('Believed spoons');
  });

  it('renders the planned-vs-actual aligned banner wording', async () => {
    await render(baseRead);
    expect(container.textContent).toContain('Planned and actual spend aligned');
  });

  it('renders the spent-more-than-planned banner', async () => {
    await render({
      ...baseRead,
      spent: 9,
      actualSpent: 9,
      plannedDelta: { flag: true, delta: 3, kind: 'over-plan', provisional: false },
    });
    expect(container.textContent).toContain('Overspent plan by 3 spoons');
    expect(container.textContent).toContain('Δ actual − planned = 3');
  });

  it('renders the spent-less-than-planned banner', async () => {
    await render({
      ...baseRead,
      spent: 3,
      actualSpent: 3,
      plannedDelta: { flag: true, delta: -3, kind: 'under-plan', provisional: false },
    });
    expect(container.textContent).toContain('Spent 3 less than planned — under-planning');
  });

  it('renders the overran-capacity banner', async () => {
    await render({
      ...baseRead,
      spent: 10,
      actualSpent: 10,
      plannedDelta: { flag: false, delta: 4, kind: null, provisional: false },
      capacityDelta: { flag: true, delta: 4, kind: 'over-capacity', provisional: false },
    });
    expect(container.textContent).toContain('Planned over modelled capacity by 4');
  });

  it('renders the spare-capacity banner', async () => {
    await render({
      ...baseRead,
      spent: 2,
      actualSpent: 2,
      plannedDelta: { flag: false, delta: -4, kind: null, provisional: false },
      capacityDelta: { flag: true, delta: -4, kind: 'spare-capacity', provisional: false },
    });
    expect(container.textContent).toContain('Planned under modelled capacity by 4 spoons — spare headroom');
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

  it('renders the restored bar when a restoration credit exists', async () => {
    await render({ ...baseRead, restorationCredit: 1.5 });
    expect(container.textContent).toContain('Restored');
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
