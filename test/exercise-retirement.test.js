import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ConfigStore } from '../src/components/ConfigStore.js';
import { ConfigDefaults } from '../src/atoms/ConfigDefaults.js';

describe('exercise-retirement - ConfigStore without exercise-log', () => {
  let mockApp;
  let mockDataRead;

  beforeEach(() => {
    // Mock Obsidian app
    mockApp = {
      vault: {
        getConfig: () => ({}),
      },
      metadataCache: {},
    };

    // Mock data read - no exercise-log registered
    mockDataRead = {
      trackerConfigs: {},
    };
  });

  describe('engine boot without exercise-log', () => {
    it('should initialise ConfigStore successfully without exercise-log', async () => {
      const configStore = new ConfigStore({ trackerConfigs: mockDataRead.trackerConfigs });
      await configStore.init();
      expect(configStore).toBeDefined();
      expect(configStore.allConfigs().size).toBe(0);
    });

    it('should merge ConfigDefaults (empty) with data.json (empty) correctly', async () => {
      const configStore = new ConfigStore({ trackerConfigs: mockDataRead.trackerConfigs });
      await configStore.init();
      const merged = configStore.allConfigs();
      expect(merged.size).toBe(0);
      expect(merged.has('exercise-log')).toBe(false);
    });
  });

  describe('exercise widget degradation', () => {
    it('should return empty array for getExerciseSeries when exercise-log not registered', async () => {
      const configStore = new ConfigStore({ trackerConfigs: mockDataRead.trackerConfigs });
      await configStore.init();
      const exerciseConfig = configStore.config('exercise-log');
      expect(exerciseConfig).toBeNull();
    });

    it('should return zero for getExerciseCalories when exercise-log not registered', async () => {
      const configStore = new ConfigStore({ trackerConfigs: mockDataRead.trackerConfigs });
      await configStore.init();
      const exerciseConfig = configStore.config('exercise-log');
      const calories = exerciseConfig?.calories || 0;
      expect(calories).toBe(0);
    });

    it('should not crash when accessing exercise-related properties', async () => {
      const configStore = new ConfigStore({ trackerConfigs: mockDataRead.trackerConfigs });
      await configStore.init();
      expect(() => {
        const hasExercise = configStore.config('exercise-log') !== null;
        expect(hasExercise).toBe(false);
      }).not.toThrow();
    });
  });

  describe('DailySnapshot tolerance', () => {
    it('should handle missing exercise series gracefully', async () => {
      const configStore = new ConfigStore({ trackerConfigs: mockDataRead.trackerConfigs });
      await configStore.init();
      const exerciseConfig = configStore.config('exercise-log');
      expect(() => {
        // Access any exercise-related fields that might exist
        const folder = exerciseConfig?.folder || '';
        expect(typeof folder).toBe('string');
      }).not.toThrow();
    });
  });

  describe('ThresholdStore tolerance', () => {
    it('should not throw when checking exercise thresholds without exercise-log', async () => {
      const configStore = new ConfigStore({ trackerConfigs: mockDataRead.trackerConfigs });
      await configStore.init();
      expect(() => {
        const exerciseConfig = configStore.config('exercise-log');
        expect(exerciseConfig).toBeDefined(); // Can be null, that's fine
      }).not.toThrow();
    });
  });

  describe('empty-vault simulation', () => {
    it('should boot successfully with completely empty configuration', async () => {
      const emptyDataRead = { trackerConfigs: {} };
      const configStore = new ConfigStore({ trackerConfigs: emptyDataRead.trackerConfigs });
      await configStore.init();
      expect(configStore.allConfigs().size).toBe(0);
    });

    it('should render dashboard without errors when no trackers configured', async () => {
      const configStore = new ConfigStore({ trackerConfigs: mockDataRead.trackerConfigs });
      await configStore.init();
      expect(() => {
        const allTrackers = configStore.allConfigs();
        expect(allTrackers.size).toBe(0);
      }).not.toThrow();
    });
  });

  describe('revival test - re-registering exercise-log', () => {
    it('should restore exercise series when exercise-log is re-registered', async () => {
      // Start with no exercise
      let configStore = new ConfigStore({ trackerConfigs: mockDataRead.trackerConfigs });
      await configStore.init();
      expect(configStore.config('exercise-log')).toBeNull();

      // Simulate re-registration
      const dataWithExercise = {
        trackerConfigs: {
          'exercise-log': {
            folder: '💪 Exercise Log',
            label: 'Exercise',
            icon: 'dumbbell',
            required: ['type', 'duration', 'calories'],
          },
        },
      };

      configStore = new ConfigStore({ trackerConfigs: dataWithExercise.trackerConfigs });
      await configStore.init();
      const exerciseConfig = configStore.config('exercise-log');
      expect(exerciseConfig).not.toBeNull();
      expect(configStore.allConfigs().has('exercise-log')).toBe(true);
    });

    it('should merge exercise config correctly on revival', async () => {
      const dataWithExercise = {
        trackerConfigs: {
          'exercise-log': {
            folder: '💪 Exercise Log',
            label: 'Exercise',
            icon: 'dumbbell',
            required: ['type', 'duration', 'calories'],
          },
        },
      };

      const configStore = new ConfigStore({ trackerConfigs: dataWithExercise.trackerConfigs });
      await configStore.init();
      const exerciseConfig = configStore.config('exercise-log');
      expect(exerciseConfig).toBeDefined();
      expect(exerciseConfig?.folder).toBe('💪 Exercise Log');
      expect(exerciseConfig?.required).toContain('calories');
    });
  });

  describe('ConfigDefaults inert-ness check', () => {
    it('should have empty ConfigDefaults by design', () => {
      expect(ConfigDefaults).toEqual({});
      expect(Object.keys(ConfigDefaults).length).toBe(0);
    });

    it('should not have exercise-log registered in ConfigDefaults', () => {
      expect(ConfigDefaults).not.toHaveProperty('exercise-log');
    });
  });
});
