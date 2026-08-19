// @ts-nocheck
import { describe, it, expect, beforeEach } from 'vitest';
import { SpoonsOMeterWidget } from '../../src/widgets/SpoonsOMeterWidget.js';

const baseRead = {
  date: '2026-08-18',
  planned: 6,
  believed: 6, // legacy alias
  modelled: 9,
  spent: 6,
  actualSpent: 6,
  derivedSpent: null,
  restorationCredit: 0,
  debt: { total: 0, breakdown: {} },
  plannedDelta: { flag: false, delta: 0, kind: null, provisional: false },
  capacityDelta: { flag: false, delta: -3, kind: null, provisional: false },
};

const eveningRead = {
  ...baseRead,
  planned: 7,
  modelled: 9,
  spent: 7,
  actualSpent: 7,
  restorationCredit: 1,
  plannedDelta: { flag: false, delta: 0, kind: null, provisional: false },
  capacityDelta: { flag: false, delta: -2, kind: null, provisional: false },
};

const history = (days) => days.map((spent, i) => ({
  ...baseRead,
  date: `2026-08-${String(18 - i).padStart(2, '0')}`,
  spent,
  actualSpent: spent,
}));

describe('SpoonsOMeterWidget — Spoon Bank redesign', () => {
  let container;

  beforeEach(() => {
    container = document.createElement('div');
  });

  const render = async (read, extraMeter = {}) => {
    const meter = {
      read: () => read,
      debtExplanation: () => null,
      history: () => history([6, 7, 8, 5, 9, 4, 6]),
      ...extraMeter,
    };
    const w = new SpoonsOMeterWidget({ meter });
    await w.render({}, container, { dateISO: read.date });
    return container;
  };

  it('renders a single row of 12 spoon glyphs', async () => {
    await render(baseRead);
    const row = container.querySelector('.spoons-bank-row');
    expect(row).not.toBeNull();
    expect(row.querySelectorAll('.spoon')).toHaveLength(12);
  });

  it('fills spoons up to spent count and marks the capacity boundary', async () => {
    await render({ ...baseRead, spent: 6, modelled: 9 });
    const row = container.querySelector('.spoons-bank-row');
    expect(row.querySelectorAll('.spoon.filled')).toHaveLength(6);
    expect(row.querySelectorAll('.spoon.capacity-marker')).toHaveLength(1);
  });

  it('marks the capacity boundary after the last filled spoon when spent exceeds modelled', async () => {
    await render({ ...baseRead, spent: 11, modelled: 9 });
    const row = container.querySelector('.spoons-bank-row');
    const spoons = [...row.querySelectorAll('.spoon')];
    expect(spoons[9].classList.contains('capacity-marker')).toBe(false);
    expect(spoons[8].classList.contains('capacity-marker')).toBe(true);
    expect(spoons[10].classList.contains('filled')).toBe(true);
  });

  it('renders a green "on track" pill when within capacity and aligned', async () => {
    await render(baseRead);
    const pill = container.querySelector('.spoon-bank-pill');
    expect(pill).not.toBeNull();
    expect(pill.textContent).toContain('on track');
    expect(pill.classList.contains('pill-green')).toBe(true);
  });

  it('renders an amber pill when tracking a provisional estimate against capacity', async () => {
    await render({
      ...baseRead,
      actualSpent: null,
      derivedSpent: 8,
      spent: 8,
      plannedDelta: { flag: false, delta: 2, kind: null, provisional: true },
    });
    const pill = container.querySelector('.spoon-bank-pill');
    expect(pill.classList.contains('pill-amber')).toBe(true);
    expect(pill.textContent).toContain('est');
  });

  it('renders a red pill with overage count when spent exceeds capacity by the threshold', async () => {
    await render({
      ...baseRead,
      spent: 12,
      actualSpent: 12,
      plannedDelta: { flag: true, delta: 5, kind: 'over-plan', provisional: false },
      capacityDelta: { flag: true, delta: 3, kind: 'over-capacity', provisional: false },
    });
    const pill = container.querySelector('.spoon-bank-pill');
    expect(pill.classList.contains('pill-red')).toBe(true);
    expect(pill.textContent).toContain('Over capacity by 3');
  });

  it('renders the morning subline with planned estimate', async () => {
    await render({ ...baseRead, actualSpent: null, derivedSpent: 6 });
    expect(container.textContent).toContain('6 est / 9 capacity');
  });

  it('renders the evening subline with spent, capacity, restoration and planned', async () => {
    await render(eveningRead);
    expect(container.textContent).toContain('7 spent / 9 · +1 restored · planned 7');
  });

  it('preserves the amber carry-over debt line', async () => {
    await render({
      ...baseRead,
      debt: { total: 2.5, breakdown: { maskingYesterday: 1.5 } },
    }, { debtExplanation: () => '−2.5 carry-over (1.5 social/masking from 2026-08-17)' });
    const debtEl = container.querySelector('.spoon-bank-debt');
    expect(debtEl).not.toBeNull();
    expect(debtEl.textContent).toContain('Carry-over debt: −2.5');
    expect(debtEl.textContent).toContain('social/masking from 2026-08-17');
  });

  it('renders no debt line when there is no carry-over debt', async () => {
    await render(baseRead);
    expect(container.querySelector('.spoon-bank-debt')).toBeNull();
  });

  it('renders a 7-day sparkline from meter history when available', async () => {
    await render(baseRead);
    const spark = container.querySelector('.spoon-bank-sparkline');
    expect(spark).not.toBeNull();
    expect(spark.querySelectorAll('.spark-seg').length).toBeGreaterThan(0);
  });

  it('omits the sparkline when meter has no history method', async () => {
    await render(baseRead, { history: undefined });
    expect(container.querySelector('.spoon-bank-sparkline')).toBeNull();
  });

  it('keeps the detailed bars behind an expandable detail element', async () => {
    await render(baseRead);
    const detail = container.querySelector('details.spoon-bank-detail');
    expect(detail).not.toBeNull();
    expect(detail.textContent).toContain('Planned');
    expect(detail.textContent).toContain('Modelled');
  });

  it('renders nothing when the meter throws', async () => {
    const w = new SpoonsOMeterWidget({ meter: { read: () => { throw new Error('boom'); } } });
    await w.render({}, container, {});
    expect(container.textContent).toBe('');
  });

  it('renders nothing when the read is missing', async () => {
    const w = new SpoonsOMeterWidget({ meter: { read: () => null } });
    await w.render({}, container, {});
    expect(container.textContent).toBe('');
  });
});
