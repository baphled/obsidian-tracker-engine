// @ts-check
import { describe, it, expect } from 'vitest';
import { NumberStepper, createStepperField } from '../../src/widgets/NumberStepper.js';
import { createStore } from '../../src/plugin/capture/reactive.js';

describe('NumberStepper', () => {
  it('renders minus button, value display, plus button', () => {
    const stepper = new NumberStepper({ value: 5, min: 0, max: 12 });
    const el = stepper.render();

    const buttons = el.querySelectorAll('button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].textContent).toBe('−');
    expect(buttons[1].textContent).toBe('+');
    expect(el.querySelector('.number-stepper-value')?.textContent).toBe('5');
  });

  it('steps up and down by the configured step size', () => {
    const stepper = new NumberStepper({ value: 4, min: 0, max: 12, step: 2 });
    expect(stepper.stepBy(1)).toBe(6);
    expect(stepper.stepBy(-1)).toBe(4);
    expect(stepper.stepBy(-1)).toBe(2);
  });

  it('clamps at the min bound', () => {
    const stepper = new NumberStepper({ value: 0, min: 0, max: 12 });
    expect(stepper.stepBy(-1)).toBe(0);
  });

  it('clamps at the max bound', () => {
    const stepper = new NumberStepper({ value: 12, min: 0, max: 12 });
    expect(stepper.stepBy(1)).toBe(12);
  });

  it('clamps the initial value into range', () => {
    expect(new NumberStepper({ value: 99, min: 0, max: 12 }).value).toBe(12);
    expect(new NumberStepper({ value: -4, min: 0, max: 12 }).value).toBe(0);
  });

  it('supports fractional steps and rounds cleanly', () => {
    const stepper = new NumberStepper({ value: 0, min: 0, max: 5, step: 0.5 });
    stepper.stepBy(1);
    stepper.stepBy(1);
    expect(stepper.value).toBe(1);
  });

  it('updates the display and fires onChange on click', () => {
    const changes = [];
    const stepper = new NumberStepper({ value: 5, min: 0, max: 12, onChange: (v) => changes.push(v) });
    const el = stepper.render();

    el.querySelectorAll('button')[1].click();
    expect(stepper.value).toBe(6);
    expect(el.querySelector('.number-stepper-value')?.textContent).toBe('6');
    expect(changes).toEqual([6]);
  });

  it('does not fire onChange when the clamped value is unchanged', () => {
    const changes = [];
    const stepper = new NumberStepper({ value: 12, min: 0, max: 12, onChange: (v) => changes.push(v) });
    stepper.render();
    stepper.stepBy(1);
    expect(changes).toEqual([]);
  });
});

describe('createStepperField', () => {
  it('renders a labelled tracker-field wrapping the stepper', () => {
    const store = createStore();
    const { el } = createStepperField(
      { name: 'actual_spoons', label: 'Actual spoons', type: 'Number', range: { min: 0, max: 12, step: 1 } },
      store,
    );

    expect(el.className).toBe('tracker-field');
    expect(el.querySelector('label')?.textContent).toBe('Actual spoons');
    expect(el.querySelectorAll('button')).toHaveLength(2);
  });

  it('initialises from the store value and writes clicks back to the store', () => {
    const store = createStore({ actual_spoons: '4' });
    const { el } = createStepperField(
      { name: 'actual_spoons', label: 'Actual spoons', type: 'Number', range: { min: 0, max: 12, step: 1 } },
      store,
    );

    expect(el.querySelector('.number-stepper-value')?.textContent).toBe('4');

    el.querySelectorAll('button')[1].click();
    expect(store.get('actual_spoons')).toBe('5');
    el.querySelectorAll('button')[0].click();
    expect(store.get('actual_spoons')).toBe('4');
  });

  it('clamps clicks to the descriptor range', () => {
    const store = createStore({ planned_spoons: '12' });
    const { el } = createStepperField(
      { name: 'planned_spoons', label: 'Planned spoons', type: 'Number', range: { min: 0, max: 12, step: 1 } },
      store,
    );

    el.querySelectorAll('button')[1].click();
    expect(store.get('planned_spoons')).toBe('12');
  });

  it('falls back to range.min when no initial value exists', () => {
    const store = createStore();
    const { el } = createStepperField(
      { name: 'planned_spoons', label: 'Planned spoons', type: 'Number', range: { min: 0, max: 12, step: 1 } },
      store,
    );
    expect(el.querySelector('.number-stepper-value')?.textContent).toBe('0');
  });

  it('returns an unsubscribe function', () => {
    const { unsubscribe } = createStepperField(
      { name: 'x', label: 'X', type: 'Number', range: { min: 0, max: 1 } },
      createStore(),
    );
    expect(typeof unsubscribe).toBe('function');
    expect(() => unsubscribe()).not.toThrow();
  });
});
